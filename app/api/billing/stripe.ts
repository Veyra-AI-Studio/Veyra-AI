import { env } from 'cloudflare:workers';
import Stripe from 'stripe';
import { defaultsUSD, names, type Paid, type Prices, type Tier } from '../../plans';
import { studio } from '../service';

type Member = {
  member: string;
  customer: string | null;
  plan: Tier;
  status: string;
  period_end: number;
  cancel: number;
  checked: number;
  locked: number;
  session: string | null;
  subscription: string | null;
};
const app = 'veyra-selfhost';
export const now = () => Math.floor(Date.now() / 1000);
export const db = () => env.DB!;
export const live = (s?: string) => s === 'active';
export const managed = (s?: string) =>
  !!s && !['none', 'canceled', 'incomplete_expired'].includes(s);
const runtime = env as typeof env & {
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  BILLING_VAULT_KEY?: string;
  STRIPE_ACCOUNT_ID?: string;
};
const accountId = runtime.STRIPE_ACCOUNT_ID;
const variableKey = () => runtime.STRIPE_SECRET_KEY?.trim() || '';
const isTest = () => /^[rs]k_test_/.test(variableKey());
const bytes = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
const encode = (value: Uint8Array) => btoa(String.fromCharCode(...value));
async function vaultKey() {
  return crypto.subtle.importKey(
    'raw',
    bytes(runtime.BILLING_VAULT_KEY!),
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt'],
  );
}
async function readKey() {
  if (variableKey() || !runtime.BILLING_VAULT_KEY) return variableKey();
  const saved = await db()
    .prepare('SELECT sealed FROM billing_vault WHERE id=1')
    .first<{ sealed: string }>();
  if (!saved) return '';
  const [iv, data] = saved.sealed.split('.');
  return new TextDecoder().decode(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(iv) }, await vaultKey(), bytes(data)),
  );
}
export async function service() {
  const signing = runtime.STRIPE_WEBHOOK_SECRET?.trim() || '';
  const key = await readKey();
  const canConnect =
    !!accountId && !!runtime.BILLING_VAULT_KEY && !variableKey() && signing.startsWith('whsec_');
  return {
    key,
    signing,
    canConnect,
    test: isTest(),
    configured: signing.startsWith('whsec_') && /^[rs]k_(test|live)_/.test(key),
  };
}
export async function connect(key: string) {
  if (!(await service()).canConnect || !/^rk_live_[A-Za-z0-9]{12,}$/.test(key)) return false;
  const api = new Stripe(key, {
    httpClient: Stripe.createFetchHttpClient(),
    maxNetworkRetries: 0,
    timeout: 9000,
    telemetry: false,
  });
  const account = await api.accounts.retrieveCurrent();
  if (account.id !== accountId || !account.charges_enabled || !account.details_submitted)
    return false;
  await Promise.all([
    api.prices.list({ limit: 1 }),
    api.subscriptions.list({ limit: 1 }),
    api.billingPortal.configurations.list({ limit: 1 }),
  ]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await vaultKey(),
    new TextEncoder().encode(key),
  );
  await db()
    .prepare(
      'INSERT INTO billing_vault(id,sealed) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET sealed=excluded.sealed',
    )
    .bind(encode(iv) + '.' + encode(new Uint8Array(cipher)))
    .run();
  checkedUntil = 0;
  return true;
}
export class BillingError extends Error {}
export async function client() {
  const { configured, key } = await service();
  if (!configured) throw new BillingError('Online checkout is not available yet.');
  return new Stripe(key, {
    httpClient: Stripe.createFetchHttpClient(),
    maxNetworkRetries: 1,
    timeout: 9000,
    telemetry: false,
  });
}
let checkedUntil = 0,
  enabled = false;
export async function accepting() {
  if (!(await service()).configured) return false;
  if (isTest()) return true;
  if (checkedUntil > now()) return enabled;
  try {
    const account = await (await client()).accounts.retrieveCurrent();
    enabled = account.charges_enabled && account.details_submitted && account.id === accountId;
    checkedUntil = now() + 60;
  } catch {
    enabled = false;
  }
  return enabled;
}
export async function pricing() {
  return (
    (await db().prepare('SELECT standard,plus FROM prices WHERE id=1').first<Prices>()) || defaultsUSD
  );
}
export const memberId = (uid: string) => uid + (isTest() ? '/test' : '/live');
export const getMember = (id: string) =>
  db().prepare('SELECT * FROM memberships WHERE member=?').bind(id).first<Member>();
export const effective = (row: Member | null): Tier =>
  row && live(row.status) && row.period_end > now() ? row.plan : 'free';

async function digest(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 36);
}
async function remember(ref: string, stripeId: string, cents: number, tier: string) {
  await db()
    .prepare('INSERT OR IGNORE INTO billing_catalog(ref,stripe_id,cents,tier) VALUES (?,?,?,?)')
    .bind(ref, stripeId, cents, tier)
    .run();
}
export async function refresh(row: Member, eventId?: string) {
  if (!row.customer) return row;
  const stamp = Math.max(Date.now(), row.checked + 1),
    stripe = await client(),
    owner = await digest(app + row.member);
  const { data } = await stripe.subscriptions.list({
    customer: row.customer,
    status: 'all',
    limit: 20,
    expand: ['data.latest_invoice'],
  });
  const relevant = data.filter(
    (s) =>
      s.customer === row.customer &&
      s.metadata?.app === app &&
      s.metadata.account === owner &&
      managed(s.status),
  );
  const sub = relevant.find((s) => live(s.status)) || relevant[0];
  const item = sub?.items.data[0],
    p = item?.price,
    tier = p?.metadata?.tier;
  const saved = p
    ? await db()
        .prepare('SELECT cents,tier FROM billing_catalog WHERE stripe_id=?')
        .bind(p.id)
        .first<{ cents: number; tier: string }>()
    : null;
  const valid =
    saved &&
    saved.tier === tier &&
    saved.cents === p.unit_amount &&
    (tier === 'standard' || tier === 'plus') &&
    p.metadata?.app === app &&
    p.recurring?.interval === 'month' &&
    p.recurring.interval_count === 1 &&
    p.currency === 'usd' &&
    item.quantity === 1 &&
    sub.items.data.length === 1;
  const invoice = sub?.latest_invoice;
  const paid =
    invoice &&
    typeof invoice !== 'string' &&
    invoice.status === 'paid' &&
    invoice.customer === row.customer;
  const periodEnd = Math.min(item?.current_period_end || 0, sub?.cancel_at || Infinity);
  const plan = valid && live(sub.status) && paid ? tier : 'free';
  const statements = [
    db()
      .prepare(
        'UPDATE memberships SET subscription=?,plan=?,status=?,period_end=?,cancel=?,checked=? WHERE member=? AND customer=? AND checked<?',
      )
      .bind(
        sub?.id || null,
        plan,
        sub?.status || 'none',
        periodEnd,
        sub?.cancel_at_period_end || sub?.cancel_at ? 1 : 0,
        stamp,
        row.member,
        row.customer,
        stamp,
      ),
  ];
  if (eventId)
    statements.push(
      db()
        .prepare('INSERT OR IGNORE INTO stripe_events(id,processed) VALUES(?,?)')
        .bind(eventId, now()),
    );
  await db().batch(statements);
  return (await getMember(row.member))!;
}
export async function membership(uid: string, force = false) {
  const row = await getMember(memberId(uid));
  if (
    row?.customer &&
    (await service()).configured &&
    ((force && Date.now() - row.checked > 1500) || row.checked < Date.now() - 180000)
  ) {
    try {
      return { row: await refresh(row), issue: false };
    } catch {
      return { row, issue: true };
    }
  }
  return { row, issue: false };
}
export async function access(uid: string, preview: string | null) {
  if ((preview === 'standard' || preview === 'plus') && (await studio(uid)).admin) return preview;
  return effective((await membership(uid)).row);
}
async function price(stripe: Stripe, tier: Paid, cents: number, name: string) {
  const ref = [app, await digest(name), tier, cents].join('_');
  const { data } = await stripe.prices.list({ active: true, lookup_keys: [ref] });
  const p =
    data[0] ||
    (await stripe.prices.create(
      {
        product_data: { name: name + ' ' + names[tier] },
        currency: 'usd',
        unit_amount: cents,
        recurring: { interval: 'month' },
        lookup_key: ref,
        metadata: { tier, app },
      },
      { idempotencyKey: 'price-' + ref },
    ));
  if (
    p.unit_amount !== cents ||
    p.currency !== 'usd' ||
    p.recurring?.interval !== 'month' ||
    p.recurring.interval_count !== 1 ||
    p.metadata?.tier !== tier ||
    p.metadata?.app !== app ||
    typeof p.product !== 'string'
  )
    throw Error();
  await remember((isTest() ? 'test/' : 'live/') + ref, p.id, cents, tier);
  return { id: p.id, product: p.product };
}
async function catalog(stripe: Stripe, name: string, prices: Prices) {
  const [standard, plus] = await Promise.all([
    price(stripe, 'standard', prices.standard, name),
    price(stripe, 'plus', prices.plus, name),
  ]);
  const key = await digest(standard.id + '|' + plus.id);
  const saved = await db()
    .prepare('SELECT stripe_id FROM billing_catalog WHERE ref=?')
    .bind('portal/' + key)
    .first<{ stripe_id: string }>();
  if (saved) return { standard, plus, portal: saved.stripe_id };
  const portal = await stripe.billingPortal.configurations.create(
    {
      business_profile: { headline: 'Manage your ' + name + ' membership' },
      features: {
        invoice_history: { enabled: true },
        payment_method_update: { enabled: true },
        subscription_cancel: { enabled: true, mode: 'at_period_end' },
        subscription_update: {
          enabled: true,
          default_allowed_updates: ['price'],
          proration_behavior: 'always_invoice',
          products: [
            { product: standard.product, prices: [standard.id] },
            { product: plus.product, prices: [plus.id] },
          ],
        },
      },
      metadata: { catalog: key },
    },
    { idempotencyKey: 'portal-' + key },
  );
  await remember('portal/' + key, portal.id, 0, 'portal');
  return { standard, plus, portal: portal.id };
}
export async function checkout(
  uid: string,
  origin: string,
  tier: Paid | 'portal',
  quoted?: number,
  target?: Tier,
) {
  const member = memberId(uid),
    time = now(),
    stripe = await client();
  if (tier !== 'portal' && !(await accepting()))
    throw new BillingError('Stripe activation is still pending.');
  await db().prepare('INSERT OR IGNORE INTO memberships(member) VALUES(?)').bind(member).run();
  const lock = time + 240;
  const row = await db()
    .prepare('UPDATE memberships SET locked=? WHERE member=? AND locked<=? RETURNING *')
    .bind(lock, member, time)
    .first<Member>();
  if (!row) throw new BillingError('A billing request is already in progress. Try again shortly.');
  try {
    const prices = await pricing();
    if (tier !== 'portal' && quoted !== prices[tier])
      throw new BillingError('The price has changed. Reopen Plans to review the current price.');
    const { brand } = await studio(uid);
    const ref = await digest(app + member);
    if (tier === 'portal' && !row.customer) throw new BillingError('No billing account yet.');
    const products = await catalog(stripe, brand.name, prices);
    if (!row.customer) {
      const c = await stripe.customers.create(
        { metadata: { account: ref, app } },
        { idempotencyKey: 'customer-' + ref },
      );
      row.customer = c.id;
      await db()
        .prepare('UPDATE memberships SET customer=? WHERE member=?')
        .bind(c.id, member)
        .run();
    }
    const customer = row.customer;
    const portal = async () =>
      (
        await stripe.billingPortal.sessions.create({
          customer,
          configuration: products.portal,
          return_url: origin + '/?plans=billing',
        })
      ).url;
    if (tier === 'portal' && target && row.subscription) {
      const sub = await stripe.subscriptions.retrieve(row.subscription);
      if (
        sub.customer !== customer ||
        sub.metadata.app !== app ||
        sub.metadata.account !== ref ||
        sub.items.data.length !== 1
      )
        throw Error();
      const item = sub.items.data[0];
      if (sub.status !== 'active' || sub.cancel_at_period_end) return await portal();
      if (target !== 'free' && quoted !== prices[target])
        throw new BillingError('Prices changed. Refresh Plans and try again.');
      const session = await stripe.billingPortal.sessions.create({
        customer,
        configuration: products.portal,
        return_url: origin + '/?plans=billing',
        flow_data:
          target === 'free'
            ? { type: 'subscription_cancel', subscription_cancel: { subscription: sub.id } }
            : {
                type: 'subscription_update_confirm',
                subscription_update_confirm: {
                  subscription: sub.id,
                  items: [{ id: item.id, price: products[target].id, quantity: 1 }],
                },
              },
      });
      return session.url;
    }
    if (tier === 'portal') return await portal();
    if (row.session) {
      const prev = await stripe.checkout.sessions.retrieve(row.session);
      if (prev.customer !== customer) throw Error();
      if (prev.status === 'open') {
        if (prev.metadata?.tier === tier && prev.metadata.amount === String(quoted) && prev.url)
          return prev.url;
        await stripe.checkout.sessions.expire(prev.id, {}, { idempotencyKey: 'expire-' + prev.id });
      }
    }
    const current = await refresh(row);
    if (managed(current.status)) return await portal();
    const session = await stripe.checkout.sessions.create(
      {
        mode: 'subscription',
        ui_mode: 'hosted_page',
        origin_context: 'web',
        integration_identifier: 'hosted_web_0001',
        customer,
        line_items: [{ price: products[tier].id, quantity: 1 }],
        metadata: { tier, amount: String(quoted), app },
        subscription_data: { billing_mode: { type: 'flexible' }, metadata: { app, account: ref } },
        client_reference_id: ref,
        success_url: origin + '/?plans=success',
        cancel_url: origin + '/?plans=cancel',
      },
      {
        idempotencyKey: 'checkout-' + ref + '-' + products[tier].id + '-' + (row.session || 'new'),
      },
    );
    await db()
      .prepare('UPDATE memberships SET session=? WHERE member=?')
      .bind(session.id, member)
      .run();
    if (!session.url) throw Error();
    return session.url;
  } finally {
    await db()
      .prepare('UPDATE memberships SET locked=0 WHERE member=? AND locked=?')
      .bind(member, lock)
      .run();
  }
}
