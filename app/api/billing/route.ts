import { z } from 'zod';
import { signInPath } from '../../auth';
import { identity, studio, json, body } from '../service';
import {
  db,
  pricing,
  connect,
  service,
  accepting,
  BillingError,
  checkout,
  membership,
  effective,
  managed,
} from './stripe';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const uid = await identity(),
    admin = uid ? (await studio(uid)).admin : false;
  const { configured, test, signing, canConnect } = await service();
  const { row, issue } = uid
    ? await membership(uid, new URL(req.url).searchParams.get('refresh') === '1')
    : { row: null, issue: false };
  return json({
    admin,
    stripeSetup: admin,
    loggedIn: !!uid,
    tier: effective(row),
    prices: await pricing(),
    available: configured && (!test || admin) && (await accepting()),
    test: admin && test,
    hasCustomer: !!row?.customer,
    managed: managed(row?.status),
    cancel: !!row?.cancel,
    status: row?.status || 'none',
    issue,
    end: row?.period_end || 0,
    signin: signInPath(),
    ...(admin ? { webhook: !!signing, canConnect } : {}),
  });
}
const schema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('checkout'),
    tier: z.enum(['pro', 'max']),
    amount: z.number().int(),
  }),
  z.object({ action: z.literal('connect'), key: z.string().trim().max(300) }),
  z.object({
    action: z.literal('portal'),
    target: z.enum(['free', 'pro', 'max']).optional(),
    amount: z.number().int().optional(),
  }),
  z.object({
    action: z.literal('pricing'),
    pro: z.number().int().min(50).max(99999),
    max: z.number().int().min(50).max(99999),
  }),
]);
export async function POST(req: Request) {
  const uid = await identity();
  if (!uid) return json({ error: 'Sign in before managing your plan.' }, 401);
  const input = schema.safeParse(await body(req, 1000));
  if (!input.success) return json({ error: 'Check the plan and price.' }, 400);
  const v = input.data,
    admin = (await studio(uid)).admin;
  if (v.action === 'connect') {
    const url = new URL(req.url);
    if (!admin || url.protocol !== 'https:' || req.headers.get('origin') !== url.origin)
      return json({ error: 'Owner access over HTTPS is required.' }, 403);
    try {
      if (await connect(v.key)) return json({ connected: true });
    } catch {}
    return json(
      { error: 'Check your restricted live key, account status and Stripe permissions.' },
      400,
    );
  }
  if (v.action === 'pricing') {
    if (!admin) return json({ error: 'Only the owner can set prices.' }, 403);
    if (v.max <= v.pro) return json({ error: 'Set Max above the Pro price.' }, 400);
    await db()
      .prepare(
        'INSERT INTO prices(id,pro,max) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET pro=excluded.pro,max=excluded.max',
      )
      .bind(v.pro, v.max)
      .run();
    return json({ prices: await pricing() });
  }
  const cfg = await service();
  if (!cfg.configured || (cfg.test && !admin))
    return json({ error: 'Online checkout is not available yet.' }, 503);
  const origin = new URL(req.url).origin;
  if (req.headers.get('origin') && req.headers.get('origin') !== origin)
    return json({ error: 'Open the site and try again.' }, 403);
  const rate = await db()
    .prepare(
      'INSERT INTO quota (key,window,used) VALUES (?,?,1) ON CONFLICT(key) DO UPDATE SET used=CASE WHEN quota.window=excluded.window THEN quota.used+1 ELSE 1 END, window=excluded.window RETURNING used',
    )
    .bind('billing/' + uid, Math.floor(Date.now() / 60000))
    .first<{ used: number }>();
  if (!rate || rate.used > 6)
    return json({ error: 'Please wait a minute before trying again.' }, 429);
  try {
    const url =
      v.action === 'portal'
        ? await checkout(uid, origin, 'portal', v.amount, v.target)
        : await checkout(uid, origin, v.tier, v.amount);
    if (!/^https:\/\/(checkout|billing)\.stripe\.com\//.test(url)) throw Error();
    return json({ url });
  } catch (e) {
    return json(
      {
        error:
          e instanceof BillingError
            ? e.message
            : 'Couldn’t open Stripe. Please try again in a minute.',
      },
      502,
    );
  }
}
