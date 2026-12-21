import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('desktop MCP session scopes reads, rejects paths and checks a patch without writing', {timeout:8000}, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'veyra-local-'));
  const file = join(dir,'README.md');
  writeFileSync(file,'# Old\n');
  const child = spawn(process.execPath,['companion/stdio.mjs',file], {env:{VEYRA_COMPANION_REPO:'example/docs'}});
  t.after(() => { child.kill(); rmSync(dir,{recursive:true,force:true}); });
  const lines = createInterface({input:child.stdout})[Symbol.asyncIterator]();
  let number = 0;
  async function call(method, params, notify = false) {
    const id = notify ? undefined : ++number;
    child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
    if (notify) return;
    const data = JSON.parse((await lines.next()).value);
    assert.equal(data.id,id);
    return data;
  }
  assert.equal((await call('tools/list')).error.code,-32002);
  assert.ok((await call('initialize',{protocolVersion:'2025-06-18'})).result.capabilities.tools);
  await call('notifications/initialized',{},true);
  assert.deepEqual((await call('tools/list')).result.tools.map(t=>t.name),
    ['read_local_readme','check_local_draft','github_repo','github_readme']);
  const tool = (name, args) => call('tools/call',{name,arguments:args});
  assert.ok((await tool('read_local_readme',{path:'other'})).error);
  assert.ok((await tool('shell',{})).error);
  assert.ok((await tool('github_readme',{repo:'different/docs'})).error);
  const read = async (name, args) => JSON.parse((await tool(name,args)).result.content[0].text);
  assert.equal((await read('read_local_readme',{})).text,'# Old\n');
  const result = await read('check_local_draft',{draft:'# New\n'});
  assert.equal(result.passed,true);
  assert.match(result.patch,/\+# New/);
  assert.equal((await read('check_local_draft',{draft:'<<<<<<< HEAD'})).passed,false);
  assert.equal(readFileSync(file,'utf8'),'# Old\n');
});
