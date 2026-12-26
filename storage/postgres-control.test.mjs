import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { memberAuth } from '../accounts.mjs';
import { createPostgresControl, controlConfig } from './postgres-control.mjs';
import { reserveHostedTest, hostedTestUsage } from '../agents/hosted-test-providers.mjs';

// PGlite executes PostgreSQL SQL on an embedded engine; it is not a live TLS
// connection test. Adapt its result shape to pg without mocking SQL behavior.
const poolFor = db => {
  const query = async (sql,args) => {
    const r = await db.query(sql,args);
    return {rows:r.rows,rowCount:r.affectedRows ?? r.rows.length};
  };
  return {query,connect:async()=>({query,release(){}})};
};
const schema='veyra_preview';
const fixture = { VEYRA_HOSTED_TEST_PROVIDERS:'groq', GROQ_API_KEY:'synthetic-test-key', GROQ_TEST_MODELS:'mock-model', GROQ_TEST_MAX_COST_MICROS:'1000', RENDER_EXTERNAL_URL:'https://preview.example' };

test('durability is opt-in; unsafe or shared namespace and unverified TLS rejected', () => {
  assert.equal(controlConfig({DB_HOST:'example.org'}),null);
  const env={VEYRA_DURABLE_CONTROL:'true',VEYRA_CONTROL_SCHEMA:schema,DB_HOST:'localhost',DB_PORT:'5432',DB_NAME:'test',DB_USER:'app',DB_PASSWORD:'synthetic-test-password',DB_SSL:'true',DB_CA_CERT:'-----BEGIN CERTIFICATE-----\\nend'};
  const config=controlConfig(env);
  assert.equal(config.schema,schema);
  assert.equal(config.connection.ssl.rejectUnauthorized,true);
  assert.match(config.connection.ssl.ca,/\n/);
  for (const override of [{DB_SSL:'false'},{DB_CA_CERT:''},{VEYRA_CONTROL_SCHEMA:'veyra_control'},{VEYRA_CONTROL_SCHEMA:'x;DROP SCHEMA public'},{DB_HOST:'https://evil.example'},{DB_PORT:'0'}]) assert.throws(()=>controlConfig({...env,...override}),/verified TLS/);
});

test('accounts, sessions and provider quotas survive database reopen; separate schema untouched', async () => {
  const path=mkdtempSync(join(tmpdir(),'veyra-pg-'));
  let db;
  try {
    db=await PGlite.create(path);
    await db.exec('CREATE SCHEMA veyra_control; CREATE SCHEMA veyra_preview; CREATE SCHEMA veyra_other; CREATE TABLE veyra_control.sentinel (value TEXT); INSERT INTO veyra_control.sentinel VALUES(\'unchanged\')');
    let store=await createPostgresControl(poolFor(db),schema);
    assert.equal(await store.createMember('member_one','alice','salt','hash',1),true);
    assert.equal(await store.createMember('member_duplicate','alice','salt','hash',1),false);
    assert.deepEqual(await store.memberByName('alice'),{id:'member_one',username:'alice',salt:'salt',hash:'hash'});
    await store.startSession(null,'member_one','hash','token_1',10,100);
    await store.startSession('token_1','member_one','hash','token_2',20,100);
    assert.equal(await store.session('token_1'),null);
    assert.equal((await store.session('token_2')).owner,'member_one');
    const now = 1_800_000_000_000;
    assert.equal(await reserveHostedTest({...fixture,CONTROL:store},'member_one','groq',now,'mock-model'),true);
    assert.equal(await reserveHostedTest({...fixture,CONTROL:store},'member_one','groq',now,'mock-model'),true);
    await db.close(); db=await PGlite.create(path);
    store=await createPostgresControl(poolFor(db),schema);
    assert.equal((await store.memberById('member_one')).username,'alice');
    assert.equal((await store.session('token_2')).owner,'member_one');
    const counters=await hostedTestUsage({...fixture,CONTROL:store},'member_one',now);
    assert.deepEqual(counters.minute,{used:2,max:2,remaining:0,resetAt:now+60000});
    assert.equal(counters.day.used,2);
    assert.equal(counters.estimatedCostMicros.used,2000);
    assert.equal(counters.outputTokensPerRequest,512);
    const unrelated=await hostedTestUsage({...fixture,CONTROL:store},'member_other',now);
    assert.equal(unrelated.day.used,0);
    assert.equal(unrelated.estimatedCostMicros.used,0);
    const later=await hostedTestUsage({...fixture,CONTROL:store},'member_one',now+86400000);
    assert.equal(later.day.used,0);assert.equal(later.estimatedCostMicros.used,0);
    assert.equal(await reserveHostedTest({...fixture,CONTROL:store},'member_one','groq',now,'mock-model'),false);
    assert.equal(await reserveHostedTest({...fixture,CONTROL:store},'member_one','groq',now+60_000,'mock-model'),true);
    await store.revokeSession('token_2');
    assert.equal(await store.session('token_2'),null);
    const other=await createPostgresControl(poolFor(db),'veyra_other');
    assert.equal(await other.memberByName('alice'),null);
    assert.deepEqual((await db.query('SELECT value FROM veyra_control.sentinel')).rows,[{value:'unchanged'}]);
    assert.equal(await store.reserve('period',100,2,2),true);
    assert.equal(await store.reserve('period',99,1,2),false);
    assert.equal(await store.reserve('period',101,1,2),true);
    assert.equal(await store.reserve('bad',101,3,2),false);
  } finally { if(db) await db.close(); rmSync(path,{recursive:true,force:true}); }
});

test('Render hosted test reservations fail closed without durable control', async () => {
  assert.equal(await reserveHostedTest(fixture,'member_one','groq',Date.now(),'mock-model'),false);
});


test('real memberAuth HTTP login and logout use the durable store across reopen', async () => {
  const path=mkdtempSync(join(tmpdir(),'veyra-auth-pg-'));
  let db, server, auth, origin;
  const password='test-only-strong-password', invite='test-only-preview-invite';
  const env={VEYRA_REGISTRATION_ENABLED:'true',VEYRA_REGISTRATION_PREVIEW:'true',VEYRA_REGISTRATION_INVITE:invite};
  try {
    db=await PGlite.create(path);
    await db.exec('CREATE SCHEMA veyra_preview');
    const store=await createPostgresControl(poolFor(db),schema);
    server=createServer(async (req,res)=>{
      try {
        const owner=await auth.signedIn(req);
        if(!await auth.handle(req,res,new URL(req.url,origin),owner)) {
          res.statusCode=owner?200:401;
          res.end(owner?await auth.username(owner):'');
        }
      } catch {res.statusCode=500;res.end();}
    });
    server.listen(0,'127.0.0.1'); await once(server,'listening');
    origin='http://127.0.0.1:'+server.address().port;
    auth=memberAuth({store,env,accounts:new Map(),origin});
    const post=(path,fields,cookie='')=>fetch(origin+path,{method:'POST',redirect:'manual',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(fields)});
    const get=cookie=>fetch(origin+'/account',{headers:{Cookie:cookie}});
    const registered=await post('/register',{username:'tester',password,confirm:password,invite,agree:'yes'});
    assert.equal(registered.status,303);
    const cookie=registered.headers.getSetCookie()[0].split(';')[0];
    const owner=await store.memberByName('tester'); assert.ok(owner.hash && owner.hash!==password);
    assert.equal(await (await get(cookie)).text(),'tester');
    await db.close(); db=await PGlite.create(path);
    auth=memberAuth({store:await createPostgresControl(poolFor(db),schema),env,accounts:new Map(),origin});
    assert.equal(await (await get(cookie)).text(),'tester');
    assert.equal((await post('/login',{username:'tester',password:'wrong-password'})).status,401);
    const login=await post('/login',{username:'tester',password}); assert.equal(login.status,303);
    const loginCookie=login.headers.getSetCookie()[0].split(';')[0];
    assert.equal(await (await get(loginCookie)).text(),'tester');
    assert.equal((await post('/logout',{},loginCookie)).status,303);
    assert.equal((await get(loginCookie)).status,401);
  } finally {
    if(server) { server.closeAllConnections(); await new Promise(resolve=>server.close(resolve)); }
    if(db) await db.close(); rmSync(path,{recursive:true,force:true});
  }
});

test('synthetic backup restores identity and quotas into an isolated database without modifying the source',async()=>{
  let source, recovered;
  try {
    source=await PGlite.create();
    await source.exec("CREATE SCHEMA veyra_preview; CREATE SCHEMA veyra_control; CREATE TABLE veyra_control.sentinel(value TEXT); INSERT INTO veyra_control.sentinel VALUES('synthetic')");
    const original=await createPostgresControl(poolFor(source),schema);
    const time=1_800_000_000_000;
    assert.equal(await original.createMember('member_backup','backup_user','synthetic-salt','synthetic-hash',time),true);
    await original.startSession(null,'member_backup','synthetic-hash','synthetic-token-hash',time,time+86400000);
    assert.equal(await reserveHostedTest({...fixture,CONTROL:original},'member_backup','groq',time,'mock-model'),true);
    const archive=await source.dumpDataDir('gzip');
    assert.ok(archive.size>0);
    await original.revokeSession('synthetic-token-hash');
    assert.equal(await reserveHostedTest({...fixture,CONTROL:original},'member_backup','groq',time,'mock-model'),true);
    // Never restore into a running database. This isolated embedded snapshot is
    // synthetic and is deliberately separate from provider backup mechanisms.
    recovered=await PGlite.create({loadDataDir:archive});
    const restored=await createPostgresControl(poolFor(recovered),schema);
    assert.deepEqual(await restored.memberByName('backup_user'),{id:'member_backup',username:'backup_user',salt:'synthetic-salt',hash:'synthetic-hash'});
    assert.equal((await restored.session('synthetic-token-hash')).owner,'member_backup');
    assert.equal((await hostedTestUsage({...fixture,CONTROL:restored},'member_backup',time)).minute.used,1);
    assert.equal(await original.session('synthetic-token-hash'),null);
    assert.equal((await hostedTestUsage({...fixture,CONTROL:original},'member_backup',time)).minute.used,2);
    // A restored backup can revive previously revoked sessions and lose later
    // budget debits. Recovery requires session invalidation and disabled spending.
    await recovered.exec('DELETE FROM veyra_preview.member_sessions');
    assert.equal(await restored.session('synthetic-token-hash'),null);
    assert.deepEqual((await recovered.query('SELECT value FROM veyra_control.sentinel')).rows,[{value:'synthetic'}]);
    assert.deepEqual((await source.query('SELECT value FROM veyra_control.sentinel')).rows,[{value:'synthetic'}]);
  } finally { await recovered?.close(); await source?.close(); }
});
