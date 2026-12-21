import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modelRepoFromInput, searchBrowserModels, validModelSearch } from '../app/models.ts';

const weight = { rfilename: 'onnx/model_quantized.onnx' };
test('recognizes canonical model IDs and model links, not arbitrary URL destinations', () => {
  assert.equal(modelRepoFromInput(' org/Chat-ONNX '), 'org/Chat-ONNX');
  assert.equal(modelRepoFromInput('https://huggingface.co/org/Chat-ONNX/'), 'org/Chat-ONNX');
  assert.equal(modelRepoFromInput('https://huggingface.co/org/Chat-ONNX?token=value'), undefined);
  assert.equal(modelRepoFromInput('https://huggingface.co.example.org/org/Chat-ONNX'), undefined);
  assert.equal(modelRepoFromInput('https://huggingface.co/org/Chat-ONNX/tree/main'), undefined);
  assert.equal(modelRepoFromInput('org/..'), undefined);
  assert.equal(validModelSearch('Qwen 3'), true);
  assert.equal(validModelSearch('hf_test-token'), false);
  assert.equal(validModelSearch('Bearer example'), false);
});
test('searches the upstream catalog, omits credentials, and narrows to browser candidates', async () => {
  const controller = new AbortController();
  const ids = await searchBrowserModels('SmolLM', controller.signal, async (href, options) => {
    const url = new URL(href);
    assert.equal(url.origin, 'https://huggingface.co');
    assert.equal(url.pathname, '/api/models');
    assert.equal(url.searchParams.get('search'), 'SmolLM');
    assert.equal(url.searchParams.get('filter'), 'transformers.js');
    assert.equal(url.searchParams.get('limit'), '35');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    assert.equal(options.redirect, 'error');
    assert.equal(options.signal.aborted, false);
    return Response.json([
      { id: 'example/SmolLM-ONNX', siblings: [weight] },
      { id: 'example/SmolLM-ONNX', siblings: [weight] },
      { id: 'example/gated', gated: 'auto', siblings: [weight] },
      { id: 'example/private', private: true, siblings: [weight] },
      { id: 'example/split', siblings: [weight, {rfilename:'onnx/model_quantized.onnx_data'}] },
      { id: 'example/gguf', siblings: [{ rfilename: 'model.gguf' }] },
      { id: '../outside', siblings: [weight] }, null,
    ]);
  });
  assert.deepEqual(ids, ['example/SmolLM-ONNX']);
});
test('rejects bad terms before making a request and validates upstream response bounds', async () => {
  await assert.rejects(searchBrowserModels('sk-test-token', undefined, () => assert.fail()), /model or publisher/);
  await assert.rejects(searchBrowserModels('Qwen', undefined, async () => Response.json({}, { status:429 })), /unavailable/);
  await assert.rejects(searchBrowserModels('Qwen', undefined, async () => Response.json({ models: [] })), /unexpected/);
  await assert.rejects(searchBrowserModels('Qwen', undefined, async () => new Response(' '.repeat(2*1024*1024+1))), /specific/);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(searchBrowserModels('Qwen', controller.signal, async (_, options) => options.signal.throwIfAborted()), { name:'AbortError' });
});
