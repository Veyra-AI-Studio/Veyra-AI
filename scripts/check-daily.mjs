import assert from 'node:assert/strict';
import { mkdtempSync, symlinkSync, cpSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import './mock-agent-provider.mjs';

const dir = mkdtempSync(join(tmpdir(),'veyra-tasks-'));
const root = process.cwd();
if (process.platform === 'win32') cpSync(resolve('drizzle'),join(dir,'drizzle'),{recursive:true});
else symlinkSync(resolve('drizzle'),join(dir,'drizzle'),'dir');
process.chdir(dir);
process.env.OPENAI_API_KEY='fake-agent-test-key';
process.env.VEYRA_DAILY_TASKS='true';
try {
  const { env, daily, current, agent } = await import('../dist/api.mjs');
  const accounts = new Map([['user',true]]);
  function request(data,owner='user',id='',origin='https://example.org') {
    const req = new Request('https://example.org/api/agent/daily?id='+id, data ?
      {method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)} : {});
    return current.run(owner,()=>data ? daily.POST(req) : daily.GET(req));
  }
  const task = {action:'create',prompt:'Calculate six times seven.',consent:true};
  assert.equal((await request({...task,consent:false})).status,400);
  assert.equal((await request(task,'user','','https://other.example')).status,403);
  assert.equal((await request({...task,prompt:'ghp_'+'x'.repeat(30)})).status,400);
  assert.equal((await request(task,'user',crypto.randomUUID())).status,404);
  const [created] = (await (await request(task)).json()).tasks;
  const action = op => ({action:op,id:created.id});
  const read = async () => (await (await request()).json()).tasks;
  assert.equal((await request(action('delete'),'other')).status,404);
  assert.deepEqual((await (await request(undefined,'other')).json()).tasks,[]);
  await request(action('pause'));
  await daily.tick(accounts);
  assert.deepEqual((await read())[0].log,[]);
  await request(action('resume'));
  await Promise.all([daily.tick(accounts),daily.tick(accounts)]);
  await daily.tick(accounts);
  const [finished] = await read();
  assert.equal(finished.log.length,1);
  assert.equal(finished.log[0].status,'Completed');
  assert.equal(finished.output,'The result is 42.');
  assert.ok(finished.due>Date.now());
  await request(task);
  assert.equal((await request(task)).status,409);
  await daily.tick(new Map());
  assert.ok((await read()).some(row=>row.paused && row.log[0].status==='Access removed'));
  await request(action('delete'));
  assert.equal((await read()).length,1);
  env.VEYRA_DAILY_TASKS='false';
  assert.equal((await request(task)).status,403);
  console.log('Recurring agent consent, tenant isolation, quotas, execution, deduplication, pause and deletion passed.');
} finally {
  process.chdir(root);
  rmSync(dir,{recursive:true,force:true});
}
