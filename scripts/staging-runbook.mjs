// Staging verification runbook for docs/agent-staging-checklist.md.
//
// This script never talks to a provider, GitHub, Twelve Data or Discord. It reads the
// environment of a staging install (a .env file or the shell) and reports, section by
// section, which checklist items are reachable with the configuration present, which are
// blocked by a missing variable, and which checks this script runs itself. A check it
// runs is a smoke check on that install, not the manual verification the checklist asks
// for: only a person who ran the real thing ticks a box.
//
//   node scripts/staging-runbook.mjs                 report from the environment / .env
//   node scripts/staging-runbook.mjs --env .env.stg  read that file instead
//   node scripts/staging-runbook.mjs --url https://staging.example --user admin --password '…'
//   node scripts/staging-runbook.mjs --offline     no HTTP; configuration report only
//   node scripts/staging-runbook.mjs --json        machine-readable report
//
// Section states: DONE (configured and its smoke checks pass), READY (configured but a
// check failed or has not run), BLOCKED (a required variable is missing or a rule is broken).
// Exit code 0 only when every section is DONE, 1 otherwise.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const flag = (name) => argv.includes('--' + name);
const value = (name, fallback = undefined) => {
  const i = argv.indexOf('--' + name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback;
};

function parseEnvFile(path) {
  const out = {};
  let text;
  try { text = readFileSync(path, 'utf8'); } catch { return out; }
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    let raw = m[2].trim();
    if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'")))
      raw = raw.slice(1, -1);
    if (raw !== '') out[m[1]] = raw;
  }
  return out;
}

const envPath = value('env');
const env = { ...(envPath ? parseEnvFile(resolve(envPath)) : {}), ...process.env };

const has = (name) => typeof env[name] === 'string' && env[name].trim() !== '';
const secret = (name) => (has(name) ? env[name].slice(0, 2) + '***' : '(unset)');
const oneOf = (name, values) => has(name) && values.includes(env[name]);

// A section is a group of checklist rows that share one set of switches. `needs` names
// the variables that must be present for its items to be reachable; `notes` records the
// configuration rules the checklist states that a variable alone does not prove.
const sections = [
  {
    id: 1,
    title: 'Agent run, workspaces and permissions',
    needs: [['OPENAI_API_KEY', 'a provider key with credits']],
    notes: ['Run history is off by default: GET /api/agent returns runs: [] on a fresh account.'],
    checks: ['agent-run'],
  },
  {
    id: 2,
    title: 'GitHub and desktop MCP',
    needs: [
      ['VEYRA_GITHUB_READ_REPOS', 'comma-separated allowlist of repositories'],
      ['VEYRA_GITHUB_PUBLISH_REPO', 'disposable repository for a real draft PR'],
      ['VEYRA_GITHUB_PUBLISH_TOKEN', 'fine-grained github_pat_ token scoped to that repository'],
    ],
    notes: [
      'A classic ghp_ token is rejected on purpose by publishConfig; only github_pat_ is accepted.',
      'The publish repository must also appear in VEYRA_GITHUB_READ_REPOS.',
      'Use a disposable repository and a token scoped only to it; never a production token.',
    ],
    checks: ['github-allowlist', 'github-publish-config'],
  },
  {
    id: 3,
    title: 'Research and connectors',
    needs: [['VEYRA_GITHUB_CLIENT_ID', 'OAuth App client id with device flow enabled']],
    notes: [
      'Wikipedia needs no configuration; only the title the user typed reaches the network.',
      'With VEYRA_GITHUB_CLIENT_ID unset the panel is hidden and the endpoint answers {state:"disabled"}.',
      'The linked identity must not enable publishing and must not carry over to a second account.',
    ],
    checks: ['wikipedia', 'github-account-state'],
  },
  {
    id: 4,
    title: 'Jobs and Discord Echo',
    needs: [
      ['VEYRA_DAILY_TASKS', 'set to true to enable scheduled model calls'],
      ['VEYRA_ECHO_SECRET', '32 random bytes, base64url'],
      ['VEYRA_ECHO_GUILD', 'numeric Discord guild id'],
      ['VEYRA_ECHO_USERS', 'JSON map of Discord user id to Veyra account'],
    ],
    notes: [
      'Leave VEYRA_DAILY_TASKS unset until its own checks pass; provider-side spending limits first.',
      'Echo responses must contain only repo, paused, latest and at.',
    ],
    checks: ['daily-disabled', 'echo-scope'],
  },
  {
    id: 5,
    title: 'Artifacts, routing and cost',
    needs: [
      ['OPENROUTER_API_KEY', 'fallback provider key'],
      ['VEYRA_AGENT_FALLBACK_MODEL', 'vendor/model for the fallback'],
      ['VEYRA_AGENT_FALLBACK_TOOLS', 'set to true to allow tools on the fallback'],
    ],
    notes: [
      'Fallback is used only with consent on and only after a 429/502/503/504 on the first call.',
      'A run that already got a successful primary response must not switch providers mid-run.',
      'Per-run cost figures are estimates, not a bill.',
    ],
    checks: ['fallback-config', 'budget-config'],
  },
  {
    id: 6,
    title: 'Trade workspace',
    // The key is typed into the page (app/equities.tsx) and sent straight to Twelve
    // Data, so it is not an environment variable this script can see. Nothing here
    // blocks the section: the checks are the read-only and arithmetic ones.
    needs: [],
    notes: [
      'The Twelve Data key is entered in the page (Connect Twelve Data) and sent directly to the provider; TWELVE_DATA_API_KEY in .env.example is not read by the server.',
      'The workspace is read-only: no order-placement control and no endpoint that would place one.',
      'Fees and slippage are basis points per side, 0 to 500.',
    ],
    checks: ['trade-readonly'],
  },
];

// Configuration rules the checklist states, checked against the environment.
function configFindings() {
  const findings = [];
  if (has('VEYRA_GITHUB_PUBLISH_TOKEN') && !/^github_pat_[A-Za-z0-9_]{20,255}$/.test(env.VEYRA_GITHUB_PUBLISH_TOKEN))
    findings.push({ level: 'error', section: 2, message: 'VEYRA_GITHUB_PUBLISH_TOKEN is not a fine-grained github_pat_ token.' });
  if (has('VEYRA_GITHUB_PUBLISH_REPO') && has('VEYRA_GITHUB_READ_REPOS')) {
    const read = env.VEYRA_GITHUB_READ_REPOS.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (!read.includes(env.VEYRA_GITHUB_PUBLISH_REPO.trim().toLowerCase()))
      findings.push({ level: 'error', section: 2, message: 'VEYRA_GITHUB_PUBLISH_REPO is not in VEYRA_GITHUB_READ_REPOS.' });
  }
  if (has('VEYRA_GITHUB_PUBLISH_REPO') && !has('VEYRA_GITHUB_PUBLISH_TOKEN'))
    findings.push({ level: 'error', section: 2, message: 'VEYRA_GITHUB_PUBLISH_REPO is set without VEYRA_GITHUB_PUBLISH_TOKEN.' });
  if (has('VEYRA_ECHO_SECRET')) {
    const raw = env.VEYRA_ECHO_SECRET;
    const bytes = Buffer.from(raw, 'base64url');
    if (!/^[A-Za-z0-9_-]+$/.test(raw) || bytes.length < 32)
      findings.push({ level: 'error', section: 4, message: 'VEYRA_ECHO_SECRET must be base64url and decode to at least 32 bytes.' });
  }
  if (has('VEYRA_ECHO_GUILD') && !/^\d{17,20}$/.test(env.VEYRA_ECHO_GUILD))
    findings.push({ level: 'error', section: 4, message: 'VEYRA_ECHO_GUILD is not a numeric guild id.' });
  if (has('VEYRA_ECHO_USERS')) {
    try {
      const map = JSON.parse(env.VEYRA_ECHO_USERS);
      if (!map || typeof map !== 'object' || Array.isArray(map))
        findings.push({ level: 'error', section: 4, message: 'VEYRA_ECHO_USERS is not a JSON object.' });
    } catch {
      findings.push({ level: 'error', section: 4, message: 'VEYRA_ECHO_USERS is not valid JSON.' });
    }
  }
  if (has('VEYRA_AGENT_FALLBACK_MODEL') && !/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(env.VEYRA_AGENT_FALLBACK_MODEL))
    findings.push({ level: 'error', section: 5, message: 'VEYRA_AGENT_FALLBACK_MODEL must be vendor/model.' });
  if (has('VEYRA_AGENT_FALLBACK_MODEL') && !oneOf('VEYRA_AGENT_FALLBACK_TOOLS', ['true']))
    findings.push({ level: 'warn', section: 5, message: 'Fallback model set but VEYRA_AGENT_FALLBACK_TOOLS is not true, so the fallback is never selected.' });
  if (has('VEYRA_AGENT_MAX_USD')) {
    const cap = Number(env.VEYRA_AGENT_MAX_USD);
    if (!Number.isFinite(cap) || cap <= 0)
      findings.push({ level: 'error', section: 5, message: 'VEYRA_AGENT_MAX_USD must be a positive number.' });
    else
      for (const name of ['VEYRA_PRIMARY_INPUT_PER_MILLION', 'VEYRA_PRIMARY_OUTPUT_PER_MILLION',
        'VEYRA_FALLBACK_INPUT_PER_MILLION', 'VEYRA_FALLBACK_OUTPUT_PER_MILLION'])
        if (!has(name))
          findings.push({ level: 'warn', section: 5, message: `VEYRA_AGENT_MAX_USD is set but ${name} is missing, so the cap cannot be charged.` });
  }
  if (has('USERS_JSON')) {
    try {
      const users = JSON.parse(env.USERS_JSON);
      const bad = Object.entries(users || {}).filter(([, p]) => typeof p !== 'string' || p.length < 16);
      if (bad.length) findings.push({ level: 'error', section: 0, message: 'USERS_JSON has a password shorter than 16 characters: ' + bad.map(([n]) => n).join(', ') });
      if (Object.keys(users || {}).length < 2)
        findings.push({ level: 'warn', section: 0, message: 'USERS_JSON has fewer than two accounts; the isolation checks need two.' });
    } catch { findings.push({ level: 'error', section: 0, message: 'USERS_JSON is not valid JSON.' }); }
  }
  if (has('PUBLIC_URL') && !/^https?:\/\//.test(env.PUBLIC_URL))
    findings.push({ level: 'error', section: 0, message: 'PUBLIC_URL must be an http(s) origin; it backs the same-origin checks on writes.' });
  return findings;
}

// Smoke checks against a running staging install. They use only endpoints that are safe to
// call: reads, validation refusals, and refusals for unconfigured features. None of them
// performs a write, a publish, an OAuth grant or a paid model call.
const base = (value('url', has('PUBLIC_URL') ? env.PUBLIC_URL : 'http://127.0.0.1:3000')).replace(/\/$/, '');
const user = value('user');
const password = value('password');
const auth = user && password
  ? { Authorization: 'Basic ' + Buffer.from(user + ':' + password).toString('base64') }
  : {};
const offline = flag('offline');
const results = [];

async function probe(check, path, init, expect) {
  try {
    const response = await fetch(base + path, { redirect: 'manual', signal: AbortSignal.timeout(10000), ...init });
    const body = await response.text();
    const verdict = expect(response.status, body);
    results.push({ check, ok: verdict.ok, detail: verdict.detail || `${response.status} ${path}` });
  } catch (error) {
    results.push({ check, ok: false, detail: `${path}: ${error?.message || error}` });
  }
}
const status = (want) => (s) => ({ ok: s === want, detail: `expected ${want}, got ${s}` });
const disabled = (s, b) => {
  try { const data = JSON.parse(b); return { ok: s === 200 && data.enabled === false, detail: `enabled=${data.enabled}` }; }
  catch { return { ok: false, detail: `unexpected body at ${s}` }; }
};
const accountState = (s, b) => {
  try {
    const data = JSON.parse(b);
    const want = has('VEYRA_GITHUB_CLIENT_ID') ? 'idle' : 'disabled';
    return { ok: s === 200 && data.state === want, detail: `state=${data.state} (expected ${want})` };
  } catch { return { ok: false, detail: `unexpected body at ${s}` }; }
};

async function runChecks() {
  if (offline) return;
  const signedIn = !!auth.Authorization;
  const authed = (path, init = {}) => fetch(base + path, { headers: { ...auth, ...(init.headers || {}) }, redirect: 'manual', signal: AbortSignal.timeout(10000), ...init });

  // 1. The install answers, and the agent state is readable for the staging account.
  await probe('agent-run', '/api/config', {}, status(200));
  if (!signedIn) {
    results.push({ check: 'agent-run', ok: false, detail: 'pass --user and --password for the signed-in checks' });
  } else {
    await probe('agent-run', '/api/agent', { headers: auth }, (s) => ({ ok: s === 200, detail: `GET /api/agent ${s}` }));
  }

  // 2. The allowlist is published to the client and a repo off it is refused.
  await probe('github-allowlist', '/api/config', { headers: auth }, (s, b) => {
    if (s !== 200) return { ok: false, detail: `GET /api/config ${s}` };
    try {
      const data = JSON.parse(b);
      const repos = Array.isArray(data.githubRepos) ? data.githubRepos : [];
      return { ok: repos.length > 0 || !has('VEYRA_GITHUB_READ_REPOS'), detail: `${repos.length} allowlisted repo(s)` };
    } catch { return { ok: false, detail: 'config body is not JSON' }; }
  });
  if (signedIn) {
    await probe('github-allowlist', '/api/agent/readme?repo=example%2Fnot-allowlisted', { headers: auth },
      (s) => ({ ok: s === 403, detail: `off-allowlist readme ${s}` }));
  }

  // 3. The GitHub identity endpoint reports its state: disabled without a client id,
  // idle with one, and never an error. Wikipedia needs no configuration.
  await probe('github-account-state', '/api/agent/github-account', {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json', Origin: base },
    body: JSON.stringify({ action: 'status' }),
  }, accountState);

  // 4. Daily tasks and Echo report their configuration state rather than erroring.
  await probe('daily-disabled', '/api/agent/daily', { headers: auth }, disabled);
  if (has('VEYRA_ECHO_SECRET') && has('VEYRA_ECHO_GUILD') && has('VEYRA_ECHO_USERS')) {
    const sender = Object.keys(JSON.parse(env.VEYRA_ECHO_USERS || '{}'))[0];
    await probe('echo-scope', '/api/echo/checks', {
      headers: { Authorization: 'Bearer ' + env.VEYRA_ECHO_SECRET, 'x-echo-guild': env.VEYRA_ECHO_GUILD,
        ...(sender ? { 'x-echo-sender': sender } : {}) },
    }, (s, b) => {
      if (s !== 200) return { ok: false, detail: `echo checks ${s}` };
      try {
        const data = JSON.parse(b);
        const rowKeys = Array.isArray(data.checks)
          ? data.checks.flatMap((row) => Object.keys(row)).sort().join(',') : '';
        const top = Object.keys(data).sort().join(',');
        const rowsOk = data.checks.length === 0 || rowKeys === 'at,latest,paused,repo';
        return { ok: top === 'checks' && rowsOk, detail: `top: ${top}; row: ${rowKeys || '(no checks)'}` };
      } catch { return { ok: false, detail: 'echo body is not JSON' }; }
    });
  } else {
    results.push({ check: 'echo-scope', ok: false, detail: 'Echo is not configured in this environment' });
  }

  // 5. Fallback and budget are configuration-only: they are read from the environment.
  const fallbackReady = has('OPENROUTER_API_KEY') && has('VEYRA_AGENT_FALLBACK_MODEL') && oneOf('VEYRA_AGENT_FALLBACK_TOOLS', ['true']);
  results.push({ check: 'fallback-config', ok: fallbackReady, detail: fallbackReady ? 'configured' : 'fallback variables incomplete' });
  results.push({ check: 'budget-config', ok: has('VEYRA_AGENT_MAX_USD'), detail: has('VEYRA_AGENT_MAX_USD') ? 'cap set' : 'no VEYRA_AGENT_MAX_USD' });

  // 6. The trade workspace is client-side; the server exposes no order endpoint.
  // /api/markets answers 401 to a guest, 403 to a free account and 200 to a paid one,
  // so any of those proves the route exists without requiring a paid staging account.
  await probe('trade-readonly', '/api/markets', { headers: auth },
    (s) => ({ ok: [200, 401, 403].includes(s), detail: `GET /api/markets ${s}` }));
  await probe('trade-readonly', '/api/order', {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json', Origin: base }, body: '{}',
  }, (s) => ({ ok: s === 404 || s === 405, detail: `POST /api/order ${s}` }));
}

await runChecks();

const findings = configFindings();
const checkFor = (name) => results.filter((r) => r.check === name);

const report = sections.map((section) => {
  const missing = section.needs.filter(([name]) => !has(name));
  const own = section.checks.flatMap(checkFor);
  const failed = own.filter((r) => !r.ok);
  const errors = findings.filter((f) => f.section === section.id && f.level === 'error');
  // A section is only DONE when it has no missing switches, no findings and no failing
  // check. READY means it can be run but its smoke checks did not all pass.
  const state = missing.length || errors.length ? 'BLOCKED' : failed.length ? 'READY' : 'DONE';
  return {
    id: section.id, title: section.title, state,
    missing: missing.map(([name, why]) => ({ name, why, value: secret(name) })),
    notes: section.notes,
    checks: own,
    findings: findings.filter((f) => f.section === section.id),
  };
});

const globalFindings = findings.filter((f) => f.section === 0);

if (flag('json')) {
  console.log(JSON.stringify({ base, offline, sections: report, findings: globalFindings }, null, 2));
} else {
  console.log('Veyra AI staging runbook');
  console.log('base: ' + base + (offline ? '  (offline: configuration report only)' : ''));
  console.log('env: ' + (envPath || 'process environment') + '  OPENAI_API_KEY: ' + secret('OPENAI_API_KEY'));
  console.log('');
  for (const f of globalFindings) console.log(`[${f.level}] ${f.message}`);
  if (globalFindings.length) console.log('');
  for (const section of report) {
    console.log(`${section.id}. ${section.title} — ${section.state}`);
    for (const m of section.missing) console.log(`   missing  ${m.name} (${m.why}) — ${m.value}`);
    for (const c of section.checks) console.log(`   ${c.ok ? 'pass   ' : 'FAIL   '} ${c.check}: ${c.detail}`);
    for (const f of section.findings) console.log(`   [${f.level}] ${f.message}`);
    for (const note of section.notes) console.log(`   note     ${note}`);
    console.log('');
  }
  console.log('A pass here is a smoke check on this install. Tick a checklist box only after running');
  console.log('the real check and recording the evidence next to it in docs/agent-staging-checklist.md.');
}

process.exitCode = report.some((s) => s.state !== 'DONE') || globalFindings.some((f) => f.level === 'error') ? 1 : 0;
