import { publicReadmeSnapshot, scopedRepo } from './github.mjs';

const hour = 3600000;

export function listWatches(db, owner) {
  return db.prepare('SELECT id,repo,hours,due,paused,revision,log FROM readme_watches WHERE owner=? ORDER BY repo')
    .bind(owner).all().results.map(row => ({ ...row, paused: !!row.paused, log: JSON.parse(row.log) }));
}

export function changeWatch(db, owner, input, repos, now = Date.now()) {
  if (input.action === 'create') {
    const repo = scopedRepo(input.repo, repos);
    if (!repo || ![1,24].includes(input.hours)) return false;
    return !!db.prepare(`INSERT INTO readme_watches(id,owner,repo,hours,due)
      SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM readme_watches WHERE owner=?) < 3
      ON CONFLICT(owner,repo) DO NOTHING RETURNING id`)
      .bind(crypto.randomUUID(), owner, repo, input.hours, now, owner).first();
  }
  if (input.action === 'delete')
    return !!db.prepare('DELETE FROM readme_watches WHERE owner=? AND id=? RETURNING id')
      .bind(owner, input.id).first();
  if (input.action === 'pause')
    return !!db.prepare('UPDATE readme_watches SET paused=1,lease=NULL WHERE owner=? AND id=? RETURNING id')
      .bind(owner, input.id).first();
  if (input.action !== 'resume') return false;
  const row = db.prepare('SELECT repo FROM readme_watches WHERE owner=? AND id=?').bind(owner, input.id).first();
  if (!scopedRepo(row?.repo, repos)) return false;
  return !!db.prepare('UPDATE readme_watches SET paused=0,due=?,failures=0 WHERE owner=? AND id=? AND paused=1 RETURNING id')
    .bind(now, owner, input.id).first();
}

function budget(db, key, now, limit) {
  return !!db.prepare(`INSERT INTO quota(key,window,used) VALUES(?,?,1)
    ON CONFLICT(key) DO UPDATE SET used=CASE WHEN quota.window=excluded.window THEN quota.used+1 ELSE 1 END,
    window=excluded.window WHERE quota.window<>excluded.window OR quota.used<? RETURNING used`)
    .bind(key, Math.floor(now / hour), limit).first();
}

// One atomic claim per tick. A crashed worker's lease expires after a minute.
// A pause, deletion or newer claim invalidates an in-flight result.
export async function checkNextWatch(db, accounts, repos, now = Date.now(), fetcher = fetch) {
  const lease = crypto.randomUUID();
  const row = db.prepare(`UPDATE readme_watches SET lease=?,due=? WHERE id=(
    SELECT id FROM readme_watches WHERE paused=0 AND due<=? ORDER BY due,id LIMIT 1
  ) RETURNING *`).bind(lease, now + 60000, now).first();
  if (!row) return;
  let status, revision = row.revision, failures = 0, due = now + row.hours * hour;
  if (!accounts.has(row.owner) || !scopedRepo(row.repo, repos)) {
    status = 'Access removed';
  } else if (!budget(db, 'watch/user/' + row.owner, now, 6) || !budget(db, 'watch/global', now, 40)) {
    status = 'Quota reached';
    due = (Math.floor(now / hour) + 1) * hour;
    failures = row.failures;
  } else {
    try {
      const snapshot = await publicReadmeSnapshot(row.repo, repos, AbortSignal.timeout(8000), fetcher);
      status = !revision ? 'Baseline saved' : revision === snapshot.blobSha ? 'Unchanged' : 'Changed';
      revision = snapshot.blobSha;
    } catch {
      failures = row.failures + 1;
      if (failures <= 2) {
        status = 'Retry scheduled';
        due = now + (failures === 1 ? 5 : 15) * 60000;
      } else {
        status = 'Check failed';
        failures = 0;
      }
    }
  }
  const log = [{ at: now, status, revision: status === 'Changed' || status === 'Baseline saved' ? revision : null },
    ...JSON.parse(row.log)].slice(0, 20);
  db.prepare(`UPDATE readme_watches SET lease=NULL,due=?,paused=?,failures=?,revision=?,log=?
    WHERE owner=? AND id=? AND lease=?`).bind(due, Number(status === 'Access removed'), failures,
      revision, JSON.stringify(log), row.owner, row.id, lease).run();
}
