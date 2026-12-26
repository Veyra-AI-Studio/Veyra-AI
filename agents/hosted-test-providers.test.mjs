import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { configuredTestProviders, generateHostedTest, isHostedTester, reserveHostedTest, testLimits } from './hosted-test-providers.mjs';

const cases = [
  ['openai','OPENAI','https://api.openai.com/v1/chat/completions','mock-chat-model','max_completion_tokens'],
  ['openrouter','OPENROUTER','https://openrouter.ai/api/v1/chat/completions','vendor/mock:free'],
  ['groq','GROQ','https://api.groq.com/openai/v1/chat/completions','mock-chat-model','max_completion_tokens'],
  ['gemini','GEMINI','https://generativelanguage.googleapis.com/v1beta/models/mock-chat-model:generateContent'],
  ['deepseek','DEEPSEEK','https://api.deepseek.com/chat/completions'],
  ['mistral','MISTRAL','https://api.mistral.ai/v1/chat/completions'],
  ['cerebras','CEREBRAS','https://api.cerebras.ai/v1/chat/completions','mock-chat-model','max_completion_tokens'],
  ['sambanova','SAMBANOVA','https://api.sambanova.ai/v1/chat/completions'],
  ['nvidia','NVIDIA','https://integrate.api.nvidia.com/v1/chat/completions'],
  ['together','TOGETHER','https://api.together.ai/v1/chat/completions'],
  ['anthropic','ANTHROPIC','https://api.anthropic.com/v1/messages'],
  ['cohere','COHERE','https://api.cohere.com/v2/chat'],
  ['cloudflare','CLOUDFLARE',`https://api.cloudflare.com/client/v4/accounts/${'a'.repeat(32)}/ai/v1/chat/completions`,'@cf/vendor/mock'],
];
const messages = [{role:'user',content:'Hello'}];
const signal = () => new AbortController().signal;
function fixture(id='groq', prefix='GROQ', model='mock-chat-model', cost=1_000) {
  return {
    VEYRA_HOSTED_TEST_USERS:'alice,Admin', VEYRA_HOSTED_TEST_PROVIDERS:id,
    [prefix === 'CLOUDFLARE' ? 'CLOUDFLARE_API_TOKEN' : `${prefix}_API_KEY`]:`synthetic-${prefix}-credential`,
    [prefix === 'OPENAI' ? 'OPENAI_TEST_MODEL' : `${prefix}_MODEL`]:model,
    [`${prefix}_TEST_MAX_COST_MICROS`]:String(cost),
    ...(prefix === 'CLOUDFLARE' ? {CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32)} : {}),
  };
}
function database() {
  const raw = new DatabaseSync(':memory:');
  raw.exec('CREATE TABLE quota (key TEXT PRIMARY KEY,window INTEGER NOT NULL,used INTEGER NOT NULL)');
  return { raw, DB:{ prepare(q) {return {bind(...args) {return {first(){return raw.prepare(q).get(...args) || null;}};}};}} };
}
const mockReply = (reply = 'A short answer.') => Response.json({choices:[{message:{content:reply}}]});
for (const [id,prefix,url,model='mock-chat-model',tokenField='max_tokens'] of cases) {
  test(`${id} uses only its pinned model, provider credential and fixed endpoint`, async () => {
    const env = fixture(id,prefix,model);
    let calls=0;
    const response = await generateHostedTest(env,id,messages,signal(),async (destination,options) => {
      calls++;
      assert.equal(destination,url);
      assert.equal(options.redirect,'error');
      assert.equal(options.method,'POST');
      const request=JSON.parse(options.body);
      if (id === 'gemini') {
        assert.equal(options.headers['x-goog-api-key'],env.GEMINI_API_KEY);
        assert.equal(options.headers.Authorization,undefined);
        assert.deepEqual(request,{contents:[{role:'user',parts:[{text:'Hello'}]}],generationConfig:{maxOutputTokens:512,candidateCount:1}});
        return Response.json({candidates:[{content:{parts:[{thought:true,text:'ignore'},{text:'A short answer.'}]}}]});
      }
      assert.equal(request.model,model);
      assert.equal(request[tokenField],testLimits.outputTokens);
      assert.equal(request.stream,false);
      assert.deepEqual(request.messages,messages);
      assert.equal(Object.hasOwn(request,'tools'),false);
      if (id === 'openai') assert.equal(request.store,false);
      if (id === 'openrouter') assert.deepEqual(request.provider,{require_parameters:true,allow_fallbacks:false});
      if (id === 'anthropic') {
        assert.equal(options.headers['x-api-key'],env.ANTHROPIC_API_KEY);
        assert.equal(options.headers.Authorization,undefined);
        assert.equal(options.headers['anthropic-version'],'2023-06-01');
        return Response.json({content:[{type:'thinking',text:'ignore'},{type:'text',text:'A short answer.'}]});
      }
      assert.equal(options.headers.Authorization,`Bearer synthetic-${prefix}-credential`);
      if (id === 'cohere') return Response.json({message:{content:[{type:'thinking',text:'ignore'},{type:'text',text:'A short answer.'}]}});
      return mockReply();
    });
    assert.equal(calls,1);
    assert.deepEqual(response,{status:200,text:'A short answer.',provider:id,model});
    const visible=configuredTestProviders(env);
    assert.deepEqual(Object.keys(visible[0]).sort(),['id','label','model']);
    assert.doesNotMatch(JSON.stringify(visible),/synthetic|credential/);
  });
}

test('explicit user and provider opt-in, key, model and conservative reservation are independently required', async () => {
  const env=fixture();
  assert.equal(isHostedTester(env,'alice'),true);
  assert.equal(isHostedTester(env,'Admin'),true);
  assert.equal(isHostedTester(env,'admin'),false);
  assert.equal(isHostedTester(env,'bob'),false);
  assert.equal(isHostedTester(env,null),false);
  for (const overrides of [{VEYRA_HOSTED_TEST_PROVIDERS:''},{GROQ_API_KEY:''},{GROQ_MODEL:''},{GROQ_MODEL:'https://bad.test/?key=x'},{GROQ_MODEL:env.GROQ_API_KEY},
    {GROQ_TEST_MAX_COST_MICROS:''},{GROQ_TEST_MAX_COST_MICROS:'0'},{GROQ_TEST_MAX_COST_MICROS:'1e3'},{GROQ_TEST_MAX_COST_MICROS:'50001'}]) {
    const bad={...env,...overrides};
    assert.deepEqual(configuredTestProviders(bad),[]);
    assert.equal((await generateHostedTest(bad,'groq',messages,signal(),()=>assert.fail('unexpected request'))).status,403);
  }
  const cf=fixture('cloudflare','CLOUDFLARE','@cf/vendor/mock');
  assert.deepEqual(configuredTestProviders({...cf,CLOUDFLARE_ACCOUNT_ID:'../evil'}),[]);
  assert.deepEqual(configuredTestProviders({...cf,CLOUDFLARE_MODEL:'openai/some-paid-model'}),[]);
  assert.deepEqual(configuredTestProviders(fixture('perplexity','PERPLEXITY','sonar')),[]);
  assert.deepEqual(configuredTestProviders(fixture('openrouter','OPENROUTER','openrouter/auto')),[]);
});

test('provider failures never leak upstream errors, credentials, malformed or oversize output', async () => {
  const env=fixture();
  for (const fetcher of [
    () => Response.json({error:'secret '+env.GROQ_API_KEY},{status:401}),
    () => mockReply(env.GROQ_API_KEY),
    () => mockReply('x'.repeat(65537)),
    () => Response.json({choices:[{message:{content:[]}}]}),
    () => {throw Error('secret '+env.GROQ_API_KEY);},
  ]) {
    const result=await generateHostedTest(env,'groq',messages,signal(),fetcher);
    assert.equal(result.status,502);
    assert.doesNotMatch(JSON.stringify(result),/synthetic/);
  }
  const limited=await generateHostedTest(env,'groq',messages,signal(),()=>Response.json({error:env.GROQ_API_KEY},{status:429}));
  assert.equal(limited.status,429);
  assert.doesNotMatch(JSON.stringify(limited),/synthetic/);
});

test('database reservations persist across provider changes and cap concurrent requests', async () => {
  const { raw, DB }=database();
  const env={...fixture(),DB};
  // Stable midday time, not near UTC boundaries.
  const now=12*3600000;
  const results=await Promise.all(Array.from({length:20},()=>reserveHostedTest(env,'alice','groq',now)));
  assert.equal(results.filter(Boolean).length,2);
  assert.equal(await reserveHostedTest(env,'alice','groq',now+60_000),true);
  assert.equal(await reserveHostedTest(env,'alice','groq',now+60_000),true);
  assert.equal(await reserveHostedTest(env,'alice','groq',now+120_000),true);
  assert.equal(await reserveHostedTest(env,'alice','groq',now+120_000),false);
  const second={...env,...fixture('mistral','MISTRAL')};
  assert.equal(await reserveHostedTest(second,'alice','mistral',now+180_000),false);
  let total=5;
  for(let i=0;i<40;i++) if(await reserveHostedTest(env,`user-${i}`,'groq',now)) total++;
  assert.equal(total,25);
  assert.equal(await reserveHostedTest(env,'alice','groq',now+86400000),true);
  raw.close();
});

test('operator cost reservations are independently capped, including across provider choices', async () => {
  const { raw, DB }=database();
  const env={...fixture('groq','GROQ','mock-model',30_000),DB};
  const now=12*3600000;
  assert.equal(await reserveHostedTest(env,'alice','groq',now),true);
  assert.equal(await reserveHostedTest(env,'alice','groq',now),false);
  let accepted=1;
  for(let i=0;i<20;i++) if(await reserveHostedTest(env,`user-${i}`,'groq',now)) accepted++;
  assert.equal(accepted,8);
  assert.equal(raw.prepare('SELECT used FROM quota WHERE key=?').get('hosted-test/cost/all').used,240000);
  raw.close();
});


test('explicit model lists replace legacy models, deduplicate, and fail closed on malformed lists', async () => {
  const env={...fixture(),GROQ_TEST_MODELS:'mock-fast, mock-code,mock-fast'};
  assert.deepEqual(configuredTestProviders(env).map(p=>p.model),['mock-fast','mock-code']);
  for (const selected of [undefined,'mock-chat-model','mock-code-other']) {
    const r=await generateHostedTest(env,'groq',messages,signal(),()=>assert.fail('not allowlisted'),selected);
    assert.equal(r.status,403);
  }
  const response=await generateHostedTest(env,'groq',messages,signal(),(url,opts)=>{
    assert.equal(url,'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(JSON.parse(opts.body).model,'mock-code');
    return mockReply();
  },'mock-code');
  assert.equal(response.model,'mock-code');
  for (const value of ['', 'mock-fast,', 'mock-fast,https://example.com', 'mock-fast,'+env.GROQ_API_KEY, Array.from({length:11},(_,i)=>'model-'+i).join(',')]) {
    assert.deepEqual(configuredTestProviders({...env,GROQ_TEST_MODELS:value}),[]);
  }
  const gem={...fixture('gemini','GEMINI'),GEMINI_TEST_MODELS:'mock-chat,mock-code'};
  const result=await generateHostedTest(gem,'gemini',messages,signal(),(url,opts)=>{
    assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/mock-code:generateContent');
    assert.equal(opts.headers['x-goog-api-key'],gem.GEMINI_API_KEY);
    return Response.json({candidates:[{content:{parts:[{text:'Works'}]}}]});
  },'mock-code');
  assert.equal(result.model,'mock-code');
  assert.deepEqual(configuredTestProviders({...gem,GEMINI_TEST_MODELS:'mock-chat,../evil'}),[]);
  assert.deepEqual(configuredTestProviders({...fixture('openrouter','OPENROUTER','vendor/model'),OPENROUTER_TEST_MODELS:'vendor/model,openrouter/auto'}),[]);
});

test('switching models does not reset quotas or allow a mismatched model', async () => {
  const {raw,DB}=database(), now=12*3600000;
  const env={...fixture(),GROQ_TEST_MODELS:'mock-fast,mock-code',DB};
  assert.equal(await reserveHostedTest(env,'alice','groq',now,'unlisted'),false);
  assert.equal(await reserveHostedTest(env,'alice','groq',now,'mock-fast'),true);
  assert.equal(await reserveHostedTest(env,'alice','groq',now,'mock-code'),true);
  assert.equal(await reserveHostedTest(env,'alice','groq',now,'mock-fast'),false);
  assert.equal(raw.prepare('SELECT used FROM quota WHERE key=?').get('hosted-test/cost/all').used,2000);
  raw.close();
});
