import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const sha = value => createHash('sha256').update(value).digest('hex');
const equal = (a, b) => timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));
const validName = name => /^[a-z0-9_-]{3,32}$/.test(name);
const validPassword = password => typeof password === 'string' && password.length >= 16 && Buffer.byteLength(password) <= 256;
const memberId = () => 'member_' + randomBytes(16).toString('hex');
const ttl = 7 * 24 * 60 * 60 * 1000;
const cookie = (name, value, age, secure) => name + '=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age + (secure ? '; Secure' : '');
const cookieValue = (req, name) => (req.headers.cookie || '').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1);
const safeReturn = value => ['/plugins', '/account', '/trading', '/?workspace=settings', '/?plans=compare', '/?plans=stripe', '/?workspace=chat', '/?workspace=code', '/?workspace=plugins', '/?workspace=providers'].includes(value) || typeof value==='string' && /^\/\?workspace=providers&provider=[0-8]$/.test(value) ? value : '/';
const reserved = new Set(['admin','owner','support','root','system','local-preview','guest','offline']);
const fakeSalt = randomBytes(16).toString('hex');

function sqliteAccountStore(db) {
  return {
    memberById: id => db.prepare('SELECT id,username,salt,hash FROM member_accounts WHERE id=?').bind(id).first(),
    memberByName: name => db.prepare('SELECT id,username,salt,hash FROM member_accounts WHERE username=?').bind(name).first(),
    session: token => db.prepare('SELECT owner,credential,expires FROM member_sessions WHERE token_hash=?').bind(token).first(),
    createMember: (id,name,salt,hash,created) => !!db.prepare('INSERT OR IGNORE INTO member_accounts SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM member_accounts)<100').bind(id,name,salt,hash,created).run().meta.changes,
    startSession: (previous,owner,credential,token,now,expires) => {
      if (previous) db.prepare('DELETE FROM member_sessions WHERE token_hash=?').bind(previous).run();
      db.prepare('DELETE FROM member_sessions WHERE expires<=?').bind(now).run();
      db.prepare('DELETE FROM member_sessions WHERE owner=? AND token_hash IN (SELECT token_hash FROM member_sessions WHERE owner=? ORDER BY expires DESC LIMIT -1 OFFSET 9)').bind(owner,owner).run();
      db.prepare('INSERT INTO member_sessions VALUES(?,?,?,?)').bind(token,owner,credential,expires).run();
    },
    revokeSession: token => db.prepare('DELETE FROM member_sessions WHERE token_hash=?').bind(token).run(),
  };
}

export function memberAuth({ db, store = sqliteAccountStore(db), env, accounts, origin }) {
  const secure = origin.startsWith('https://');
  const safeTransport = secure || ['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname);
  const registration = env.VEYRA_REGISTRATION_ENABLED === 'true';
  const invitation = env.VEYRA_REGISTRATION_INVITE || '';
  const preview = env.VEYRA_REGISTRATION_PREVIEW === 'true';
  const enabled = registration && safeTransport && (!preview || invitation.length >= 16);
  const sessionName = secure ? '__Host-veyra_session' : 'veyra_session';
  const blockedName = secure ? '__Host-veyra_signed_out' : 'veyra_signed_out';
  const configuredNames = new Set([...accounts.keys()].map(x=>x.toLowerCase()));
  let window = 0, count = 0, active = 0;
  const attempts = new Map();
  const rate = (name) => {
    const now = Math.floor(Date.now()/60000);
    if (now !== window) { window=now; count=0; attempts.clear(); }
    if (++count > 60 || active >= 2) return false;
    const n = (attempts.get(name) || 0) + 1;
    attempts.set(name,n);
    return n <= 6;
  };
  const rowFor = async owner => store.memberById(owner);
  const nameFor = async name => store.memberByName(name);
  const fingerprint = async owner => accounts.has(owner) ? 'configured:' + sha(accounts.get(owner)) : (await rowFor(owner))?.hash;
  async function hash(password, salt) {
    active++;
    try {
      return (await derive(password, Buffer.from(salt,'hex'), 32, {N:32768,r:8,p:3,maxmem:64*1024*1024})).toString('hex');
    } finally { active--; }
  }
  async function signedIn(req) {
    const token = cookieValue(req,sessionName);
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return;
    const row = await store.session(sha(token));
    if (row && row.expires > Date.now() && await fingerprint(row.owner) === row.credential) return row.owner;
  }
  async function start(req,res,owner,destination) {
    const previous = cookieValue(req,sessionName);
    const token = randomBytes(32).toString('hex'), now = Date.now();
    await store.startSession(previous && /^[a-f0-9]{64}$/.test(previous) ? sha(previous) : null,
      owner, await fingerprint(owner), sha(token), now, now + ttl);
    res.writeHead(303,{Location:destination,'Set-Cookie':[cookie(sessionName,token,ttl/1000,secure),cookie(blockedName,'',0,secure)]});
    res.end();
  }
  async function logout(req,res,destination='/?page=home') {
    const token=cookieValue(req,sessionName);
    if (token && /^[a-f0-9]{64}$/.test(token)) await store.revokeSession(sha(token));
    res.writeHead(303,{Location:destination,'Set-Cookie':[cookie(sessionName,'',0,secure),cookie(blockedName,'1',ttl/1000,secure)]});
    res.end();
  }
  function form(res, mode, error='', status=200, destination='/') {
    const newAccount = mode==='register';
    const plugins = destination==='/plugins';
    const prefix=plugins?'/plugins':'';
    const successor = m => prefix+'/'+m+(plugins||destination==='/'?'':'?return_to='+encodeURIComponent(destination));
    const product=plugins?'Veyra Plugins':'Veyra AI';
    const heading=plugins?'Your tools. Your next build.':'Ideas without limits.';
    const introduction=plugins?'Review extension metadata, organize GitHub projects and build your collection in one workspace.':'Your own space to write, code, learn and explore.';
    const context=plugins?'VEYRA / PLUGINS WORKSPACE':'VEYRA / ACCOUNT';
    const description=newAccount?'Choose a username and a strong password to get started.':plugins?'Sign in with your existing Veyra account to access Plugins.':'Sign in to open your personal AI workspace.';
    res.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"});
    res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${newAccount?'Create an account':'Sign in'} · ${product}</title><link rel="icon" href="/veyra-ai.png"><link rel="stylesheet" href="/auth.css"></head><body><main class="auth-shell${plugins?' plugin-auth':''}"><section class="welcome"><a class="brand" href="/?page=home"><img src="/veyra-ai.png" alt="">${product}</a><div class="halo"></div><div class="welcome-copy"><p class="eyebrow">${plugins?'EXTENSION WORKSPACE / PREVIEW':'YOUR AI. YOUR WORKSPACE.'}</p><h1>${heading}</h1><p>${introduction}</p>${plugins?'<div class="plugin-auth-features"><span>Import metadata</span><span>Review tools</span><span>Link public GitHub repos</span></div>':''}<a href="/?page=home">← Back to Veyra</a></div></section><section class="form-wrap"><div class="card"><p class="eyebrow">${context}</p><h2>${newAccount?'Create your account':plugins?'Sign in to Plugins':'Welcome back'}</h2><p>${description}</p>${preview?'<aside>Testing environment. Accounts may be erased when this service restarts. Do not use personal or production credentials.</aside>':''}${error?'<p class="error" role="alert">'+error+'</p>':''}<form method="post" action="${prefix}/${mode}"><input type="hidden" name="return_to" value="${destination}"><label for="username">Username</label><input id="username" name="username" autocomplete="username" ${newAccount?'minlength="3" maxlength="32" pattern="[a-zA-Z0-9_-]+"':'maxlength="48"'} required><label for="password">Password</label><input id="password" name="password" type="password" minlength="16" maxlength="256" autocomplete="${newAccount?'new-password':'current-password'}" required>${newAccount?'<small>At least 16 characters. Keep a copy in your password manager.</small><label for="confirm">Confirm password</label><input id="confirm" name="confirm" type="password" autocomplete="new-password" required minlength="16" maxlength="256">':''}${newAccount&&invitation?'<label for="invite">Invitation code</label><input id="invite" name="invite" type="password" required maxlength="256" autocomplete="off">':''}${newAccount?'<label class="agree"><input name="agree" type="checkbox" value="yes" required><span>I agree to the <a href="/?page=terms">Terms</a> and <a href="/?page=privacy">Privacy Policy</a>.</span></label>':''}<button type="submit">${newAccount?'Create account':'Sign in'} <span>→</span></button></form><p class="switch">${newAccount?'Already have an account? <a href="'+successor('login')+'">Sign in</a>':enabled?'New to Veyra? <a href="'+successor('register')+'">Create an account</a>':'Need an account? Registration is currently closed.'}</p><footer><a href="/?page=privacy">Privacy</a><a href="/?page=terms">Terms</a><a href="/?page=status">Status</a><a href="/?page=download">Get Veyra Local</a></footer></div></section></main></body></html>`);
  }
  async function handle(req,res,url,id) {
    const pluginEntry=/^\/plugins\/(login|register|logout)$/.test(url.pathname);
    const mode=pluginEntry?url.pathname.split('/')[2]:url.pathname.slice(1);
    if (!['login','register','logout'].includes(mode)) return false;
    if (mode==='register' && !enabled) { form(res,'login','Registration is currently closed.',403,pluginEntry?'/plugins':safeReturn(url.searchParams.get('return_to'))); return true; }
    if (mode==='logout' && req.method==='GET') {
      res.writeHead(405,{Allow:'POST'});res.end();return true;
    }
    if (req.method==='GET') {
      const destination=pluginEntry?'/plugins':safeReturn(url.searchParams.get('return_to'));
      if (id) {res.writeHead(303,{Location:destination});res.end();}
      else form(res,mode,'',200,destination);
      return true;
    }
    if (req.method!=='POST') {res.writeHead(405,{Allow:'GET, POST'});res.end();return true;}
    if (!safeTransport || req.headers.origin!==origin || req.headers['sec-fetch-site']==='cross-site') {res.writeHead(403);res.end();return true;}
    if (mode==='logout') { await logout(req,res,pluginEntry?'/plugins/login':'/?page=home');return true; }
    if (!req.headers['content-type']?.startsWith('application/x-www-form-urlencoded')) {res.writeHead(415);res.end();return true;}
    let bytes=0; const chunks=[];
    for await (const chunk of req) {if ((bytes+=chunk.length)>4096) {res.writeHead(413);res.end();return true;}chunks.push(chunk);}
    const data=new URLSearchParams(Buffer.concat(chunks).toString());
    const username=data.get('username') || '';
    const normalized=username.toLowerCase();
    const password=data.get('password') || '';
    const destination=pluginEntry?'/plugins':safeReturn(data.get('return_to'));
    const error = (message,status=400) => form(res,mode,message,status,destination);
    if (!rate(normalized.slice(0,64))) {error('Too many attempts. Try again in one minute.',429);return true;}
    if (mode==='register') {
      if (!validName(normalized) || reserved.has(normalized) || normalized.startsWith('member_') || configuredNames.has(normalized) ||
          !validPassword(password) || password!==data.get('confirm') || data.get('agree')!=='yes' ||
          (invitation && !equal(invitation,data.get('invite')||''))) {
        error('Check your username, matching passwords, agreement and invitation.');return true;
      }
      if (await nameFor(normalized)) {error('This username is unavailable.',409);return true;}
      const salt=randomBytes(16).toString('hex'), derived=await hash(password,salt), owner=memberId();
      const created=await store.createMember(owner,normalized,salt,derived,Date.now());
      if (!created) {error('Registration is unavailable; choose another username or contact the owner.',409);return true;}
      await start(req,res,owner,destination);return true;
    }
    if (Buffer.byteLength(password)>256 || !username || username.length>48) {error('Invalid username or password.',401);return true;}
    if(accounts.has(username) && equal(accounts.get(username),password)) {
      await start(req,res,username,destination);return true;
    }
    const row=await nameFor(normalized);
    const candidate=await hash(password,row?.salt || fakeSalt);
    if (!row || !equal(candidate,row.hash)) {error('Invalid username or password.',401);return true;}
    await start(req,res,row.id,destination); return true;
  }
  const username = async owner => {
    if (!owner) return;
    if (accounts.has(owner) && !/^member_[a-f0-9]{32}$/i.test(owner)) return owner;
    return (await rowFor(owner))?.username;
  };
  return {handle,signedIn,username,enabled,preview,member: id=>!!id && !accounts.has(id) && /^member_[a-f0-9]{32}$/.test(id),basicBlocked: req=>cookieValue(req,blockedName)==='1'};
}
