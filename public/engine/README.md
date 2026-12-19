# Veyra Local browser API

Made by LowTideCoder. Serve the engine directory from your own HTTPS site, preserving paths. Serve .wasm as application/wasm. Ask before downloading model files from Hugging Face. The default is Qwen2.5 0.5B Instruct, approximately 550 MB. Use a modern browser with WebAssembly and module workers.

```js
import {chat} from '/engine/veyra.js'
const controller = new AbortController()
const result = await chat('Describe the ocean', {
  signal: controller.signal,
  onUpdate({status, reply}) { console.log(status || reply || '') }
})
console.log(result)
```

Call controller.abort() to stop. Each request creates a worker and returns a Promise for one reply. Run one at a time. Optional id selects a compatible public Hugging Face Q8 ONNX chat repository. No hosted key or chat server is required. The first load needs network and enough memory. Review model licenses before distributing. Runtime licenses are included.
