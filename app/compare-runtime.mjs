/**
 * Run the same prompt against each selected model, in order.
 * On-device inference shares a worker, so concurrent jobs would overwrite
 * its message handlers. Never automatically retry or fall back to a provider.
 */
export function compareLabel(choice) {
  return String(choice.label || choice.model || 'Model').slice(0, 320);
}
export async function compareSequential({ choices, run, signal, update = () => {}, now = () => performance.now() }) {
  for (let index = 0; index < choices.length; index++) {
    if (signal.aborted) {
      for (; index < choices.length; index++) {
        update(index, { state: 'cancelled', text: '', elapsedMs: 0 });
      }
      break;
    }
    const started = now();
    const elapsedMs = () => Math.max(0, Math.round(now() - started));
    update(index, { state: 'running', text: '', elapsedMs: 0 });
    try {
      const result = await run(choices[index], signal, (status, text) => {
        if (!signal.aborted) update(index, { state: 'running', status, text, elapsedMs: elapsedMs() });
      });
      if (signal.aborted) {
        update(index, { state: 'cancelled', text: '', elapsedMs: elapsedMs() });
      } else if (typeof result === 'string' && result.trim()) {
        update(index, { state: 'complete', text: result, elapsedMs: elapsedMs() });
      } else {
        update(index, { state: 'failed', text: '', elapsedMs: elapsedMs(), error: 'The model returned no text.' });
      }
    } catch (error) {
      update(index, signal.aborted
        ? { state: 'cancelled', text: '', elapsedMs: elapsedMs() }
        : { state: 'failed', text: '', elapsedMs: elapsedMs(), error:
            error instanceof TypeError ? 'Could not connect. Check network, browser access, and local server permissions.'
            : error instanceof Error ? error.message.slice(0, 250) : 'The model could not respond.' });
    }
  }
}
export function compareMarkdown(prompt, results) {
  return '# Veyra model comparison\n\n## Prompt\n\n' + prompt + '\n\n' +
    results.map((result, index) => '## Model ' + (index + 1) + ' · ' + compareLabel(result) +
      '\n\nStatus: ' + result.state + ' · ' + ((result.elapsedMs || 0) / 1000).toFixed(2) + 's\n\n' +
      (result.text || result.error || 'No response.') + '\n').join('\n---\n\n');
}
