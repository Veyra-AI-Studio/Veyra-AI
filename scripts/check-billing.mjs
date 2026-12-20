// Offline integration check. Uses the actual route handlers and Stripe SDK with an in-memory database.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { build } from 'esbuild';

const sql = new DatabaseSync(':memory:');
for (const file of readdirSync('drizzle')
  .filter((f) => f.endsWith('.sql'))
  .sort())
  sql.exec(readFileSync('drizzle/' + file, 'utf8'));
const DB = {
  prepare(query) {
    const stmt = sql.prepare(query);
    let args = [];
    return {
      bind(...a) {
        args = a;
        return this;
      },
      first: () => stmt.get(...args) ?? null,
      all: () => ({ results: stmt.all(...args) }),
      run: () => ({ meta: stmt.run(...args) }),
    };
  },
  batch(statements) {
    sql.exec('BEGIN');
    try {
      const result = statements.map((s) => s.run());
      sql.exec('COMMIT');
      return result;
    } catch (e) {
      sql.exec('ROLLBACK');
      throw e;
    }
  },
};
const fixture = {
  DB,
  STRIPE_ACCOUNT_ID: 'acct_fixture',
  STRIPE_WEBHOOK_SECRET: ['whsec', 'fixture'].join('_'),
};
const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
    export * as billing from './app/api/billing/route.ts';
    export * as wh from './app/api/billing/webhook/route.ts';
    export * as lib from './app/api/library/route.ts';
    export {defaults} from './app/shared.ts';`,
  },
  platform: 'node',
  format: 'cjs',
  bundle: true,
  write: false,
  packages: 'external',
  define: { 'import.meta.env.DEV': 'false' },
  plugins: [
    {
      name: 'fixture',
      setup(b) {
        b.onResolve({ filter: /^(cloudflare:workers|.*\/auth)$/ }, ({ path }) => ({
          path,
          namespace: 'fixture',
        }));
        b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
          contents: `
      export const env=globalThis.fixture;
      export const getUser=async()=>globalThis.uid?{userId:globalThis.uid}:null;
      export const signInPath=()=>'/login';`,
        }));
      },
    },
  ],
});
globalThis.fixture = fixture;
const mod = { exports: {} };
const app = 'veyra-selfhost',
  customer = 'cus_fixture';
let ready = false,
  session,
  sub,
  calls = 0,
  sessions = 0,
  portal = 0,
  params,
  portalParams;
const price = (tier) => ({
  id: 'price_' + tier,
  product: 'prod_' + tier,
  unit_amount: tier === 'standard' ? 1499 : 2499,
  metadata: { app, tier },
  currency: 'usd',
  recurring: { interval: 'month', interval_count: 1 },
});
const response = (obj) => Response.json(obj, { headers: { 'request-id': 'req_fixture' } });
globalThis.fetch = async (input, init) => {
  const req = new Request(input, init),
    url = new URL(req.url),
    body = new URLSearchParams(await req.text());
  assert.equal(url.origin, 'https://api.stripe.com');
  calls++;
  switch (url.pathname) {
    case '/v1/account':
      return response({ id: 'acct_fixture', charges_enabled: ready, details_submitted: ready });
    case '/v1/prices':
      return response({ data: [price(url.search.includes('_standard_') ? 'standard' : 'plus')] });
    case '/v1/billing_portal/configurations':
      portal++;
      portalParams = body;
      return response({ id: 'bpc_fixture' });
    case '/v1/billing_portal/sessions':
      return response({ url: 'https://billing.stripe.com/fixture' });
    case '/v1/customers':
      return response({ id: customer });
    case '/v1/subscriptions':
      return response({ data: sub ? [sub] : [], has_more: false });
    case '/v1/checkout/sessions':
      sessions++;
      params = body;
      session = {
        id: 'cs_fixture',
        customer,
        url: 'https://checkout.stripe.com/fixture',
        status: 'open',
        metadata: { tier: 'standard', amount: '1499' },
      };
      return response(session);
    case '/v1/checkout/sessions/cs_fixture':
      return response(session);
    default:
      throw Error('Unexpected mock request ' + url.pathname);
  }
};
new Function('require', 'module', 'exports', bundle.outputFiles[0].text)(
  createRequire(import.meta.url),
  mod,
  mod.exports,
);
const { billing, wh, lib, defaults } = mod.exports;
sql.prepare('INSERT INTO studio VALUES(?,?,?)').run(1, 'owner', JSON.stringify(defaults));
const req = (data, headers = {}) =>
  new Request('https://example.com/api/billing', {
    headers: { 'content-type': 'application/json', ...headers },
    method: data ? 'POST' : 'GET',
    body: data ? JSON.stringify(data) : undefined,
  });
const state = async () => await (await billing.GET(req())).json();
const order = { action: 'checkout', amount: 1499, tier: 'standard' };
const post = async (data = order) => await billing.POST(req(data));
const signed = async (id, type = 'invoice.paid', customerId = customer) => {
  const event = {
    id,
    livemode: false,
    object: 'event',
    type,
    data: { object: { customer: customerId, metadata: { app } } },
  };
  const t = Math.floor(Date.now() / 1000);
  const sig = createHmac('sha256', fixture.STRIPE_WEBHOOK_SECRET)
    .update(t + '.' + JSON.stringify(event))
    .digest('hex');
  return wh.POST(req(event, { 'stripe-signature': 't=' + t + ',v1=' + sig }));
};
assert.equal((await post()).status, 401);
assert.equal((await state()).available, false);
globalThis.uid = 'visitor';
assert.equal((await post()).status, 503);
assert.equal((await post({ action: 'pricing', standard: 200, plus: 500 })).status, 403);
assert.equal((await lib.GET(req(null, { 'x-plan-preview': 'plus' }))).status, 403);
assert.equal((await wh.POST(req({ id: 'unverified' }))).status, 400);
assert.equal(calls, 0);
fixture.STRIPE_SECRET_KEY = ['rk', 'live', 'fixture'].join('_');
assert.equal((await state()).available, false);
assert.equal((await post()).status, 502);
fixture.STRIPE_SECRET_KEY = ['rk', 'test', 'fixture'].join('_');
assert.equal((await post()).status, 503);
assert.equal(
  (await signed('evt_early', 'customer.subscription.created', 'cus_unmapped')).status,
  503,
);
globalThis.uid = 'owner';
assert.equal((await state()).available, true);
assert.equal((await lib.GET(req(null, { 'x-plan-preview': 'plus' }))).status, 200);
assert.equal((await post({ ...order, amount: 1 })).status, 502);
assert.equal(sessions, 0);
for (let i = 0; i < 2; i++)
  assert.equal((await (await post()).json()).url, 'https://checkout.stripe.com/fixture');
assert.equal(sessions, 1);
assert.equal(portal, 1);
assert.equal(portalParams.get('features[invoice_history][enabled]'), 'true');
assert.equal(portalParams.get('features[subscription_cancel][mode]'), 'at_period_end');
assert.equal(params.get('mode'), 'subscription');
assert.equal(params.get('line_items[0][price]'), 'price_standard');
assert.equal(params.get('customer'), customer);
assert.equal((await state()).tier, 'free');
session.status = 'complete';
const end = Math.floor(Date.now() / 1000) + 5000;
sub = {
  id: 'sub_fixture',
  customer,
  metadata: { app, account: params.get('subscription_data[metadata][account]') },
  status: 'active',
  latest_invoice: { status: 'open', customer },
  items: { data: [{ quantity: 1, current_period_end: end, price: price('standard') }] },
};
async function check(id, tier, type) {
  assert.equal((await signed('evt_' + id, type)).status, 200);
  assert.equal((await state()).tier, tier);
}
await check('unpaid', 'free', 'customer.subscription.created');
sub.latest_invoice.status = 'paid';
await check('paid', 'standard');
const before = calls;
await check('paid', 'standard');
assert.equal(calls, before);
const save = async () =>
  lib.POST(req({ action: 'save', kind: 'profile', title: 'Editor', content: 'Edit for clarity.' }));
assert.equal((await save()).status, 200);
assert.equal((await save()).status, 409);
assert.equal((await (await post()).json()).url, 'https://billing.stripe.com/fixture');
assert.equal(sessions, 1);
sub.items.data[0].price = price('plus');
await check('upgrade', 'plus', 'customer.subscription.updated');
assert.equal((await save()).status, 200);
sub.cancel_at_period_end = true;
await check('scheduled', 'plus', 'customer.subscription.updated');
assert.equal((await state()).cancel, true);
sub.status = 'past_due';
await check('failed', 'free', 'invoice.payment_failed');
sub.status = 'active';
sub.items.data[0].current_period_end = end - 6000;
await check('expired', 'free');
sub.items.data[0].current_period_end = end;
await check('recovered', 'plus');
sub.status = 'canceled';
await check('ended', 'free', 'customer.subscription.deleted');
await check('oldpaid', 'free');
assert.equal((await lib.GET(req())).status, 403);
console.log(
  'Passed billing, signature, subscription, portal, pricing, duplicate request and access checks without network calls.',
);
delete fixture.STRIPE_SECRET_KEY;
fixture.BILLING_VAULT_KEY = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString(
  'base64',
);
const key = ['rk', 'live', 'mockedonly012345'].join('_');
const setup = () =>
  billing.POST(req({ action: 'connect', key }, { origin: 'https://example.com' }));
globalThis.uid = 'visitor';
assert.equal((await setup()).status, 403);
globalThis.uid = 'owner';
assert.equal((await setup()).status, 400);
ready = true;
assert.equal((await setup()).status, 200);
assert.ok(!sql.prepare('SELECT sealed FROM billing_vault').get().sealed.includes(key));
const active = await state();
assert.equal(active.available, true);
assert.ok(!JSON.stringify(active).includes(key));
console.log('Owner setup, encrypted storage, access checks and key redaction passed.');
sql.close();
