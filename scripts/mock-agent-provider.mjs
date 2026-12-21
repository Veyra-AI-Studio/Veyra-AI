// Test-only preload. Never make a real network request or use a real key.
import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';

globalThis.fetch = async (url, options) => {
  if (url === 'https://api.github.com/repos/example/docs/readme') {
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'error');
    assert.equal(new Headers(options.headers).has('Authorization'), false);
    assert.equal(options.body, undefined);
    const readme = Buffer.from('# Sample docs\nLocal setup is documented here.');
    return Response.json({ type: 'file', path: 'README.md', sha: 'a'.repeat(40), encoding: 'base64', size: readme.length, content: readme.toString('base64') });
  }
  assert.equal(url, 'https://api.openai.com/v1/responses');
  assert.equal(options.headers.Authorization, 'Bearer fake-agent-test-key');
  const { input, tools, store } = JSON.parse(options.body);
  assert.equal(store, false);
  if (!tools) return Response.json({ output: [{ content: [{ text: 'Plain chat works.' }] }] });
  const result = input.at(-1);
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
