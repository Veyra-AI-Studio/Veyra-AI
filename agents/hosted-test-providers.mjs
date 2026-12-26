// Deliberately separate from Agent Mode and normal cloud conversation. The operator
// allowlists text models per provider, explicitly approves testers, and reserves
// an estimated cost before every upstream request. Nothing here takes a URL or
// credentials from a browser.
import { looksSensitive } from './sensitive.mjs';

const compatible = (id, label, prefix, endpoint, options = {}) =>
  ({ id, label, prefix, endpoint, format: 'compatible', ...options });
const providers = Object.freeze([
  compatible('openai', 'OpenAI', 'OPENAI', 'https://api.openai.com/v1/chat/completions', {
    modelEnv: 'OPENAI_TEST_MODEL', tokenField: 'max_completion_tokens',
  }),
  compatible('openrouter', 'OpenRouter', 'OPENROUTER', 'https://openrouter.ai/api/v1/chat/completions', {
    modelPattern: /^(?!openrouter\/)[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.:-]+$/,
  }),
  compatible('groq', 'Groq', 'GROQ', 'https://api.groq.com/openai/v1/chat/completions', {
    tokenField: 'max_completion_tokens',
  }),
  { id: 'gemini', label: 'Google Gemini', prefix: 'GEMINI', format: 'gemini', modelPattern: /^[A-Za-z0-9_-]+$/ },
  compatible('deepseek', 'DeepSeek', 'DEEPSEEK', 'https://api.deepseek.com/chat/completions'),
  compatible('mistral', 'Mistral', 'MISTRAL', 'https://api.mistral.ai/v1/chat/completions'),
  compatible('cerebras', 'Cerebras', 'CEREBRAS', 'https://api.cerebras.ai/v1/chat/completions', {
    tokenField: 'max_completion_tokens',
  }),
  compatible('sambanova', 'SambaNova', 'SAMBANOVA', 'https://api.sambanova.ai/v1/chat/completions'),
  compatible('nvidia', 'NVIDIA NIM', 'NVIDIA', 'https://integrate.api.nvidia.com/v1/chat/completions'),
  compatible('together', 'Together AI', 'TOGETHER', 'https://api.together.ai/v1/chat/completions'),
  { id: 'anthropic', label: 'Anthropic Claude', prefix: 'ANTHROPIC', endpoint: 'https://api.anthropic.com/v1/messages', format: 'anthropic' },
  { id: 'cohere', label: 'Cohere', prefix: 'COHERE', endpoint: 'https://api.cohere.com/v2/chat', format: 'cohere' },
  // Perplexity Sonar support ended; its migration to Agent API is intentionally pending.
  compatible('cloudflare', 'Cloudflare Workers AI', 'CLOUDFLARE', '', {
    keyEnv: 'CLOUDFLARE_API_TOKEN', modelPattern: /^@cf\/[A-Za-z0-9_./:-]+$/,
  }),
]);
export const testLimits = Object.freeze({ inputBytes: 4096, outputTokens: 512, userMinute: 2,
  userDay: 5, totalDay: 25, userMicros: 50_000, totalMicros: 250_000, modelsPerProvider: 10 });
const csv = (value) => typeof value === 'string' ? value.split(',').map((s) => s.trim()).filter(Boolean) : [];
export function isHostedTester(env, username) {
  // Exact, validated login username. Add only AFTER verifying a tester owns
  // an existing account; otherwise a public registration could claim its name.
  return typeof username === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(username) &&
    csv(env.VEYRA_HOSTED_TEST_USERS).includes(username);
}
function containsProviderSecret(env, text) {
  return [...providers.map((v) => v.keyEnv || `${v.prefix}_API_KEY`), 'PERPLEXITY_API_KEY'].some((name) => {
    const secret = env[name];
    return typeof secret === 'string' && secret.length >= 8 && text.includes(secret);
  });
}
function configuredModels(env, provider) {
  if (!provider || !csv(env.VEYRA_HOSTED_TEST_PROVIDERS).includes(provider.id)) return [];
  const key = env[provider.keyEnv || `${provider.prefix}_API_KEY`];
  const rawCost = env[`${provider.prefix}_TEST_MAX_COST_MICROS`];
  const cost = Number(rawCost);
  if (typeof key !== 'string' || !/^[\x21-\x7e]{8,4096}$/.test(key) ||
      !/^[1-9][0-9]{0,4}$/.test(rawCost || '') || !Number.isSafeInteger(cost) || cost > testLimits.userMicros)
    return [];
  // The optional explicit list replaces the legacy pinned model. A malformed,
  // empty, or overlong explicit list disables the provider rather than falling back.
  const list = env[`${provider.prefix}_TEST_MODELS`];
  const models = list === undefined
    ? [env[provider.modelEnv || `${provider.prefix}_MODEL`]]
    : typeof list === 'string' && list.length <= testLimits.modelsPerProvider * 151
      ? list.split(',').map(s => s.trim()) : [];
  if (!models.length || models.length > testLimits.modelsPerProvider ||
      models.some(model => typeof model !== 'string' || !model.length || model.length > 150 ||
        !(provider.modelPattern || /^[a-zA-Z0-9_.:/-]+$/).test(model) || model.includes('://') ||
        looksSensitive(model) || containsProviderSecret(env, model))) return [];
  let endpoint = provider.endpoint;
  if (provider.id === 'cloudflare') {
    const account = env.CLOUDFLARE_ACCOUNT_ID;
    if (typeof account !== 'string' || !/^[a-f0-9]{32}$/i.test(account)) return [];
    endpoint = `https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1/chat/completions`;
  }
  return [...new Set(models)].map(model => ({ ...provider, key, model, cost,
    endpoint: provider.id === 'gemini'
      ? `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`
      : endpoint }));
}
function configured(env, provider, model) {
  const options = configuredModels(env, provider);
  // Old clients may omit the model only when the choice is unambiguous.
  return model === undefined ? (options.length === 1 ? options[0] : null)
    : options.find(p => p.model === model) || null;
}
export function configuredTestProviders(env) {
  return providers.flatMap(p => configuredModels(env, p))
    .map(({ id, label, model }) => ({ id, label, model }));
}
export function isConfiguredTestProvider(env, id, model) {
  return !!configured(env, providers.find((p) => p.id === id), model);
}
async function reserve(db, key, window, amount, limit) {
  const row = await db.prepare(`INSERT INTO quota (key,window,used) VALUES (?,?,?)
    ON CONFLICT(key) DO UPDATE SET used=CASE WHEN quota.window=excluded.window THEN quota.used+excluded.used ELSE excluded.used END,
    window=excluded.window WHERE quota.window<>excluded.window OR quota.used+excluded.used<=?
    RETURNING used`).bind(key, window, amount, limit).first();
  return !!row && row.used <= limit;
}
export async function reserveHostedTest(env, uid, id, now = Date.now(), model) {
  const p = configured(env, providers.find((p) => p.id === id), model);
  if (!p || !uid) return false;
  const day = Math.floor(now / 86400000), minute = Math.floor(now / 60000);
  if (env.RENDER_EXTERNAL_URL && !env.CONTROL) return false;
  const reserveStore = env.CONTROL ? (key, window, amount, limit) => env.CONTROL.reserve(key, window, amount, limit) : (key, window, amount, limit) => reserve(env.DB, key, window, amount, limit);
  // These atomic increments deliberately never refund failed attempts. A later
  // reservation can fail after earlier counters increment; that fails closed.
  return await reserveStore(`hosted-test/user/minute/${uid}`, minute, 1, testLimits.userMinute) &&
    await reserveStore(`hosted-test/user/day/${uid}`, day, 1, testLimits.userDay) &&
    await reserveStore(`hosted-test/all/day`, day, 1, testLimits.totalDay) &&
    await reserveStore(`hosted-test/cost/user/${uid}`, day, p.cost, testLimits.userMicros) &&
    await reserveStore(`hosted-test/cost/all`, day, p.cost, testLimits.totalMicros);
}
// Personal reservation counters are read-only, and never include shared budgets,
// upstream credentials, other accounts or provider billing. No token ledger exists.
export async function hostedTestUsage(env, uid, now = Date.now()) {
  if (!uid || (env.RENDER_EXTERNAL_URL && !env.CONTROL)) return null;
  const minute = Math.floor(now / 60000), day = Math.floor(now / 86400000);
  const read = async (key, period) => {
    const used = env.CONTROL ? await env.CONTROL.quotaUsed(key, period) :
      (await env.DB.prepare('SELECT used FROM quota WHERE key=? AND window=?').bind(key, period).first())?.used ?? 0;
    if (!Number.isSafeInteger(used) || used < 0) throw new Error('Invalid quota counter.');
    return used;
  };
  const limit = (used, max, resetAt) => ({ used, max, remaining: Math.max(0, max - used), resetAt });
  const [minuteUsed,dayUsed,cost] = await Promise.all([
    read(`hosted-test/user/minute/${uid}`, minute),
    read(`hosted-test/user/day/${uid}`, day),
    read(`hosted-test/cost/user/${uid}`, day),
  ]);
  return {
    minute: limit(minuteUsed, testLimits.userMinute, (minute+1)*60000),
    day: limit(dayUsed, testLimits.userDay, (day+1)*86400000),
    estimatedCostMicros: limit(cost, testLimits.userMicros, (day+1)*86400000),
    outputTokensPerRequest: testLimits.outputTokens,
  };
}
async function readSmallJson(res) {
  if (!res.body) return null;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = '', total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 65536) { await reader.cancel(); return null; }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch { return null; }
  finally { reader.releaseLock(); }
}
const validText = (value) => typeof value === 'string' ? value.trim() : '';
export async function generateHostedTest(env, id, messages, signal, fetcher = fetch, model) {
  const p = configured(env, providers.find((v) => v.id === id), model);
  if (!p) return { status: 403, error: 'Provider test access is unavailable.' };
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${p.key}` };
  let payload = { model: p.model, messages, stream: false, [p.tokenField || 'max_tokens']: testLimits.outputTokens };
  if (p.format === 'anthropic') {
    delete headers.Authorization;
    headers['x-api-key'] = p.key;
    headers['anthropic-version'] = '2023-06-01';
  }
  if (p.format === 'gemini') {
    delete headers.Authorization;
    headers['x-goog-api-key'] = p.key;
    payload = { contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
      generationConfig: { maxOutputTokens: testLimits.outputTokens, candidateCount: 1 } };
  }
  if (p.id === 'openrouter') payload.provider = { require_parameters: true, allow_fallbacks: false };
  // Opt out of OpenAI stored Chat Completions. Never send an unknown extension
  // to other APIs; their own retention policies still apply.
  if (p.id === 'openai') payload.store = false;
  try {
    const res = await fetcher(p.endpoint, { method: 'POST', headers, body: JSON.stringify(payload),
      signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]), redirect: 'error', cache: 'no-store' });
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return { status: res.status === 429 ? 429 : 502, error: res.status === 429 ? 'Provider test quota reached.' : 'Provider test could not respond.' };
    }
    const data = await readSmallJson(res);
    // Some providers bundle reasoning separately; only present final text.
    let text = p.format === 'anthropic' ? data?.content?.filter?.((v) => v?.type === 'text').map((v) => validText(v.text)).join('\n') :
      p.format === 'cohere' ? data?.message?.content?.filter?.((v) => v?.type === 'text').map((v) => validText(v.text)).join('\n') :
      p.format === 'gemini' ? data?.candidates?.[0]?.content?.parts?.filter?.((v) => !v?.thought && typeof v?.text === 'string').map((v) => validText(v.text)).join('\n') :
      validText(data?.choices?.[0]?.message?.content);
    // Defense in depth against accidental credential echo by an upstream.
    if (!text || text.length > 16_384 || containsProviderSecret(env, text)) return { status: 502, error: 'Provider returned an unusable test reply.' };
    return { status: 200, text, provider: p.id, model: p.model };
  } catch {
    return { status: 502, error: 'Provider test could not respond.' };
  }
}
