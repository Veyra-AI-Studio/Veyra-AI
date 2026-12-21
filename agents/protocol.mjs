export const agentMediaType = 'application/x-ndjson';
const toolNames = { wikipedia_summary: 'Wikipedia summary', calculate: 'Calculator', current_time: 'UTC clock', github_repo: 'GitHub repository', github_readme: 'GitHub README' };

export function toolLabel(name) {
  return Object.hasOwn(toolNames, name) ? toolNames[name] : 'Tool';
}

export function streamAgent(run, signal) {
  const encoder = new TextEncoder();
  const disconnect = new AbortController();
  const combined = AbortSignal.any([signal, disconnect.signal]);
  return new Response(
    new ReadableStream({
      async start(controller) {
        const send = (record) => controller.enqueue(encoder.encode(JSON.stringify(record) + '\n'));
        try {
          const result = await run((event) => {
            combined.throwIfAborted();
            send({ type: 'activity', event });
          }, combined);
          if (!disconnect.signal.aborted) {
            if (result.status === 'completed') send({ type: 'result', text: result.content });
            else send({ type: 'error', error: 'Agent stopped: ' + result.status });
          }
        } catch {
          if (!disconnect.signal.aborted)
            send({
              type: 'error',
              error: combined.aborted ? 'Agent run timed out or was stopped.' : 'Agent Mode could not finish. Try again.',
            });
        } finally {
          if (!disconnect.signal.aborted) controller.close();
        }
      },
      cancel() {
        disconnect.abort();
      },
    }),
    { headers: { 'Content-Type': agentMediaType, 'Cache-Control': 'private, no-store, no-transform' } },
  );
}

export async function readAgentStream(body, onActivity) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) throw new Error('The agent connection ended before a reply arrived.');
      buffer += value;
      let end;
      while ((end = buffer.indexOf('\n')) !== -1) {
        const record = JSON.parse(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
        if (record.type === 'result' && typeof record.text === 'string') return record.text;
        if (record.type === 'error' && typeof record.error === 'string') throw new Error(record.error);
        const event = record.event;
        if (
          record.type === 'activity' &&
          (event?.type === 'tool-start' || event?.type === 'tool-end' || event?.type === 'tool-failed') &&
          typeof event.name === 'string'
        ) onActivity(event);
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
