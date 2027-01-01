// Run after npm run build. All writes go to a temporary installation.
import { mkdtempSync, symlinkSync, cpSync, rmSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { setTimeout } from 'node:timers/promises';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { agentMediaType, readAgentStream } from '../agents/protocol.mjs';
import { readmePatch } from '../agents/readme-patch.mjs';
const dir = mkdtempSync(join(tmpdir(), 'veyra-entry-'));
// Symlinks need a privilege Windows does not grant by default, so copy the three
// directories instead; the test only reads from them.
if (process.platform === 'win32')
  for (const file of ['dist', 'public', 'drizzle'])
    cpSync(resolve(file), join(dir, file), { recursive: true });
else
  for (const file of ['dist', 'public', 'drizzle'])
    symlinkSync(resolve(file), join(dir, file), 'dir');
const base = 'http://127.0.0.1:38971';
// The child runs from the temp directory, so the preload must be an absolute path;
// on Windows a bare absolute path is read as the "c:" URL scheme, so give it a
// file URL there. The entry script stays relative: it is resolved from cwd.
const preload = (f) => (process.platform === 'win32' ? pathToFileURL(resolve(f)).href : resolve(f));
const users = { team: "test-only-team-123456", notes: 'test-only-notes-123', admin: 'only-for-agent-tests-1', other: 'only-for-agent-tests-2', reviewer: 'only-for-agent-tests-3' };
const start = async (publishing = false) => {
  const server = spawn(process.execPath, [
    '--import', preload('scripts/mock-agent-provider.mjs'), resolve('server.mjs'),
  ], {
    cwd: dir,
    env: { VEYRA_ECHO_SECRET:'A'.repeat(48), VEYRA_ECHO_GUILD:'123456789012345678',
      VEYRA_ECHO_USERS:'{"234567890123456789":"admin","345678901234567890":"other"}', PORT: '38971', PUBLIC_URL: base, OPENAI_API_KEY: 'fake-agent-test-key', USERS_JSON: JSON.stringify(users), VEYRA_GITHUB_READ_REPOS: 'Example/Docs',
      ...(publishing ? { VEYRA_GITHUB_PUBLISH_REPO: 'example/docs',
        VEYRA_GITHUB_PUBLISH_TOKEN: 'github_pat_' + 'T'.repeat(40) } : {}),
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  for await (const chunk of server.stdout) {
    if (chunk.toString().includes('Veyra at')) return server;
  }
  throw new Error('Test server failed to start');
};
const stop = async (server) => {
  if (server.exitCode !== null || server.signalCode !== null) return;
  const exit = once(server, 'exit');
  server.kill();
  await exit;
};
let child;
try {
  child = await start();
  const get = (path, headers = {}) => fetch(base + path, { headers, redirect: 'manual' });
  assert.equal((await get('/')).status, 200);
  assert.equal((await get('/api/releases')).status,403);
  assert.equal((await fetch(base+'/api/releases',{method:'POST'})).status,403);
  assert.equal((await (await get('/api/config')).json()).scope, 'guest');
  assert.equal((await get('/api/library')).status, 401);
  assert.equal((await get('/api/billing')).status, 401);
  assert.equal((await get('/data/admin-password')).status, 404);
  assert.equal((await get('/login')).status, 200);
  const auth = (name) => ({ Authorization: 'Basic ' + Buffer.from(name + ':' + users[name]).toString('base64') });
  const headers = auth('admin');
  const other = auth('other');
  assert.equal((await fetch(base+"/api/releases",{method:"POST",headers})).status,403);
  assert.equal(
    (await get('/login?return_to=https://example.org', headers)).headers.get('location'),
    '/',
  );
  assert.equal(
    (await get('/login?return_to=/%3Fplans%3Dcompare', headers)).headers.get('location'),
    '/?plans=compare',
  );
  assert.equal(
    (await get('/login?return_to=/%3Fplans%3Dstripe', headers)).headers.get('location'),
    '/?plans=stripe',
  );
  const config = await (await get('/api/config', headers)).json();
  assert.equal(config.admin, true);
  assert.notEqual(config.scope, 'guest');
  assert.equal(config.cloud, true);
  assert.deepEqual(config.githubRepos, ['example/docs']);
  assert.deepEqual((await (await get('/api/config')).json()).githubRepos, []);
  const sendChat = (agent = false, stream = false, auth = headers, signal = undefined, privateRun = false, githubRepo = undefined, agentId = undefined) =>
    fetch(base + '/api/chat', {
      method: 'POST',
      headers: {
        ...auth,
        Origin: base,
        'Content-Type': 'application/json',
        ...(stream ? { Accept: agentMediaType } : {}),
      },
      body: JSON.stringify({
        messages: [{ role: 'user', content: 'Calculate six times seven.' }],
        style: 'Balanced',
        ...(agent ? { agent: true, privateAgentRun: privateRun } : {}),
        githubRepo, agentId,
      }),
      signal,
    });
  assert.equal((await sendChat(true, true, {})).status, 401);
  assert.deepEqual(await (await sendChat()).json(), { text: 'Plain chat works.' });
  const streamed = await sendChat(true, true);
  assert.equal(streamed.headers.get('content-type'), agentMediaType);
  const events = [];
  const activity = await readAgentStream(streamed.body, (event) => events.push(event));
  assert.equal(activity, 'The result is 42.');
  assert.equal(events.at(-1).summary, '42');
  assert.deepEqual(events.map(({ type, name }) => [type, name]), [
    ['tool-start', 'calculate'], ['tool-end', 'calculate'],
  ]);
  const agentState = async (authorization = headers) => {
    const response = await get('/api/agent', authorization);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control'), /no-store/);
    return response.json();
  };
  const put = (settings, authorization = headers, origin = base) => fetch(base + '/api/agent', {
    method: 'PUT',
    headers: { ...authorization, Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
  assert.equal((await get('/api/agent')).status, 401);
  assert.deepEqual((await agentState()).runs, [], 'history is off by default');
  const path = '/api/agent/watches';
  const watch = (data, authorization = headers, origin = base) => fetch(base + path, {
    method: 'POST', headers: { ...authorization, Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const createWatch = { action: 'create', repo: 'example/docs', hours: 24 };
  assert.equal((await get(path)).status, 401);
  assert.equal((await watch(createWatch, headers, 'https://wrong.example')).status, 403);
  assert.equal((await watch({ ...createWatch, hours: 0 })).status, 400);
  assert.equal((await watch({ ...createWatch, repo: 'example/other' })).status, 409);
  const [scheduled] = (await (await watch(createWatch)).json()).watches;
  assert.equal(scheduled.repo, 'example/docs');
  const echo = { Authorization:'Bearer ' + 'A'.repeat(48), 'x-echo-guild':'123456789012345678', 'x-echo-sender':'234567890123456789' };
  const checks = '/api/echo/checks';
  for (const bad of [{}, headers, {...echo, Authorization:'Bearer invalid'}, {...echo, 'x-echo-guild':'other'}, {...echo, 'x-echo-sender':'999999999999999999'}])
    assert.equal((await get(checks,bad)).status,403);
  const [summary] = (await (await get(checks, echo)).json()).checks;
  assert.deepEqual(Object.keys(summary).sort(),['at','latest','paused','repo']);
  assert.equal(summary.repo,'example/docs');
  assert.deepEqual((await (await get(checks,{...echo,'x-echo-sender':'345678901234567890'})).json()).checks,[]);
  for(let i=0;i<5;i++) assert.equal((await get(checks, echo)).status,200);
  assert.equal((await get(checks,echo)).status,403);
  console.log('Echo guild, sender, credential, field isolation and rate limits passed.');
  assert.deepEqual((await (await get(path, other)).json()).watches, []);
  const pause = { action: 'pause', id: scheduled.id };
  assert.equal((await watch(pause, other)).status, 409);
  assert.equal((await watch(pause)).status, 200);
  const team = auth('team');
  const create = { create: 'Analyst', repo: '' };
  const { id: workspace } = await (await put(create, team)).json();
  assert.ok(workspace);
  assert.equal((await put(create, team)).status, 409);
  assert.equal((await put({ create: 'Other', repo: 'other/docs' }, team)).status, 403);
  const workspacePath = '/api/agent?id=' + workspace;
  const change = data => fetch(base + workspacePath, { method: 'PUT',
    headers: { ...team, Origin: base, 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  assert.equal((await get(workspacePath, headers)).status, 404);
  const state = async () => (await get(workspacePath, team)).json();
  assert.equal((await state()).settings.calculator, false);
  assert.equal((await sendChat(true, false, team, undefined, false, 'example/docs', workspace)).status, 403);
  assert.equal((await sendChat(true, false, other, undefined, false, undefined, workspace)).status, 403);
  const ask = async () => (await (await sendChat(true, false, team, undefined, false, undefined, workspace)).json()).text;
  assert.equal(await ask(), 'Calculator is unavailable.');
  assert.equal((await change({ ...(await state()).settings, calculator: true, saveHistory: true })).status, 200);
  assert.equal(await ask(), 'The result is 42.');
  assert.equal((await change({ memory: 'Workspace only' })).status, 200);
  assert.equal((await agentState(team)).memory, '');
  assert.deepEqual((await agentState(team)).runs, []);
  const notes = auth('notes');
  const memory = 'Prefer concise examples #memory-test';
  assert.equal((await agentState(notes)).memory, '');
  assert.equal((await put({ memory }, {})).status, 401);
  assert.equal((await put({ memory }, notes, 'https://wrong.example')).status, 403);
  for (const bad of [{ memory, owner: 'admin' }, { memory: 'x'.repeat(1001) },
    { memory: 'ghp_' + 'X'.repeat(24) }, { memory: 'hidden\u202e' }, { memory: null }])
    assert.equal((await put(bad, notes)).status, 400);
  assert.equal((await put({ memory: 'old preference' }, notes)).status, 200);
  assert.equal((await put({ memory }, notes)).status, 200);
  assert.equal((await agentState()).memory, '');
  const askNotes = async (agent, temporary = false) =>
    (await (await sendChat(agent, false, notes, undefined, temporary)).json()).text;
  assert.equal(await askNotes(false), 'Plain chat works.');
  assert.equal(await askNotes(true, true), 'The result is 42.');
  assert.equal(await askNotes(true), 'Preference received.');
  const settings = { name: 'Math helper', calculator: true, clock: false, saveHistory: true };
  assert.equal((await put(settings, headers, 'https://wrong.example')).status, 403);
  assert.equal((await put({ ...settings, owner: 'other' })).status, 400);
  assert.equal((await put(settings)).status, 200);
  assert.equal((await agentState(other)).settings.name, 'Veyra agent');
  assert.equal((await put({ ...settings, calculator: false }, other)).status, 200);
  assert.equal((await sendChat(true, false, other)).status, 200);
  assert.deepEqual((await agentState(other)).runs[0].tools, []);
  assert.deepEqual((await agentState()).runs, [], 'another user’s run is never returned');
  assert.equal((await sendChat(true, false, headers, undefined, true)).status, 200);
  assert.deepEqual((await agentState()).runs, [], 'temporary chat is excluded');

  assert.equal((await put(settings, notes)).status, 200);
  assert.equal(await askNotes(true), 'Preference received.');
  assert.doesNotMatch(JSON.stringify((await agentState(notes)).runs), /memory-test/);
  const cancel = new AbortController();
  const interrupted = await sendChat(true, true, headers, cancel.signal);
  await assert.rejects(readAgentStream(interrupted.body, () => cancel.abort()), {
    name: 'AbortError',
  });
  assert.deepEqual((await (await sendChat(true)).json()).text, 'The result is 42.');
  for (let retries = 0; retries < 30; retries++) {
    if ((await agentState()).runs.some((run) => run.status === 'cancelled')) break;
    await setTimeout(25);
  }
  const recorded = await agentState();
  assert.ok(recorded.runs.some((run) => run.status === 'cancelled'));
  assert.ok(recorded.runs.some((run) => run.status === 'completed' && run.tools.join() === 'calculate'));
  for (const run of recorded.runs)
    assert.deepEqual(Object.keys(run).sort(), ['finished', 'id', 'started', 'status', 'tools']);
  assert.doesNotMatch(JSON.stringify(recorded.runs), /Calculate six|The result is/);
  await stop(child);
  child = await start();
  assert.deepEqual(await agentState(), recorded, 'profile and runs survive server restart');
  assert.equal((await agentState(other)).runs.length, 1);

  const audit = (await state()).permissions;
  assert.match(audit[0].action, /calculator on/);
  assert.doesNotMatch(JSON.stringify(audit), /Workspace only|Analyst|Calculate six/);
  assert.deepEqual((await agentState(team)).permissions, []);
  assert.equal((await state()).memory, 'Workspace only');
  assert.equal((await state()).runs.length, 1);
  assert.equal((await change({ remove: true })).status, 200);
  assert.equal((await get(workspacePath, team)).status, 404);
  assert.deepEqual((await agentState(team)).agents, []);
  console.log('Named agents, per-agent permissions, memory and history isolation passed.');
  assert.equal((await (await get(path, headers)).json()).watches[0].paused, true);
  assert.equal((await watch({ ...pause, action: 'resume' })).status, 200);
  assert.deepEqual((await (await watch({ ...pause, action: 'delete' })).json()).watches, []);
  console.log('Schedule scope, pause across restart, resume and removal passed.');
  assert.equal((await agentState(notes)).memory, memory);
  assert.equal((await put({ memory: '' }, notes)).status, 200);
  assert.equal((await agentState(notes)).memory, '');
  assert.equal(await askNotes(true), 'The result is 42.');
  console.log('Editable memory, isolation, provider scope, restart, validation and deletion passed.');

  // Seed a full history and prove a new run prunes only the current account.
  const sqlite = new DatabaseSync(join(dir, 'data/veyra.sqlite'));
  try {
    const seed = sqlite.prepare("INSERT INTO agent_runs (owner,id,started,status) VALUES ('admin',?,?,'completed')");
    for (let i = 0; i < 50; i++) seed.run('seed-' + i, i);
  } finally { sqlite.close(); }
  assert.equal((await sendChat(true)).status, 200);
  const readDb = new DatabaseSync(join(dir, 'data/veyra.sqlite'));
  try {
    assert.equal(readDb.prepare("SELECT count(*) n FROM agent_runs WHERE owner='admin'").get().n, 50);
    assert.equal(readDb.prepare("SELECT count(*) n FROM agent_runs WHERE owner='other'").get().n, 1);
  } finally { readDb.close(); }
  assert.equal((await sendChat(true, false, headers, undefined, false, 'example/other')).status, 403);
  assert.equal((await sendChat(false, false, headers, undefined, false, 'example/docs')).status, 403);
  const reviewer = auth('reviewer');
  assert.equal((await put(settings, reviewer)).status, 200);
  const gitRun = await sendChat(true, true, reviewer, undefined, false, 'example/docs');
  assert.equal(gitRun.status, 200);
  assert.equal(gitRun.headers.get('content-type'), agentMediaType);
  const gitEvents = [];
  assert.match(await readAgentStream(gitRun.body, (event) => gitEvents.push(event.name)), /https:\/\/github.com\/example\/docs#readme/);
  assert.deepEqual(gitEvents, ['github_readme', 'github_readme']);
  assert.ok((await agentState(reviewer)).runs.some((r) => r.tools.includes('github_readme')));
  const readmePath = '/api/agent/readme?repo=example%2Fdocs';
  assert.equal((await get(readmePath)).status, 401);
  assert.equal((await get('/api/agent/readme?repo=example%2Fother', headers)).status, 403);
  assert.equal((await get(readmePath, { ...headers, 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  const readme = await get(readmePath, headers);
  assert.equal(readme.status, 200);
  const snapshot = await readme.json();
  assert.equal(snapshot.path, 'README.md');
  assert.equal(snapshot.blobSha, 'a'.repeat(40));
  assert.match(snapshot.text, /Local setup is documented/);
  const propose = (goal, patch = {}) => fetch(base+'/api/agent/propose',{
    method:'POST',headers:{...reviewer, Origin:base,'Content-Type':'application/json'},
    body:JSON.stringify({repo:'example/docs',goal,blobSha:snapshot.blobSha,...patch}),
  });
  assert.equal((await propose('update',{repo:'example/other'})).status,403);
  const proposalUsage = new DatabaseSync(join(dir, 'data/veyra.sqlite'), {readOnly:true});
  try {
    const paidUsage = () => proposalUsage.prepare("SELECT used FROM quota WHERE key='day/reviewer'").get()?.used ?? 0;
    const earlier = paidUsage();
    assert.equal((await propose('update',{blobSha:'f'.repeat(40)})).status,409);
    assert.equal(paidUsage(), earlier, 'stale preview does not spend shared model quota');
  } finally { proposalUsage.close(); }
  assert.equal((await propose('invalid')).status,422);
  assert.equal((await propose('update',{approve:true})).status,400);
  const proposal = await (await propose('update')).json();
  assert.equal(proposal.draft,'# Sample docs\nReviewed local setup.');
  console.log('Verified AI proposal, stale source and write separation passed.');
  assert.match(readme.headers.get('cache-control'), /no-store/);
  assert.equal((await fetch(base + readmePath, { method: 'POST', headers })).status, 405);
  for (let i = 0; i < 5; i++) assert.equal((await get(readmePath, headers)).status, 200);
  assert.equal((await get(readmePath, headers)).status, 429);
  assert.equal((await get(readmePath, other)).status, 200, 'quota is scoped to the account');
  assert.equal(config.githubPublishRepo, undefined, 'draft publishing is off by default');
  const writePath = base + '/api/agent/readme-publish';
  for (const auth of [{}, other, headers]) {
    const response = await fetch(writePath, {
      method: 'POST', headers: { ...auth, Origin: base, 'Content-Type': 'application/json' }, body: '{}',
    });
    assert.ok([401, 403].includes(response.status));
  }
  assert.equal((await get('/api/agent/readme-publish', headers)).status, 405);
  await stop(child);
  child = await start(true);
  assert.equal((await (await get('/api/config', headers)).json()).githubPublishRepo, 'example/docs');
  assert.equal((await (await get('/api/config', other)).json()).githubPublishRepo, undefined);
  const draft = proposal.draft;
  const approval = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', repo: 'example/docs', path: snapshot.path,
    blobSha: snapshot.blobSha, draft, patch: readmePatch(snapshot.path, snapshot.text, draft).patch, approve: true };
  const publish = (auth, origin, payload = approval) => fetch(writePath, {
    method: 'POST', headers: { ...auth, Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  assert.equal((await publish(other, base)).status, 403);
  assert.equal((await publish(headers, 'https://wrong.example')).status, 403);
  assert.equal((await publish(headers, base, { ...approval, approve: false })).status, 400);
  const published = await publish(headers, base);
  assert.equal(published.status, 201, JSON.stringify(await published.clone().json()));
  assert.equal((await published.json()).url, 'https://github.com/example/docs/pull/31');
  assert.equal((await publish(headers, base)).status, 409);
  const logRoute = '/api/agent/readme-publication-log';
  assert.equal((await get(logRoute, other)).status, 403);
  const known = await (await get(logRoute, headers)).json();
  assert.equal(known.entries[0].number, 31);
  assert.equal(known.entries[0].status, 'created');
  assert.doesNotMatch(JSON.stringify(known), /Reviewed local setup|github_pat_/);
  assert.equal(known.entries[0].head_sha, undefined);
  const unresolved = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const oldBranch = 'veyra/readme-' + unresolved;
  const store = new DatabaseSync(join(dir, 'data/veyra.sqlite'));
  try {
    store.prepare('INSERT INTO readme_publications (owner,id,repo,branch,created,head_sha,base_ref) VALUES (?,?,?,?,?,?,?)')
      .run('admin', unresolved, 'example/docs', oldBranch, Date.now(), 'c'.repeat(40), 'main');
  } finally { store.close(); }
  const unconfirmed = (await (await get(logRoute, headers)).json()).entries.find((item) => item.id === unresolved);
  assert.equal(unconfirmed.status, 'unconfirmed');
  assert.equal(unconfirmed.canCheck, true);
  const check = (authorization, origin) => fetch(base + logRoute, {
    method: 'PUT', headers: { ...authorization, Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: unresolved }),
  });
  assert.equal((await check(other, base)).status, 403);
  assert.equal((await check(headers, 'https://wrong.example')).status, 403);
  const resolved = await check(headers, base);
  assert.equal(resolved.status, 200);
  assert.equal((await resolved.json()).entry.number, 32);
  const latest = (await (await get(logRoute, headers)).json()).entries.find((item) => item.id === unresolved);
  assert.equal(latest.status, 'matched');
  assert.equal(latest.canCheck, false);
  assert.equal(latest.url, 'https://github.com/example/docs/pull/32');
  console.log('Owner-only publishing activity and read-only recovery passed.');
  console.log('Owner-only draft approval, authenticated mock publishing, and duplicate prevention passed.');
  console.log('README preview fetch, authorization, scope and quotas passed.');
  console.log('Selected GitHub README, source link, unauthorized selection, and tool history passed.');
  const sendArticle = (article, agent = true) =>
    fetch(base + '/api/chat', {
      method: 'POST',
      headers: { ...headers, Origin: base, 'Content-Type': 'application/json', Accept: agentMediaType },
      body: JSON.stringify({
        messages: [{ role: 'user', content: 'What is solar energy?' }],
        style: 'Balanced', agent, article,
      }),
    });
  assert.equal((await sendArticle('https://en.wikipedia.org/wiki/Solar_energy')).status, 400);
  assert.equal((await sendArticle('Solar energy', false)).status, 400);
  const citeDb = new DatabaseSync(join(dir, 'data/veyra.sqlite'));
  try { citeDb.prepare("DELETE FROM quota WHERE key IN ('minute/admin','day/admin','day/all')").run(); }
  finally { citeDb.close(); }
  const cited = await sendArticle('Solar energy');
  assert.equal(cited.status, 200);
  assert.equal(cited.headers.get('content-type'), agentMediaType);
  const citedEvents = [];
  const citedText = await readAgentStream(cited.body, (event) => citedEvents.push(event));
  assert.match(citedText, /radiant light and heat/);
  assert.match(citedText, /Sources consulted\n- https:\/\/en\.wikipedia\.org\/wiki\/Solar_energy/);
  assert.deepEqual(citedEvents.map(({ type, name }) => [type, name]), [
    ['tool-start', 'wikipedia_summary'], ['tool-end', 'wikipedia_summary'],
  ]);
  assert.equal(citedEvents.at(-1).summary, '52 summary characters read');
  console.log('Wikipedia title validation, live summary fetch and supplied citation passed.');
  for (const prompt of ['Mock provider credential echo', 'Mock provider oversized body', 'Mock provider redirect']) {
    const reply = await fetch(base + '/api/chat', { method:'POST', headers:{...headers, Origin:base, 'Content-Type':'application/json'},
      body:JSON.stringify({messages:[{role:'user',content:prompt}],style:'Balanced'}) });
    assert.equal(reply.status,502);
    assert.doesNotMatch(await reply.text(), /fake-agent-test-key|x{100}/);
  }
  console.log('Cloud chat rejects provider redirects, oversized replies and credential echoes.');
  console.log('Agent profile and metadata retention, restart, isolation, stop, and temporary chats passed.');
  console.log('Authenticated Agent Mode stream, calculator round trip, cancellation and normal chat passed.');
  console.log('Public landing, protected endpoints, local login and redirects passed.');
} finally {
  if (child) await stop(child);
  rmSync(dir, { recursive: true, force: true });
}
