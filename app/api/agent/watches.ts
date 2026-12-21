import { z } from 'zod';
import { env } from 'cloudflare:workers';
import { identity, body, json } from '../service';
import { githubAllowlist } from '../../../agents/github.mjs';
import { changeWatch, listWatches } from '../../../agents/watches.mjs';

const schema = z.union([
  z.strictObject({ action: z.literal('create'), repo: z.string(), hours: z.union([z.literal(1), z.literal(24)]) }),
  z.strictObject({ action: z.enum(['pause','resume','delete']), id: z.string().uuid() }),
]);

export async function GET() {
  const owner = await identity();
  if (!owner) return json({ error: 'Sign in to view checks.' }, 401);
  return json({ watches: listWatches(env.DB!, owner) });
}

export async function POST(req: Request) {
  const owner = await identity();
  if (!owner) return json({ error: 'Sign in to manage checks.' }, 401);
  if (req.headers.get('origin') !== new URL(req.url).origin) return json({ error: 'Invalid origin.' }, 403);
  const parsed = schema.safeParse(await body(req, 1024));
  if (!parsed.success) return json({ error: 'Invalid schedule.' }, 400);
  const repos = githubAllowlist((env as typeof env & { VEYRA_GITHUB_READ_REPOS?: string }).VEYRA_GITHUB_READ_REPOS);
  if (!changeWatch(env.DB!, owner, parsed.data, repos))
    return json({ error: 'Check the allowed repositories and existing schedules. Limit 3 per account.' }, 409);
  return json({ watches: listWatches(env.DB!, owner) });
}
