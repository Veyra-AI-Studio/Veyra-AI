// Call after user consent. Default model downloads about 550 MB from Hugging Face.
export function chat(
  prompt,
  { id = 'onnx-community/Qwen2.5-0.5B-Instruct', onUpdate = () => {}, signal } = {},
) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    if (!/^[\w-]+\/[\w.-]+$/.test(id) || id.includes('..'))
      return reject(Error('Invalid model ID'));
    const w = new Worker(new URL('./local.js', import.meta.url), {
      type: 'module',
    });
    function end(error, text) {
      signal?.removeEventListener('abort', abort);
      w.terminate();
      error ? reject(error) : resolve(text);
    }
    function abort() {
      end(signal.reason || Error('Cancelled'));
    }
    signal?.addEventListener('abort', abort, { once: true });
    w.onerror = () => end(Error('Worker failed'));
    w.onmessage = ({ data }) => {
      if (data.error) return end(Error(data.error));
      if (data.done) return end(null, data.reply);
      onUpdate(data);
    };
    w.postMessage({
      id,
      file: encodeURIComponent(id) + '-q8-v1.onnx',
      messages: [{ role: 'user', content: String(prompt) }],
    });
  });
}
