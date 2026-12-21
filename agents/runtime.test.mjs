import test from "node:test";
import assert from "node:assert/strict";
import { runAgent } from "./runtime.mjs";
test("executes a read tool and returns a final answer", async () => {
  const result = await runAgent({input:"lookup", tools:[{name:"lookup",effect:"read",validate:x=>x,execute:async()=>42}], next:async ({history})=>history.length===1?{type:"tool",name:"lookup",args:{}}:{type:"final",content:history.at(-1).content}});
  assert.equal(result.status,"completed");
  assert.equal(result.content,"42");
});
test("blocks write tools", async () => {
  const result = await runAgent({input:"write",tools:[{name:"write",effect:"write",execute:()=>assert.fail("must not execute")}],next:async()=>({type:"tool",name:"write",args:{}})});
  assert.equal(result.status,"blocked");
});
test("bounds repeated tool calls", async () => {
  const result = await runAgent({input:"loop",maxSteps:2,tools:[{name:"read",effect:"read",validate:x=>x,execute:()=>1}],next:async()=>({type:"tool",name:"read",args:{}})});
  assert.equal(result.status,"step-limit");
});
test("honors cancellation", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(runAgent({input:"stop",tools:[],signal:controller.signal,next:()=>assert.fail("must not execute")}), {name:"AbortError"});
});

test('ambiguous tool registrations and tool errors cannot become completed results', async () => {
  const tool = {name:'read',effect:'read',validate:v=>v,execute:()=>({error:'unavailable'})};
  const next = async () => ({type:'tool',name:'read',args:{}});
  await assert.rejects(runAgent({input:'test',tools:[tool,tool],next}),/registry/);
  const events = [];
  await assert.rejects(runAgent({input:'test',tools:[tool],next,onEvent:e=>events.push(e.type)}),/verified result/);
  assert.deepEqual(events,['tool-start','tool-failed']);
});

test('sensitive tool and model text are not forwarded or returned', async () => {
  const secret = 'gho_'+'a'.repeat(20);
  const next = async () => ({type:'tool',name:'read',args:{}});
  const tool = {name:'read',effect:'read',validate:v=>v,execute:()=>({data:secret})};
  await assert.rejects(runAgent({input:'test',tools:[tool],next}),/Sensitive/);
  await assert.rejects(runAgent({input:'test',tools:[],next:async()=>({type:'final',content:secret})}),/sensitive/);
});

test('two verified steps surface only result summaries and cite the actual source', async () => {
  const events = [];
  const tools = [
    {name:'github_readme',effect:'read',validate:v=>v,execute:()=>({source:'https://github.com/example/docs#readme',untrustedReadmeText:'abcd'})},
    {name:'calculate',effect:'read',validate:v=>v,execute:()=>({value:8})},
  ];
  const result = await runAgent({input:'test',tools,maxSteps:3,onEvent:e=>events.push(e),
    next:async({history})=>history.length===1 ? {type:'tool',name:'github_readme',args:{}} :
      history.length===3 ? {type:'tool',name:'calculate',args:{}} : {type:'final',content:'Eight'}});
  assert.equal(result.status,'completed');
  assert.match(result.content,/example\/docs#readme/);
  assert.deepEqual(events.filter(e=>e.type==='tool-end').map(e=>e.summary),['4 README characters read','8']);
  assert.doesNotMatch(JSON.stringify(events),/abcd/);
});
