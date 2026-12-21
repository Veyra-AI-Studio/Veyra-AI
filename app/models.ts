export type Model = { id: string; name: string; size: string; note: string };
export const collection: Model[] = [
  {
    id: "onnx-community/Qwen3-0.6B-ONNX",
    name: "Qwen 3",
    size: "~620 MB",
    note: "0.6B · Writing & problem solving",
  },
  {
    id: "onnx-community/Qwen2.5-0.5B-Instruct",
    name: "Qwen 2.5",
    size: "~550 MB",
    note: "0.5B · Everyday chat",
  },
  {
    id: "HuggingFaceTB/SmolLM2-360M-Instruct",
    name: "SmolLM2",
    size: "~390 MB",
    note: "360M · Quick drafts",
  },
  {
    id: "HuggingFaceTB/SmolLM2-135M-Instruct",
    name: "SmolLM2 Mini",
    size: "~150 MB",
    note: "135M · Low memory",
  },
  {
    id: "onnx-community/SmolLM-135M-Instruct-ONNX",
    name: "SmolLM Lite",
    size: "~150 MB",
    note: "135M · Short replies",
  },
];
export const standard = collection[0];
export const validId = (s: string) =>
  /^[a-zA-Z0-9][\w-]{0,60}\/[a-zA-Z0-9][\w.-]{0,95}$/.test(s) &&
  !s.includes("..");
export function cacheFile(id: string) {
  return id === collection[1].id
    ? "qwen-2.5-0.5b-instruct-q8-v1.onnx"
    : encodeURIComponent(id) + "-q8-v1.onnx";
}
async function read(url: string, signal?: AbortSignal): Promise<any> {
  const deadline = AbortSignal.timeout(12000);
  const r = await fetch("https://huggingface.co/" + url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
  });
  if (!r.ok)
    throw Error(
      "Could not reach this public model. Check the ID and connection.",
    );
  return r.json();
}
export async function newest() {
  const list = await read(
    "api/models?author=onnx-community&filter=text-generation&sort=createdAt&direction=-1&limit=80&full=true",
  );
  return list
    .filter(
      (m: any) =>
        validId(m.id) &&
        !m.gated &&
        m.siblings?.some(
          (f: any) => f?.rfilename === "onnx/model_quantized.onnx",
        ),
    )
    .slice(0, 12)
    .map((m: any) => m.id) as string[];
}
export async function inspect(id: string, signal?: AbortSignal): Promise<Model> {
  if (!validId(id))
    throw Error("Enter a public Hugging Face ID in the form owner/model.");
  const meta = await read("api/models/" + id + "?blobs=true", signal);
  if (!meta || meta.gated || meta.private || !Array.isArray(meta.siblings))
    throw Error("Choose a public model that does not require a Hugging Face sign-in.");
  const weights = meta.siblings.find(
    (f: any) => f?.rfilename === "onnx/model_quantized.onnx",
  );
  if (
    !weights?.size ||
    weights.size > 800000000 ||
    meta.siblings.some((f: any) =>
      typeof f?.rfilename === "string" && f.rfilename.startsWith("onnx/model_quantized.onnx_"),
    )
  )
    throw Error("Choose a single-file Q8 ONNX model under 800 MB.");
  const cfg = await read(id + "/resolve/main/config.json", signal);
  if (
    !["qwen2", "qwen3", "llama", "phi3", "gemma", "gemma2"].includes(
      cfg.model_type,
    ) ||
    !cfg.architectures?.some((a: string) => a.endsWith("ForCausalLM"))
  )
    throw Error("This architecture is not supported in this browser engine.");
  const tokenizer = await read(id + "/resolve/main/tokenizer_config.json", signal);
  if (!tokenizer.chat_template)
    throw Error("This model has no chat template. Try an instruct model.");
  return {
    id,
    name: id.split("/")[1],
    size: "~" + Math.ceil(weights.size / 1e6) + " MB",
    note: id.split("/")[0] + " · Custom",
  };
}

export function modelRepoFromInput(input: string): string | undefined {
  const value = input.trim();
  if (validId(value)) return value;
  // Only canonical Hugging Face model pages, never arbitrary URLs or query params.
  const match = /^https:\/\/huggingface\.co\/([^?#]+?)\/?$/i.exec(value);
  return match && validId(match[1]) ? match[1] : undefined;
}

export function validModelSearch(term: string) {
  return term.length >= 2 && term.length <= 80 &&
    /^[a-z0-9][a-z0-9_. -]*$/i.test(term) &&
    !/^(?:hf_|sk-|ghp_|github_pat_|bearer\b)/i.test(term);
}

const catalogLimit = 2 * 1024 * 1024;
export async function searchBrowserModels(term: string, signal?: AbortSignal, request = fetch) {
  term = term.trim();
  if (!validModelSearch(term)) throw Error('Enter a model or publisher name (2–80 characters).');
  const url = new URL('https://huggingface.co/api/models');
  url.search = new URLSearchParams({
    search: term, filter: 'transformers.js', pipeline_tag: 'text-generation',
    sort: 'downloads', direction: '-1', limit: '35', full: 'true',
  }).toString();
  const deadline = AbortSignal.timeout(9000);
  const response = await request(url.href, {
    credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
    signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
  });
  if (!response.ok || !response.body) throw Error('Hugging Face search is unavailable. Try again.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0, json = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > catalogLimit) throw Error('Too many results. Try a more specific model name.');
      json += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  const rows: any = JSON.parse(json + decoder.decode());
  if (!Array.isArray(rows)) throw Error('Hugging Face returned an unexpected catalog response.');
  const ids = new Set<string>();
  for (const row of rows) {
    if (typeof row?.id !== 'string' || !validId(row.id) || row.private || row.gated ||
      !Array.isArray(row.siblings)) continue;
    const files = row.siblings.map((file: any) => file?.rfilename);
    if (files.includes('onnx/model_quantized.onnx') &&
        !files.some((file: unknown) => typeof file === 'string' && file.startsWith('onnx/model_quantized.onnx_'))) {
      ids.add(row.id);
    }
  }
  return [...ids].slice(0, 35);
}
