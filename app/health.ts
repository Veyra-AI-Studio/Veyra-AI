// Catalog of fixed, read-only provider status signals. Never send API keys,
// prompts, local addresses, account IDs, or model inference requests here.
type Evidence = "Official status" | "Public reachability";
type Group = "AI providers" | "Supporting services";
type Endpoint = readonly [name: string, url: string, evidence: Evidence, page: string, group: Group, component?: string];
export const endpoints: readonly Endpoint[] = [
  ["OpenAI", "https://status.openai.com/api/v2/status.json", "Official status", "https://status.openai.com/", "AI providers"],
  ["Claude", "https://status.claude.com/api/v2/status.json", "Official status", "https://status.claude.com/", "AI providers"],
  ["DeepSeek", "https://api.deepseek.com/models", "Public reachability", "https://status.deepseek.com/", "AI providers"],
  ["Groq", "https://groqstatus.com/api/v2/status.json", "Official status", "https://groqstatus.com/", "AI providers"],
  ["OpenRouter", "https://openrouter.ai/api/v1/models", "Public reachability", "https://status.openrouter.ai/", "AI providers"],
  ["Gemini", "https://generativelanguage.googleapis.com/v1beta/models", "Public reachability", "https://aistudio.google.com/status", "AI providers"],
  ["Mistral", "https://status.mistral.ai/api/v2/status.json", "Official status", "https://status.mistral.ai/", "AI providers"],
  ["Cerebras", "https://api.cerebras.ai/v1/models", "Public reachability", "https://inference-docs.cerebras.ai/", "AI providers"],
  ["SambaNova", "https://status.sambanova.ai/api/v2/status.json", "Official status", "https://status.sambanova.ai/", "AI providers"],
  ["NVIDIA NIM", "https://integrate.api.nvidia.com/v1/models", "Public reachability", "https://build.nvidia.com/models", "AI providers"],
  ["Together AI", "https://api.together.ai/v1/models", "Public reachability", "https://status.together.ai/", "AI providers"],
  ["Cohere", "https://api.cohere.com/v1/models", "Public reachability", "https://status.cohere.com/", "AI providers"],
  ["Cloudflare Workers AI", "https://www.cloudflarestatus.com/api/v2/components.json", "Official status", "https://www.cloudflarestatus.com/", "AI providers", "Workers AI"],
  ["Hugging Face", "https://huggingface.co/api/models?limit=1", "Public reachability", "https://status.huggingface.co/", "Supporting services"],
  ["Twelve Data", "https://api.twelvedata.com/market_state", "Public reachability", "https://twelvedata.com/", "Supporting services"],
  ["Frankfurter", "https://api.frankfurter.dev/v2/rates?base=USD&quotes=EUR", "Public reachability", "https://frankfurter.dev/", "Supporting services"],
  ["GitHub", "https://www.githubstatus.com/api/v2/status.json", "Official status", "https://www.githubstatus.com/", "Supporting services"],
];

export const localRuntimes = ["Browser models", "llama.cpp", "Ollama", "LM Studio"] as const;
const officialIndicators: Record<string, StatusState> = {
  none: "Online", minor: "Degraded", major: "Disruption", critical: "Outage", maintenance: "Maintenance",
  operational: "Online", degraded_performance: "Degraded", partial_outage: "Disruption", major_outage: "Outage", under_maintenance: "Maintenance",
};
const maxResponseBytes = 6 * 1024 * 1024;
async function boundedJson(res: Response) {
  if (!res.body) throw Error("No response body");
  const reader = res.body.getReader(), decoder = new TextDecoder();
  let bytes = 0, body = "";
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.byteLength;
      if (bytes > maxResponseBytes) throw Error("Status response too large");
      body += decoder.decode(part.value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } finally { await reader.cancel().catch(() => {}); }
}
export async function probe([name, url, evidence, , , component]: Endpoint, signal?: AbortSignal) {
  const start = Date.now();
  let state: StatusState = "Unknown", detail = "Public check unavailable";
  try {
    const timeout = AbortSignal.timeout(5500);
    const r = await fetch(url, {
      method: "GET", headers: { Accept: "application/json" },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      credentials: "omit", referrerPolicy: "no-referrer", redirect: "error",
    });
    // A failure of a status feed or catalog is not proof that inference is down.
    // Preserve the observed HTTP result without claiming a service incident.
    if (!r.ok) {
      await r.body?.cancel();
      detail = "Public endpoint returned HTTP " + r.status + "; inference unverified";
      if (evidence === "Public reachability" && [401, 403, 429].includes(r.status)) {
        state = "Reachable";
        detail = r.status === 401 ? "Authentication required; inference unverified"
          : r.status === 403 ? "Access refused; inference unverified" : "Public request rate limited; inference unverified";
      }
    } else {
      const d: any = await boundedJson(r);
      if (evidence === "Official status") {
        const status = component
          ? Array.isArray(d?.components) ? d.components.find((c: any) => c?.name === component)?.status : undefined
          : d?.status?.indicator;
        state = typeof status === "string" && Object.hasOwn(officialIndicators, status) ? officialIndicators[status] : "Unknown";
        detail = state === "Unknown" ? "Official status signal unavailable"
          : component ? component + ": " + state
          : serviceDetail(d?.status?.description);
      } else if (d?.code === 401 || d?.code === 403) {
        state = "Reachable";
        detail = "Public endpoint requires access; inference unverified";
      } else if (Array.isArray(d) || Array.isArray(d?.data) || Array.isArray(d?.models) ||
          (name === "Frankfurter" && typeof d?.rate === "number")) {
        state = "Reachable";
        detail = "Public endpoint responding; inference unverified";
      } else {
        detail = "Unrecognized response; inference unverified";
      }
    }
  } catch {
    signal?.throwIfAborted();
  }
  return { name, url, evidence, state, detail, ms: Date.now() - start };
}
export const statusStates = [
  "Online", "Reachable", "Limited", "Degraded", "Offline", "Outage",
  "Disruption", "Maintenance", "Unknown",
] as const;
export type StatusState = typeof statusStates[number];
export type StatusSource = "App check" | "Browser check" | "GitHub report";
export type StatusRow = {
  name: string; url: string; statusPage: string; group: Group; evidence: Evidence; state: StatusState;
  detail: string; ms: number; source: StatusSource; checked: number;
};
const incidentStates = new Set<StatusState>(["Offline", "Outage", "Disruption", "Limited", "Degraded", "Maintenance"]);
const downStates = new Set<StatusState>(["Offline", "Outage", "Disruption"]);
export const verificationNote = "Online or a reported incident comes from an official status feed. Reachable only means a public endpoint responded; it does not verify inference, model access, billing, or quotas. Unverified is not an outage. Local runtimes depend on your device and are not remotely checked.";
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
const previouslyOfficial = new Set(["OpenAI", "Claude", "Groq", "GitHub"]);
export function normalizeStatusReport(raw: unknown, source: StatusSource, maxAge: number, now = Date.now()) {
  const rows = new Map<string, StatusRow>();
  if (!raw || typeof raw !== "object") return rows;
  const { checked, services } = raw as Report;
  if (typeof checked !== "number" || !Number.isFinite(checked) || checked > now ||
      now - checked > maxAge || !Array.isArray(services)) return rows;
  for (const [name, url, evidence, statusPage, group] of endpoints) {
    const row = services.find(service => service && typeof service === "object" && service.name === name);
    if (!row || !statusStates.includes(row.state) || typeof row.ms !== "number" ||
        !Number.isFinite(row.ms) || row.ms < 0) continue;
    // An older report cannot upgrade a public catalog probe into an official
    // incident. Only old known official feeds are compatible, and their former
    // "Offline" signal was merely a failed status-feed HTTP request.
    const old = row.evidence === undefined;
    const sameEvidence = row.evidence === evidence || (old && (evidence === "Public reachability" || previouslyOfficial.has(name)));
    let state: StatusState = sameEvidence ? row.state : "Unknown";
    let detail = sameEvidence ? serviceDetail(row.detail) : "Status report predates this source";
    if (evidence === "Public reachability") {
      if (state === "Online" || state === "Limited") { state = "Reachable"; detail = "Public endpoint responded; inference unverified"; }
      else if (incidentStates.has(state)) { state = "Unknown"; detail = "Public endpoint failure; inference unverified"; }
    } else if (state === "Reachable" || state === "Offline" || state === "Limited") {
      state = "Unknown"; detail = "Official status signal unavailable";
    }
    rows.set(name, { name, url, evidence, statusPage, group, state, detail,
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
    return normalizeStatusReport(await boundedJson(res), source, maxAge);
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
        const row = await probe(endpoint, signal), [, , , statusPage, group] = endpoint;
        return { ...row, statusPage, group, detail: serviceDetail(row.detail), source: "Browser check" as const, checked: Date.now() };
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
  const rows: StatusRow[] = endpoints.map(([name, url, evidence, statusPage, group]) =>
    backup.get(name) || primary.get(name) || { name, url, evidence, statusPage, group, state: "Unknown", detail: "No verified check available",
      ms: 0, checked: 0, source: "App check" });
  return { rows, checked: Date.now(), primaryAvailable: primary.size > 0 };
}
