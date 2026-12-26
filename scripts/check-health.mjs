import assert from 'node:assert/strict';
import { endpoints, loadServiceStatus } from '../app/health.ts';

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
