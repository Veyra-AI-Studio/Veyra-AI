import test from 'node:test';
import assert from 'node:assert/strict';
import { routedNext } from './routing.mjs';

const env = {OPENROUTER_API_KEY:'secondary',VEYRA_AGENT_FALLBACK_MODEL:'vendor/model',
  VEYRA_AGENT_FALLBACK_TOOLS:'true',VEYRA_AGENT_MAX_USD:'1',
  VEYRA_PRIMARY_INPUT_PER_MILLION:'1',VEYRA_PRIMARY_OUTPUT_PER_MILLION:'1',
  VEYRA_FALLBACK_INPUT_PER_MILLION:'1',VEYRA_FALLBACK_OUTPUT_PER_MILLION:'1'};
const context = { history:[{role:'user',content:'task'}],tools:[] };
const done = () => Response.json({status:'completed',output:[{content:[{type:'output_text',text:'done'}]}]});

test('one consented fallback uses separate credentials and remains on the chosen provider',async()=>{
  const calls = [];
  const next = routedNext({key:'primary',model:'first',env,consent:true,fetcher:async(url,options)=>{
    const body = JSON.parse(options.body);
    calls.push([new URL(url).hostname,options.headers.Authorization,body.model]);
    assert.equal(options.redirect,'error');
    if (calls.length === 1) return new Response(null,{status:429});
    assert.equal(body.provider.require_parameters,true);
    return done();
  }});
  assert.match((await next(context)).content,/OpenRouter/);
  await next({...context,history:[...context.history,...context.history]});
  assert.deepEqual(calls,[['api.openai.com','Bearer primary','first'],
    ['openrouter.ai','Bearer secondary','vendor/model'],['openrouter.ai','Bearer secondary','vendor/model']]);
});

test('no fallback without consent, after tool work, on authorization errors or without tool capability',async()=>{
  for (const [consent,status,history,enabled] of [[false,429,1,true],[true,503,2,true],[true,401,1,true],[true,429,1,false]]) {
    let count=0;
    const next = routedNext({key:'primary',model:'first',env:{...env,VEYRA_AGENT_FALLBACK_TOOLS:String(enabled)},consent,
      fetcher:async()=>{count++;return new Response(null,{status});}});
    await assert.rejects(next({...context,history:Array(history).fill(context.history[0])}));
    assert.equal(count,1);
  }
});

test('estimated budget covers all attempts and missing rates fail closed',async()=>{
  let count=0;
  const next = rates => routedNext({key:'primary',model:'first',env:rates,consent:true,
    fetcher:async()=>{count++;return new Response(null,{status:503});}});
  await assert.rejects(next({...env,VEYRA_PRIMARY_INPUT_PER_MILLION:''})(context), /configuration/);
  assert.equal(count,0);
  await assert.rejects(next({...env,VEYRA_AGENT_MAX_USD:'.004'})(context),/budget exceeded/);
  assert.equal(count,1);
});
