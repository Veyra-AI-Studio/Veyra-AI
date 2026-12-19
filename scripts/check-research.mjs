import assert from 'node:assert/strict';
import { build } from 'esbuild';
async function load(path) {
  const { outputFiles } = await build({
    entryPoints: [path],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  return import(
    'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
  );
}
const { normalize, metrics } = await load('app/equities.tsx');
const rows = [100, 120, 90].map((close, i) => ({ close, date: '2024-01-0' + (i + 1) }));
const result = metrics(normalize([...rows].reverse()));
assert.equal(result.drawdown, -25);
assert.equal(result.change.toFixed(2), '-10.00');
assert.equal(result.avg, null);
assert.throws(() => normalize([...rows, rows[0]]));
assert.throws(() => normalize([...rows, { date: '2024-02-31', close: 90 }]));
const { GET } = await load('app/api/status/route.ts');
const original = globalThis.fetch;
try {
  globalThis.fetch = async (url) =>
    url.includes('openai.com')
      ? Response.json({ status: { indicator: 'minor', description: 'Slow' } })
      : new Response(null, { status: 503 });
  const { services } = await (await GET()).json();
  assert.equal(services.find((s) => s.name === 'OpenAI').state, 'Degraded');
  assert.equal(services.find((s) => s.name === 'GitHub').state, 'Offline');
} finally {
  globalThis.fetch = original;
}
console.log('Stock research and provider health tests passed');
