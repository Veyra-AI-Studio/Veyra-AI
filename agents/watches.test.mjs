import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { changeWatch, checkNextWatch, listWatches } from './watches.mjs';

const repos = ['example/docs', 'example/second', 'example/third', 'example/fourth'];
const accounts = new Set(['one']);
const hour = 3600000;
function setup(t) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  for (const file of ['0000_skinny_iron_patriot','0009_readme_watches'])
    sqlite.exec(readFileSync('drizzle/' + file + '.sql', 'utf8'));
  const db = { prepare(sql) {
    const stmt = sqlite.prepare(sql);
    return { bind: (...args) => ({ first: () => stmt.get(...args), run: () => stmt.run(...args),
      all: () => ({ results: stmt.all(...args) }) }) };
  } };
  const create = (repo = repos[0]) => changeWatch(db, 'one', { action: 'create', repo, hours: 1 }, repos, 0);
  assert.ok(create());
  return { db, sqlite, create, first: () => listWatches(db, 'one')[0] };
}
const snapshot = char => Response.json({ type:'file', path:'README.md', sha:char.repeat(40),
  encoding:'base64', size:6, content:btoa('secret') });

test('hourly checks compare real blob IDs, retain 20 events and discard README text', async t => {
  const { db, first } = setup(t);
  for (let i=0; i<23; i++) {
    await checkNextWatch(db, accounts, repos, i*hour, async () => snapshot(i < 22 ? 'a' : 'b'));
    assert.equal(first().log[0].status, i === 0 ? 'Baseline saved' : i === 22 ? 'Changed' : 'Unchanged');
  }
  assert.equal(first().log.length, 20);
  assert.doesNotMatch(JSON.stringify(first()), /secret/);
});

test('bounded backoff, no catch-up burst, permission removal pauses work', async t => {
  const { db, first } = setup(t);
  const fail = async () => { throw Error('private details'); };
  for (const [time, due] of [[0,5],[5,20],[20,80]]) {
    await checkNextWatch(db, accounts, repos, time*60000, fail);
    assert.equal(first().due, due*60000);
  }
  assert.equal(first().log[0].status, 'Check failed');
  assert.doesNotMatch(JSON.stringify(first()), /private details/);
  await checkNextWatch(db, accounts, [], 8*hour, fail);
  assert.ok(first().paused);
  assert.equal(first().log[0].status, 'Access removed');
});

test('atomic lease prevents duplicate work and pause discards an in-flight response', async t => {
  const { db, first } = setup(t);
  let done;
  const task = checkNextWatch(db, accounts, repos, 0, () => new Promise(resolve => { done = resolve; }));
  let calls = 0;
  await checkNextWatch(db, accounts, repos, 1, () => { calls++; });
  assert.equal(calls, 0);
  const input = { action:'pause', id:first().id };
  assert.equal(changeWatch(db, 'two', input, repos), false);
  assert.ok(changeWatch(db, 'one', input, repos));
  done(snapshot('a'));
  await task;
  assert.deepEqual(first().log, []);
  assert.ok(first().paused);
});

test('limits duplicates, schedules and hourly requests before network access', async t => {
  const { db, first, create, sqlite } = setup(t);
  assert.equal(create(), false);
  assert.equal(create('other/docs'), false);
  sqlite.exec("INSERT INTO quota VALUES ('watch/user/one',0,6)");
  await checkNextWatch(db, accounts, repos, 0, async () => snapshot('a'));
  assert.equal(first().log[0].status, 'Quota reached');
  assert.equal(first().due, hour);
  assert.ok(create(repos[1]));
  assert.ok(create(repos[2]));
  assert.equal(create(repos[3]), false);
});
