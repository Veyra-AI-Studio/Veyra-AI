// Provider-neutral runtime. Only register trusted, scoped tools on the server.
export async function runAgent({ next, tools, input, signal, maxSteps = 8, onEvent = () => {} }) {
  if (!Number.isInteger(maxSteps) || maxSteps < 1 || maxSteps > 32) throw new Error("Invalid step limit");
  const history = [{ role: "user", content: String(input) }];
  const registry = new Map(tools.map(tool => [tool.name, tool]));
  const sources = new Set();
  const emit = event => onEvent(structuredClone(event));
  for (let step = 0; step < maxSteps; step++) {
    signal?.throwIfAborted();
    const action = await next({ history: structuredClone(history), tools: [...registry.values()].map(({name, description, schema}) => ({name, description, schema})), signal });
    signal?.throwIfAborted();
    if (action?.type === "final" && typeof action.content === "string") {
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
    if (!result?.error && typeof result?.source === 'string' &&
        ['github_repo', 'github_readme', 'wikipedia_summary'].includes(tool.name))
      sources.add(result.source);
    history.push({ role: "assistant", action: { type: "tool", name: tool.name, args }, providerOutput: action.providerOutput }, { role: "tool", name: tool.name, callId: action.callId, content });
    emit({ type: "tool-end", name: tool.name, step });
  }
  return { status: "step-limit", history };
}
