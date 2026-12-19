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
async function read(url: string): Promise<any> {
  const r = await fetch("https://huggingface.co/" + url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(12000),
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
          (f: any) => f.rfilename === "onnx/model_quantized.onnx",
        ),
    )
    .slice(0, 12)
    .map((m: any) => m.id) as string[];
}
export async function inspect(id: string): Promise<Model> {
  if (!validId(id))
    throw Error("Enter a public Hugging Face ID in the form owner/model.");
  const meta = await read("api/models/" + id + "?blobs=true");
  const weights = meta.siblings?.find(
    (f: any) => f.rfilename === "onnx/model_quantized.onnx",
  );
  if (
    !weights?.size ||
    weights.size > 800000000 ||
    meta.siblings.some((f: any) =>
      f.rfilename.startsWith("onnx/model_quantized.onnx_"),
    )
  )
    throw Error("Choose a single-file Q8 ONNX model under 800 MB.");
  const cfg = await read(id + "/resolve/main/config.json");
  if (
    !["qwen2", "qwen3", "llama", "phi3", "gemma", "gemma2"].includes(
      cfg.model_type,
    ) ||
    !cfg.architectures?.some((a: string) => a.endsWith("ForCausalLM"))
  )
    throw Error("This architecture is not supported in this browser engine.");
  const tokenizer = await read(id + "/resolve/main/tokenizer_config.json");
  if (!tokenizer.chat_template)
    throw Error("This model has no chat template. Try an instruct model.");
  return {
    id,
    name: id.split("/")[1],
    size: "~" + Math.ceil(weights.size / 1e6) + " MB",
    note: id.split("/")[0] + " · Custom",
  };
}
