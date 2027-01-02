/** Password-unlocked storage for Veyra Local. These are browser-local profiles,
 * not hosted accounts. An unlocked tab holds its derived key in sessionStorage
 * so same-origin page navigation preserves the session. No network calls. */
export type LocalProfile = { id: string; name: string; key: CryptoKey };
type ProfileRecord = { id: string; name: string; salt: string; verifier: string };
type ProfileSummary = { id: string; name: string };
const PROFILE_KEY = 'veyra-local-profiles-v1';
const SESSION_KEY = 'veyra-local-profile-session-v1';
const ITERATIONS = 600_000;
const MAX_PROFILES = 16;
const MAX_VALUE_BYTES = 2 * 1024 * 1024;
const MAX_SEALED_CHARS = 3 * 1024 * 1024;
const ID = /^[a-f0-9]{32}$/;
const NAME = /^[a-zA-Z0-9][a-zA-Z0-9 _.-]{1,39}$/;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', {fatal: true});
const verifierScope = 'internal-profile-verifier';
const verifierValue = 'veyra-local-profile-v1';

/** Loopback is a browser secure context; never collect a password on a hosted origin. */
export function localProfilesAvailable() {
  return typeof location !== 'undefined' && ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)
    && ['http:', 'https:'].includes(location.protocol) && typeof window !== 'undefined'
    && window.isSecureContext && !!globalThis.crypto?.subtle;
}
function ensureLocal() {
  if (!localProfilesAvailable()) throw Error('Local profiles are only available on a secure localhost connection.');
}
function b64(bytes: Uint8Array) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}
function from64(value: unknown, limit: number): Uint8Array<ArrayBuffer> {
  if (typeof value !== 'string' || !value.length || value.length > Math.ceil(limit / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw Error('Invalid encrypted profile data.');
  const binary = atob(value);
  if (binary.length > limit) throw Error('Invalid encrypted profile data.');
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  if (b64(out) !== value) throw Error('Invalid encrypted profile data.');
  return out;
}
function exactBytes(value: unknown, length: number) {
  const out = from64(value, length);
  if (out.length !== length) throw Error('Invalid encrypted profile data.');
  return out;
}
function readRecords(): ProfileRecord[] {
  ensureLocal();
  const saved = localStorage.getItem(PROFILE_KEY);
  if (!saved) return [];
  if (saved.length > 64_000) throw Error('Local profile directory is unreadable.');
  const parsed = JSON.parse(saved);
  if (!Array.isArray(parsed) || parsed.length > MAX_PROFILES) throw Error('Local profile directory is unreadable.');
  const ids = new Set<string>(), names = new Set<string>();
  for (const item of parsed) {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !ID.test(item.id) || typeof item.name !== 'string' || !NAME.test(item.name) || item.name !== item.name.trim() || typeof item.verifier !== 'string' || item.verifier.length > 4096 || ids.has(item.id) || names.has(item.name.toLowerCase())) throw Error('Local profile directory is unreadable.');
    exactBytes(item.salt, 16);
    ids.add(item.id); names.add(item.name.toLowerCase());
  }
  return parsed;
}
export function listLocalProfiles(): ProfileSummary[] {
  return readRecords().map(({id, name}) => ({id, name}));
}
function validPassword(password: string) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 256) throw Error('Use a local password of 12–256 characters.');
}
async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  validPassword(password);
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2', hash:'SHA-256', salt, iterations:ITERATIONS}, material, 256));
}
async function importKey(bits: Uint8Array<ArrayBuffer>) {
  return crypto.subtle.importKey('raw', bits, {name:'AES-GCM'}, false, ['encrypt', 'decrypt']);
}
function associated(profile: LocalProfile, scopeKey: string) {
  if (!ID.test(profile.id) || typeof scopeKey !== 'string' || !scopeKey.length || scopeKey.length > 300) throw Error('Invalid local data scope.');
  return encoder.encode(JSON.stringify(['veyra-local-data-v1',profile.id,scopeKey]));
}
/** Ciphertext is authenticated to the profile and data slot. */
export async function sealLocalValue(profile: LocalProfile, scopeKey: string, value: unknown): Promise<string> {
  ensureLocal();
  const json = JSON.stringify(value);
  if (json === undefined) throw Error('Local value is not serializable.');
  const data = encoder.encode(json);
  if (data.length > MAX_VALUE_BYTES) throw Error('Local item is too large to autosave; export it instead.');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:associated(profile,scopeKey),tagLength:128}, profile.key, data);
  return JSON.stringify({v:1,iv:b64(iv),data:b64(new Uint8Array(encrypted))});
}
export async function openLocalValue(profile: LocalProfile, scopeKey: string, serialized: string): Promise<unknown> {
  ensureLocal();
  if (typeof serialized !== 'string' || serialized.length > MAX_SEALED_CHARS) throw Error('Invalid encrypted local value.');
  const envelope = JSON.parse(serialized);
  if (!envelope || envelope.v !== 1) throw Error('Invalid encrypted local value.');
  const iv = exactBytes(envelope.iv, 12);
  const data = from64(envelope.data, MAX_VALUE_BYTES+16);
  if (data.length < 16) throw Error('Invalid encrypted local value.');
  const result = await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:associated(profile,scopeKey),tagLength:128},profile.key,data);
  return JSON.parse(decoder.decode(result));
}
function keepSession(profile: LocalProfile, bits: Uint8Array) {
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({id:profile.id,key:b64(bits)})); }
  catch { throw Error('This browser cannot keep a local profile unlocked. Enable session storage and unlock again.'); }
}
export async function createLocalProfile(name: string, password: string): Promise<LocalProfile> {
  ensureLocal();
  name = name.trim();
  if (!NAME.test(name)) throw Error('Choose a name of 2–40 letters, numbers, spaces, dots, underscores or hyphens.');
  validPassword(password);
  function available(records: ProfileRecord[]) {
    if (records.length >= MAX_PROFILES) throw Error('This browser already contains the maximum of 16 local profiles.');
    if (records.some(record => record.name.toLowerCase() === name.toLowerCase())) throw Error('That local profile name already exists. Unlock it instead.');
  }
  available(readRecords());
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const bits = await derive(password, salt);
  try {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), x=>x.toString(16).padStart(2,'0')).join('');
    const profile: LocalProfile = {id,name,key:await importKey(bits)};
    const verifier = await sealLocalValue(profile, verifierScope, verifierValue);
    // Recheck after asynchronous derivation, just before storing the directory.
    const records = readRecords();
    available(records);
    localStorage.setItem(PROFILE_KEY, JSON.stringify([...records, {id,name,salt:b64(salt),verifier}]));
    keepSession(profile,bits);
    return profile;
  } finally { bits.fill(0); }
}
export async function unlockLocalProfile(id: string, password: string): Promise<LocalProfile> {
  ensureLocal();
  validPassword(password);
  const record = readRecords().find(record=>record.id === id);
  if (!record) throw Error('Choose an existing local profile.');
  const bits = await derive(password, exactBytes(record.salt, 16));
  try {
    const profile = {id:record.id,name:record.name,key:await importKey(bits)};
    try { if (await openLocalValue(profile,verifierScope,record.verifier) !== verifierValue) throw Error(); }
    catch { throw Error('Could not unlock this profile. Check your local password.'); }
    keepSession(profile,bits);
    return profile;
  } finally { bits.fill(0); }
}
export function lockLocalProfile() {
  ensureLocal();
  sessionStorage.removeItem(SESSION_KEY);
}
export async function loadLocalProfile(): Promise<LocalProfile|null> {
  if (!localProfilesAvailable()) return null;
  let bits: Uint8Array<ArrayBuffer>|undefined;
  try {
    const saved = sessionStorage.getItem(SESSION_KEY);
    if (!saved) return null;
    if (saved.length > 256) throw Error();
    const session = JSON.parse(saved);
    const record = readRecords().find(record => record.id === session.id);
    if (!record) throw Error();
    bits = exactBytes(session.key, 32);
    const profile: LocalProfile = {id:record.id,name:record.name,key:await importKey(bits)};
    if (await openLocalValue(profile,verifierScope,record.verifier) !== verifierValue) throw Error();
    return profile;
  } catch {
    try { sessionStorage.removeItem(SESSION_KEY); } catch { /* storage blocked */ }
    return null;
  } finally { bits?.fill(0); }
}
