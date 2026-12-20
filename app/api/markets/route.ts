import { identity, json } from '../service';
import { access } from '../billing/stripe';
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const uid = await identity();
  if (!uid) return json({ error: 'Sign in first.' }, 401);
  const tier = await access(uid, req.headers.get('x-plan-preview'));
  const q = new URL(req.url).searchParams;
  if (tier === 'free' || (q.get('max') === '1' && tier !== 'plus'))
    return json({ error: 'Upgrade required.' }, 403);
  if (q.has('check')) return json({ tier });
  const days = tier === 'plus' ? 90 : 30;
  const from = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  try {
    const r = await fetch(
      'https://api.frankfurter.dev/v2/rates?base=USD&quotes=EUR,GBP,JPY,CAD,AUD,CHF&from=' + from,
      { signal: AbortSignal.timeout(12000) },
    );
    if (!r.ok) throw Error();
    const rows = (await r.json()) as Array<{
      date: string;
      quote: string;
      rate: number;
    }>;
    if (!Array.isArray(rows) || !rows.length) throw Error();
    return json({ tier, rows });
  } catch {
    return json({ error: 'Daily reference rates unavailable. Try again later.' }, 503);
  }
}
