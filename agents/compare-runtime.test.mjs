import test from 'node:test';
import assert from 'node:assert/strict';
import { compareSequential, compareMarkdown } from '../app/compare-runtime.mjs';

test('comparison is sequential, bounded to two requested choices, and independent on failure', async () => {
  const events = [];
  const runs = [];
  let running = false;
  await compareSequential({
    choices: ['A', 'B'], signal: new AbortController().signal,
    update: (index, value) => events.push([index, value.state]),
    run: async (choice) => {
      assert.equal(running, false); running = true; runs.push(choice);
      await Promise.resolve();
      running = false;
      if (choice === 'A') throw Error('Unavailable');
      return 'Second answer';
    },
  });
  assert.deepEqual(runs, ['A', 'B']);
  assert.deepEqual(events, [[0, 'running'], [0,'failed'], [1,'running'], [1,'complete']]);
});
test('cancelling current model does not contact queued model', async () => {
  const abort = new AbortController();
  const runs = [], events = [];
  await compareSequential({
    choices: ['A','B'], signal: abort.signal,
    run: async choice => { runs.push(choice); abort.abort(); return 'not included'; },
    update: (index,result) => events.push([index,result.state,result.text]),
  });
  assert.deepEqual(runs, ['A']);
  assert.deepEqual(events.slice(-2), [[0,'cancelled',''], [1,'cancelled','']]);
});
test('export includes prompt/results and no connection credentials', () => {
  const markdown = compareMarkdown('Design a garden', [
    {label:'Local model',state:'complete',text:'Some trees',key:'never-export-this',elapsedMs:1240},
  ]);
  assert.match(markdown,/Design a garden/);
  assert.match(markdown,/Some trees/);
  assert.match(markdown,/1.24s/);
  assert.doesNotMatch(markdown,/never-export-this/);
});
