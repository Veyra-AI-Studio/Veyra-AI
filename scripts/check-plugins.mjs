import assert from 'node:assert/strict';
import {validateManifest,importMcpTools,importOpenApi} from '../app/plugin-manifest.mjs';
import {pluginExample} from '../app/plugin-examples.mjs';
const meta={id:'sample',name:'Sample',description:'Local tool metadata',version:'1.0.0'};
const tools=[{name:'lookup',description:'Look up a title',inputSchema:{type:'object',properties:{title:{type:'string'}}}}];
const native=validateManifest({...meta,tools,schemaVersion:1,source:'native',permissions:['read:public']});
assert.equal(native.id,'sample');
assert.throws(()=>validateManifest({...native,source:'mcp'}),/requires network/);
assert.throws(()=>validateManifest({...native,tools:[{...tools[0],inputSchema:{type:'object',$ref:'https://example.test'}}]}),/references/);
assert.throws(()=>validateManifest({...native,script:'alert(1)'}),/Unexpected/);
assert.throws(()=>validateManifest(JSON.parse('{"__proto__":{"bad":true}}')),/Unsafe/);
assert.throws(()=>validateManifest({...native,description:'x'.repeat(131073)}),/128 KiB/);
const mcp=importMcpTools(meta,{result:{tools}});
assert.deepEqual(mcp.permissions,['network:external','write:external']);
const openapi=importOpenApi(meta,{openapi:'3.1.0',servers:[{url:'https://example.test'}],paths:{'/item':{get:{operationId:'lookup'}}}});
assert.equal(openapi.tools[0].name,'lookup');
assert.ok(!JSON.stringify(openapi).includes('example.test'));
for (const format of ['native','mcp','openapi']) {
  const {payload,meta}=pluginExample(format);
  const result=format==='native'?validateManifest(payload):format==='mcp'?importMcpTools(meta,payload):importOpenApi(meta,payload);
  assert.equal(result.source,format);
  assert.equal(result.tools[0].name,'lookup');
  assert.equal(result.tools.length,1);
}
assert.throws(()=>pluginExample('remote'),/Unsupported/);
console.log('Plugin examples, manifest imports, size and unsafe-field checks passed.');
