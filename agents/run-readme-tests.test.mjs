import test from 'node:test';
import assert from 'node:assert/strict';
import { readmePatch } from './readme-patch.mjs';
import { runReadmeTests } from './run-readme-tests.mjs';
import { publicationProblem } from './readme-checks.mjs';

const path = 'README.md';
const text = '# Original\r\n';
const draft = '# Café 🎧\n=======\n`$(exit 1)`\n';
const { patch } = readmePatch(path, text, draft);
const input = { path, text, draft, patch };

test('isolated replay handles CRLF, Unicode and literal commands, rejects a different draft', async () => {
  assert.equal(await runReadmeTests(input), true);
  assert.equal(await runReadmeTests({ ...input, draft: 'other' }), false);
  assert.equal(await runReadmeTests({ ...input, patch: 'invalid' }), false);
});

test('local policy reports a line number and accepts ordinary headings', () => {
  assert.match(publicationProblem('title\n>>>>>>> branch'), /line 2/);
  assert.equal(publicationProblem(draft), '');
});

test('cancelled checks cannot return a pass', async () => {
  const controller = new AbortController();
  const check = runReadmeTests(input, controller.signal);
  controller.abort();
  await assert.rejects(check);
  assert.throws(() => runReadmeTests(input, controller.signal), { name: 'AbortError' });
});
