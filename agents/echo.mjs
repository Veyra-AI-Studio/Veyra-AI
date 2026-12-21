import { timingSafeEqual } from 'node:crypto';
import { listWatches } from './watches.mjs';

// Echo authenticates the Discord interaction. Map only configured IDs to existing accounts.
export function echoStatus(env, accounts, headers) {
  const key = env.VEYRA_ECHO_SECRET;
  const sender = headers['x-echo-sender'];
  if (!/^[A-Za-z0-9_-]{43,128}$/.test(key || '') || !/^\d{17,20}$/.test(sender || '') ||
      !/^\d{17,20}$/.test(env.VEYRA_ECHO_GUILD || '') || headers['x-echo-guild'] !== env.VEYRA_ECHO_GUILD) return null;
  const expected = Buffer.from('Bearer ' + key);
  const supplied = Buffer.from(headers.authorization || '');
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
  let mapping;
  try { mapping = JSON.parse(env.VEYRA_ECHO_USERS || '{}'); } catch { return null; }
  const owner = mapping?.[sender];
  if (typeof owner !== 'string' || !accounts.has(owner)) return null;
  const allowed = env.DB.prepare(`INSERT INTO quota(key,window,used) VALUES(?,?,1)
    ON CONFLICT(key) DO UPDATE SET used=CASE WHEN quota.window=excluded.window THEN quota.used+1 ELSE 1 END,
    window=excluded.window WHERE quota.window<>excluded.window OR quota.used<6 RETURNING used`)
    .bind('echo/' + sender, Math.floor(Date.now()/60000)).first();
  if (!allowed) return null;
  return { checks:listWatches(env.DB,owner).map(({repo,paused,log}) => ({
    repo, paused, latest:log[0]?.status || 'Queued', at:log[0]?.at || null,
  })) };
}
