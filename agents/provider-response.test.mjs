import test from 'node:test';
import assert from 'node:assert/strict';
import { boundedProviderJson, providerReplyBytes, safeReplyText } from './provider-response.mjs';
import { openAINext } from './openai.mjs';
import { routedNext } from './routing.mjs';

const context = { history: [{ role:'user',content:'test' }], tools: [] };
const complete = text => Response.json({status:'completed',output:[{content:[{type:'output_text',text}]}]});

test('reads bounded JSON and cancels advertised or streamed oversized replies', async () => {
  assert.deepEqual(await boundedProviderJson(Response.json({message:'hello 🌍'})), {message:'hello 🌍'});
  let cancelled = false;
  const stream = new ReadableStream({pull(controller){controller.enqueue(new Uint8Array(65536));},cancel(){cancelled=true;}});
  await assert.rejects(boundedProviderJson(new Response(stream)),/large/);
  assert.equal(cancelled,true);
  const response = new Response('abc',{headers:{'content-length':String(providerReplyBytes+1)}});
  await assert.rejects(boundedProviderJson(response),/large/);
  assert.equal(response.bodyUsed,true);
});

test('invalid payload and upstream error bodies are not surfaced', async () => {
  await assert.rejects(boundedProviderJson(new Response('{bad-secret}')), /invalid or too large/);
  await assert.rejects(boundedProviderJson(Response.json([])), /invalid or too large/);
  await assert.rejects(boundedProviderJson(new Response('fake-key',{status:401})), /unavailable/);
});

test('rejects configured opaque keys and recognized credential formats, allows ordinary text', () => {
  assert.equal(safeReplyText('  ordinary reply  ','synthetic-key'),'ordinary reply');
  assert.throws(()=>safeReplyText('synthetic-key leaked','synthetic-key'),/sensitive/);
  assert.throws(()=>safeReplyText('github_pat_'+'T'.repeat(30)),/sensitive/);
});

test('agent requests forbid redirects, omit credentials, and do not return a provider credential', async () => {
  const next = openAINext({key:'synthetic-key',model:'mock-model',fetcher:async (url, options) => {
    assert.equal(url,'https://api.openai.com/v1/responses');
    assert.equal(options.redirect,'error');
    assert.equal(options.credentials,'omit');
    assert.equal(options.cache,'no-store');
    return complete('A provider echoed synthetic-key.');
  }});
  await assert.rejects(next(context),/sensitive/);
  const redirect = openAINext({key:'synthetic-key',model:'mock-model',fetcher:async()=>Response.redirect('https://example.invalid')});
  await assert.rejects(redirect(context),/request failed/);
});

test('fallback agent rejects its separate provider credential', async () => {
  let calls=0;
  const next=routedNext({key:'synthetic-primary',model:'mock-model',consent:true,
    env:{OPENROUTER_API_KEY:'synthetic-fallback-key',VEYRA_AGENT_FALLBACK_MODEL:'vendor/model',VEYRA_AGENT_FALLBACK_TOOLS:'true'},
    fetcher:async()=>calls++===0?new Response(null,{status:429}):complete('synthetic-fallback-key')});
  await assert.rejects(next(context),/sensitive/);
  assert.equal(calls,2);
});
