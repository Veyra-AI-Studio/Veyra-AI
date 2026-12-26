import { env } from 'cloudflare:workers';
import { z } from 'zod';
import { currentUsername } from '../../auth';
import { looksSensitive } from '../../shared';
import { allowCloud, body, identity, json } from '../service';
import { configuredTestProviders, generateHostedTest, hostedTestUsage, isConfiguredTestProvider, isHostedTester, reserveHostedTest, testLimits } from '../../../agents/hosted-test-providers.mjs';

const message = z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(testLimits.inputBytes) }).strict();
const schema = z.object({ provider: z.string().min(1).max(32), model: z.string().min(1).max(150).optional(), messages: z.array(message).min(1).max(8) }).strict();
async function tester() {
  const uid = await identity();
  return uid && isHostedTester(env, currentUsername.getStore()) ? uid : null;
}
function durableRequired() {
  return !!env.RENDER_EXTERNAL_URL && !env.CONTROL;
}
export async function GET(req: Request) {
  const uid = await tester();
  if (!uid) return json({ error: 'Hosted provider testing is not enabled for this account.' }, 403);
  if (durableRequired()) return json({ error: 'Hosted testing is unavailable until persistent quota storage is configured.' }, 503);
  const providers = configuredTestProviders(env);
  if (new URL(req.url).searchParams.get('usage') === '1') {
    // A counter read may fail independently from listing models. Do not report
    // a made-up zero balance or disable an existing test eligibility check.
    const usage = await hostedTestUsage(env, uid).catch(() => null);
    return json({ providers, usage });
  }
  return json({ providers });
}
export async function POST(req: Request) {
  const uid = await tester();
  if (!uid) return json({ error: 'Hosted provider testing is not enabled for this account.' }, 403);
  if (durableRequired()) return json({ error: 'Hosted testing is unavailable until persistent quota storage is configured.' }, 503);
  const parsed = schema.safeParse(await body(req, 32_768));
  if (!parsed.success || parsed.data.messages[0]?.role !== 'user' ||
      parsed.data.messages.at(-1)?.role !== 'user' ||
      parsed.data.messages.reduce((n, m) => n + new TextEncoder().encode(m.content).byteLength, 0) > testLimits.inputBytes ||
      parsed.data.messages.some((m) => looksSensitive(m.content))) {
    return json({ error: 'Submit a short text-only test without private keys.' }, 400);
  }
  const { provider, model, messages } = parsed.data;
  if (!isConfiguredTestProvider(env, provider, model)) return json({ error: 'Provider test access is unavailable.' }, 403);
  if (!(await allowCloud(uid)) || !(await reserveHostedTest(env, uid, provider, Date.now(), model))) {
    return json({ error: 'Hosted test limit reached. Try again later or use a personal key.' }, 429);
  }
  const result = await generateHostedTest(env, provider, messages, req.signal, fetch, model);
  if (result.status !== 200) return json({ error: result.error }, result.status);
  return json({ text: result.text, provider: result.provider, model: result.model });
}
