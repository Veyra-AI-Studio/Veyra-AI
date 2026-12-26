import { env } from 'cloudflare:workers';
import { getUser } from '../auth';
import { defaults, type Brand } from '../shared';
import { z } from 'zod';

export const brandSchema = z.object({
  name: z.string().trim().min(1).max(26),
  greeting: z.string().trim().min(1).max(70),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  logo: z
    .string()
    .max(210000)
    .regex(/^(?:data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*)?$/),
  discord: z
    .string()
    .trim()
    .max(160)
    .regex(/^(?:https:\/\/(?:discord\.gg\/|discord\.com\/invite\/)[a-zA-Z0-9_-]+)?$/)
    .default(defaults.discord),
  support: z.union([z.literal(''), z.string().email().max(254)]).default(defaults.support),
  landscape: z.boolean(),
  instructions: z.string().trim().max(800),
});
export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}
export async function identity() {
  const user = await getUser();
  if (user) return user.userId;
  if (import.meta.env.DEV) return 'local-preview';
  return null;
}
export function credentials() {
  const runtime = env as typeof env & { OPENAI_API_KEY?: string; OPENAI_MODEL?: string };
  return { key: runtime.OPENAI_API_KEY, model: runtime.OPENAI_MODEL || 'gpt-5.4-mini' };
}
export async function studio(userId: string | null, initialize = false) {
  const db = env.DB!;
  if (initialize && userId) {
    // Only the development preview initializes its own brand administrator.
    await db
      .prepare('INSERT OR IGNORE INTO studio (id,owner,brand) VALUES (1,?,?)')
      .bind(userId, JSON.stringify(defaults))
      .run();
  }
  const row = await db
    .prepare('SELECT owner,brand FROM studio WHERE id=1')
    .first<{ owner: string; brand: string }>();
  const brand: Brand = row ? brandSchema.parse(JSON.parse(row.brand)) : defaults;
  if (brand.discord === 'https://discord.gg/d9pKS3YaQ') brand.discord = defaults.discord;
  return { admin: !!userId && row?.owner === userId, brand };
}
export async function body(req: Request, limit: number) {
  if (
    !req.headers.get('content-type')?.startsWith('application/json') ||
    req.headers.get('sec-fetch-site') === 'cross-site'
  )
    return null;
  if (Number(req.headers.get('content-length')) > limit) return null;
  const s = await req.text();
  if (s.length > limit) return null;
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

async function allow(key: string, time: number, limit: number) {
  const count = await env
    .DB!.prepare(
      'INSERT INTO quota (key,window,used) VALUES (?,?,1) ON CONFLICT(key) DO UPDATE SET used=CASE WHEN quota.window=excluded.window THEN quota.used+1 ELSE 1 END, window=excluded.window RETURNING used',
    )
    .bind(key, Math.floor(Date.now() / time))
    .first<{ used: number }>();
  return count && count.used <= limit;
}
export async function allowProposalRead(uid: string) {
  return await allow('proposal/minute/' + uid, 60000, 8) &&
    await allow('proposal/minute/all', 60000, 24);
}
const cloudLimits = Object.freeze({ minute: 6, day: 30, sharedDay: 150 });
export async function allowCloud(uid: string) {
  return await allow('minute/' + uid, 60000, cloudLimits.minute) &&
    await allow('day/' + uid, 86400000, cloudLimits.day) &&
    await allow('day/all', 86400000, cloudLimits.sharedDay);
}
export async function cloudRequestUsage(uid: string, now = Date.now()) {
  const read = async (key: string, span: number, max: number) => {
    const window = Math.floor(now / span);
    const row = await env.DB!.prepare('SELECT used FROM quota WHERE key=? AND window=?').bind(key, window).first<{used:number}>();
    const used = row?.used ?? 0;
    if (!Number.isSafeInteger(used) || used < 0) throw Error('Invalid quota counter.');
    return {used,max,remaining:Math.max(0,max-used),resetAt:(window+1)*span};
  };
  return {
    minute:await read('minute/'+uid,60000,cloudLimits.minute),
    day:await read('day/'+uid,86400000,cloudLimits.day),
  };
}
export const maxCloudReplyTokens = 1400;
