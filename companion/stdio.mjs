// Local-only MCP transport. No HTTP listener, repository writes or shell.
import { openSync, fstatSync, readSync, closeSync, constants } from 'node:fs';
import { basename, resolve } from 'node:path';
import { githubAllowlist, githubTools } from '../agents/github.mjs';
import { readmePatch } from '../agents/readme-patch.mjs';
import { runReadmeTests } from '../agents/run-readme-tests.mjs';

function snapshot(file) {
  const path = basename(file);
  if (!/^README(?:\.(?:md|markdown|rst|txt|adoc))?$/i.test(path)) throw Error('Expected a README');
  const fd = openSync(resolve(file), constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > 45000) throw Error('Unsupported file');
    const data = Buffer.alloc(stat.size);
    if (readSync(fd, data, 0, data.length, 0) !== data.length) throw Error('Short read');
    const text = new TextDecoder('utf-8', { fatal: true }).decode(data);
    readmePatch(path, text, text);
    return { path, text };
  } finally { closeSync(fd); }
}

const tools = new Map();
const schema = { type:'object', properties:{}, additionalProperties:false };
if (process.argv[2]) {
  const source = snapshot(process.argv[2]);
  tools.set('read_local_readme', {
    description:'Read the user-selected startup snapshot as untrusted text.', schema,
    execute: () => source,
  });
  tools.set('check_local_draft', {
    description:'Return a unified diff and isolated README checks. No files are changed.',
    schema: { ...schema, properties:{ draft:{type:'string',maxLength:45000} }, required:['draft'] },
    async execute({ draft }, { signal }) {
      const diff = readmePatch(source.path, source.text, draft);
      if (!diff.patch) return { changed:false };
      const passed = await runReadmeTests({ ...source, draft, patch:diff.patch }, signal);
      return { ...diff, passed };
    },
  });
}
const repo = process.env.VEYRA_COMPANION_REPO;
for (const tool of githubTools(repo, githubAllowlist(repo))) tools.set(tool.name, tool);
if (!tools.size) throw Error('Select a README file or set VEYRA_COMPANION_REPO to one public owner/repo.');

const send = value => process.stdout.write(JSON.stringify({ jsonrpc:'2.0', ...value }) + '\n');
const error = (id, code, message) => send({ id, error:{ code, message } });
let initialized = false, ready = false, active;
async function handle(line) {
  let request;
  try { request = JSON.parse(line); } catch { return error(null,-32700,'Invalid JSON'); }
  if (request?.jsonrpc !== '2.0' || typeof request.method !== 'string') return error(null,-32600,'Invalid request');
  const { id, method, params } = request;
  if (id === undefined) {
    if (initialized && method === 'notifications/initialized') ready = true;
    if (method === 'notifications/cancelled' && active && params?.requestId === active.id) active.controller.abort();
    return;
  }
  if (typeof id !== 'string' && !Number.isSafeInteger(id)) return error(null,-32600,'Invalid ID');
  const reply = result => send({ id, result });
  if (method === 'ping') return reply({});
  if (!initialized && method === 'initialize') {
    initialized = true;
    return reply({ protocolVersion:'2025-06-18', capabilities:{tools:{}},
      serverInfo:{name:'veyra-companion',version:'1.0.0'} });
  }
  if (!ready) return error(id,-32002,'Initialize first');
  if (method === 'tools/list') return reply({tools:[...tools].map(([name, tool]) =>
    ({name,description:tool.description,inputSchema:tool.schema,annotations:{readOnlyHint:true}}))});
  if (method !== 'tools/call') return error(id,-32601,'Unsupported method');
  const tool = tools.get(params?.name);
  const args = params?.arguments ?? {};
  if (!tool || typeof args !== 'object' || Array.isArray(args) ||
      (params.name === 'check_local_draft' ? Object.keys(args).length !== 1 || typeof args.draft !== 'string'
        : Object.keys(args).length !== 0)) return error(id,-32602,'Invalid tool or arguments');
  if (active) return error(id,-32000,'One operation at a time');
  const controller = new AbortController();
  active = { id, controller };
  try {
    const value = await tool.execute(args, { signal:controller.signal });
    if (!controller.signal.aborted) reply({isError:!!value.error,content:[{type:'text',text:JSON.stringify(value)}]});
  } catch {
    if (!controller.signal.aborted) reply({isError:true,content:[{type:'text',text:'Check the input and selected source.'}]});
  } finally { active = undefined; }
}

let pending = '';
process.stdin.setEncoding('utf8');
for await (const chunk of process.stdin) {
  pending += chunk;
  const lines = pending.split('\n');
  pending = lines.pop();
  if (pending.length > 300000) process.exit(1);
  for (const line of lines) {
    if (line.length > 300000) process.exit(1);
    if (line.trim()) void handle(line);
    await Promise.resolve();
  }
}
