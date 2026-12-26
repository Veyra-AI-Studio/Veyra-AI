import { memberAuth } from './accounts.mjs';
import { echoStatus } from './agents/echo.mjs';
import {updater} from './updater.mjs';
const releases = updater();
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { agentMediaType } from './agents/protocol.mjs';
import { checkNextWatch } from './agents/watches.mjs';
import { githubAllowlist } from './agents/github.mjs';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, createReadStream, readdirSync } from 'node:fs';
import { extname } from 'node:path';
import { createHash, timingSafeEqual } from 'node:crypto';
import {
  env,
  current,
  currentUsername,
  defaults,
  initialPlan,
  models,
  markets,
  status,
  config,
  chat,
  testProviders,
  agent,
  watches,
  daily,
  propose,
  githubAccount,
  agentReadme,
  readmePublish,
  publicationLog,
  billing,
  library,
  webhook,
} from './dist/api.mjs';

const port = Number(env.PORT || 3000);
const origin = new URL(env.PUBLIC_URL || env.RENDER_EXTERNAL_URL || 'http://localhost:' + port).origin;
const accounts = new Map(Object.entries(JSON.parse(env.USERS_JSON || '{}')));
if (!accounts.size) {
  const file = 'data/admin-password';
  try {
    writeFileSync(file, randomBytes(24).toString('base64url'), { flag: 'wx', mode: 0o600 });
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }
  accounts.set('admin', readFileSync(file, 'utf8').trim());
  console.log('Use the admin login with the private password in ' + file);
}
for (const [name, password] of accounts) {
  if (!/^[a-zA-Z0-9_-]{1,48}$/.test(name) || typeof password !== 'string' || password.length < 16)
    throw Error('Use simple usernames and passwords of at least 16 characters');
}
if (accounts.has('admin'))
  env.DB.prepare('INSERT OR IGNORE INTO studio(id,owner,brand) VALUES(1,?,?)')
    .bind('admin', JSON.stringify(defaults))
    .run();
const auth = memberAuth({db:env.DB,store:env.CONTROL || undefined,env,accounts,origin});
const digest = (value) => createHash('sha256').update(value).digest();
async function user(req) {
  const session = await auth.signedIn(req);
  if (session) return session;
  if (auth.basicBlocked(req)) return;
  const raw = req.headers.authorization || '';
  if (!raw.startsWith('Basic ')) return;
  const pair = Buffer.from(raw.slice(6), 'base64').toString();
  const i = pair.indexOf(':');
  if (i < 1) return;
  const id = pair.slice(0, i);
  if (accounts.has(id) && timingSafeEqual(digest(accounts.get(id)), digest(pair.slice(i + 1))))
    return id;
}
const routes = new Map(
  Object.entries({
    '/api/config': config,
    '/api/models': models,
    '/api/status': status,
    '/api/markets': markets,
    '/api/chat': chat,
    '/api/test-providers': testProviders,
    '/api/agent': agent,
    '/api/agent/watches': watches,
    '/api/agent/daily': daily,
    '/api/agent/propose': propose,
    '/api/agent/github-account': githubAccount,
    '/api/agent/readme': agentReadme,
    '/api/agent/readme-publish': readmePublish,
    '/api/agent/readme-publication-log': publicationLog,
    '/api/billing': billing,
    '/api/library': library,
    '/api/billing/webhook': webhook,
  }),
);
const types = {
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.wasm': 'application/wasm',
  '.css': 'text/css',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.html': 'text/html',
};
const files = new Map([
  ['/', 'public/index.html'],
  ['/client.js', 'dist/client.js'],
  ['/client.css', 'dist/client.css'],
]);
for (const file of readdirSync('public', { recursive: true }))
  if (types[extname(file)]) files.set('/' + file, 'public/' + file);
createServer(async (req, res) => {
  const fail = (code) => {
    res.statusCode = code;
    res.end();
  };
  try {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cache-Control', 'private, no-store');
    const url = new URL(req.url, origin);
    if (url.origin !== origin) return fail(400);
    const route = routes.get(url.pathname);
    const id = await user(req);
    if (await auth.handle(req,res,url,id)) return;
    // Plugin portal uses the same verified account/session, not an additional
    // auth database or an anonymous copy of the user's collection.
    const workspaces = new Set(['/plugins','/trading','/account']);
    const loginFor = path => path === '/plugins' ? '/plugins/login' : '/login?return_to=' + encodeURIComponent(path);
    if (workspaces.has(url.pathname)) {
      if (!['GET','HEAD'].includes(req.method)) return fail(405);
      if (!id) {res.writeHead(303,{Location:loginFor(url.pathname)});return res.end();}
      res.setHeader('Content-Type','text/html; charset=utf-8');
      if (req.method==='HEAD') return res.end();
      return createReadStream('public/index.html').on('error',()=>fail(404)).pipe(res);
    }
    const legacyWorkspace = '/' + (url.searchParams.get('workspace') || '');
    if (url.pathname === '/' && workspaces.has(legacyWorkspace)) {
      if (!['GET','HEAD'].includes(req.method)) return fail(405);
      res.writeHead(303,{Location:id?legacyWorkspace:loginFor(legacyWorkspace)});return res.end();
    }
    if (auth.member(id)) {
      // Open registration alone does not grant operator-funded integrations.
      // The narrow test route checks its own explicit tester/provider allowlists.
      if (route && route !== testProviders && !(req.method === 'GET' && [config,status,models,billing].includes(route))) return fail(403);
      if (route === billing) {
        res.setHeader('Content-Type','application/json');
        return res.end(JSON.stringify({...initialPlan,loggedIn:true,cloud:false,signin:'/login'}));
      }
    }
    if (url.pathname === '/api/echo/checks') {
      if (req.method !== 'GET') return fail(405);
      const result = echoStatus(env, accounts, req.headers);
      if (!result) return fail(403);
      res.setHeader('Content-Type','application/json');
      return res.end(JSON.stringify(result));
    }
    if (url.pathname === '/api/releases') {
      if (id !== 'admin') return fail(403);
      res.setHeader('Content-Type','application/json');
      if (req.method === 'GET') return res.end(JSON.stringify(await releases.check()));
      if (req.method !== 'POST') return fail(405);
      if (req.headers.origin !== origin || req.headers['x-veyra-approve'] !== 'deploy') return fail(403);
      const ok = await releases.apply(url.searchParams.get('tag'),url.searchParams.get('sha'));
      if (!ok) return fail(409);
      return res.end('{"requested":true}');
    }
    if (!id && route && route !== webhook && route !== status &&
        !(route === config && req.method === 'GET')) return fail(401);
    if (!route) {
      const file = files.get(url.pathname);
      if (!file) return fail(404);
      res.setHeader('Content-Type', types[extname(file)]);
      return createReadStream(file)
        .on('error', () => fail(404))
        .pipe(res);
    }
    if (!['GET', 'POST', 'PUT'].includes(req.method) || !Object.hasOwn(route, req.method))
      return fail(405);
    if (req.method !== 'GET' && route !== webhook && req.headers.origin !== origin)
      return fail(403);
    const chunks = [];
    let bytes = 0;
    for await (const chunk of req) {
      if ((bytes += chunk.length) > 1000000) return fail(413);
      chunks.push(chunk);
    }
    const disconnect = new AbortController();
    res.once('close', () => {
      if (!res.writableFinished) disconnect.abort();
    });
    const request = new Request(url, {
      signal: disconnect.signal,
      method: req.method,
      headers: req.headers,
      body: bytes ? Buffer.concat(chunks) : undefined,
    });
    const displayUsername = ((route === config && req.method === 'GET') || route === testProviders)
      ? await auth.username(id) : undefined;
    const answer = await current.run(id, () => currentUsername.run(
      displayUsername,
      () => route[req.method](request),
    ));
    res.writeHead(answer.status, Object.fromEntries(answer.headers));
    if (answer.body && answer.headers.get('content-type') === agentMediaType)
      await pipeline(Readable.fromWeb(answer.body), res);
    else res.end(Buffer.from(await answer.arrayBuffer()));
  } catch {
    if (!res.headersSent) fail(500);
    else res.end();
  }
}).listen(port, env.HOST || '127.0.0.1', () => console.log('Veyra at ' + origin));

const watchRepos = githubAllowlist(env.VEYRA_GITHUB_READ_REPOS);
setInterval(() => {
  checkNextWatch(env.DB, accounts, watchRepos).catch(() => console.error('Scheduled README check unavailable'));
}, 15000).unref();
setInterval(() => {
  daily.tick(accounts).catch(() => console.error('Daily task unavailable'));
}, 15000).unref();
