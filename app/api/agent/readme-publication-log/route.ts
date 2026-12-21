import { env } from 'cloudflare:workers';
import { z } from 'zod';
import { body, identity, json, studio } from '../../service';
import { publishConfig } from '../../../../agents/github-publish.mjs';
import { findRecordedPull, publicationView } from '../../../../agents/github-publication-status.mjs';

type Row = {
  id: string; repo: string; branch: string; created: number; pr_number: number | null;
  head_sha: string | null; base_ref: string | null; recovered: number;
};
const select = 'SELECT id,repo,branch,created,pr_number,head_sha,base_ref,recovered FROM readme_publications';
const schema = z.strictObject({ id: z.uuidv4() });

async function admin() {
  const uid = await identity();
  return uid && (await studio(uid)).admin ? uid : null;
}

export async function GET(req: Request) {
  const user = await admin();
  if (!user || req.headers.get('sec-fetch-site') === 'cross-site')
    return json({ error: 'Only the Veyra owner can open publishing activity.' }, 403);
  const config = publishConfig(env);
  const { results } = await env.DB!.prepare(select + ' WHERE owner=? ORDER BY created DESC,id DESC LIMIT 20')
    .bind(user).all<Row>();
  return json({ entries: results.map((row) => publicationView(row, config?.repo)).filter(Boolean) });
}

export async function PUT(req: Request) {
  const user = await admin();
  if (!user || req.headers.get('origin') !== new URL(req.url).origin)
    return json({ error: 'Only the Veyra owner can check a publishing attempt.' }, 403);
  const parsed = schema.safeParse(await body(req, 512));
  if (!parsed.success) return json({ error: 'Choose a recorded attempt.' }, 400);
  const db = env.DB!;
  const row = await db.prepare(select + ' WHERE owner=? AND id=?').bind(user, parsed.data.id).first<Row>();
  if (!row) return json({ error: 'No such attempt in your activity.' }, 404);
  const config = publishConfig(env);
  const entry = publicationView(row, config?.repo);
  if (entry?.number) return json({ found: true, entry });
  if (!entry?.canCheck || !config)
    return json({ error: 'There is no recorded commit to verify, or GitHub is not configured for this repository.' }, 409);
  const quota = await db.prepare(
    'INSERT INTO quota (key,window,used) VALUES (?,?,1) ON CONFLICT(key) DO UPDATE SET used=CASE WHEN quota.window=excluded.window THEN quota.used+1 ELSE 1 END, window=excluded.window RETURNING used',
  ).bind('readme-publish-check/' + user, Math.floor(Date.now() / 60_000)).first<{ used: number }>();
  if (!quota || quota.used > 6) return json({ error: 'Too many checks. Try again in a minute.' }, 429);
  try {
    const number = await findRecordedPull({ config, row, signal: req.signal });
    if (!number) return json({ found: false, entry });
    const updated = await db.prepare(
      'UPDATE readme_publications SET pr_number=?,recovered=1 WHERE owner=? AND id=? AND pr_number IS NULL AND head_sha=? RETURNING pr_number',
    ).bind(number, user, row.id, row.head_sha).first<{ pr_number: number }>();
    if (updated) return json({ found: true, entry: publicationView({ ...row, pr_number: number, recovered: 1 }, config.repo) });
    const latest = await db.prepare(select + ' WHERE owner=? AND id=?').bind(user, row.id).first<Row>();
    return json({ found: !!latest?.pr_number, entry: latest ? publicationView(latest, config.repo) : entry });
  } catch {
    return json({ error: 'Could not confirm GitHub status. No write was retried; you can inspect the branch directly.' }, 502);
  }
}
