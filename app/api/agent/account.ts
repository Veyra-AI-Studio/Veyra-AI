import { env } from 'cloudflare:workers';
import { identity, body, json } from '../service';
import { githubAccounts } from '../../../agents/github-account.mjs';
const accounts = githubAccounts((env as typeof env & { VEYRA_GITHUB_CLIENT_ID?: string }).VEYRA_GITHUB_CLIENT_ID);
export async function POST(req: Request) {
  const owner = await identity();
  if (!owner) return json({ error: 'Sign in first.' }, 401);
  if (req.headers.get('origin') !== new URL(req.url).origin) return json({ error: 'Invalid origin.' }, 403);
  const action = (await body(req, 256))?.action;
  if (!['status','start','check','disconnect'].includes(action)) return json({ error: 'Invalid operation.' }, 400);
  try { return json(await accounts(owner, action)); }
  catch { return json({ error: 'GitHub verification failed. Check OAuth and MCP access, then retry after one minute.' }, 502); }
}
