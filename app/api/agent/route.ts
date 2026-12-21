import { z } from 'zod';
import { identity, json, body } from '../service';
import { profile, recentRuns, saveProfile } from './store';

const schema = z.strictObject({
  name: z.string().trim().min(1).max(40).regex(/^[\p{L}\p{N}][\p{L}\p{N} ._'’-]*$/u),
  calculator: z.boolean(),
  clock: z.boolean(),
  saveHistory: z.boolean(),
});

export async function GET() {
  const owner = await identity();
  if (!owner) return json({ error: 'Sign in to open Agent settings.' }, 401);
  const [settings, runs] = await Promise.all([profile(owner), recentRuns(owner)]);
  return json({ settings, runs });
}

export async function PUT(req: Request) {
  const owner = await identity();
  if (!owner) return json({ error: 'Sign in to save Agent settings.' }, 401);
  const origin = req.headers.get('origin');
  if (!origin || origin !== new URL(req.url).origin)
    return json({ error: 'Open Agent settings from your Veyra site.' }, 403);
  const valid = schema.safeParse(await body(req, 2048));
  if (!valid.success) return json({ error: 'Use a short agent name and check the settings.' }, 400);
  await saveProfile(owner, valid.data);
  return json({ settings: valid.data });
}
