import { env } from 'cloudflare:workers';

export const toolKeys = ['wikipedia_summary', 'calculate', 'current_time', 'github_repo', 'github_readme'] as const;
type ToolKey = (typeof toolKeys)[number];
const isTool = (value: unknown): value is ToolKey => toolKeys.some((key) => key === value);
export type AgentProfile = { name: string; calculator: boolean; clock: boolean; saveHistory: boolean };
type Run = {
  id: string;
  started: number;
  finished: number | null;
  status: string;
  tools: string;
};
const defaultProfile: AgentProfile = {
  name: 'Veyra agent',
  calculator: true,
  clock: true,
  saveHistory: false,
};
const limit = 50;

export async function profile(owner: string): Promise<AgentProfile> {
  const row = await env.DB!.prepare(
    'SELECT name, calculator, clock, save_history FROM agent_profiles WHERE owner=?',
  ).bind(owner).first<{ name: string; calculator: number; clock: number; save_history: number }>();
  return row ? {
    name: row.name,
    calculator: row.calculator === 1,
    clock: row.clock === 1,
    saveHistory: row.save_history === 1,
  } : { ...defaultProfile };
}

export async function saveProfile(owner: string, next: AgentProfile) {
  await env.DB!.prepare(
    'INSERT INTO agent_profiles (owner,name,calculator,clock,save_history) VALUES (?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET name=excluded.name,calculator=excluded.calculator,clock=excluded.clock,save_history=excluded.save_history',
  ).bind(owner, next.name, Number(next.calculator), Number(next.clock), Number(next.saveHistory)).run();
}

export async function recentRuns(owner: string) {
  const { results } = await env.DB!.prepare(
    'SELECT id,started,finished,status,tools FROM agent_runs WHERE owner=? ORDER BY started DESC,id DESC LIMIT ?',
  ).bind(owner, limit).all<Run>();
  const now = Date.now();
  return results.map(({ tools, ...row }) => ({
    ...row,
    status: row.status === 'running' && now - row.started > 90_000 ? 'interrupted' : row.status,
    tools: (JSON.parse(tools) as unknown[]).filter(isTool),
  }));
}

export async function recordRun(owner: string) {
  const id = crypto.randomUUID();
  const db = env.DB!;
  await db.batch([
    db.prepare("INSERT INTO agent_runs (owner,id,started,status) VALUES (?,?,?,'running')")
      .bind(owner, id, Date.now()),
    db.prepare(
      'DELETE FROM agent_runs WHERE owner=? AND id IN (SELECT id FROM agent_runs WHERE owner=? ORDER BY started DESC,id DESC LIMIT -1 OFFSET ?)',
    ).bind(owner, owner, limit),
  ]);
  return async (status: string, names: Set<ToolKey>) => {
    await db.prepare("UPDATE agent_runs SET finished=?,status=?,tools=? WHERE owner=? AND id=? AND status='running'")
      .bind(Date.now(), status, JSON.stringify([...names]), owner, id).run();
  };
}

export async function runWithProfile<T extends { status: string }>(
  owner: string,
  saveHistory: boolean,
  execute: (noteTool: (value: unknown) => void) => Promise<T>,
  signal: AbortSignal,
) {
  const finish = saveHistory ? await recordRun(owner) : null;
  const names = new Set<ToolKey>();
  let status = 'failed';
  try {
    const result = await execute((name) => {
      if (isTool(name)) names.add(name);
    });
    status = result.status;
    return result;
  } catch (error) {
    if (signal.aborted) status = 'cancelled';
    throw error;
  } finally {
    // Losing a metadata update shouldn't replace a real answer with a fake failure.
    // An unfinished row will display as interrupted after the hard run deadline.
    if (finish) await finish(status, names).catch(() => {});
  }
}

export async function readMemory(owner: string) {
  const row = await env.DB!.prepare('SELECT note FROM agent_memory WHERE owner=?')
    .bind(owner).first<{ note: string }>();
  return row?.note ?? '';
}

export async function writeMemory(owner: string, note: string) {
  if (!note) {
    await env.DB!.prepare('DELETE FROM agent_memory WHERE owner=?').bind(owner).run();
    return;
  }
  await env.DB!.prepare(
    'INSERT INTO agent_memory (owner,note) VALUES (?,?) ON CONFLICT(owner) DO UPDATE SET note=excluded.note',
  ).bind(owner, note).run();
}

// Account IDs cannot contain a slash. Keep original profile keys for existing installations.
export function workspaces(owner: string) {
  return env.DB!.prepare('SELECT substr(owner, length(workspace_user)+2) id,name,repo FROM agent_profiles WHERE workspace_user=? ORDER BY name')
    .bind(owner).all().results;
}

export function workspace(owner: string, id: string) {
  if (!id) return { key: owner, repo: null };
  const key = owner + '/' + id;
  return env.DB!.prepare('SELECT owner AS key,repo FROM agent_profiles WHERE workspace_user=? AND owner=?')
    .bind(owner, key).first<{ key: string; repo: string | null }>();
}

export function createWorkspace(owner: string, name: string, repo: string | null) {
  const id = crypto.randomUUID();
  const added = env.DB!.prepare(`INSERT INTO agent_profiles(owner,name,calculator,clock,save_history,workspace_user,repo)
    SELECT ?,?,0,0,0,?,? WHERE (SELECT count(*) FROM agent_profiles WHERE workspace_user=?)<8
    AND NOT EXISTS(SELECT 1 FROM agent_profiles WHERE workspace_user=? AND name=? COLLATE NOCASE)
    RETURNING owner`).bind(owner + '/' + id, name, owner, repo, owner, owner, name).first();
  return added ? id : null;
}

export function deleteWorkspace(key: string) {
  const db = env.DB!;
  return db.batch([db.prepare('DELETE FROM daily_tasks WHERE agent_key=?').bind(key), ...['agent_memory','agent_runs','agent_profiles'].map(table =>
    db.prepare('DELETE FROM ' + table + ' WHERE owner=?').bind(key))]);
}

export function recentPermissions(key: string) {
  return env.DB!.prepare('SELECT seq,at,action FROM agent_audit WHERE owner=? ORDER BY seq DESC LIMIT 50')
    .bind(key).all().results;
}
