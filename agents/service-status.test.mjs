import test from 'node:test';
import assert from 'node:assert/strict';
import { loadServiceStatus, normalizeStatusReport, summarizeStatus } from '../app/health.ts';

test('status reports reject stale, future, malformed, unknown and untrusted endpoint data', () => {
  const checked = 10000;
  const services = [
    { name: 'OpenAI', state: 'Online', detail: 'Operational', ms: 19, url: 'javascript:alert(1)' },
    { name: 'Gemini', state: 'Reachable', ms: -3 },
    { name: 'Test provider', state: 'Online', ms: 3 },
    { name: 'DeepSeek', state: 'Unsupported', ms: 2 },
  ];
  const report = normalizeStatusReport({ checked, services }, 'App check', 3000, checked + 2000);
  assert.equal(report.size, 1);
  assert.equal(report.get('OpenAI').url, 'https://status.openai.com/api/v2/status.json');
  assert.equal(normalizeStatusReport({ checked, services }, 'App check', 3000, checked + 3001).size, 0);
  assert.equal(normalizeStatusReport({ checked, services }, 'App check', 3000, checked - 1).size, 0);
  assert.equal(normalizeStatusReport({ checked, services: 'no' }, 'App check', 3000, checked).size, 0);
});

test('provider summaries distinguish authentication, missing checks, and reported incidents', () => {
  const summary = (...states) => summarizeStatus(states.map(state => ({ state })));
  assert.equal(summary().tone, 'unknown');
  assert.equal(summary('Reachable').tone, 'reachable');
  assert.equal(summary('Online', 'Unknown').tone, 'partial');
  assert.equal(summary('Unknown', 'Unknown').tone, 'unknown');
  assert.equal(summary('Limited', 'Reachable').tone, 'limited');
  assert.equal(summary('Degraded', 'Outage').tone, 'incident');
  assert.deepEqual(summary('Online', 'Reachable', 'Limited', 'Unknown'),
    { online: 1, reachable: 1, incidents: 1, unknown: 1, tone: 'limited' });
});

test('details may fall back to a public report but workspace never contacts providers directly', async (t) => {
  const urls = [];
  const signal = new AbortController().signal;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    urls.push(url);
    assert.equal(options.credentials, 'omit');
    if (url === '/api/status') return new Response('', { status: 503 });
    if (url.startsWith('https://raw.githubusercontent.com'))
      return Response.json({ checked: Date.now() - 60000, services: [
        { name: 'OpenAI', state: 'Degraded', ms: 12 },
        { name: 'Mistral', state: 'Degraded', ms: 20 },
      ] });
    if (url.includes('status.mistral.ai')) return Response.json({status:{indicator:'none',description:'All systems operational'}});
    if (url.includes('api.deepseek.com')) return new Response('', { status: 401 });
    throw Error('Network unavailable');
  });
  const app = await loadServiceStatus(signal, false);
  assert.equal(app.primaryAvailable, false);
  assert.deepEqual(urls, ['/api/status']);
  assert.equal(summarizeStatus(app.rows).tone, 'unknown');
  const detail = await loadServiceStatus(signal, true);
  const openai = detail.rows.find(row => row.name === 'OpenAI');
  const mistral = detail.rows.find(row => row.name === 'Mistral');
  assert.equal(openai.state, 'Degraded');
  assert.equal(openai.source, 'GitHub report');
  assert.equal(mistral.state, 'Online');
  assert.equal(detail.rows.find(row=>row.name==='DeepSeek').state,'Reachable');
  assert.equal(mistral.source, 'Browser check');
});
