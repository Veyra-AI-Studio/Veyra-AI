import { strict as assert } from 'node:assert';
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

class MemoryStorage {
  entries = new Map();
  getItem(key) { return this.entries.get(key) ?? null; }
  setItem(key, value) { this.entries.set(key, value); }
  removeItem(key) { this.entries.delete(key); }
}

const directory = await mkdtemp(join(tmpdir(), 'veyra-local-profile-'));
try {
  const outfile = join(directory, 'profile.mjs');
  await build({ entryPoints: [fileURLToPath(new URL('../app/local-profile-crypto.ts', import.meta.url))], outfile, bundle: true, platform: 'node', format: 'esm' });
  globalThis.location = { hostname: '127.0.0.1', protocol: 'http:' };
  globalThis.window = { isSecureContext: true };
  globalThis.localStorage = new MemoryStorage();
  globalThis.sessionStorage = new MemoryStorage();
  const p = await import(pathToFileURL(outfile).href);
  assert.equal(await p.loadLocalProfile(), null);
  const profile = await p.createLocalProfile('Test Profile', 'a proper password');
  assert.equal(profile.key.extractable, false);
  assert.equal((await p.loadLocalProfile()).id, profile.id);
  const data = { secret: 'a private note', messages: [1, 2, 3] };
  const ciphertext = await p.sealLocalValue(profile, 'history', data);
  assert(!ciphertext.includes('private note'));
  assert.deepEqual(await p.openLocalValue(profile, 'history', ciphertext), data);
  assert.notEqual(await p.sealLocalValue(profile, 'history', data), ciphertext);
  await assert.rejects(p.openLocalValue(profile, 'settings', ciphertext));
  const changed = JSON.parse(ciphertext);
  changed.data = (changed.data[0] === 'A' ? 'B' : 'A') + changed.data.slice(1);
  await assert.rejects(p.openLocalValue(profile, 'history', JSON.stringify(changed)));
  const permanent = JSON.stringify([...localStorage.entries]);
  const session = JSON.parse([...sessionStorage.entries][0][1]);
  assert(!permanent.includes('a proper password'));
  assert(!permanent.includes(session.key));
  p.lockLocalProfile();
  assert.equal(await p.loadLocalProfile(), null);
  await assert.rejects(p.unlockLocalProfile(profile.id, 'not the right password'));
  const reopened = await p.unlockLocalProfile(profile.id, 'a proper password');
  assert.deepEqual(await p.openLocalValue(reopened, 'history', ciphertext), data);
  await assert.rejects(p.createLocalProfile('TEST PROFILE', 'a proper password'));
  await assert.rejects(p.createLocalProfile('Other Profile', 'too short'));
  const other = await p.createLocalProfile('Other Profile', 'another good password');
  await assert.rejects(p.openLocalValue(other, 'history', ciphertext));
  assert.equal(p.listLocalProfiles().length, 2);
  p.lockLocalProfile();
  location.hostname = 'veyra-ai-vn8e.onrender.com';
  assert.equal(p.localProfilesAvailable(), false);
  assert.equal(await p.loadLocalProfile(), null);
  await assert.rejects(p.createLocalProfile('Third Profile', 'another good password'));
  assert.throws(() => p.listLocalProfiles());
  console.log('Local profile verification passed: encrypted data, profile isolation, session reload, password and corruption rejection, duplicate names, localhost restriction.');
} finally { await rm(directory, { recursive: true, force: true }); }
