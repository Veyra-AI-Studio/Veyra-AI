import { z } from 'zod';
import { identity, json, body } from '../service';
import { looksSensitive } from '../../shared';
import { readMemory, writeMemory, profile, recentRuns, saveProfile } from './store';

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

export async function GET() {
  const owner = await identity();
  if (!owner) return json({ error: 'Sign in to open Agent settings.' }, 401);
  const [settings, runs, memory] = await Promise.all([profile(owner), recentRuns(owner), readMemory(owner)]);
  return json({ settings, runs, memory });
}

export async function PUT(req: Request) {
  const owner = await identity();
  if (!owner) return json({ error: 'Sign in to save Agent settings.' }, 401);
  const origin = req.headers.get('origin');
  if (!origin || origin !== new URL(req.url).origin)
    return json({ error: 'Open Agent settings from your Veyra site.' }, 403);
  const payload = await body(req, 8192);
  if (payload && typeof payload === 'object' && 'memory' in payload) {
    const parsed = memorySchema.safeParse(payload);
    if (!parsed.success) return json({ error: 'Use up to 1,000 characters of plain text without credentials.' }, 400);
    await writeMemory(owner, parsed.data.memory);
    return json(parsed.data);
  }
  const valid = schema.safeParse(payload);
  if (!valid.success) return json({ error: 'Use a short agent name and check the settings.' }, 400);
  await saveProfile(owner, valid.data);
  return json({ settings: valid.data });
}
