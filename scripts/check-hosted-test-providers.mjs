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
async function start(enabled=true, render=false) {
  child=spawn(process.execPath,['--import',pathToFileURL(resolve('scripts/mock-hosted-test-provider.mjs')).href,resolve('server.mjs')],{
    cwd:dir,env:{PORT:'38978',PUBLIC_URL:base,USERS_JSON:JSON.stringify(creds),...(render?{RENDER_EXTERNAL_URL:'https://preview.example'}:{}),
      VEYRA_REGISTRATION_ENABLED:'true',VEYRA_REGISTRATION_PREVIEW:'true',VEYRA_REGISTRATION_INVITE:invite,
      OPENAI_API_KEY:'synthetic-test-openai-key',VEYRA_HOSTED_TEST_USERS:enabled?'alice,admin':'',VEYRA_HOSTED_TEST_PROVIDERS:'groq,nvidia',GROQ_API_KEY:'synthetic-test-groq-key',
      GROQ_MODEL:'mock-legacy-ignored',GROQ_TEST_MODELS:'mock-chat-model,mock-code-model',GROQ_TEST_MAX_COST_MICROS:'1000',NVIDIA_API_KEY:'synthetic-test-nvidia-key',NVIDIA_MODEL:'vendor/mock-nim',NVIDIA_TEST_MAX_COST_MICROS:'1000'},stdio:['ignore','pipe','inherit'] });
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
const payload={provider:'groq',model:'mock-chat-model',messages:[{role:'user',content:'Say hi.'}]};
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
  assert.deepEqual(available,{providers:[{id:'groq',label:'Groq',model:'mock-chat-model'},{id:'groq',label:'Groq',model:'mock-code-model'},{id:'nvidia',label:'NVIDIA NIM',model:'vendor/mock-nim'}]});
  assert.doesNotMatch(JSON.stringify(available),/synthetic-test-groq-key/);
  const before=(await (await get(alice,path+'?usage=1')).json()).usage;
  assert.equal(before.day.used,0);assert.equal(before.day.max,5);
  assert.equal(before.minute.max,2);assert.equal(before.outputTokensPerRequest,512);
  assert.equal(before.estimatedCostMicros.max,50000);
  assert.equal(before.estimatedCostMicros.used,0);
  assert.equal((await get(bob,path+'?usage=1')).status,403);
  assert.equal((await get({},path+'?usage=1')).status,401);
  assert.equal(Object.hasOwn(await (await get(alice,'/api/config?usage=1')).json(),'usage'),false);
  assert.equal(Object.hasOwn(await (await get({},'/api/config?usage=1')).json(),'usage'),false);
  const cloudBefore=(await (await get(auth('admin'),'/api/config?usage=1')).json()).usage;
  assert.equal(cloudBefore.day.used,0);assert.equal(cloudBefore.day.max,30);assert.equal(cloudBefore.minute.max,6);
  assert.equal(cloudBefore.outputTokensPerReply,1400);
  assert.equal(Object.hasOwn(await (await get(auth('admin'),'/api/config')).json(),'usage'),false);


  assert.equal((await post(alice,payload,'https://wrong.example')).status,403);
  for(const bad of [{...payload,model:'x'.repeat(151)},{...payload,apiKey:'attacker-key'},{...payload,url:'https://attacker.example'},
    {...payload,messages:[{role:'system',content:'test'}]},{...payload,messages:[{role:'user',content:'x'.repeat(4097)}]},
    {...payload,messages:[{role:'user',content:'é'.repeat(2049)}]},{...payload,messages:[{role:'user',content:'sk-proj-'+ 'x'.repeat(50)}]}])
    assert.equal((await post(alice,bad)).status,400);
  assert.equal((await post(alice,{...payload,provider:'disabled-provider'})).status,403);
  for(const model of ['an-expensive-model','vendor/mock-nim','mock-legacy-ignored',undefined])
    assert.equal((await post(alice,{...payload,model})).status,403);
  assert.equal((await post(alice,{...payload,provider:'nvidia',model:'mock-chat-model'})).status,403);
  assert.equal((await post(alice,payload,base,'/api/chat')).status,403);
  assert.equal((await get(alice,'/api/agent')).status,403);
  const reply=await post(alice);
  assert.equal(reply.status,200);
  assert.deepEqual(await reply.json(),{text:'Mock hosted reply.',provider:'groq',model:'mock-chat-model'});
  const reply2=await post(alice,{...payload,provider:'nvidia',model:'vendor/mock-nim'});
  assert.equal(reply2.status,200);assert.equal((await reply2.json()).model,'vendor/mock-nim');
  assert.equal((await post(alice,{...payload,model:'mock-code-model'})).status,429);
  const admin=await post(auth('admin'),{...payload,model:'mock-code-model'});assert.equal(admin.status,200);assert.equal((await admin.json()).model,'mock-code-model');
  const usage=(await (await get(alice,path+'?usage=1')).json()).usage;
  assert.equal(usage.day.used,2);assert.equal(usage.day.remaining,3);
  assert.equal(usage.estimatedCostMicros.used,2000);
  const adminUsage=(await (await get(auth('admin'),path+'?usage=1')).json()).usage;
  assert.equal(adminUsage.day.used,1);assert.equal(adminUsage.estimatedCostMicros.used,1000);
  assert.deepEqual(Object.keys(usage).sort(),['day','estimatedCostMicros','minute','outputTokensPerRequest']);
  const cloudAfter=(await (await get(auth('admin'),'/api/config?usage=1')).json()).usage;
  assert.equal(cloudAfter.day.used,1);assert.equal(cloudAfter.day.remaining,29);
  assert.equal((await (await get(auth('outsider'),'/api/config?usage=1')).json()).usage.day.used,0);
  await stop(); await start(false);
  assert.equal((await get(alice)).status,403);
  assert.equal((await post(alice)).status,403);
  await stop(); await start(true, true);
  assert.equal((await get(auth('admin'))).status,503);
  assert.equal((await post(auth('admin'))).status,503);
  assert.equal((await post(auth('outsider'))).status,403);
  console.log('Hosted test provider HTTP authorization, model/key isolation, body validation, CSRF, limits, member separation, and disabled mode passed (mock only).');
} finally {await stop();rmSync(dir,{recursive:true,force:true});}
