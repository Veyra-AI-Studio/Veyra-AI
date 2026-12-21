import { env } from 'cloudflare:workers';
import { githubAllowlist, publicReadmeSnapshot, scopedRepo } from '../../../../agents/github.mjs';
import { identity, json } from '../../service';

export async function GET(req: Request) {
  const user = await identity();
  if (!user) return json({ error: 'Sign in to preview a README patch.' }, 401);
  if (req.headers.get('sec-fetch-site') === 'cross-site')
    return json({ error: 'Open the preview from Veyra.' }, 403);
  const repos = githubAllowlist(
    (env as typeof env & { VEYRA_GITHUB_READ_REPOS?: string }).VEYRA_GITHUB_READ_REPOS,
  );
  const repo = scopedRepo(new URL(req.url).searchParams.get('repo'), repos);
  if (!repo) return json({ error: 'Choose an approved public repository.' }, 403);

  // This is separate from model request quotas: no model call is involved.
  const counter = await env.DB!.prepare(
    'INSERT INTO quota (key,window,used) VALUES (?,?,1) ON CONFLICT(key) DO UPDATE SET used=CASE WHEN quota.window=excluded.window THEN quota.used+1 ELSE 1 END, window=excluded.window RETURNING used',
  ).bind('readme-preview/' + user, Math.floor(Date.now() / 60_000)).first<{ used: number }>();
  if (!counter || counter.used > 6) return json({ error: 'Too many previews. Try again in a minute.' }, 429);

  try {
    return json(await publicReadmeSnapshot(repo, repos, req.signal));
  } catch {
    return json({ error: 'Could not read a supported root README. It may be too large, missing, or rate limited.' }, 502);
  }
}
