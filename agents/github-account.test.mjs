import test from 'node:test';
import assert from 'node:assert/strict';
import { githubAccounts } from './github-account.mjs';

function fixture(scope = '') {
  let time = 10000;
  const calls = [];
  const accounts = githubAccounts('client', async (url, opt) => {
    assert.equal(opt.redirect,'error');
    calls.push(url);
    if (url.startsWith('https://github.com/login/')) {
      assert.equal(opt.headers.Authorization,undefined);
      if (url.endsWith('device/code')) {
        assert.equal(new URLSearchParams(opt.body).get('scope'),'');
        return Response.json({device_code:'private',user_code:'CODE-1234',interval:5,expires_in:900});
      }
      assert.equal(new URLSearchParams(opt.body).get('device_code'),'private');
      if (calls.length === 2) return Response.json({error:'slow_down'});
      return Response.json({scope,access_token:'gho_mock'});
    }
    assert.equal(url,'https://api.githubcopilot.com/mcp/');
    assert.equal(opt.headers.Authorization,'Bearer gho_mock');
    assert.equal(opt.headers['X-MCP-Readonly'],'true');
    const {id,method,params} = JSON.parse(opt.body);
    if (method === 'initialize') return Response.json({jsonrpc:'2.0',id,result:{protocolVersion:'2025-06-18',capabilities:{tools:{}}}},
      {headers:{'Mcp-Session-Id':'session'}});
    assert.equal(opt.headers['Mcp-Session-Id'],'session');
    if (method === 'notifications/initialized') return new Response(null,{status:202});
    assert.equal(method,'tools/call');
    assert.deepEqual(params,{name:'get_me',arguments:{}});
    const message = {jsonrpc:'2.0',id,result:{content:[{type:'text',text:JSON.stringify({login:'tester',email:'private'})}]}};
    return new Response('data: '+JSON.stringify(message)+'\n\n',{headers:{'Content-Type':'text/event-stream'}});
  }, () => time);
  return { accounts, calls, tick: ms => { time += ms; } };
}

test('GitHub device flow isolates users, honors slowdown and returns only a username', async () => {
  const { accounts, calls, tick } = fixture();
  assert.deepEqual(await accounts('one','start'),{state:'pending',code:'CODE-1234'});
  assert.deepEqual(await accounts('two','check'),{state:'idle'});
  tick(5000);
  await accounts('one','check');
  tick(5000);
  await accounts('one','check');
  assert.equal(calls.length,2);
  tick(5000);
  assert.deepEqual(await accounts('one','check'),{state:'linked',login:'tester'});
  assert.equal(calls.length,6);
  await accounts('one','disconnect');
  assert.deepEqual(await accounts('one','status'),{state:'idle'});
});

test('broader grants never reach MCP, sessions expire and disabled setup sends no request', async () => {
  assert.equal((await githubAccounts(undefined)('one','start')).state,'disabled');
  const { accounts, calls, tick } = fixture('repo');
  await accounts('one','start');
  tick(5000);
  await accounts('one','check');
  tick(10000);
  await assert.rejects(accounts('one','check'));
  assert.equal(calls.length,3);
  await accounts('other','start');
  tick(901000);
  assert.equal((await accounts('other','status')).state,'idle');
});
