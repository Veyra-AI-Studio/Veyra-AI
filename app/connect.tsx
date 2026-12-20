import { useState, useEffect } from "react";
export const providers = [
  {
    name: "OpenRouter",
    base: "https://openrouter.ai/api/v1",
    keys: "https://openrouter.ai/settings/keys",
  },
  {
    name: "Groq",
    base: "https://api.groq.com/openai/v1",
    keys: "https://console.groq.com/keys",
  },
  {
    name: "Mistral",
    base: "https://api.mistral.ai/v1",
    keys: "https://console.mistral.ai/api-keys",
  },
  {
    name: "OpenAI · GPT",
    base: "https://api.openai.com/v1",
    keys: "https://platform.openai.com/api-keys",
  },
  {
    name: "Anthropic · Claude",
    base: "https://api.anthropic.com/v1",
    keys: "https://console.anthropic.com/settings/keys",
  },
  {
    name: "Google · Gemini",
    base: "https://generativelanguage.googleapis.com/v1beta/openai",
    keys: "https://aistudio.google.com/apikey",
  },
  {
    name: "llama.cpp · Local",
    base: "http://127.0.0.1:8080/v1",
    keys: "https://github.com/ggml-org/llama.cpp/tree/master/tools/server",
  },
  {
    name: "DeepSeek",
    base: "https://api.deepseek.com",
    keys: "https://platform.deepseek.com/api_keys",
  },
  {
    name: "Ollama · Desktop",
    base: "http://127.0.0.1:11434/v1",
    keys: "https://ollama.com/download",
  },
];
export const premium = (i: number) => [3, 4, 7].includes(i);
export type Connection = { index: number; key: string; model: string };
export async function request(
  c: Connection,
  messages?: unknown,
  signal?: AbortSignal,
  stream?: (s: string) => void,
) {
  const claude = c.index === 4;
  const turns = messages as { role: string; content: string }[] | undefined;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (claude)
    Object.assign(headers, {
      "x-api-key": c.key,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    });
  else if (c.key) headers.Authorization = "Bearer " + c.key;
  const r = await fetch(
    providers[c.index].base +
      (messages ? (claude ? "/messages" : "/chat/completions") : "/models"),
    {
      method: messages ? "POST" : "GET",
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: signal || AbortSignal.timeout(15000),
      headers,
      body: turns
        ? JSON.stringify(
            claude
              ? {
                  model: c.model,
                  stream: !!stream,
                  max_tokens: 2048,
                  system: turns[0].content,
                  messages: turns.slice(1),
                }
              : { model: c.model, messages: turns, stream: !!stream },
          )
        : undefined,
    },
  );
  if (!r.ok)
    throw Error(
      "Provider returned " + r.status + ". Check model access, key and quota.",
    );
  if (
    stream &&
    r.body &&
    r.headers.get("content-type")?.includes("text/event-stream")
  ) {
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "",
      reply = "",
      last = 0;
    while (true) {
      const chunk = await reader.read();
      buffer += chunk.value || "";
      const lines = buffer.split("\n");
      buffer = chunk.done ? "" : lines.pop() || "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const value = line.slice(5).trim();
        if (!value || value === "[DONE]") continue;
        const event = JSON.parse(value);
        if (event.error) throw Error("Provider interrupted the reply.");
        reply += claude
          ? event.delta?.text || ""
          : event.choices?.[0]?.delta?.content || "";
        if (reply && Date.now() - last > 45) {
          stream(reply);
          last = Date.now();
        }
      }
      if (chunk.done) break;
    }
    if (!reply.trim()) throw Error("No text received.");
    return reply;
  }
  const data: any = await r.json();
  if (!messages)
    return data.data
      .map((m: any) => m.id)
      .filter((s: unknown) => typeof s === "string")
      .sort();
  const answer = claude
    ? data.content
        ?.filter((x: any) => x.type === "text")
        .map((x: any) => x.text)
        .join("\n")
    : data.choices?.[0]?.message?.content;
  if (typeof answer !== "string" || !answer.trim())
    throw Error("No text returned. Select a chat model.");
  return answer;
}
const sample =
  '{"accent":"#9bf4dc","background":"#101722","text":"#efffff","width":820}';
function apply(input: string) {
  const root = document.documentElement.style;
  const obj = JSON.parse(input);
  for (const k of ["accent", "background", "text"])
    if (!/^#[a-f0-9]{6}$/i.test(obj[k]))
      throw Error("Use six-digit hex colors.");
  if (!Number.isInteger(obj.width) || obj.width < 540 || obj.width > 1100)
    throw Error("Choose a width from 540 to 1100.");
  root.setProperty("--accent", obj.accent);
  root.setProperty("--bg", obj.background);
  root.setProperty("--ink", obj.text);
  root.setProperty("--width", obj.width + "px");
}
export function restore() {
  try {
    const s = localStorage.getItem("veyra-theme");
    if (s) apply(s);
  } catch {}
}
const repoPattern = /^[\w-]+\/[\w.-]+$/;
export async function manifest(repo: string) {
  if (!repoPattern.test(repo) || repo.includes(".."))
    throw Error("Enter owner/repository.");
  const r = await fetch(
    "https://raw.githubusercontent.com/" + repo + "/HEAD/veyra.json",
    {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(12000),
    },
  );
  if (!r.ok) throw Error("Missing veyra.json on the default branch.");
  const data: any = await r.json();
  if (typeof data.model !== "string")
    throw Error("Expected a model ID in veyra.json.");
  return data.model;
}
export function Connect({
  wanted,
  paid,
  plans,
  connection,
  set,
  busy,
}: {
  wanted: string;
  paid: boolean;
  plans: () => void;
  connection?: Connection;
  set: (c?: Connection) => void;
  busy: boolean;
}) {
  const [page, go] = useState("Providers"),
    [index, provider] = useState(
      wanted.startsWith("ollama:") ? 8 : wanted ? 3 : 0,
    ),
    [key, password] = useState(""),
    [models, found] = useState<string[]>([]),
    [model, choose] = useState(""),
    [msg, tell] = useState(""),
    [loading, wait] = useState(false);
  const [owner, user] = useState(""),
    [repos, show] = useState<string[]>([]),
    [code, write] = useState(sample);
  useEffect(() => {
    try {
      write(localStorage.getItem("veyra-theme") || sample);
    } catch {}
  }, []);
  async function run(fn: () => Promise<void>) {
    tell("");
    wait(true);
    try {
      await fn();
    } catch (e) {
      tell(
        e instanceof TypeError
          ? "Connection blocked or offline. Check browser access."
          : e instanceof Error
            ? e.message
            : "Try again.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <div className="connect">
      <div>
        {["Providers", "GitHub", "Themes", "API"].map((k) => (
          <button
            key={k}
            disabled={loading}
            aria-pressed={page === k}
            onClick={() => {
              go(k);
              tell("");
            }}
          >
            {k}
          </button>
        ))}
      </div>
      {page === "Providers" ? (
        <>
          {connection && (
            <button
              className="soft"
              disabled={busy}
              onClick={() => {
                set();
                password("");
                found([]);
                choose("");
                tell("Disconnected");
              }}
            >
              Disconnect {providers[connection.index].name}
            </button>
          )}
          {wanted && index === 3 && <b>Requested · {wanted}</b>}
          <select
            aria-label="Provider"
            value={index}
            disabled={loading}
            onChange={(e) => {
              provider(+e.target.value);
              password("");
              found([]);
              choose("");
              tell("");
            }}
          >
            {providers.map((p, i) => (
              <option value={i} key={p.name}>
                {p.name}
                {premium(i) ? " · Standard" : ""}
              </option>
            ))}
          </select>
          {!paid && premium(index) ? (
            <button className="solid" onClick={plans}>
              Unlock with Standard or Plus
            </button>
          ) : (
            <>
              {[6, 8].includes(index) ? (
                <p>
                  {index === 8
                    ? "Run Ollama locally at 127.0.0.1:11434."
                    : "Run llama-server locally at 127.0.0.1:8080."}{" "}
                  Allow this site’s origin and browser local network access. The
                  key is optional.{" "}
                  <a
                    href={providers[index].keys}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Setup ↗
                  </a>
                </p>
              ) : (
                <>
                  <p>
                    Use a restricted, low-limit key. It stays in memory until
                    disconnect or reload and goes directly to{" "}
                    {providers[index].name}. Chat history and attachments go to
                    that provider when you send. Charges may apply.
                  </p>
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={providers[index].keys}
                  >
                    Get a {providers[index].name} key ↗
                  </a>
                </>
              )}
              <input
                disabled={loading}
                aria-label="Provider key"
                placeholder={
                  [6, 8].includes(index)
                    ? "Optional local server key"
                    : "Temporary API key"
                }
                type="password"
                autoComplete="off"
                value={key}
                onChange={(e) => {
                  password(e.target.value.trim());
                  found([]);
                  choose("");
                }}
              />
              <button
                className="soft"
                disabled={(!key && ![6, 8].includes(index)) || loading}
                onClick={() =>
                  run(async () => {
                    const list = await request({ index, key, model });
                    found(list);
                    if (index === 8 && wanted.startsWith("ollama:")) {
                      const tag = wanted.slice(7);
                      if (list.includes(tag)) choose(tag);
                      else
                        tell(
                          "Choose an installed model or finish the download in Ollama.",
                        );
                    }
                    if (index === 3 && wanted) {
                      if (list.includes(wanted)) choose(wanted);
                      else
                        tell(
                          "The selected model was not returned for this API key.",
                        );
                    }
                    if (!list.length) tell("No models available.");
                  })
                }
              >
                Load provider models
              </button>
              {!!models.length && (
                <>
                  <select
                    aria-label="Chat model"
                    value={model}
                    onChange={(e) => choose(e.target.value)}
                  >
                    <option value="">Choose a text chat model</option>
                    {models.map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                  <button
                    className="solid"
                    disabled={!model || busy || loading}
                    onClick={() => {
                      set({ index, key, model });
                      password("");
                      found([]);
                      choose("");
                      tell("Connected for this session.");
                    }}
                  >
                    Use for chat
                  </button>
                </>
              )}
            </>
          )}
        </>
      ) : page === "GitHub" ? (
        <>
          <b>Public repositories</b>
          <p>
            Browse a GitHub account. Open a project in GitHub’s web editor to
            edit files and commit with your GitHub permissions.
          </p>
          <input
            aria-label="GitHub username"
            placeholder="lowtidecoder"
            value={owner}
            onChange={(e) => user(e.target.value)}
          />
          <button
            className="solid"
            disabled={loading}
            onClick={() =>
              run(async () => {
                show([]);
                const name = owner.trim() || "lowtidecoder";
                if (!/^[\w-]+$/.test(name)) throw Error("Enter a username.");
                const r = await fetch(
                  "https://api.github.com/users/" +
                    name +
                    "/repos?sort=updated&per_page=100",
                );
                if (!r.ok) throw Error("GitHub returned " + r.status);
                const list: any = await r.json();
                show(list.map((v: any) => v.full_name));
                if (!list.length) tell("No public repositories.");
              })
            }
          >
            Browse repositories
          </button>
          {repos.map((k) => (
            <div key={k}>
              <a
                target="_blank"
                rel="noreferrer"
                href={"https://github.com/" + k}
              >
                {k}
              </a>
              <a
                target="_blank"
                rel="noreferrer"
                href={"https://github.dev/" + k}
              >
                Edit ↗
              </a>
            </div>
          ))}
          <b>Publish a model preset</b>
          <p>
            Put this file at the root of your public repo as veyra.json. Use
            Models → Add model → GitHub to import it.
          </p>
          <code>{'{"model":"onnx-community/Qwen3-0.6B-ONNX"}'}</code>
        </>
      ) : page === "Themes" ? (
        <>
          <b>Theme extension</b>
          <p>
            Edit these JSON values to customize this browser. Colors use hex and
            width uses pixels. Extensions cannot run scripts.
          </p>
          <textarea
            aria-label="Theme JSON"
            value={code}
            onChange={(e) => write(e.target.value)}
            rows={6}
          />
          <button
            className="solid"
            onClick={() =>
              run(async () => {
                apply(code);
                localStorage.setItem("veyra-theme", code);
                tell("Theme applied");
              })
            }
          >
            Apply theme
          </button>
          <button
            className="soft"
            onClick={() => {
              for (const k of ["accent", "bg", "ink", "width"])
                document.documentElement.style.removeProperty("--" + k);
              localStorage.removeItem("veyra-theme");
              write(sample);
              tell("Theme reset");
            }}
          >
            Reset theme
          </button>
        </>
      ) : (
        <>
          <b>Veyra Local · JavaScript API</b>
          <p>
            Embed on-device chat in your own web app. Download the engine,
            extract it to your public root and run this in a module after the
            user agrees to the initial model download.
          </p>
          <pre>
            {
              'import { chat } from "/engine/veyra.js"\nconst text = await chat("Hello!")\nconsole.log(text)'
            }
          </pre>
          <a href="https://veyra-ai-studio.viridmap32.chatgpt.site/veyra-sdk.zip" download>
            Download browser SDK ↓
          </a>
        </>
      )}
      <p role="status">{loading ? "Loading…" : msg}</p>
    </div>
  );
}
