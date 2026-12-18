import { env } from 'cloudflare:workers';
import { brandSchema, credentials, identity, json, studio, body } from '../service';
export const dynamic = 'force-dynamic';

export async function GET() {
  const uid = await identity();
  const config = await studio(uid, import.meta.env.DEV);
  const scope = uid
    ? Array.from(
        new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(uid))),
      )
        .slice(0, 12)
        .join('-')
    : 'guest';
  return json({ ...config, scope, cloud: !!credentials().key && !!uid });
}

export async function PUT(req: Request) {
  const uid = await identity();
  if (!uid || !(await studio(uid)).admin)
    return json({ error: 'Only the owner can change the branding.' }, 403);
  const next = brandSchema.safeParse(await body(req, 225000));
  if (!next.success) return json({ error: 'Check the name, greeting and logo size.' }, 400);
  await env
    .DB!.prepare('UPDATE studio SET brand=? WHERE id=1 AND owner=?')
    .bind(JSON.stringify(next.data), uid)
    .run();
  return json({ brand: next.data });
}
