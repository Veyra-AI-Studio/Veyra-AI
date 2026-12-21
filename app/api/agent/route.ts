import { z } from 'zod';
import { identity, json, body } from '../service';
import { looksSensitive } from '../../shared';
import { env } from 'cloudflare:workers';
import { githubAllowlist, scopedRepo } from '../../../agents/github.mjs';
import { recentPermissions, workspace, workspaces, createWorkspace, deleteWorkspace, readMemory, writeMemory, profile, recentRuns, saveProfile } from './store';

const memorySchema = z.strictObject({
  memory: z.string().max(1000).trim()
    .refine(value => value.isWellFormed() && !looksSensitive(value) &&
      !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(value)),
});

const schema = z.strictObject({
  name: z.string().trim().min(1).max(40).regex(/^[\p{L}\p{N}][\p{L}\p{N} ._'’-]*$/u),
  calculator: z.boolean(),
  clock: z.boolean(),
  saveHistory: z.boolean(),
});

export async function GET(req: Request) {
  const owner = await identity();
  if (!owner) return json({ error: 'Sign in to open Agent settings.' }, 401);
  const selected = workspace(owner, new URL(req.url).searchParams.get('id') || '');
  if (!selected) return json({ error: 'Unknown agent.' }, 404);
  const [settings, runs, memory] = await Promise.all([profile(selected.key), recentRuns(selected.key), readMemory(selected.key)]);
  return json({ settings, runs, memory, permissions: recentPermissions(selected.key), agents: workspaces(owner) });
}

export async function PUT(req: Request) {
  const owner = await identity();
  if (!owner) return json({ error: 'Sign in to save Agent settings.' }, 401);
  const origin = req.headers.get('origin');
  if (!origin || origin !== new URL(req.url).origin)
    return json({ error: 'Open Agent settings from your Veyra site.' }, 403);
  const payload = await body(req, 8192);
  const id = new URL(req.url).searchParams.get('id') || '';
  const selected = workspace(owner, id);
  if (!selected) return json({ error: 'Unknown agent.' }, 404);
  const create = z.strictObject({ create: schema.shape.name, repo: z.string() }).safeParse(payload);
  if (create.success) {
    const repos = githubAllowlist((env as typeof env & { VEYRA_GITHUB_READ_REPOS?: string }).VEYRA_GITHUB_READ_REPOS);
    const repo = scopedRepo(create.data.repo, repos);
    if (create.data.repo && !repo) return json({ error: 'Repository unavailable.' }, 403);
    const created = createWorkspace(owner, create.data.create, repo);
    return created ? json({ id: created, name: create.data.create, repo }) : json({ error: 'Use a unique name. Limit 8 additional agents.' }, 409);
  }
  if (id && z.strictObject({ remove: z.literal(true) }).safeParse(payload).success) {
    await deleteWorkspace(selected.key);
    return json({ id: '' });
  }
  if (payload && typeof payload === 'object' && 'memory' in payload) {
    const parsed = memorySchema.safeParse(payload);
    if (!parsed.success) return json({ error: 'Use up to 1,000 characters of plain text without credentials.' }, 400);
    await writeMemory(selected.key, parsed.data.memory);
    return json(parsed.data);
  }
  const valid = schema.safeParse(payload);
  if (!valid.success) return json({ error: 'Use a short agent name and check the settings.' }, 400);
  if (id && workspaces(owner).some(item => item.id !== id && item.name.toLowerCase() === valid.data.name.toLowerCase()))
    return json({ error: 'Use a unique agent name.' }, 409);
  await saveProfile(selected.key, valid.data);
  return json({ settings: valid.data });
}
