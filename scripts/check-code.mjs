import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
