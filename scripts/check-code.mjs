import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
const result = await build({
  stdin: {
    contents: "export * from './app/shared'; export * from './app/engine'",
    resolveDir: process.cwd(),
  },
  format: 'esm',
  bundle: true,
  write: false,
});
const app = await import(
  'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64')
);
const focus = { task: 'Debug', language: 'Python' };
assert.match(app.codeGuide(focus), /Python/);
assert.match(app.codeGuide(focus), /minimal fix/);
assert.equal(app.looksSensitive(['rk', 'live', 'x'.repeat(30)].join('_')), true);
assert.equal(app.looksSensitive('print("hello")'), false);
let sent;
globalThis.fetch = async (url, opts) => {
  assert.equal(url, '/api/chat');
  sent = JSON.parse(opts.body);
  return Response.json({ text: 'ok' });
};
const turn = {
  role: 'user',
  content: 'What is wrong?',
  attachment: 'sample.py',
  fileText: 'print(3)',
  focus,
};
await app.answer('cloud', app.defaults, 'Balanced', [turn], new AbortController().signal, () => {});
assert.deepEqual(sent.focus, focus);
assert.match(sent.messages[0].content, /print\(3\)/);
await app.answer(
  'cloud',
  app.defaults,
  'Balanced',
  [{ role: 'user', content: 'hello' }],
  new AbortController().signal,
  () => {},
);
assert.equal(sent.focus, undefined);
const docs = { task: 'Document', language: 'TypeScript' };
assert.match(app.codeGuide(docs), /TypeScript/);
assert.match(app.codeGuide(docs), /documentation/);
await app.answer(
  'cloud',
  app.defaults,
  'Balanced',
  [{ role: 'user', content: 'Document this file.', focus: docs }],
  new AbortController().signal,
  () => {},
);
assert.deepEqual(sent.focus, docs);
console.log(
  'Coding guidance, document mode, file context, cloud request, normal mode and credential checks passed.',
);

assert.equal(sent.agent, undefined);
const events = [];
const utf8 = new TextEncoder();
globalThis.fetch = async (url, opts) => {
  assert.equal(url, '/api/chat');
  assert.equal(opts.headers.Accept, 'application/x-ndjson');
  assert.equal(JSON.parse(opts.body).agent, true);
  return new Response(new ReadableStream({
    start(controller) {
      for (const part of [
        '{"type":"activity","event":{"type":"tool-',
        'start","name":"calculate","step":0}}\n{"type":"result","text":"42"}\n',
      ]) controller.enqueue(utf8.encode(part));
      controller.close();
    },
  }), { headers: { 'Content-Type': 'application/x-ndjson' } });
};
const args = ['cloud', app.defaults, 'Balanced', [turn], new AbortController().signal, () => {},
  undefined, undefined, (event) => events.push(event)];
assert.equal(await app.answer(...args), '42');
assert.deepEqual(events, [{ type: 'tool-start', name: 'calculate', step: 0 }]);
await assert.rejects(app.answer('local', ...args.slice(1)), /requires Veyra Cloud/);
globalThis.fetch = async () => Response.json({ error: 'Sign in to use cloud replies.' }, { status: 401 });
await assert.rejects(app.answer(...args), /Sign in/);
console.log('Agent opt-in, streamed activity parsing, cloud gating and API errors passed.');

// Review, Optimize and Document are the Code Pro tasks: the server must keep the
// list in step with the client gate, or a free account could send one.
assert.match(
  readFileSync('app/api/chat/route.ts', 'utf8'),
  /\['Review', 'Optimize', 'Document'\]\.includes\(valid\.data\.focus\?\.task/,
);
assert.equal(
  (readFileSync('app/assistant.tsx', 'utf8').match(/\['Review', 'Optimize', 'Document'\]/g) || []).length,
  2,
);
console.log('Code Pro task gating on client and server is in step.');

// Mock the Coding Responses transport. Never send an actual key or paid request.
let codingBody;
globalThis.fetch = async (url, opts) => {
  assert.equal(url, 'https://api.openai.com/v1/responses');
  assert.equal(opts.headers.Authorization, 'Bearer test-only-key');
  assert.equal(opts.redirect, 'error');
  assert.equal(opts.credentials, 'omit');
  codingBody=JSON.parse(opts.body);
  return Response.json({status:'completed',output:[{type:'reasoning'},{type:'message',content:[{type:'output_text',text:'Mock coding response'}]}]});
};
const connection={index:3, key:'test-only-key', model:'gpt-6.2-sol', mode:'responses'};
assert.equal(await app.answer('cloud',app.defaults,'Balanced',[turn],new AbortController().signal,()=>{},undefined,connection),'Mock coding response');
assert.equal(codingBody.model,'gpt-6.2-sol');
assert.equal(codingBody.store,false);
assert.equal(codingBody.max_output_tokens,4096);
assert.ok(!('tools' in codingBody));
assert.match(codingBody.input[0].content,/minimal fix/);
assert.match(codingBody.input[1].content,/print\(3\)/);
await assert.rejects(app.answer('cloud',app.defaults,'Balanced',[turn],new AbortController().signal,()=>{},undefined,{...connection,model:'unrelated'}),/supported OpenAI/);
globalThis.fetch=async()=>Response.json({status:'incomplete',output:[]});
await assert.rejects(app.answer('cloud',app.defaults,'Balanced',[turn],new AbortController().signal,()=>{},undefined,connection),/output limit/);
console.log('Coding Responses endpoint, direct session key, bounded output, no tools, safe errors and input checks passed.');

// Standalone local BYOK has no hosted account entitlement or shared provider key.
// Hosted premium gates remain fixed; local-only LM Studio is not shown on the web.
const ownKeyDir=mkdtempSync(join(process.cwd(),'.check-byok-'));
const ownKeyFile=join(ownKeyDir,'entry.mjs');
let byok;
try {
  await build({
    stdin:{contents:"export * from './app/connect'; export { Preferences } from './app/preferences'; export { groupProviders, listProviders } from './app/hosted-test'; export { renderToStaticMarkup } from 'react-dom/server'; export { createElement } from 'react'",resolveDir:process.cwd()},
    jsx:'automatic',format:'esm',platform:'node',bundle:true,packages:'external',outfile:ownKeyFile,
  });
  byok=await import(pathToFileURL(ownKeyFile).href);
} finally {
  rmSync(ownKeyDir,{recursive:true,force:true});
}
for (const i of [3,4,7]) {
  assert.equal(byok.providerAllowed(i,false,true),true);
  assert.equal(byok.providerAllowed(i,false,false),false);
  assert.equal(byok.providerAllowed(i,true,false),true);
}
assert.equal(byok.providerAllowed(9,false,true),true);
assert.equal(byok.providerAllowed(9,true,false),false);
assert.equal(byok.providerAllowed(50,true,true),false);
assert.equal(byok.requiresProviderKey(9),true);
assert.equal(byok.requiresProviderKey(6),false);
const markup=(portable,index)=>byok.renderToStaticMarkup(byok.createElement(byok.Connect,{wanted:'provider:'+index,portable,paid:false,busy:false,set(){}}));
assert.match(markup(true,3),/OpenAI · GPT API key/);
assert.match(markup(true,3),/Veyra Local includes no shared cloud key/);
assert.match(markup(false,3),/isn’t enabled for this account/);
assert.doesNotMatch(markup(false,3),/LM Studio/);
assert.match(markup(true,9),/LM Studio API token \(required\)/);
assert.match(markup(true,9),/127\.0\.0\.1:1234/);
const prefsMarkup=(portable,overrides={})=>byok.renderToStaticMarkup(byok.createElement(byok.Preferences,{
  wanted:'', directory(){}, startConnect:true, only:false, appearance:null, paid:false,
  managedBilling:false, connect(){}, active:'', label:'', local:false, native:false,
  cloud:false, busy:false, extra:[], select(){}, portable, name:'', rename(){}, save(){},
  clear(){}, history:false, close(){}, discord:'', voice:false, uncached:false, ...overrides
}));
assert.match(prefsMarkup(false),/Test a server model/);
assert.doesNotMatch(prefsMarkup(true),/Test a server model/);
assert.match(markup(false,0),/<div class="providerStudioIntro">/);
assert.doesNotMatch(markup(false,0),/<header class="providerStudioIntro">/);
assert.match(prefsMarkup(false),/Browse NVIDIA preview models/);
assert.doesNotMatch(prefsMarkup(true),/Browse NVIDIA preview models/);
const hostedAccount=prefsMarkup(false,{startConnect:false,startAccount:true,username:'verified-name',name:'Custom display'});
assert.match(hostedAccount,/class="vpAccountDetails"[\s\S]*?<strong>verified-name<\/strong>/);
assert.match(hostedAccount,/aria-label="Display name"[^>]*value="Custom display"/);
assert.match(hostedAccount,/<form[^>]*action="\/logout"[^>]*method="post"/);
assert.doesNotMatch(hostedAccount,/Test a server model/);
const localAccount=prefsMarkup(true,{startConnect:false,startAccount:true,name:'Local name'});
assert.match(localAccount,/No account required/);
assert.match(localAccount,/Sign in to Veyra Cloud/);
assert.doesNotMatch(localAccount,/action="\/logout"/);

const mockTurns=[{role:'system',content:'Only mock chat'},{role:'user',content:'Hello'}];
let calls=0;
for (let index=0;index<byok.providers.length;index++) {
  const provider=byok.providers[index], key='personal-test-key';
  globalThis.fetch=async(url,opts)=>{
    calls++;
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.redirect,'error');
    assert.equal(opts.referrerPolicy,'no-referrer');
    assert.equal(url,provider.base+(opts.method==='GET'?'/models':index===4?'/messages':'/chat/completions'));
    if(index===4){
      assert.equal(opts.headers['x-api-key'],key);
      assert.equal(opts.headers.Authorization,undefined);
    } else assert.equal(opts.headers.Authorization,'Bearer '+key);
    if(opts.method==='GET'){
      assert.equal(opts.body,undefined);
      return Response.json({data:[{id:'mock-model'},{id:'mock-model'},{id:17}]});
    }
    assert.ok(!opts.body.includes(key));
    assert.equal(JSON.parse(opts.body).model,'mock-model');
    return Response.json(index===4?{content:[{type:'text',text:'ok'}]}:{choices:[{message:{content:'ok'}}]});
  };
  const conn={index,key,model:'mock-model'};
  assert.deepEqual(await byok.request(conn),['mock-model']);
  assert.equal(await byok.request(conn,mockTurns),'ok');
}
assert.equal(calls,20);
globalThis.fetch=async()=>{throw Error('Unexpected network call');};
await assert.rejects(byok.request({index:3,key:'',model:''}),/your own provider API key/);
await assert.rejects(byok.request({index:9,key:'',model:''}),/your own provider API key/);
await assert.rejects(byok.request({index:444,key:'personal-test-key',model:''}),/supported provider/);
await assert.rejects(byok.request({index:3,key:'bad\nkey',model:''}),/your own provider API key/);
await assert.rejects(byok.request({index:1,key:'personal-test-key',model:'mock-model',mode:'responses'},mockTurns),/OpenAI coding model/);
globalThis.fetch=async()=>new Response('personal-test-key invalid JSON');
await assert.rejects(byok.request({index:3,key:'personal-test-key',model:''}), e=>e.message==='Provider returned invalid response data.');
globalThis.fetch=async()=>new Response('provider echoed personal-test-key',{status:400});
await assert.rejects(byok.request({index:3,key:'personal-test-key',model:''}),e=>!e.message.includes('personal-test-key'));
console.log('Portable BYOK access, hosted gates, local-only LM Studio UI, fixed direct origins, user-key-only transport, and safe failures passed.');


const modelsForPicker=byok.listProviders({providers:[
  {id:'nvidia',label:'NVIDIA NIM',model:'mock-fast'},{id:'groq',label:'Groq',model:'mock-groq'},
  {id:'nvidia',label:'NVIDIA NIM',model:'mock-code'},{id:'nvidia',label:'NVIDIA NIM',model:'mock-fast'},
  {id:'invalid/provider',label:'Invalid',model:'bad'},{id:'openai',label:'OpenAI',model:''}
]});
assert.deepEqual(byok.groupProviders(modelsForPicker),[
  {id:'nvidia',label:'NVIDIA NIM',models:['mock-fast','mock-code']},
  {id:'groq',label:'Groq',models:['mock-groq']}
]);
console.log('Company/model picker groups approved options and prevents cross-company selection.');
