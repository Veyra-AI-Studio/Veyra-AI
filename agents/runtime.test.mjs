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
