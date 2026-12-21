import { env } from 'cloudflare:workers';
import { z } from 'zod';
import { body, identity, json, studio } from '../../service';
import { looksSensitive } from '../../../shared';
import { openApprovedReadmeDraft, publishConfig, PublishError } from '../../../../agents/github-publish.mjs';

const schema = z.strictObject({
  id: z.uuidv4(),
  approve: z.literal(true),
  repo: z.string().max(140),
  path: z.string().max(20),
  blobSha: z.string().length(40),
  draft: z.string().max(45_000),
  patch: z.string().min(1).max(130_000),
});

export async function POST(req: Request) {
  const owner = await identity();
  if (!owner || !(await studio(owner)).admin)
    return json({ error: 'Only the Veyra owner can approve a GitHub draft.' }, 403);
  if (req.headers.get('origin') !== new URL(req.url).origin)
    return json({ error: 'Approve the change directly in Veyra.' }, 403);
  const config = publishConfig(env);
  if (!config) return json({ error: 'GitHub draft publishing is turned off.' }, 403);
  const parsed = schema.safeParse(await body(req, 400_000));
  if (!parsed.success) return json({ error: 'Review the exact README patch before approving it.' }, 400);
  const approval = parsed.data;
  if (looksSensitive(approval.draft)) return json({ error: 'Remove possible credentials from the public draft.' }, 400);
  if (approval.repo !== config.repo) return json({ error: 'This repository is not approved for publishing.' }, 403);
  const db = env.DB!;
  try {
    const result = await openApprovedReadmeDraft({
      config, approval, signal: req.signal,
      async rememberCommit(sha: string, ref: string) {
        await db.prepare('UPDATE readme_publications SET head_sha=?,base_ref=? WHERE owner=? AND id=?')
          .bind(sha, ref, owner, approval.id).run();
      },
      async reserve(branch: string) {
        // A globally fixed quota for the one configured maintainer; a single use ID
        // prevents request retries from opening another draft using the same approval.
        const quota = await db.prepare(
          'INSERT INTO quota (key,window,used) VALUES (?,?,1) ON CONFLICT(key) DO UPDATE SET used=CASE WHEN quota.window=excluded.window THEN quota.used+1 ELSE 1 END, window=excluded.window RETURNING used',
        ).bind('readme-publish/' + owner, Math.floor(Date.now() / 86_400_000)).first<{ used: number }>();
        if (!quota || quota.used > 5) throw new PublishError('The daily draft PR limit has been reached.', 429);
        const reserved = await db.prepare(
          'INSERT INTO readme_publications (owner,id,repo,branch,created) VALUES (?,?,?,?,?) ON CONFLICT(owner,id) DO NOTHING RETURNING id',
        ).bind(owner, approval.id, config.repo, branch, Date.now()).first<{ id: string }>();
        if (!reserved) throw new PublishError('This approval was already submitted. Check its branch before retrying.', 409, branch);
      },
    });
    try {
      await db.prepare('UPDATE readme_publications SET pr_number=? WHERE owner=? AND id=?')
        .bind(result.number, owner, approval.id).run();
    } catch {
      // The approval remains consumed even if saving the result number fails.
    }
    return json(result, 201);
  } catch (error) {
    if (error instanceof PublishError) {
      const branchUrl = error.branch
        ? 'https://github.com/' + config.repo + '/tree/' + error.branch
        : undefined;
      return json({ error: error.message, branchUrl }, error.status);
    }
    return json({ error: 'Draft publishing could not be verified.' }, 502);
  }
}
