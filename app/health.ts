export const endpoints = [
  ["OpenAI", "https://status.openai.com/api/v2/status.json"],
  ["Claude", "https://status.claude.com/api/v2/status.json"],
  ["DeepSeek", "https://status.deepseek.com/api/v2/status.json"],
  ["Groq", "https://groqstatus.com/api/v2/status.json"],
  ["OpenRouter", "https://openrouter.ai/api/v1/models"],
  ["Gemini", "https://generativelanguage.googleapis.com/v1beta/models"],
  ["Mistral", "https://api.mistral.ai/v1/models"],
  ["Hugging Face", "https://huggingface.co/api/models?limit=1"],
  ["Twelve Data", "https://api.twelvedata.com/market_state"],
  ["Frankfurter", "https://api.frankfurter.dev/v2/rates?base=USD&quotes=EUR"],
  ["GitHub", "https://www.githubstatus.com/api/v2/status.json"],
];
export async function probe([name, url]: string[], signal?: AbortSignal) {
  const start = Date.now();
  let state: StatusState = "Unknown",
    detail = "Check unavailable";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const r = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: signal ? AbortSignal.any([signal, controller.signal]) : controller.signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
    });
    if (!r.ok) await r.body?.cancel();
    if (r.status >= 500) {
      state = "Offline";
      detail = "HTTP " + r.status;
    } else if (r.status === 401 || r.status === 403) {
      state = "Reachable";
      detail = "Authentication required";
    } else if (r.status === 429) {
      state = "Limited";
      detail = "Rate limited";
    } else if (r.ok) {
      const d: any = await r.json();
      if (d.code === 401 || d.code === 403) {
        state = "Reachable";
        detail = "Authentication required";
      } else if (d.status?.indicator) {
        state =
          (
            {
              none: "Online",
              minor: "Degraded",
              major: "Disruption",
              critical: "Outage",
              maintenance: "Maintenance",
            } as Record<string, string>
          )[d.status.indicator] || "Unknown";
        detail = d.status.description;
      } else if (
        Array.isArray(d) ||
        Array.isArray(d.data) ||
        Array.isArray(d.models) ||
        (name === "Frankfurter" && typeof d.rate === "number")
      ) {
        state = "Online";
        detail = "API responding";
      }
    }
  } catch {
  } finally {
    clearTimeout(timer);
  }
  return { name, url, state, detail, ms: Date.now() - start };
}

export const statusStates = [
  "Online", "Reachable", "Limited", "Degraded", "Offline", "Outage",
  "Disruption", "Maintenance", "Unknown",
] as const;
export type StatusState = typeof statusStates[number];
export type StatusSource = "App check" | "Browser check" | "GitHub report";
export type StatusRow = {
  name: string; url: string; state: StatusState; detail: string; ms: number;
  source: StatusSource; checked: number;
};

const incidentStates = new Set<StatusState>(["Offline", "Outage", "Disruption", "Limited", "Degraded", "Maintenance"]);
const downStates = new Set<StatusState>(["Offline", "Outage", "Disruption"]);
export const verificationNote = "Reachable means an endpoint responded but wasn’t verified with credentials. These public checks don’t confirm model access, account quotas, or local model health.";
export function statusKind(state: StatusState) {
  return downStates.has(state) ? "incident" : incidentStates.has(state) ? "limited"
    : state === "Unknown" ? "unknown" : state === "Reachable" ? "reachable" : "online";
}

export function summarizeStatus(rows: StatusRow[]) {
  const online = rows.filter(r => r.state === "Online").length;
  const reachable = rows.filter(r => r.state === "Reachable").length;
  const incidents = rows.filter(r => incidentStates.has(r.state)).length;
  const unknown = rows.filter(r => r.state === "Unknown").length;
  const anyDown = rows.some(r => downStates.has(r.state));
  return { online, reachable, incidents, unknown, tone: anyDown ? "incident"
    : incidents ? "limited" : !rows.length || unknown === rows.length ? "unknown"
    : unknown ? "partial" : online === rows.length ? "online" : "reachable" } as const;
}

type Report = { checked?: unknown; services?: unknown };
const serviceDetail = (value: unknown) => typeof value === "string" && value.trim()
  ? value.trim().slice(0, 160) : "No further details reported";

export function normalizeStatusReport(raw: unknown, source: StatusSource, maxAge: number, now = Date.now()) {
  const rows = new Map<string, StatusRow>();
  if (!raw || typeof raw !== "object") return rows;
  const { checked, services } = raw as Report;
  if (typeof checked !== "number" || !Number.isFinite(checked) || checked > now ||
      now - checked > maxAge || !Array.isArray(services)) return rows;
  for (const [name, url] of endpoints) {
    const row = services.find(service => service && typeof service === "object" && service.name === name);
    if (!row || !statusStates.includes(row.state) || typeof row.ms !== "number" ||
        !Number.isFinite(row.ms) || row.ms < 0) continue;
    rows.set(name, { name, url, state: row.state, detail: serviceDetail(row.detail),
      ms: Math.round(row.ms), source, checked });
  }
  return rows;
}

async function fetchStatusReport(url: string, source: StatusSource, timeout: number, maxAge: number, signal: AbortSignal) {
  try {
    const res = await fetch(url, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer",
      redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)]) });
    if (!res.ok) {
      await res.body?.cancel();
      return new Map<string, StatusRow>();
    }
    return normalizeStatusReport(await res.json(), source, maxAge);
  } catch {
    signal.throwIfAborted();
    return new Map<string, StatusRow>();
  }
}

export async function loadServiceStatus(signal: AbortSignal, allowFallback: boolean) {
  const primary = await fetchStatusReport("/api/status", "App check", 12000, 180000, signal);
  const missing = endpoints.filter(([name]) => !primary.has(name) || primary.get(name)?.state === "Unknown");
  const backup = new Map<string, StatusRow>();
  if (allowFallback && missing.length) {
    const [saved, direct] = await Promise.all([
      fetchStatusReport("https://raw.githubusercontent.com/Veyra-AI-Studio/Veyra-AI/veyra-health/report.json",
        "GitHub report", 4500, 5400000, signal),
      Promise.all(missing.map(async (endpoint) => {
        const row = await probe(endpoint, signal);
        return { ...row, detail: serviceDetail(row.detail), source: "Browser check" as const, checked: Date.now() };
      })),
    ]);
    for (const row of direct) {
      if (row.state !== "Unknown") backup.set(row.name, row);
      else {
        const previous = saved.get(row.name);
        if (previous && previous.state !== "Unknown") backup.set(row.name, previous);
      }
    }
  }
  signal.throwIfAborted();
  const rows: StatusRow[] = endpoints.map(([name, url]) =>
    backup.get(name) || primary.get(name) || { name, url, state: "Unknown", detail: "No verified check available",
      ms: 0, checked: 0, source: "App check" });
  return { rows, checked: Date.now(), primaryAvailable: primary.size > 0 };
}
