import { env } from 'cloudflare:workers';
import { currentUsername } from '../../auth';
import { fallbackModel } from '../../../agents/routing.mjs';
import { githubAllowlist } from '../../../agents/github.mjs';
import { publishConfig } from '../../../agents/github-publish.mjs';
import { brandSchema, credentials, identity, json, studio, body, cloudRequestUsage, maxCloudReplyTokens } from '../service';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const uid = await identity();
  const config = await studio(uid, import.meta.env.DEV);
  const scope = uid
    ? Array.from(
        new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(uid))),
      )
        .slice(0, 12)
        .join('-')
    : 'guest';
  const cloud = !!credentials().key && !!uid && !/^member_[a-f0-9]{32}$/.test(uid);
  const githubRepos = cloud
    ? githubAllowlist((env as typeof env & { VEYRA_GITHUB_READ_REPOS?: string }).VEYRA_GITHUB_READ_REPOS)
    : [];
  const githubPublishRepo = cloud && config.admin ? publishConfig(env)?.repo : undefined;
  const usage = uid && cloud && new URL(req.url).searchParams.get('usage') === '1'
    ? await cloudRequestUsage(uid).then(v => ({...v, outputTokensPerReply: maxCloudReplyTokens})).catch(() => null)
    : undefined;
  return json({ ...config, scope, ...(usage !== undefined ? {usage} : {}), username: uid ? currentUsername.getStore() : undefined, cloud, registration: env.VEYRA_REGISTRATION_ENABLED === 'true' && (env.VEYRA_REGISTRATION_PREVIEW !== 'true' || (env.VEYRA_REGISTRATION_INVITE || '').length >= 16), fallbackModel: cloud ? fallbackModel(env) : undefined, githubRepos, githubPublishRepo, githubPublishHistory: !!uid && config.admin });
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
