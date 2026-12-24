// Real HTTP tests with a disposable database. No external provider calls.
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';

const dir=mkdtempSync(join(tmpdir(),'veyra-accounts-'));
for (const f of ['dist','public','drizzle']) {
  if(process.platform==='win32') cpSync(resolve(f),join(dir,f),{recursive:true});
  else symlinkSync(resolve(f),join(dir,f),'dir');
}
const base='http://127.0.0.1:38976';
const adminPassword='test-only-admin-credentials';
const invite='preview-test-invite-123';
const password='test-only-member-credentials';
let child;
async function start(enabled=true) {
  child=spawn(process.execPath,[resolve('server.mjs')],{cwd:dir,env:{PORT:'38976',PUBLIC_URL:base,USERS_JSON:JSON.stringify({admin:adminPassword,Team:'configured-account-test'}),VEYRA_REGISTRATION_ENABLED:String(enabled),VEYRA_REGISTRATION_PREVIEW:'true',VEYRA_REGISTRATION_INVITE:invite,OPENAI_API_KEY:'synthetic-operator-key'},stdio:['ignore','pipe','inherit']});
  for await(const c of child.stdout) if(c.toString().includes('Veyra at')) return;
  throw Error('Test server failed to start');
}
async function stop() {
  if(child && child.exitCode===null && child.signalCode===null){const done=once(child,'exit');child.kill();await done;}
}
const get=(path,cookie='')=>fetch(base+path,{headers:{Cookie:cookie},redirect:'manual'});
const post=(path,fields,cookie='',origin=base)=>fetch(base+path,{method:'POST',redirect:'manual',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(fields)});
const cookieOf=r=>r.headers.getSetCookie()[0].split(';')[0];
const signUp=name=>({username:name,password,confirm:password,invite,agree:'yes'});
const config=async cookie=>(await (await get('/api/config',cookie)).json());
try {
  await start();
  assert.equal((await get('/login')).status,200);
  assert.match(await (await get('/login')).text(),/Welcome back/);
  assert.match(await (await get('/register')).text(),/Create your account/);
  assert.equal((await get('/auth.css')).status,200);
  assert.equal((await config()).registration,true);
  assert.equal((await post('/register',signUp('cross-site'),'','https://example.org')).status,403);
  assert.equal((await post('/register',{...signUp('short'),password:'short',confirm:'short'})).status,400);
  assert.equal((await post('/register',{...signUp('wrong-invite'),invite:'bad'})).status,400);
  assert.equal((await post('/register',signUp('ADMIN'))).status,400);
  assert.equal((await post('/register',signUp('TEAM'))).status,400);
  assert.equal((await post('/register',signUp('member_123'))).status,400);
  assert.equal((await post('/register',{...signUp('mismatch'),confirm:'other-long-password'})).status,400);
  const one=await post('/register',signUp('alice'));
  assert.equal(one.status,303);
  assert.equal(one.headers.get('location'),'/');
  assert.match(one.headers.getSetCookie()[0],/HttpOnly.*SameSite=Lax/);
  const alice=cookieOf(one);
  const a=await config(alice);
  assert.notEqual(a.scope,'guest');assert.equal(a.admin,false);assert.equal(a.cloud,false);
  const two=await post('/register',signUp('bob'));
  assert.equal(two.status,303);
  assert.notEqual((await config(cookieOf(two))).scope,a.scope);
  assert.equal((await post('/register',signUp('ALICE'))).status,409);
  const bill=await (await get('/api/billing',alice)).json();
  assert.equal(bill.tier,'free');assert.equal(bill.available,false);assert.equal(bill.cloud,false);
  assert.equal((await fetch(base+'/api/chat',{method:'POST',headers:{Cookie:alice,Origin:base}})).status,403);
  assert.equal((await get('/api/agent',alice)).status,403);
  assert.equal((await get('/api/releases',alice)).status,403);
  assert.equal((await post('/login',{username:'alice',password:'incorrect-password'})).status,401);
  const redirect=await post('/login',{username:'alice',password,return_to:'/?workspace=providers&provider=3'});
  assert.equal(redirect.headers.get('location'),'/?workspace=providers&provider=3');
  const badRedirect=await post('/login',{username:'alice',password,return_to:'/?workspace=providers&provider=3\"onfocus=evil'});
  assert.equal(badRedirect.headers.get('location'),'/');
  const admin=await post('/login',{username:'admin',password:adminPassword,return_to:'https://evil.test'});
  assert.equal(admin.status,303);assert.equal(admin.headers.get('location'),'/');
  const adminCfg=await config(cookieOf(admin));
  assert.equal(adminCfg.admin,true);assert.equal(adminCfg.cloud,true);
  const db=new DatabaseSync(join(dir,'data/veyra.sqlite'),{readOnly:true});
  const rows=db.prepare('SELECT * FROM member_accounts').all();
  assert.equal(rows.length,2);
  assert.ok(rows.every(r=>/^[a-f0-9]{64}$/.test(r.hash) && r.hash!==password));
  assert.notEqual(rows[0].salt,rows[1].salt);
  assert.notEqual(rows[0].hash,rows[1].hash);
  const session=db.prepare('SELECT token_hash FROM member_sessions').all();
  assert.ok(session.every(r=>r.token_hash!==alice.split('=')[1]));
  db.close();
  assert.equal((await post('/logout',{},alice,'https://evil.test')).status,403);
  assert.equal((await post('/logout',{},alice)).status,303);
  assert.equal((await config(alice)).scope,'guest');
  const again=await post('/login',{username:'alice',password});
  assert.equal(again.status,303);assert.equal((await config(cookieOf(again))).scope,a.scope);
  await stop();await start(false);
  assert.equal((await get('/register')).status,403);
  assert.equal((await config(cookieOf(again))).scope,a.scope);
  assert.equal((await post('/register',signUp('charlie'))).status,403);
  const signed=await post('/login',{username:'Alice',password});
  assert.equal(signed.status,303);assert.equal((await config(cookieOf(signed))).scope,a.scope);
  console.log('Registration, password hashing, CSRF, invite, admin separation, member scope, login, logout, disabled registration and persistence passed.');
} finally {await stop();rmSync(dir,{recursive:true,force:true});}
