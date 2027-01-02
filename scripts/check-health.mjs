import assert from 'node:assert/strict';
import { endpoints, loadServiceStatus, probe, normalizeStatusReport, summarizeStatus, localRuntimes } from '../app/health.ts';

const saved = 'https://raw.githubusercontent.com/Veyra-AI-Studio/Veyra-AI/veyra-health/report.json';
const now = Date.now();
const original = globalThis.fetch;
let requested = [];
let checked = now;
try {
  globalThis.fetch = async (url, options) => {
    requested.push(url);
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    if (url === '/api/status') return new Response(null, { status: 503 });
    if (url === saved) return Response.json({
      checked, services: [{ name: 'OpenAI', state: 'Degraded', detail: 'Provider incident', ms: 50 }]
    });
    assert.ok(endpoints.some(([, endpoint]) => endpoint === url));
    throw Error('browser probe unavailable');
  };
  const signal = new AbortController().signal;
  let result = await loadServiceStatus(signal, false);
  assert.deepEqual(requested, ['/api/status']);
  assert.equal(result.rows.find(row => row.name === 'OpenAI').state, 'Unknown');
  requested = [];
  result = await loadServiceStatus(signal, true);
  assert.ok(requested.includes(saved));
  assert.equal(result.rows.find(row => row.name === 'OpenAI').state, 'Degraded');
  assert.equal(result.rows.find(row => row.name === 'OpenAI').source, 'GitHub report');
  assert.equal(result.rows.find(row => row.name === 'OpenAI').detail, 'Provider incident');
  checked = now - 2 * 60 * 60 * 1000;
  result = await loadServiceStatus(signal, true);
  assert.equal(result.rows.find(row => row.name === 'OpenAI').state, 'Unknown');
  console.log('Canonical provider status, opt-in fallback, verified source and stale report checks passed.');
} finally {
  globalThis.fetch = original;
}

// Every configured provider has an explicit, credential-free source.
const hosted = ['OpenAI', 'Claude', 'DeepSeek', 'Groq', 'OpenRouter', 'Gemini', 'Mistral', 'Cerebras', 'SambaNova', 'NVIDIA NIM', 'Together AI', 'Cohere', 'Cloudflare Workers AI'];
assert.deepEqual(endpoints.filter(row => row[4] === 'AI providers').map(row=>row[0]),hosted);
assert.equal(endpoints.length,17);
assert.equal(localRuntimes.length,4);
const find = name => endpoints.find(row => row[0] === name);
async function check(name, response, expected) {
  globalThis.fetch = async (url, options) => {
    assert.equal(url,find(name)[1]); assert.equal(options.method,'GET');
    assert.equal(options.credentials,'omit'); assert.equal(options.redirect,'error');
    assert.equal(options.headers.Authorization,undefined);
    assert.ok(options.signal instanceof AbortSignal);
    return response;
  };
  assert.equal((await probe(find(name))).state,expected);
}
try {
  await check('OpenAI',Response.json({status:{indicator:'major'}}),'Disruption');
  await check('OpenAI',Response.json({status:{indicator:'toString'}}),'Unknown');
  await check('OpenAI',new Response(null,{status:502}),'Unknown');
  await check('OpenRouter',Response.json({data:[]}), 'Reachable');
  await check('DeepSeek',new Response(null,{status:401}), 'Reachable');
  await check('Gemini',new Response(null,{status:429}), 'Reachable');
  await check('OpenRouter',new Response(null,{status:503}), 'Unknown');
  await check('OpenRouter',Response.json({error:'unavailable'}), 'Unknown');
  await check('Cloudflare Workers AI',Response.json({components:[{name:'Other component',status:'major_outage'},{name:'Workers AI',status:'operational'}]}),'Online');
  await check('Cloudflare Workers AI',Response.json({components:[{name:'Different component',status:'major_outage'}]}),'Unknown');
  const report=normalizeStatusReport({checked:now,services:[{name:'OpenRouter',state:'Outage',ms:100},{name:'DeepSeek',state:'Online',ms:10},{name:'OpenAI',state:'Offline',ms:1}]},'GitHub report',180000,now);
  assert.equal(report.get('OpenRouter').state,'Unknown');
  assert.equal(report.get('DeepSeek').state,'Reachable');
  assert.equal(report.get('OpenAI').state,'Unknown');
  assert.equal(summarizeStatus([...report.values()]).incidents,0);
  let requests=0;
  globalThis.fetch=async()=>{requests++;return Response.json({status:{indicator:'none'}})};
  const {GET}=await import('../app/api/status/route.ts');
  const responses=await Promise.all([GET(),GET(),GET()]);
  assert.equal((await responses[0].json()).services.length,17);
  assert.equal(requests,17);
  await GET(); assert.equal(requests,17);
  console.log('Provider coverage, safe probes, official/public distinction, component isolation, legacy state and API cache passed.');
} finally {globalThis.fetch=original;}
