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
// Daily and UTC-midnight spellings are the same instant, not two observations.
assert.throws(
  () => normalize([{ date: '2024-01-01', close: 100 }, { date: '2024-01-01 00:00:00', close: 120 }]),
  /unique timestamps/,
);
const mixed = [
  { date: '2024-01-02', close: 90 },
  { date: '2024-01-01 01:00:00', close: 120 },
  { date: '2024-01-01', close: 100 },
];
assert.deepEqual(normalize(mixed).map(row => row.date), ['2024-01-01', '2024-01-01 01:00:00', '2024-01-02']);
assert.equal(metrics(normalize(mixed)).drawdown, -25);
const { GET } = await load('app/api/status/route.ts');
const original = globalThis.fetch;
try {
  globalThis.fetch = async (url) =>
    url.includes('openai.com')
      ? Response.json({ status: { indicator: 'minor', description: 'Slow' } })
      : new Response(null, { status: 503 });
  const { services } = await (await GET()).json();
  assert.equal(services.find((s) => s.name === 'OpenAI').state, 'Degraded');
  assert.equal(services.find((s) => s.name === 'GitHub').state, 'Unknown');
} finally {
  globalThis.fetch = original;
}
console.log('Stock research and provider health tests passed');

const { ema, study, backtest } = await load('app/studies.ts');
assert.equal(ema([1, 2, 3, 4], 3)[3], 3);
assert.equal(study(Array.from({ length: 16 }, (_, i) => ({ close: i + 1 }))).rsi.at(-1), 100);
const path = [1, 2, 3, 5, 6].map((close, i) => ({ open: i === 3 ? 4 : close, close }));
assert.equal(backtest(path, 2, 3, 0).curve.at(-1), 1.5);
assert.ok(backtest(path, 2, 3, 5).curve.at(-1) < 1.5);
const { order } = await import('../public/veyra-order.mjs');
const env = {
  ALPACA_PAPER_KEY: 'test',
  ALPACA_PAPER_SECRET: 'test',
  ALPACA_LIVE_KEY: 'test',
  ALPACA_LIVE_SECRET: 'test',
};
const calls = [];
async function mock(url, opts) {
  if (opts.method === 'POST') {
    calls.push(url);
    return Response.json({ id: 'mock', status: 'new' });
  }
  return Response.json(
    url.endsWith('/positions')
      ? []
      : url.endsWith('/account')
        ? { account_number: 'TEST', status: 'ACTIVE', cash: 500 }
        : { status: 'active', class: 'us_equity', tradable: true, symbol: 'TEST' },
  );
}
const args = ['TEST', 'buy', '1', '10'];
await order([...args, '--live'], async () => 'PAPER BUY 1 TEST LIMIT 10', mock, env);
assert.equal(calls.length, 0);
await assert.rejects(order(['TEST', 'sell', '1', '10'], async () => '', mock, env));
await order(args, async () => 'PAPER BUY 1 TEST LIMIT 10', mock, env);
await order([...args, '--live'], async () => 'LIVE BUY 1 TEST LIMIT 10', mock, env);
assert.deepEqual(calls, [
  'https://paper-api.alpaca.markets/v2/orders',
  'https://api.alpaca.markets/v2/orders',
]);
console.log('Indicator, backtest timing and mocked broker tests passed');

const { compareEma } = await load('app/trade-comparison.ts');
const bars = [1, 2, 3, 5, 6, 2, 1].map((close, i) => ({
  date: '2024-01-0' + (i + 1),
  open: i === 3 ? 4 : close,
  close,
}));
const comparison = compareEma(bars, [[1, 2], [2, 3]], 0, 0);
assert.equal(comparison.start, '2024-01-04');
assert.equal(comparison.end, '2024-01-07');
assert.equal(comparison.bars, 4);
// Both start from 1 and use Jan 4's open, not the Jan 3 close or Jan 4 close.
assert.deepEqual(comparison.strategies[0].curve.slice(0, 3), [1, 1.25, 1.5]);
assert.deepEqual(comparison.hold.curve, [1, 1.25, 1.5, 0.5, 0.25]);
assert.equal(comparison.strategies[0].closed, 1);
assert.equal(comparison.strategies[0].open, false);
assert.equal(comparison.hold.drawdown.toFixed(4), '-0.8333');
assert.equal(comparison.hold.exposure, 1);
const withCosts = compareEma(bars, [[1, 2], [2, 3]], 10, 25);
assert.ok(withCosts.strategies[0].return < comparison.strategies[0].return);
assert.ok(withCosts.hold.return < comparison.hold.return);
assert.match(compareEma(bars.slice(0, 4), [[1, 2], [2, 3]], 0, 0).error, /at least 5 bars/);
assert.match(compareEma(bars.map(row => ({ ...row, open: undefined })), [[1, 2], [2, 3]], 0, 0).error, /positive open/);
assert.match(compareEma(bars, [[1, 2], [2, 3]], NaN, 0).error, /both costs/);
console.log('Matched-window scenario, fill timing, fee/slippage and benchmark checks passed');

await import("./check-portfolio.mjs");

await import('./check-paper-snapshot.mjs');
