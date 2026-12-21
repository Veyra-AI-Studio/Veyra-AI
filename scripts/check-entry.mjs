// Run after npm run build. All writes go to a temporary installation.
import { mkdtempSync, symlinkSync, cpSync, rmSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { agentMediaType, readAgentStream } from '../agents/protocol.mjs';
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
const child = spawn(process.execPath, [
  '--import', preload('scripts/mock-agent-provider.mjs'), resolve('server.mjs'),
], {
  cwd: dir,
  env: { PORT: '38971', PUBLIC_URL: base, OPENAI_API_KEY: 'fake-agent-test-key' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
try {
  for await (const chunk of child.stdout) {
    if (chunk.toString().includes('Veyra at')) break;
  }
  const get = (path, headers = {}) => fetch(base + path, { headers, redirect: 'manual' });
  assert.equal((await get('/')).status, 200);
  assert.equal((await get('/api/releases')).status,403);
  assert.equal((await fetch(base+'/api/releases',{method:'POST'})).status,403);
  assert.equal((await (await get('/api/config')).json()).scope, 'guest');
  assert.equal((await get('/api/library')).status, 401);
  assert.equal((await get('/api/billing')).status, 401);
  assert.equal((await get('/data/admin-password')).status, 404);
  assert.equal((await get('/login')).status, 401);
  const password = readFileSync(join(dir, 'data/admin-password'), 'utf8');
  const headers = { Authorization: 'Basic ' + Buffer.from('admin:' + password).toString('base64') };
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
  const sendChat = (agent = false, stream = false, auth = headers, signal = undefined) =>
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
        ...(agent ? { agent: true } : {}),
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
  assert.deepEqual(events.map(({ type, name }) => [type, name]), [
    ['tool-start', 'calculate'], ['tool-end', 'calculate'],
  ]);
  const cancel = new AbortController();
  const interrupted = await sendChat(true, true, headers, cancel.signal);
  await assert.rejects(readAgentStream(interrupted.body, () => cancel.abort()), {
    name: 'AbortError',
  });
  assert.deepEqual((await (await sendChat(true)).json()).text, 'The result is 42.');
  console.log('Authenticated Agent Mode stream, calculator round trip, cancellation and normal chat passed.');
  console.log('Public landing, protected endpoints, local login and redirects passed.');
} finally {
  child.kill();
  if (child.exitCode === null && child.signalCode === null) await once(child, 'exit');
  rmSync(dir, { recursive: true, force: true });
}
