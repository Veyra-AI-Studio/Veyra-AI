// Transformers.js 3.8.1 runs in a separate worker. Only model files are fetched.
// All model inputs and generated tokens stay in this browser.
import { env, pipeline, TextStreamer } from './transformers.min.js';
import { configureCache } from './cache.js';
env.allowLocalModels = false;
env.backends.onnx.wasm.wasmPaths = new URL('./', self.location.href).href;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;
let model;
let last = -1;
let fromCache = false;
function progress_callback(p) {
  if (!fromCache && p.status === 'progress' && p.file?.endsWith('.onnx')) {
    const part = Math.min(100, Math.floor((p.loaded / (p.total || 512000000)) * 100));
    if (last !== part) {
      last = part;
      postMessage({
        status: part < 100 ? 'Downloading model · ' + part + '%' : 'Starting local AI…',
      });
    }
  }
}
self.onmessage = async ({ data }) => {
  try {
    if (!model) {
      postMessage({ status: 'Loading local AI…' });
      await configureCache(env);
      fromCache = data.cached;
      model = await pipeline('text-generation', 'onnx-community/Qwen2.5-0.5B-Instruct', {
        device: 'wasm',
        dtype: 'q8',
        progress_callback,
      });
    }
    postMessage({ ready: true });
    if (!data.messages) {
      postMessage({ done: true });
      return;
    }
    let reply = '';
    const streamer = new TextStreamer(model.tokenizer, {
      skip_prompt: true,
      skip_special_tokens: true,
      callback_function(chunk) {
        if (!chunk) return;
        reply += chunk;
        postMessage({ reply });
      },
    });
    const r = await model(data.messages, {
      streamer,
      do_sample: data.creative,
      temperature: data.creative ? 0.72 : 1,
      top_p: data.creative ? 0.9 : 1,
      repetition_penalty: 1.055,
      max_new_tokens: 384,
    });
    if (!reply.trim()) reply = r[0]?.generated_text?.at(-1)?.content || '';
    postMessage({ done: true, reply });
  } catch {
    postMessage({
      error: model
        ? 'The local model could not finish. Try a shorter question or restart your browser.'
        : 'Could not load the local model. Check that you can reach Hugging Face and have enough free memory, then retry.',
    });
  }
};
