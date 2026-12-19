import { useState, useRef, useEffect } from "react";
import { Download, HardDrive } from "lucide-react";
const catalog = [
  ["qwen3:1.7b", "Qwen 3 Mini", "1.4 GB", "Short prompts · smaller systems"],
  ["qwen3.5:9b", "Qwen 3.5 · 9B", "6.6–7.6 GB", "Desktop reasoning and code"],
  ["qwen3:8b", "Qwen 3", "5.2 GB", "Everyday coding and writing"],
  ["deepseek-r1:32b", "DeepSeek R1", "20 GB", "Multi-step reasoning"],
  ["qwen3:32b", "Qwen 3 Studio", "20 GB", "Longer programming tasks"],
  ["llama3.3:70b", "Llama 3.3", "43 GB", "High-memory workstation"],
];
export function Desktop({ connect }: { connect: (id: string) => void }) {
  const [choice, pick] = useState(1),
    [status, note] = useState(""),
    [loading, wait] = useState(false);
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);
  const [id, title, size] = catalog[choice];
  async function install() {
    const c = new AbortController();
    job.current = c;
    wait(true);
    note("Connecting to local Ollama…");
    try {
      const r = await fetch("http://127.0.0.1:11434/api/pull", {
        method: "POST",
        credentials: "omit",
        redirect: "error",
        signal: c.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: id, stream: true }),
      });
      if (!r.ok || !r.body) throw Error();
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        buffer += value || "";
        const lines = buffer.split("\n");
        buffer = done ? "" : lines.pop() || "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const m = JSON.parse(line);
          if (m.error) throw Error();
          if (m.status === "success") {
            note("Installed locally. Connect to start chatting.");
            return;
          }
          note(
            m.total
              ? "Downloading layer · " +
                  Math.floor((100 * (m.completed || 0)) / m.total) +
                  "%"
              : m.status,
          );
        }
        if (done) throw Error();
      }
    } catch {
      note(
        c.signal.aborted
          ? "Connection stopped. Check Ollama for partial downloads."
          : "Unable to download here. Check Ollama, disk space and allowed origins, or use the command below.",
      );
    } finally {
      wait(false);
      job.current = null;
    }
  }
  return (
    <div className="trial">
      <div className="modelCover">
        <small>DESKTOP · OLLAMA</small>
        <h2>{title}</h2>
        <HardDrive /> ~{size} download
      </div>
      <p>
        Requires{" "}
        <a href="https://ollama.com/download" target="_blank" rel="noreferrer">
          Ollama
        </a>{" "}
        running on this computer. Allow local browser access for this site only.
        Download size varies. Larger models need additional memory and may run
        slowly.
      </p>
      {catalog.map(([key, name, bytes, desc], i) => (
        <button
          className="listing"
          key={key}
          disabled={loading}
          aria-pressed={choice === i}
          onClick={() => {
            pick(i);
            note("");
          }}
        >
          <span>
            {name}
            <small>{desc}</small>
          </span>
          {bytes}
        </button>
      ))}
      <button
        className="solid"
        onClick={loading ? () => job.current?.abort() : install}
      >
        <Download />
        {loading ? "Stop connection" : "Download " + size + " with Ollama"}
      </button>
      <p role="status">{status}</p>
      <button
        className="soft"
        disabled={loading}
        onClick={() => connect("ollama:" + id)}
      >
        Connect installed model ↗
      </button>
      <p>
        Terminal alternative ·{" "}
        <a
          href={"https://ollama.com/library/" + id}
          target="_blank"
          rel="noreferrer"
        >
          Model details and license
        </a>
      </p>
      <code>ollama pull {id}</code>
    </div>
  );
}
