// Test-only preload. Never make a real network request or use a real key.
import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';

globalThis.fetch = async (url, options) => {
  assert.equal(url, 'https://api.openai.com/v1/responses');
  assert.equal(options.headers.Authorization, 'Bearer fake-agent-test-key');
  const { input, tools, store } = JSON.parse(options.body);
  assert.equal(store, false);
  if (!tools) return Response.json({ output: [{ content: [{ text: 'Plain chat works.' }] }] });
  const result = input.at(-1);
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
