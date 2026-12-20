import assert from 'node:assert/strict';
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
