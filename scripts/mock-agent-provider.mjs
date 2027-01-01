// Test-only preload. Never make a real network request or use a real key.
import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';

globalThis.fetch = async (url, options) => {
  const prefix = 'https://api.github.com/repos/example/docs';
  const baseSha = 'b'.repeat(40);
  const nextSha = 'c'.repeat(40);
  if (url.startsWith(prefix) && url !== prefix + '/readme') {
    const route = url.slice(prefix.length);
    const headers = new Headers(options.headers);
    if (route === '/readme?ref=' + baseSha) {
      assert.equal(headers.has('authorization'), false);
      const readme = Buffer.from('# Sample docs\nLocal setup is documented here.');
      return Response.json({ type: 'file', path: 'README.md', sha: 'a'.repeat(40), encoding: 'base64',
        size: readme.length, content: readme.toString('base64') });
    }
    assert.equal(headers.get('authorization'), 'Bearer github_pat_' + 'T'.repeat(40));
    if (route === '') return Response.json({ full_name: 'example/docs', private: false,
      visibility: 'public', default_branch: 'main', archived: false });
    if (route === '/git/ref/heads/main') return Response.json({ ref: 'refs/heads/main', object: { type: 'commit', sha: baseSha } });
    if (route.startsWith('/pulls?')) {
      assert.equal(options.method, 'GET');
      assert.equal(options.body, undefined);
      const query = new URLSearchParams(route.split('?')[1]);
      const branch = 'veyra/readme-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
      assert.equal(query.get('head'), 'example:' + branch);
      return Response.json([{ number: 32, state: 'open', draft: true,
        head: { ref: branch, sha: nextSha, repo: { full_name: 'example/docs' } },
        base: { ref: 'main', repo: { full_name: 'example/docs' } } }]);
    }
    const request = JSON.parse(options.body);
    const branch = 'veyra/readme-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    if (route === '/git/refs') {
      assert.equal(options.method, 'POST');
      assert.deepEqual(request, { ref: 'refs/heads/' + branch, sha: baseSha });
      return Response.json({ ref: request.ref, object: { sha: baseSha } });
    }
    if (route === '/contents/README.md') {
      assert.equal(options.method, 'PUT');
      assert.equal(request.branch, branch);
      assert.equal(request.sha, 'a'.repeat(40));
      assert.match(Buffer.from(request.content, 'base64').toString(), /Reviewed local setup/);
      return Response.json({ content: { path: 'README.md' }, commit: { sha: nextSha } });
    }
    assert.equal(route, '/pulls');
    assert.equal(request.draft, true);
    assert.equal(request.head, branch);
    assert.equal(request.base, 'main');
    return Response.json({ number: 31, draft: true, head: { ref: branch, sha: nextSha },
      base: { ref: 'main', repo: { full_name: 'example/docs' } } });
  }
  if (url === 'https://api.github.com/repos/example/docs/readme') {
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'error');
    assert.equal(new Headers(options.headers).has('Authorization'), false);
    assert.equal(options.body, undefined);
    const readme = Buffer.from('# Sample docs\nLocal setup is documented here.');
    return Response.json({ type: 'file', path: 'README.md', sha: 'a'.repeat(40), encoding: 'base64', size: readme.length, content: readme.toString('base64') });
  }
  if (url === 'https://en.wikipedia.org/api/rest_v1/page/summary/Solar_energy') {
    assert.equal(options.method, undefined);
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    assert.equal(new Headers(options.headers).has('Authorization'), false);
    assert.equal(options.body, undefined);
    return Response.json({ type: 'standard', namespace: { id: 0 },
      extract: 'Solar energy is radiant light and heat from the Sun.', url: 'https://en.wikipedia.org/wiki/Solar_energy' });
  }
  assert.equal(url, 'https://api.openai.com/v1/responses');
  assert.equal(options.headers.Authorization, 'Bearer fake-agent-test-key');
  const { input, tools, store } = JSON.parse(options.body);
  assert.equal(store, false);
  if (tools?.length === 0 && options.body.includes('untrustedSource')) {
    const { goal, untrustedSource } = JSON.parse(input[0].content);
    assert.match(untrustedSource,/Local setup is documented/);
    const text = JSON.stringify({before:goal === 'invalid' ? 'does not exist' : 'Local setup is documented here.',after:'Reviewed local setup.'});
    return Response.json({status:'completed',output:[{content:[{type:'output_text',text}]}]});
  }
  if (options.body.includes('#memory-test')) {
    assert.ok(tools);
    assert.equal(input[0].role, 'user');
    const messages = JSON.parse(input[0].content);
    assert.equal(messages[0].role, 'user');
    assert.match(messages[0].content, /Prefer concise examples #memory-test$/);
    assert.equal(messages.at(-1).content, 'Calculate six times seven.');
    assert.doesNotMatch(JSON.parse(options.body).instructions, /memory-test/);
    return Response.json({ status: 'completed', output: [{ content: [{ type: 'output_text', text: 'Preference received.' }] }] });
  }
  if (!tools) {
    assert.equal(options.redirect, 'error', 'Cloud chat must not follow a provider redirect.');
    assert.equal(options.credentials, 'omit');
    const prompt = input.at(-1).content;
    if (prompt === 'Mock provider credential echo') return Response.json({output:[{content:[{text:'Unexpected echo: fake-agent-test-key'}]}]});
    if (prompt === 'Mock provider oversized body') return Response.json({output:[{content:[{text:'x'.repeat(1100000)}]}]});
    if (prompt === 'Mock provider redirect') return Response.redirect('https://example.invalid/');
    return Response.json({ output: [{ content: [{ text: 'Plain chat works.' }] }] });
  }
  const result = input.at(-1);
  if (tools.some((tool) => tool.name === 'wikipedia_summary')) {
    if (result?.type === 'function_call_output') {
      assert.equal(result.call_id, 'call_wiki');
      const data = JSON.parse(result.output);
      assert.equal(data.source, 'https://en.wikipedia.org/wiki/Solar_energy');
      assert.match(data.untrustedExtract, /radiant light and heat/);
      return Response.json({ status: 'completed', output: [{ content: [{ type: 'output_text',
        text: 'Solar energy is radiant light and heat from the Sun.' }] }] });
    }
    assert.deepEqual(JSON.parse(options.body).tool_choice, { type: 'function', name: 'wikipedia_summary' });
    return Response.json({ status: 'completed', output: [{ type: 'function_call',
      call_id: 'call_wiki', name: 'wikipedia_summary', arguments: '{}' }] });
  }
  if (tools.some((tool) => tool.name === 'github_readme')) {
    if (result?.type === 'function_call_output') {
      assert.equal(result.call_id, 'call_readme');
      const data = JSON.parse(result.output);
      assert.equal(data.source, 'https://github.com/example/docs#readme');
      assert.match(data.untrustedReadmeText, /Local setup/);
      return Response.json({ status: 'completed', output: [{ content: [{ type: 'output_text',
        text: 'Local setup is covered. https://github.com/example/docs#readme' }] }] });
    }
    return Response.json({ status: 'completed', output: [{ type: 'function_call',
      call_id: 'call_readme', name: 'github_readme', arguments: '{}' }] });
  }
  if (result?.type === 'function_call_output') {
    assert.equal(result.call_id, 'call_calculate');
    assert.deepEqual(JSON.parse(result.output), { value: 42 });
    await setTimeout(350, undefined, { signal: options.signal });
    return Response.json({
      status: 'completed',
      output: [{ content: [{ type: 'output_text', text: 'The result is 42.' }] }],
    });
  }
  if (!tools.some((tool) => tool.name === 'calculate')) {
    return Response.json({
      status: 'completed',
      output: [{ content: [{ type: 'output_text', text: 'Calculator is unavailable.' }] }],
    });
  }
  return Response.json({
    status: 'completed',
    output: [{
      type: 'function_call',
      call_id: 'call_calculate',
      name: 'calculate',
      arguments: JSON.stringify({ a: 6, b: 7, operation: 'multiply' }),
    }],
  });
};
