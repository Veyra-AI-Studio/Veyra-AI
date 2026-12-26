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
  assert.equal((await get('/plugins')).status,303);
  assert.equal((await get('/plugins')).headers.get('location'),'/plugins/login');
  assert.equal((await get('/?workspace=plugins')).headers.get('location'),'/plugins/login');
  for(const path of ['/trading','/account']){
    const login='/login?return_to='+encodeURIComponent(path);
    assert.equal((await get(path)).status,303);
    assert.equal((await get(path)).headers.get('location'),login);
    assert.equal((await get('/?workspace='+path.slice(1))).headers.get('location'),login);
    const page=await get(login);
    assert.equal(page.status,200);
    const markup=await page.text();
    assert.ok(markup.includes('name="return_to" value="'+path+'"'));
    assert.ok(markup.includes('href="/register?return_to='+encodeURIComponent(path)+'"'));
    assert.equal((await fetch(base+path,{method:'POST',redirect:'manual'})).status,405);
  }

  const pluginLogin=await get('/plugins/login');
  const pluginForm=await pluginLogin.text();
  assert.equal(pluginLogin.status,200);
  assert.match(pluginForm,/Sign in to Plugins/);
  assert.match(pluginForm,/action="\/plugins\/login"/);
  assert.match(pluginForm,/href="\/plugins\/register"/);
  assert.match(pluginLogin.headers.get('content-security-policy'),/form-action 'self'/);
  assert.match(await (await get('/plugins/register')).text(),/action="\/plugins\/register"/);
  assert.equal((await post('/plugins/login',{username:'admin',password:adminPassword},'', 'https://example.org')).status,403);
  assert.equal((await post('/plugins/register',{...signUp('plugin-bad'),invite:'bad'})).status,400);
  assert.equal((await get('/auth.css')).status,200);
  assert.equal((await config()).registration,true);
  assert.equal(Object.hasOwn(await config(),'username'),false);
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
  assert.equal(a.username,'alice');
  assert.equal((await get('/plugins',alice)).status,200);
  for(const path of ['/trading','/account']){
    assert.equal((await get(path,alice)).status,200);
    assert.match(await (await get(path,alice)).text(),/client\.js/);
    assert.equal((await get('/?workspace='+path.slice(1),alice)).headers.get('location'),path);
    assert.equal((await get('/login?return_to='+encodeURIComponent(path),alice)).headers.get('location'),path);
  }

  assert.equal((await get('/?workspace=plugins',alice)).headers.get('location'),'/plugins');
  assert.equal((await get('/plugins/login',alice)).headers.get('location'),'/plugins');
  assert.doesNotMatch(JSON.stringify(a),/member_[a-f0-9]{32}/);
  const two=await post('/plugins/register',signUp('bob'));
  assert.equal(two.status,303);
  assert.equal(two.headers.get('location'),'/plugins');
  const pluginSession=await post('/plugins/login',{username:'bob',password,return_to:'https://evil.test'});
  assert.equal(pluginSession.status,303);assert.equal(pluginSession.headers.get('location'),'/plugins');
  const pluginCookie=cookieOf(pluginSession);
  assert.equal((await config(pluginCookie)).username,'bob');
  assert.equal((await config(pluginCookie)).scope,(await config(cookieOf(two))).scope);
  assert.equal((await get('/plugins',pluginCookie)).status,200);
  assert.equal((await get('/plugins/logout',pluginCookie)).status,405);
  assert.equal((await post('/plugins/logout',{},pluginCookie,'https://evil.test')).status,403);
  const pluginLogout=await post('/plugins/logout',{},pluginCookie);
  assert.equal(pluginLogout.status,303);assert.equal(pluginLogout.headers.get('location'),'/plugins/login');
  assert.equal((await get('/plugins',pluginCookie)).headers.get('location'),'/plugins/login');
  assert.equal((await get('/plugins',cookieOf(two))).status,200);

  assert.notEqual((await config(cookieOf(two))).scope,a.scope);
  assert.equal((await config(cookieOf(two))).username,'bob');
  assert.equal((await config(alice)).username,'alice');
  const concurrent=await Promise.all([config(alice),config(cookieOf(two)),config()]);
  assert.deepEqual(concurrent.map(c=>c.username),['alice','bob',undefined]);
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
  assert.equal(adminCfg.username,'admin');
  const legacy=await get('/api/config');
  assert.equal(Object.hasOwn(await legacy.json(),'username'),false);
  const team=await post('/login',{username:'Team',password:'configured-account-test'});
  assert.equal(team.status,303);
  assert.equal((await config(cookieOf(team))).username,'Team');
  const basic=await fetch(base+'/api/config',{headers:{Authorization:'Basic '+Buffer.from('Team:configured-account-test').toString('base64')}});
  assert.equal((await basic.json()).username,'Team');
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
  assert.equal(Object.hasOwn(await config(alice),'username'),false);
  const again=await post('/login',{username:'alice',password});
  assert.equal(again.status,303);assert.equal((await config(cookieOf(again))).scope,a.scope);
  await stop();await start(false);
  assert.equal((await get('/register')).status,403);
  assert.equal((await get('/plugins/register')).status,403);
  assert.equal((await post('/plugins/register',signUp('charlie'))).status,403);
  assert.equal((await config(cookieOf(again))).scope,a.scope);
  assert.equal((await post('/register',signUp('charlie'))).status,403);
  const signed=await post('/login',{username:'Alice',password});
  assert.equal(signed.status,303);assert.equal((await config(cookieOf(signed))).scope,a.scope);
  assert.equal((await config(cookieOf(signed))).username,'alice');
  console.log('Registration, password hashing, CSRF, invite, admin separation, member scope, login, logout, disabled registration and persistence passed.');
} finally {await stop();rmSync(dir,{recursive:true,force:true});}
