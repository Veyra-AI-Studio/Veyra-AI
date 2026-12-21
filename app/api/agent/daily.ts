import { env } from 'cloudflare:workers';
import { z } from 'zod';
import { current } from '../../auth';
import { body, credentials, identity, json } from '../service';
import { looksSensitive } from '../../shared';
import { POST as chat } from '../chat/route';
import { workspace } from './store';

const db = env.DB!;
const enabled = () => (env as typeof env & {VEYRA_DAILY_TASKS?:string}).VEYRA_DAILY_TASKS === 'true' && !!credentials().key;
const active = new Map<string,AbortController>();
const schema = z.union([
  z.strictObject({ action:z.literal('create'), consent:z.literal(true),
    prompt:z.string().trim().min(1).max(500).refine(value => !looksSensitive(value) && value.isWellFormed()) }),
  z.strictObject({ action:z.enum(['pause','resume','delete']), id:z.string().uuid() }),
]);

function list(key:string) {
  const tasks = db.prepare('SELECT id,prompt,due,paused,output,log FROM daily_tasks WHERE agent_key=? ORDER BY due')
    .bind(key).all().results.map(row => ({...row,log:JSON.parse(row.log)}));
  return json({enabled:enabled(), tasks});
}

export async function GET(req:Request) {
  const owner = await identity();
  if (!owner) return json({},401);
  const agent = workspace(owner,new URL(req.url).searchParams.get('id') || '');
  return agent ? list(agent.key) : json({},404);
}

export async function POST(req:Request) {
  const owner = await identity();
  if (!owner) return json({},401);
  if (req.headers.get('origin') !== new URL(req.url).origin) return json({},403);
  const parsed = schema.safeParse(await body(req,4096));
  if (!parsed.success) return json({error:'Confirm a short task without credentials.'},400);
  const agent = workspace(owner,new URL(req.url).searchParams.get('id') || '');
  if (!agent) return json({},404);
  const data = parsed.data;
  if ((data.action === 'create' || data.action === 'resume') && !enabled())
    return json({error:'Daily tasks are disabled.'},403);
  if (data.action === 'create') {
    const row = db.prepare(`INSERT INTO daily_tasks(id,owner,agent_key,prompt,due)
      SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM daily_tasks WHERE owner=?)<2 RETURNING id`)
      .bind(crypto.randomUUID(),owner,agent.key,data.prompt,Date.now(),owner).first();
    if (!row) return json({error:'Limit two daily tasks per account, including paused tasks.'},409);
  } else {
    const query = data.action === 'delete' ? 'DELETE FROM daily_tasks' :
      data.action === 'pause' ? 'UPDATE daily_tasks SET paused=1,lease=NULL' : 'UPDATE daily_tasks SET paused=0';
    const row = db.prepare(query+' WHERE id=? AND agent_key=? RETURNING id').bind(data.id,agent.key).first();
    if (!row) return json({error:'Task unavailable.'},404);
    if (data.action !== 'resume') active.get(data.id)?.abort();
  }
  return list(agent.key);
}

// Reserve the next day before contacting a paid provider. Never replay an ambiguous charge.
export async function tick(accounts:Map<string,string>) {
  if (!enabled() || active.size) return;
  const at = Date.now();
  const lease = crypto.randomUUID();
  const task = db.prepare(`UPDATE daily_tasks SET lease=?,due=? WHERE id=(
    SELECT id FROM daily_tasks WHERE paused=0 AND due<=? ORDER BY due,id LIMIT 1
  ) RETURNING *`).bind(lease,at+86400000,at).first();
  if (!task) return;
  const controller = new AbortController();
  active.set(task.id,controller);
  let status = 'Failed', output:string|null = null;
  try {
    const agentId = task.agent_key === task.owner ? undefined : task.agent_key.slice(task.owner.length+1);
    if (!accounts.has(task.owner) || workspace(task.owner,agentId || '')?.key !== task.agent_key) {
      status = 'Access removed';
    } else {
      const request = new Request('https://veyra.invalid/api/chat',{
        method:'POST', headers:{'Content-Type':'application/json'}, signal:controller.signal,
        body:JSON.stringify({agent:true,agentId,privateAgentRun:true,style:'Balanced',
          messages:[{role:'user',content:task.prompt}]}),
      });
      const response = await current.run(task.owner,()=>chat(request));
      if (response.status === 429) status = 'Quota reached';
      if (response.ok) {
        const result = await response.json();
        if (typeof result.text === 'string' && result.text.trim() && !looksSensitive(result.text)) {
          output = result.text.slice(0,12000);
          status = 'Completed';
        }
      }
    }
  } finally {
    active.delete(task.id);
    const log = JSON.stringify([{at,status},...JSON.parse(task.log)].slice(0,14));
    db.prepare('UPDATE daily_tasks SET output=?,log=?,lease=NULL,paused=? WHERE id=? AND lease=?')
      .bind(output,log,Number(status === 'Access removed'),task.id,lease).run();
  }
}
