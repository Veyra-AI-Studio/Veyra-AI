// Run after npm run build. All writes go to a temporary installation.
import { mkdtempSync, symlinkSync, rmSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
const dir = mkdtempSync(join(tmpdir(), 'veyra-entry-'));
for (const file of ['dist', 'public', 'drizzle'])
  symlinkSync(resolve(file), join(dir, file), 'dir');
const base = 'http://127.0.0.1:38971';
const child = spawn(process.execPath, [resolve('server.mjs')], {
  cwd: dir,
  env: { PORT: '38971', PUBLIC_URL: base },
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
  console.log('Public landing, protected endpoints, local login and redirects passed.');
} finally {
  child.kill();
  if (child.exitCode === null && child.signalCode === null) await once(child, 'exit');
  rmSync(dir, { recursive: true, force: true });
}
