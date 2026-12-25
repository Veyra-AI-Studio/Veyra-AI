// Exercise the actual HTTP entry point and all outbound requests via mock fetch.
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';

const dir=mkdtempSync(join(tmpdir(),'veyra-hosted-test-'));
for(const file of ['dist','public','drizzle']) {
  if(process.platform==='win32') cpSync(resolve(file),join(dir,file),{recursive:true});
  else symlinkSync(resolve(file),join(dir,file),'dir');
}
const base='http://127.0.0.1:38978', password='test-only-member-password', invite='test-only-invite-password';
const creds={admin:'test-only-admin-password',outsider:'test-only-outsider-password'};
let child;
async function start(enabled=true) {
  child=spawn(process.execPath,['--import',pathToFileURL(resolve('scripts/mock-hosted-test-provider.mjs')).href,resolve('server.mjs')],{
    cwd:dir,env:{PORT:'38978',PUBLIC_URL:base,USERS_JSON:JSON.stringify(creds),
      VEYRA_REGISTRATION_ENABLED:'true',VEYRA_REGISTRATION_PREVIEW:'true',VEYRA_REGISTRATION_INVITE:invite,
      VEYRA_HOSTED_TEST_USERS:enabled?'alice,admin':'',VEYRA_HOSTED_TEST_PROVIDERS:'groq',GROQ_API_KEY:'synthetic-test-groq-key',
      GROQ_MODEL:'mock-chat-model',GROQ_TEST_MAX_COST_MICROS:'1000'},stdio:['ignore','pipe','inherit'] });
  for await(const chunk of child.stdout) if(chunk.toString().includes('Veyra at')) return;
  throw Error('Test server failed to start');
}
async function stop() {
  if(child && child.exitCode===null && child.signalCode===null){const done=once(child,'exit');child.kill();await done;}
}
const auth= name=>({Authorization:'Basic '+Buffer.from(`${name}:${creds[name]}`).toString('base64')});
const register=async username=>{
  const response=await fetch(base+'/register',{method:'POST',redirect:'manual',headers:{Origin:base,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({username,password,confirm:password,invite,agree:'yes'})});
  assert.equal(response.status,303);
  return {Cookie:response.headers.getSetCookie()[0].split(';')[0]};
};
const path='/api/test-providers';
const get=(headers={},otherPath=path)=>fetch(base+otherPath,{headers});
const payload={provider:'groq',messages:[{role:'user',content:'Say hi.'}]};
const post=(headers={},data=payload,origin=base,otherPath=path)=>fetch(base+otherPath,{method:'POST',headers:{...headers,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)});
try {
  await start();
  assert.equal((await get()).status,401);
  assert.equal((await get(auth('outsider'))).status,403);
  assert.equal((await post()).status,401);
  assert.equal((await post(auth('outsider'))).status,403);
  const alice=await register('alice');
  const bob=await register('bob');
  assert.equal((await get(bob)).status,403);
  const available=await (await get(alice)).json();
  assert.deepEqual(available,{providers:[{id:'groq',label:'Groq',model:'mock-chat-model'}]});
  assert.doesNotMatch(JSON.stringify(available),/synthetic-test-groq-key/);
  assert.equal((await post(alice,payload,'https://wrong.example')).status,403);
  for(const bad of [{...payload,model:'an-expensive-model'},{...payload,apiKey:'attacker-key'},{...payload,url:'https://attacker.example'},
    {...payload,messages:[{role:'system',content:'test'}]},{...payload,messages:[{role:'user',content:'x'.repeat(4097)}]},
    {...payload,messages:[{role:'user',content:'é'.repeat(2049)}]},{...payload,messages:[{role:'user',content:'sk-proj-'+ 'x'.repeat(50)}]}])
    assert.equal((await post(alice,bad)).status,400);
  assert.equal((await post(alice,{...payload,provider:'disabled-provider'})).status,403);
  assert.equal((await post(alice,payload,base,'/api/chat')).status,403);
  assert.equal((await get(alice,'/api/agent')).status,403);
  const reply=await post(alice);
  assert.equal(reply.status,200);
  assert.deepEqual(await reply.json(),{text:'Mock hosted reply.',provider:'groq',model:'mock-chat-model'});
  assert.equal((await post(alice)).status,200);
  assert.equal((await post(alice)).status,429);
  assert.equal((await post(auth('admin'))).status,200);
  await stop(); await start(false);
  assert.equal((await get(alice)).status,403);
  assert.equal((await post(alice)).status,403);
  console.log('Hosted test provider HTTP authorization, model/key isolation, body validation, CSRF, limits, member separation, and disabled mode passed (mock only).');
} finally {await stop();rmSync(dir,{recursive:true,force:true});}
