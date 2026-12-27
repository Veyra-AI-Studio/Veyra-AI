import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createHash, scryptSync } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { memberAuth } from '../accounts.mjs';
import { createPostgresControl } from './postgres-control.mjs';
import { readLegacyMemberSnapshot, importLegacyMembersIntoRecovery, validateLegacyMembers } from './member-recovery.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const password='synthetic-only-password-for-test';
const salt='0'.repeat(32);
const row={id:'member_'+'1'.repeat(32), username:'synthetic_member',salt,
  hash:scryptSync(password,Buffer.from(salt,'hex'),32,{N:32768,r:8,p:3,maxmem:64*1024*1024}).toString('hex'),created:1700000000000};
const other={...row,id:'member_'+'2'.repeat(32),username:'synthetic_other'};
const oldToken='a'.repeat(64);
const schema='veyra_recovery_test';
const poolFor=db=>{
  const query=async(sql,args)=>{
    const result=await db.query(sql,args);
    return {rows:result.rows,rowCount:result.affectedRows ?? result.rows.length};
  };
  return {query,connect:async()=>({query,release(){}})};
};
const sourceSchema=readFileSync(new URL('../drizzle/0013_member_auth.sql',import.meta.url),'utf8');
function legacyFile(path,rows=[row]) {
  const db=new DatabaseSync(path);
  db.exec(sourceSchema);
  for(const r of rows) db.prepare('INSERT INTO member_accounts VALUES(?,?,?,?,?)').run(r.id,r.username,r.salt,r.hash,r.created);
  db.prepare('INSERT INTO member_sessions VALUES(?,?,?,?)').run(sha(oldToken),row.id,row.hash,Date.now()+86400000);
  db.exec("CREATE TABLE unrelated_private_record(value TEXT); INSERT INTO unrelated_private_record VALUES('synthetic unrelated');");
  db.close();
}

test('read-only legacy snapshot validation rejects malformed rows, collisions, journal sidecars and unknown schema',()=>{
  const folder=mkdtempSync(join(tmpdir(),'veyra-member-preflight-'));
  try {
    const source=join(folder,'backup.sqlite');
    legacyFile(source); const before=sha(readFileSync(source));
    assert.deepEqual(readLegacyMemberSnapshot(source,['owner_login']).map(r=>({...r})),[row]);
    assert.equal(sha(readFileSync(source)),before);
    assert.throws(()=>readLegacyMemberSnapshot(source,['SYNTHETIC_MEMBER']),/identity conflicts/);
    assert.throws(()=>readLegacyMemberSnapshot(source),/name list is required/);
    for(const bad of [{...row,id:'member_invalid'},{...row,username:'admin'},{...row,hash:'bad'}, {...row,salt:'bad'}, {...row,created:-1}, {...row,created:2.5}, {...row,unexpected:'sensitive'}])
      assert.throws(()=>validateLegacyMembers([bad],[]),/format is invalid/);
    assert.throws(()=>validateLegacyMembers([row,{...other,username:row.username}],[]),/identity conflicts/);
    assert.throws(()=>validateLegacyMembers([row,{...other,id:row.id}],[]),/identity conflicts/);
    assert.throws(()=>validateLegacyMembers(Array(101).fill(row),[]),/count/);
    writeFileSync(source+'-wal','synthetic journal');
    assert.throws(()=>readLegacyMemberSnapshot(source,[]),/without journal sidecars/);
    rmSync(source+'-wal');
    const wrong=join(folder,'wrong.sqlite'); const db=new DatabaseSync(wrong);
    db.exec('CREATE TABLE member_accounts(value TEXT)'); db.close();
    assert.throws(()=>readLegacyMemberSnapshot(wrong,[]),/supported legacy member schema/);
    const wal=join(folder,'wal.sqlite'); legacyFile(wal);
    const db2=new DatabaseSync(wal); db2.exec('PRAGMA journal_mode=WAL'); db2.close();
    assert.throws(()=>readLegacyMemberSnapshot(wal,[]),/DELETE journal mode|without journal sidecars/);
    assert.equal(sha(readFileSync(source)),before);
  } finally { rmSync(folder,{recursive:true,force:true}); }
});

test('synthetic legacy account can log in after durable import and restart; old session never survives',async()=>{
  const folder=mkdtempSync(join(tmpdir(),'veyra-member-recovery-'));
  let db, server;
  try {
    const source=join(folder,'backup.sqlite'), target=join(folder,'recovery-pg');
    legacyFile(source,[row,other]); const before=sha(readFileSync(source));
    db=await PGlite.create(target);
    await db.exec("CREATE SCHEMA veyra_recovery_test; CREATE SCHEMA veyra_control; CREATE TABLE veyra_control.sentinel(value TEXT); INSERT INTO veyra_control.sentinel VALUES('unchanged')");
    const result=await importLegacyMembersIntoRecovery(poolFor(db),schema,readLegacyMemberSnapshot(source,['owner_login']),['owner_login']);
    assert.equal(result.memberCount,2);
    await assert.rejects(importLegacyMembersIntoRecovery(poolFor(db),schema,[row],[]),/not empty/);
    assert.equal(await result.store.session(sha(oldToken)),null);
    assert.equal(await result.store.quotaUsed('synthetic-quota',1),0);
    assert.deepEqual((await db.query('SELECT COUNT(*)::INTEGER AS n FROM veyra_recovery_test.member_sessions')).rows,[{n:0}]);
    assert.deepEqual((await db.query('SELECT COUNT(*)::INTEGER AS n FROM veyra_recovery_test.hosted_test_quota')).rows,[{n:0}]);
    assert.equal(sha(readFileSync(source)),before);
    await db.close(); db=await PGlite.create(target);
    const store=await createPostgresControl(poolFor(db),schema);
    assert.equal((await store.memberByName(row.username)).id,row.id);
    assert.equal((await store.memberByName(other.username)).id,other.id);
    let auth,origin;
    server=createServer(async(req,res)=>{
      try {
        const owner=await auth.signedIn(req);
        if(!await auth.handle(req,res,new URL(req.url,origin),owner)) {
          res.statusCode=owner?200:401;res.end(owner?await auth.username(owner):'');
        }
      } catch {res.statusCode=500;res.end();}
    });
    server.listen(0,'127.0.0.1');await once(server,'listening');
    origin='http://127.0.0.1:'+server.address().port;
    auth=memberAuth({store,env:{VEYRA_REGISTRATION_ENABLED:'false'},accounts:new Map([['owner_login','synthetic-configured-password']]),origin});
    const post=(path,fields={},cookie='')=>fetch(origin+path,{method:'POST',redirect:'manual',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(fields)});
    const get=cookie=>fetch(origin+'/account',{headers:{Cookie:cookie}});
    assert.equal((await get('veyra_session='+oldToken)).status,401);
    assert.equal((await post('/register',{})).status,403);
    assert.equal((await post('/login',{username:row.username,password:'wrong-password'})).status,401);
    const login=await post('/login',{username:row.username,password}); assert.equal(login.status,303);
    const cookie=login.headers.getSetCookie()[0].split(';')[0];
    assert.equal(await (await get(cookie)).text(),row.username);
    assert.equal((await post('/logout',{},cookie)).status,303);
    assert.equal((await get(cookie)).status,401);
    assert.deepEqual((await db.query('SELECT value FROM veyra_control.sentinel')).rows,[{value:'unchanged'}]);
    assert.equal(sha(readFileSync(source)),before);
  } finally {
    if(server){server.closeAllConnections();await new Promise(done=>server.close(done));}
    await db?.close();rmSync(folder,{recursive:true,force:true});
  }
});

test('isolated import refuses reserved/nonempty targets and rolls back every row on failure',async()=>{
  let db;
  try {
    db=await PGlite.create();
    await db.exec('CREATE SCHEMA veyra_control; CREATE SCHEMA veyra_preview; CREATE SCHEMA veyra_recovery_empty; CREATE SCHEMA veyra_recovery_test');
    const pool=poolFor(db);
    for(const target of ['veyra_control','veyra_preview','veyra_recovery_bad;DROP SCHEMA public'])
      await assert.rejects(importLegacyMembersIntoRecovery(pool,target,[row],[]),/dedicated veyra_recovery/);
    const existing=await createPostgresControl(pool,schema);
    await existing.startSession(null,row.id,row.hash,'synthetic-token',1,10);
    await assert.rejects(importLegacyMembersIntoRecovery(pool,schema,[row],[]),/not empty/);
    assert.ok(await existing.session('synthetic-token'));
    await existing.revokeSession('synthetic-token');
    assert.equal(await existing.reserve('synthetic-quota',1,1,10),true);
    await assert.rejects(importLegacyMembersIntoRecovery(pool,schema,[row],[]),/not empty/);
    assert.equal(await existing.quotaUsed('synthetic-quota',1),1);
    const clean=await createPostgresControl(pool,'veyra_recovery_empty');
    await db.exec("ALTER TABLE veyra_recovery_empty.member_accounts ADD CONSTRAINT reject_other CHECK (username <> 'synthetic_other')");
    await assert.rejects(importLegacyMembersIntoRecovery(pool,'veyra_recovery_empty',[row,other],[]),/failed/);
    assert.equal(await clean.memberById(row.id),null);assert.equal(await clean.memberById(other.id),null);
    assert.deepEqual((await db.query('SELECT COUNT(*)::INTEGER AS n FROM information_schema.tables WHERE table_schema IN ($1,$2)',['veyra_control','veyra_preview'])).rows,[{n:0}]);
  } finally {await db?.close();}
});

test('offline CLI reports only aggregate results and redacts failure details',()=>{
  const folder=mkdtempSync(join(tmpdir(),'veyra-member-cli-'));
  try {
    const source=join(folder,'backup.sqlite'),names=join(folder,'names.json');
    legacyFile(source,[row,other]);writeFileSync(names,JSON.stringify(['owner_login']));
    const before=sha(readFileSync(source));
    const script=fileURLToPath(new URL('../scripts/preflight-member-recovery.mjs',import.meta.url));
    const run=()=>spawnSync(process.execPath,[script,source,names],{encoding:'utf8',timeout:30000});
    const good=run();assert.equal(good.status,0);assert.match(good.stdout,/2 member record\(s\) verified; zero sessions or quotas imported/);
    for(const secret of [source,names,row.id,row.username,row.salt,row.hash,password,'owner_login']) {
      assert.ok(!good.stdout.includes(secret));assert.ok(!good.stderr.includes(secret));
    }
    writeFileSync(names,JSON.stringify([row.username]));
    const bad=run();assert.equal(bad.status,1);assert.match(bad.stderr,/Legacy member identity conflicts/);
    for(const secret of [source,names,row.id,row.username,row.salt,row.hash,password]) {
      assert.ok(!bad.stdout.includes(secret));assert.ok(!bad.stderr.includes(secret));
    }
    assert.equal(sha(readFileSync(source)),before);
  } finally {rmSync(folder,{recursive:true,force:true});}
});
