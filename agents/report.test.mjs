import test from 'node:test';
import assert from 'node:assert/strict';
import { agentReport } from './report.mjs';

const now = new Date('2026-12-21T05:00:00Z');
const turn = {
  role: 'assistant', agent: true, content: 'Café 🎧\nhttps://github.com/example/docs#readme',
  agentTools: ['github_readme', 'calculate', 'calculate'],
  memory: 'private', prompt: 'private', attachment: 'private', raw: { args: 'private' },
};

test('JSON includes only answer, export time and completed tool labels in order', async () => {
  const { blob, name } = agentReport(turn, 'json', now);
  assert.equal(name, 'veyra-agent-2026-12-21T05-00-00-000Z.json');
  assert.equal(blob.type, 'application/json;charset=utf-8');
  assert.deepEqual(JSON.parse(await blob.text()), {
    exportedAt: now.toISOString(), tools: ['GitHub README', 'Calculator', 'Calculator'], answer: turn.content,
  });
});

test('text keeps citations, omits private fields and never uses arbitrary tool names', async () => {
  const { blob } = agentReport({ ...turn, agentTools: ['private', 'current_time'] }, 'txt', now);
  assert.equal(blob.type, 'text/plain;charset=utf-8');
  const text = await blob.text();
  assert.ok(text.endsWith(turn.content + '\n'));
  assert.match(text, /1\. Tool\n2\. UTC clock/);
  assert.doesNotMatch(text, /private/);
  assert.match(await agentReport({ ...turn, agentTools: [] }, 'txt').blob.text(), /None recorded/);
});

test('rejects ordinary replies, user messages, empty answers and executable extensions', () => {
  for (const patch of [{ role: 'user' }, { agent: false }, { content: ' ' }])
    assert.throws(() => agentReport({ ...turn, ...patch }, 'txt'));
  assert.throws(() => agentReport(turn, 'html'));
});
