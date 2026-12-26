import { useState, useEffect } from "react";
import { ProviderArt, providerArt } from "./provider-art";
import { isCodingModel, requestCoding } from "./codex";
import { ArrowUpRight, Check, Plug } from "lucide-react";
export const providers = Object.freeze([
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
  {
    name: "LM Studio · Desktop",
    base: "http://127.0.0.1:1234/v1",
    keys: "https://lmstudio.ai/docs/cli/serve/server-start",
  },
].map(p => Object.freeze(p)));
const providerDetails = [
  "A single API key for models from multiple providers.",
  "Use a key from the Groq Console to access models on Groq.",
  "Connect to Mistral’s hosted model catalog.",
  "Connect to OpenAI API models. ChatGPT subscriptions are separate and do not include API access.",
  "Connect to Claude through the Anthropic API.",
  "Connect to Gemini using a Google AI Studio API key.",
  "Use models served by llama.cpp on this device.",
  "Connect to the DeepSeek API using a provider key.",
  "Use models installed in Ollama on this device.",
  "Use an authenticated LM Studio server running on this device.",
] as const;
export const localProvider = (i: number) => i === 6 || i === 8 || i === 9;
export const providerVisible = (i: number, portable: boolean) => Number.isInteger(i) && i >= 0 && i < providers.length && (i !== 9 || portable);
export const requiresProviderKey = (i: number) => !localProvider(i) || i === 9;
export const premium = (i: number) => [3, 4, 7].includes(i);
// Standalone Veyra Local never uses hosted entitlements or operator secrets.
// It may connect directly using a user's own key, while hosted gates stay fixed.
export const providerAllowed = (i: number, paid: boolean, portable: boolean) =>
  providerVisible(i, portable) && (portable || paid || !premium(i));
export type Connection = { index: number; key: string; model: string; mode?: "responses" };
export async function request(
  c: Connection,
  messages?: unknown,
  signal?: AbortSignal,
  stream?: (s: string) => void,
) {
  if (!Number.isInteger(c.index) || !providers[c.index]) throw Error("Choose a supported provider.");
  if (typeof c.key !== "string" || c.key.length > 4096 || /[\r\n]/.test(c.key) || (requiresProviderKey(c.index) && !c.key.trim()))
    throw Error("Enter your own provider API key.");
  if (messages && (typeof c.model !== "string" || !c.model.trim() || c.model.length > 300))
    throw Error("Choose a text model.");
  if (messages && c.mode === "responses") {
    if (c.index !== 3) throw Error("Coding API requires an OpenAI coding model.");
    return requestCoding(c.key, c.model, messages as {role:string;content:string}[], signal, stream);
  }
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
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(messages ? 180000 : 15000)]) : AbortSignal.timeout(messages ? 180000 : 15000),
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
        let event;
        try { event = JSON.parse(value); } catch { throw Error("Provider returned invalid response data."); }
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
  let data: any;
  try { data = await r.json(); } catch { throw Error("Provider returned invalid response data."); }
  if (!messages) {
    if (!Array.isArray(data?.data)) throw Error("This provider did not return a model list.");
    const ids = data.data.flatMap((m: any) =>
      typeof m?.id === "string" && m.id.trim() && m.id.length <= 300 ? [m.id] : [],
    ) as string[];
    return [...new Set(ids)].sort();
  }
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
  connection,
  set,
  busy,
  portable = false,
}: {
  wanted: string;
  paid: boolean;
  connection?: Connection;
  set: (c?: Connection) => void;
  busy: boolean;
  portable?: boolean;
}) {
  const [page, go] = useState("Providers"),
    [index, provider] = useState(
      wanted.startsWith("provider:") ? (providerVisible(+wanted.slice(9), portable) && /^provider:[0-9]$/.test(wanted) ? +wanted.slice(9) : 0) : wanted.startsWith("ollama:") ? 8 : wanted ? 3 : connection?.index ?? 0,
    ),
    [key, password] = useState(""),
    [models, found] = useState<string[]>([]),
    [model, choose] = useState(""),
    [modelSearch, searchModels] = useState(""),
    [msg, tell] = useState(""),
    [loading, wait] = useState(false),
    [coding, setCoding] = useState(wanted === "codex" || connection?.mode === "responses");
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
          ? "The browser could not reach the provider. Check your connection, provider browser access, or local network permission."
          : e instanceof Error
            ? e.message
            : "Try again.",
      );
    } finally {
      wait(false);
    }
  }
  const selected = providers[index];
  const local = localProvider(index);
  const needsKey = requiresProviderKey(index);
  const visibleProviders = providers.map((p, item) => ({ p, item })).filter(({ item }) => providerVisible(item, portable));
  const locked = !providerAllowed(index, paid, portable);
  const requested = index === 8 && wanted.startsWith("ollama:") ? wanted.slice(7)
    : index === 3 && !wanted.startsWith("ollama:") && !wanted.startsWith("provider:") && wanted !== "codex" ? wanted : "";
  const matches = models.filter(id => (!coding || index !== 3 || isCodingModel(id)) && id.toLowerCase().includes(modelSearch.trim().toLowerCase()));
  if (model && !matches.includes(model)) matches.unshift(model);

  function pickProvider(next: number) {
    if (!providerVisible(next, portable) || next === index) return;
    provider(next);
    setCoding(false);
    password("");
    found([]);
    choose("");
    searchModels("");
    tell("");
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
        <section className="providerStudio" aria-label="Provider and model setup" aria-busy={loading}>
          <div className="providerStudioIntro">
            <span className="providerStudioEyebrow"><Plug size={15} aria-hidden="true" /> Model connections</span>
            <h3>Use your own provider</h3>
            <p>Choose a provider, enter your key, and load the models available to you. Your provider manages usage and billing.</p>
            <p className="providerStudioNote">{portable ? "Veyra Local includes no shared cloud key. OpenAI, Claude and other hosted AI require your own eligible provider API key, even if you have a Veyra account or a consumer AI subscription. Choose an on-device model to work without a key." : "Your own-key connections are separate from the hosted Veyra service. Veyra account eligibility still applies."}</p>
          </div>

          {connection && (
            <div className="providerStudioActive">
              <Check size={17} aria-hidden="true" />
              <span><strong>Connected · {providers[connection.index].name}</strong><small>{connection.model}</small></span>
              <button className="soft" type="button" disabled={busy || loading} onClick={() => {
                set();
                password("");
                found([]);
                choose("");
                searchModels("");
                tell("Disconnected. This session key was cleared.");
              }}>Disconnect</button>
            </div>
          )}

          <div className="providerStudioCards" aria-label="Supported providers">
            {visibleProviders.map(({p,item}) => (
              <button type="button" key={item} className="providerStudioCard" data-hue="violet"
                aria-pressed={item === index} disabled={loading || busy} onClick={() => pickProvider(item)}>
                <ProviderArt index={item}/>
                <span className="providerStudioCardText"><strong>{providerArt[item]?.name || p.name}</strong><small>{providerArt[item]?.detail || "Authenticated desktop models"}</small>{!providerAllowed(item, paid, portable) && <small className="providerStudioLocked">Not enabled</small>}</span>
                {item === index && <Check className="providerStudioCheck" size={16} aria-hidden="true" />}
              </button>
            ))}
          </div>

          <label className="providerStudioField">
            <span>All providers <small>{visibleProviders.length} options</small></span>
            <select aria-label="Provider" value={index} disabled={loading || busy} onChange={event => pickProvider(+event.target.value)}>
              {visibleProviders.map(({p,item: i}) => <option value={i} key={p.name}>
                {p.name}{!providerAllowed(i, paid, portable) ? " · Not enabled" : ""}
              </option>)}
            </select>
          </label>

          <div className="providerStudioSetup">
            <div className="providerStudioHeading">
              <ProviderArt index={index}/>
              <div><strong>{selected.name}</strong><small>{local ? "Local server" : "Provider API"}</small></div>
            </div>
            <p>{providerDetails[index]}</p>
            {requested && <p>Requested model: <strong className="providerStudioModel">{requested}</strong></p>}
            {locked ? (
              <div className="providerStudioNote">
                {portable ? "This provider is unavailable in this local build. Try an on-device model." : "This provider isn’t enabled for this account. Try Groq, OpenRouter, or a local server instead."}
              </div>
            ) : (
              <>
                {index === 3 && <label className="providerStudioField">
                  <span>OpenAI connection mode</span>
                  <select aria-label="OpenAI connection mode" value={coding ? 'code' : 'chat'} disabled={loading || busy} onChange={event=>{setCoding(event.target.value==='code');choose('');searchModels('')}}>
                    <option value="chat">Standard chat completions</option>
                    <option value="code">Coding models · Responses API</option>
                  </select>
                  {coding && <p className="providerStudioNote">Use a model eligible for coding in the OpenAI API. GPT-6.2 Sol is the recommended option for new coding projects; older GPT-5.3-Codex is deprecated. This is coding chat, not a connected Codex desktop agent; it cannot run commands or modify files.</p>}
                </label>}
                {local ? (
                  <p className="providerStudioNote">Start the local server at <strong>{selected.base}</strong>. {index === 9 ? "Enable API token authentication and CORS in LM Studio, keep the server bound to 127.0.0.1, and enter its token below. CORS can expose your local server; turn it off when finished." : "Allow this site’s origin and grant browser local network access if prompted. A key is optional."}</p>
                ) : (
                  <p className="providerStudioNote">Only paste a key that belongs to you. It stays in this tab’s memory until disconnect or reload. Veyra does not store it in preferences, chat history or its cloud. Loading models sends it directly to this provider but sends no chat content. Sending a message shares its conversation context and included files with the provider and may incur charges. Use a scoped, budget-limited key and revoke it if exposed.</p>
                )}
                <a className="providerStudioLink" href={selected.keys} target="_blank" rel="noreferrer">
                  {local ? "Open local setup guide" : "Get an API key from this provider"} <ArrowUpRight size={14} aria-hidden="true" />
                </a>
                <label className="providerStudioField">
                  <span>{local ? (needsKey ? "LM Studio API token (required)" : "Local key (optional)") : selected.name + " API key"}</span>
                  <input disabled={loading || busy} aria-label="Provider key" type="password" autoComplete="off"
                    spellCheck={false} maxLength={4096} value={key} placeholder={local && !needsKey ? "Only if your server requires a key" : "Paste your own key"}
                    onChange={event => {
                      password(event.target.value.trim());
                      found([]);
                      choose("");
                      searchModels("");
                      tell("");
                    }} />
                </label>
                <button className="soft providerStudioLoad" type="button" disabled={(!key && needsKey) || loading || busy}
                  onClick={() => run(async () => {
                    choose("");
                    found([]);
                    searchModels("");
                    const list = await request({ index, key, model: "" });
                    if (!Array.isArray(list)) throw Error("This provider did not return a model list.");
                    found(list);
                    if (index === 3 && coding && list.includes("gpt-6.2-sol")) choose("gpt-6.2-sol");
                    else if (requested && list.includes(requested) && (!coding || isCodingModel(requested))) choose(requested);
                    if (!list.length) tell("No models were returned for this connection.");
                    else if (index === 3 && coding && !list.some(isCodingModel)) tell("No supported coding models were returned for your key.");
                    else if (requested && !list.includes(requested)) tell("The requested model wasn’t returned. Choose an available text chat model.");
                    else tell(list.length + (list.length === 1 ? " model loaded." : " models loaded."));
                  })}>Load provider models</button>
                {!!models.length && (
                  <div className="providerStudioModels">
                    {models.length > 8 && <label className="providerStudioField">
                      <span>Filter model IDs</span>
                      <input type="search" value={modelSearch} placeholder="e.g. GPT, Llama, or Qwen"
                        onChange={event => searchModels(event.target.value)} />
                    </label>}
                    <label className="providerStudioField">
                      <span>Chat model <small>{matches.length} shown</small></span>
                      <select aria-label="Chat model" value={model} onChange={event => choose(event.target.value)}>
                        <option value="">{matches.length ? "Choose a text chat model" : "No matching models"}</option>
                        {matches.map(id => <option key={id} value={id}>{id}</option>)}
                      </select>
                    </label>
                    <button className="solid" type="button" disabled={!model || busy || loading || (index === 3 && coding && !isCodingModel(model))} onClick={() => {
                      set({ index, key, model, ...(index === 3 && coding ? { mode: "responses" as const } : {}) });
                      password("");
                      found([]);
                      choose("");
                      searchModels("");
                      tell("Connected for this session.");
                    }}>{index === 3 && coding ? "Use coding model" : "Use for chat"}</button>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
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
