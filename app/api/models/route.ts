import { collection, validId } from '../../models';
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const cloud = new URL(req.url).searchParams.get('source') === 'cloud';
  const headers = { 'Cache-Control': 'public, max-age=600' };
  try {
    const r = await fetch(
      cloud
        ? 'https://openrouter.ai/api/v1/models'
        : 'https://huggingface.co/api/models?filter=transformers.js&pipeline_tag=text-generation&sort=downloads&direction=-1&limit=100&full=true',
      { signal: AbortSignal.timeout(9000) },
    );
    if (!r.ok) throw Error();
    const body: any = await r.json();
    if (cloud)
      return Response.json(
        {
          models: body.data
            .filter((m: any) => m.architecture?.output_modalities?.includes('text'))
            .map((m: any) => ({
              id: m.id,
              name: m.name,
              context: m.context_length,
              description: String(m.description || '').slice(0, 230),
            })),
        },
        { headers },
      );
    const ids = body
      .filter(
        (m: any) =>
          validId(m.id) &&
          !m.gated &&
          !m.private &&
          m.siblings?.some((f: any) => f.rfilename === 'onnx/model_quantized.onnx'),
      )
      .map((m: any) => m.id);
    return Response.json(
      { models: Array.from(new Set([...collection.map((m) => m.id), ...ids])) },
      { headers },
    );
  } catch {
    return Response.json(
      { models: cloud ? [] : collection.map((m) => m.id), offline: true },
      { status: cloud ? 503 : 200 },
    );
  }
}
