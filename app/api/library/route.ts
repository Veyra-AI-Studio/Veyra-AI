import { z } from 'zod';
import { limits } from '../../plans';
import { json, identity, body } from '../service';
import { access, db } from '../billing/stripe';
export const dynamic = 'force-dynamic';
async function account(req: Request) {
  const uid = await identity();
  if (!uid) return null;
  const tier = await access(uid, req.headers.get('x-plan-preview'));
  return { uid, tier };
}
async function all(uid: string) {
  return (
    await db()
      .prepare('SELECT id,kind,title,content FROM collection WHERE member=? ORDER BY saved DESC')
      .bind(uid)
      .all()
  ).results;
}
export async function GET(req: Request) {
  const a = await account(req);
  if (!a || a.tier === 'free') return json({ error: 'A paid plan is required.' }, 403);
  return json({ items: await all(a.uid), tier: a.tier });
}
const shape = z.union([
  z.object({ action: z.literal('remove'), id: z.string().uuid() }),
  z.object({
    action: z.literal('save'),
    id: z.string().uuid().optional(),
    kind: z.enum(['prompt', 'profile']),
    title: z.string().trim().min(1).max(60),
    content: z.string().trim().min(1).max(1200),
  }),
]);
export async function POST(req: Request) {
  const a = await account(req);
  if (!a || a.tier === 'free') return json({ error: 'A paid plan is required.' }, 403);
  const parsed = shape.safeParse(await body(req, 9000));
  if (!parsed.success) return json({ error: 'Check the name and text.' }, 400);
  const v = parsed.data;
  if (v.action === 'remove') {
    await db().prepare('DELETE FROM collection WHERE id=? AND member=?').bind(v.id, a.uid).run();
  } else if (v.id) {
    await db()
      .prepare('UPDATE collection SET title=?,content=?,saved=? WHERE id=? AND member=? AND kind=?')
      .bind(v.title, v.content, Date.now(), v.id, a.uid, v.kind)
      .run();
  } else {
    const r = await db()
      .prepare(
        'INSERT INTO collection (id,member,kind,title,content,saved) SELECT ?,?,?,?,?,? WHERE (SELECT count(*) FROM collection WHERE member=? AND kind=?)<?',
      )
      .bind(
        crypto.randomUUID(),
        a.uid,
        v.kind,
        v.title,
        v.content,
        Date.now(),
        a.uid,
        v.kind,
        limits[a.tier][v.kind],
      )
      .run();
    if (!r.meta.changes)
      return json(
        { error: 'You’ve reached this plan’s limit. Remove an item or change plans.' },
        409,
      );
  }
  return json({ items: await all(a.uid), tier: a.tier });
}
