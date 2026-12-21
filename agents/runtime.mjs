import { looksSensitive } from './sensitive.mjs';

// Only expose small verified values. Never send raw payloads, prompts or tool arguments to activity views.
function summary(name, result) {
  if (name === 'calculate' && Number.isFinite(result?.value)) return String(result.value);
  if (name === 'current_time' && typeof result?.utc === 'string' && Number.isFinite(Date.parse(result.utc)))
    return new Date(result.utc).toISOString();
  if (name === 'github_repo' && typeof result?.untrustedRepositoryData?.archived === 'boolean')
    return result.untrustedRepositoryData.archived ? 'Archived repository' : 'Repository is not archived';
  if (name === 'github_readme' && typeof result?.untrustedReadmeText === 'string')
    return result.untrustedReadmeText.length + ' README characters read';
  if (name === 'wikipedia_summary' && typeof result?.untrustedExtract === 'string')
    return result.untrustedExtract.length + ' summary characters read';
}

/**
 * @typedef {{name:string, description:string, effect:'read'|'write', schema:object,
 *   validate:(args:unknown)=>unknown, execute:(args:unknown, options:{signal?:AbortSignal})=>unknown}} AgentTool
 */
// Provider-neutral runtime. Only register trusted, scoped tools on the server.
export async function runAgent({ next, tools, input, signal, maxSteps = 8, onEvent = () => {} }) {
  if (!Number.isInteger(maxSteps) || maxSteps < 1 || maxSteps > 32) throw new Error("Invalid step limit");
  const history = [{ role: "user", content: String(input) }];
  /** @type {Map<string, AgentTool>} */
  const registry = new Map();
  for (const tool of tools) {
    if (!/^[a-z][a-z0-9_]{0,63}$/.test(tool.name) || registry.has(tool.name)) throw Error('Invalid tool registry');
    if (tool.effect !== 'read') continue;
    if (typeof tool.execute !== 'function' || typeof tool.validate !== 'function') throw Error('Missing tool contract');
    registry.set(tool.name, tool);
  }
  const sources = new Set();
  const emit = event => onEvent(structuredClone(event));
  for (let step = 0; step < maxSteps; step++) {
    signal?.throwIfAborted();
    const action = await next({ history: structuredClone(history), tools: [...registry.values()].map(({name, description, schema}) => ({name, description, schema})), signal });
    signal?.throwIfAborted();
    if (action?.type === "final" && typeof action.content === "string") {
      if (!action.content.trim() || looksSensitive(action.content)) throw Error('Invalid or sensitive agent response');
      const citations = [...sources].filter(url => !action.content.includes(url));
      const suffix = citations.length ? '\n\nSources consulted\n' + citations.map(url => '- ' + url).join('\n') : '';
      return { status: "completed", content: action.content + suffix, history };
    }
    if (action?.type !== "tool") throw new Error("Invalid agent action");
    const tool = registry.get(action.name);
    if (!tool || tool.effect !== "read") return { status: "blocked", reason: "Tool unavailable or requires approval", history };
    const args = tool.validate(action.args);
    emit({ type: "tool-start", name: tool.name, step });
    const result = await tool.execute(args, { signal });
    signal?.throwIfAborted();
    const content = JSON.stringify(result);
    if (typeof content !== "string" || content.length > 32000) throw new Error("Invalid or oversized tool result");
    if (looksSensitive(content)) throw Error('Sensitive tool output blocked');
    if (result?.error) {
      emit({ type:'tool-failed', name:tool.name, step });
      throw Error('Tool did not return a verified result');
    }
    if (typeof result?.source === 'string' &&
        ['github_repo', 'github_readme', 'wikipedia_summary'].includes(tool.name))
      sources.add(result.source);
    history.push({ role: "assistant", action: { type: "tool", name: tool.name, args }, providerOutput: action.providerOutput }, { role: "tool", name: tool.name, callId: action.callId, content });
    emit({ type: "tool-end", name: tool.name, step, summary: summary(tool.name, result) });
  }
  return { status: "step-limit", history };
}
