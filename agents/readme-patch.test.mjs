import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readmePatch, reviewRows } from './readme-patch.mjs';

function appliesExactly(before, edited, expected = edited) {
  const dir = mkdtempSync(join(tmpdir(), 'veyra-readme-diff-'));
  try {
    writeFileSync(join(dir, 'README.md'), before);
    const { patch } = readmePatch('README.md', before, edited);
    assert.ok(patch);
    for (const flags of [['--check'], []])
      execFileSync('git', ['-c', 'core.autocrlf=false', 'apply', '--whitespace=nowarn', ...flags, '-'], {
        cwd: dir, input: patch,
      });
    assert.equal(readFileSync(join(dir, 'README.md'), 'utf8'), expected);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('unified diff applies exact edits with separated hunks and UTF-8', () => {
  const before = Array.from({ length: 30 }, (_, i) => 'Line ' + i + '\n').join('');
  const after = before.replace('Line 1\n', 'New résumé line\n').replace('Line 22\n', '');
  const diff = readmePatch('README.md', before, after);
  assert.equal(diff.added, 1);
  assert.equal(diff.removed, 2);
  assert.equal(diff.patch.match(/^@@ /gm)?.length, 2);
  appliesExactly(before, after);
});

test('Git applies empty-file edits, final newline changes and CRLF without corruption', () => {
  appliesExactly('', '# New README\n');
  appliesExactly('Remove all\n', '');
  appliesExactly('No trailing newline', 'No trailing newline\n');
  appliesExactly('One\nTwo\n', 'One\nTwo');
  appliesExactly('First\r\nSecond\r\n', 'First\nUpdated\n', 'First\r\nUpdated\r\n');
});

test('unchanged, unsafe paths, controls, size and line limits', () => {
  assert.deepEqual(readmePatch('README', 'same\n', 'same\n'), { patch: '', added: 0, removed: 0 });
  assert.throws(() => readmePatch('../README.md', 'a', 'b'), /root README/);
  assert.throws(() => readmePatch('README.md\n', 'a', 'b'), /root README/);
  assert.throws(() => readmePatch('README.md', 'a', 'b\u0000'), /control/);
  assert.throws(() => readmePatch('README.md', 'a', 'é'.repeat(23_000)), /45 KB/);
  assert.throws(() => readmePatch('README.md', 'a', 'x\n'.repeat(1001)), /1,000 lines/);
  assert.throws(() => readmePatch('README.md', 'a\r\nb\n', 'c\n'), /Mixed/);
});

test('the review view preserves line numbers and does not confuse file text with a header', () => {
  const { patch } = readmePatch('README.md', 'before\n--- text\nlast\n', 'before\n+++ text\nlast\n');
  const visible = reviewRows(patch).filter((row) => row.kind !== 'file');
  assert.deepEqual(visible.slice(1), [
    { kind: 'context', text: 'before', old: 1, next: 1 },
    { kind: 'remove', text: '--- text', old: 2, next: null },
    { kind: 'add', text: '+++ text', old: null, next: 2 },
    { kind: 'context', text: 'last', old: 3, next: 3 },
  ]);
});
