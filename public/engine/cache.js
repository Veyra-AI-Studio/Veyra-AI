// Keep large weights in the origin-private file system when available.
// A writable stream commits only after a successful close. Other browsers
// can use the regular Transformers.js HTTP cache.
const files = 'qwen-2.5-0.5b-instruct-q8-v1.onnx';
export async function configureCache(env, filename = files) {
  let cache, dir;
  try {
    cache = await caches.open('transformers-cache');
  } catch {}
  try {
    dir = await navigator.storage.getDirectory();
  } catch {}
  if (!cache && !dir) {
    postMessage({ uncached: true });
    return;
  }
  env.useCustomCache = true;
  env.customCache = {
    async match(url) {
      if (!url.endsWith('model_quantized.onnx')) return cache?.match(url);
      if (dir)
        try {
          const handle = await dir.getFileHandle(filename);
          const file = await handle.getFile();
          if (file.size > 0) {
            postMessage({ status: 'Opening saved model…' });
            return new Response(file.stream(), {
              headers: { 'Content-Length': String(file.size) },
            });
          }
        } catch {}
      return cache?.match(url);
    },
    async put(url, response) {
      if (!url.endsWith('model_quantized.onnx')) return cache?.put(url, response);
      postMessage({ status: 'Saving model on this device…' });
      if (dir)
        try {
          const handle = await dir.getFileHandle(filename, { create: true });
          const stream = await handle.createWritable();
          await response.body.pipeTo(stream);
          postMessage({ status: 'Starting local AI…' });
          return;
        } catch {}
      if (!response.bodyUsed && cache)
        try {
          await cache.put(url, response);
          postMessage({ status: 'Starting local AI…' });
          return;
        } catch {}
      postMessage({ uncached: true, status: 'Starting local AI…' });
    },
  };
}
