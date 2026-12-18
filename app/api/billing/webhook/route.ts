import Stripe from 'stripe';
import { json } from '../../service';
import { db, service, refresh, getMember } from '../stripe';

export async function POST(req: Request) {
  const { configured, test, signing } = await service();
  if (!signing) return json({ error: 'Webhook inactive.' }, 503);
  if (Number(req.headers.get('content-length')) > 1000000) return json({}, 413);
  const raw = await req.text();
  let event: Stripe.Event;
  try {
    event = await Stripe.webhooks.constructEventAsync(
      raw,
      req.headers.get('stripe-signature') || '',
      signing,
      300,
      Stripe.createSubtleCryptoProvider(),
    );
  } catch {
    return json({}, 400);
  }
  const object = event.data.object as {
    customer?: string;
    payment_status?: string;
    metadata?: Record<string, string>;
  };
  const customer = object.customer;
  if (
    event.livemode !== !test ||
    !customer ||
    typeof customer !== 'string' ||
    !/^(customer\.subscription\.|checkout\.session\.|invoice\.)/.test(event.type)
  )
    return json({ ignored: true });
  if (event.type.startsWith('checkout.session.') && object.payment_status !== 'paid')
    return json({ pending: true });
  if (await db().prepare('SELECT id FROM stripe_events WHERE id=?').bind(event.id).first())
    return json({ received: true });
  const mapping = await db()
    .prepare('SELECT member FROM memberships WHERE customer=?')
    .bind(customer)
    .first<{ member: string }>();
  if (!mapping)
    return object.metadata?.app === 'veyra-selfhost' ? json({}, 503) : json({ ignored: true });
  if (!configured) return json({}, 503);
  const member = await getMember(mapping.member);
  if (!member) return json({}, 503);
  try {
    await refresh(member, event.id);
  } catch {
    return json({}, 503);
  }
  return json({ received: true });
}
