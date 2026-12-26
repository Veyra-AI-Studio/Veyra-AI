import assert from 'node:assert/strict';
import {validateManifest,importMcpTools,importOpenApi,importProviderFunctions} from '../app/plugin-manifest.mjs';
import {pluginCatalog} from '../app/plugin-catalog.mjs';
import {pluginExample} from '../app/plugin-examples.mjs';
import {repositoryRef,lookupPublicRepository,loadRepositoryLinks} from '../app/plugin-repositories.mjs';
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
assert.equal(repositoryRef('github.com/Veyra-AI-Studio/Veyra-Plugins').key,'veyra-ai-studio/veyra-plugins');
assert.equal(repositoryRef('owner/repo').url,'https://github.com/owner/repo');
assert.equal(repositoryRef('https://github.com/owner/repo/').fullName,'owner/repo');
for(const input of ['https://github.com.evil.test/owner/repo','https://someone@github.com/owner/repo','http://github.com/owner/repo','https://github.com/owner/repo?token=abc','https://github.com/owner/repo#readme','https://github.com/owner/../other/repo','https://github.com/owner/repo/tree/main','owner/..','owner/%2frepo'])assert.throws(()=>repositoryRef(input));
const data={private:false,full_name:'Owner/Repo',description:'Public example',language:'JavaScript',stargazers_count:2};
const repo=await lookupPublicRepository('owner/repo',async(url,init)=>{
  assert.equal(url,'https://api.github.com/repos/owner/repo');
  assert.equal(init.method,'GET');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');assert.equal(init.referrerPolicy,'no-referrer');assert.equal(Object.hasOwn(init.headers,'Authorization'),false);
  return Response.json(data);
});
assert.deepEqual(repo,{fullName:'Owner/Repo',url:'https://github.com/Owner/Repo',description:'Public example',language:'JavaScript',stars:2});
await assert.rejects(lookupPublicRepository('owner/repo',async()=>Response.json({...data,private:true})),/public/);
await assert.rejects(lookupPublicRepository('owner/repo',async()=>Response.json({...data,full_name:'other/repo'})),/match/);
await assert.rejects(lookupPublicRepository('owner/repo',async()=>new Response(null,{status:404})),/not found/);
assert.deepEqual(loadRepositoryLinks(JSON.stringify([repo])),[repo]);
assert.deepEqual(loadRepositoryLinks(JSON.stringify([repo,repo])),[]);
assert.deepEqual(loadRepositoryLinks(JSON.stringify([{...repo,url:'https://evil.test'}])),[]);
console.log('Plugin examples, manifest safety, GitHub public repository validation and read-only link storage passed.');

// Test actual provider declaration shapes, not live provider calls.
const fn={name:'lookup',description:'Look up a title',parameters:tools[0].inputSchema};
for (const format of ['openai','anthropic','gemini']) {
  const sample=pluginExample(format), manifest=importProviderFunctions(sample.meta,sample.payload,format);
  assert.equal(manifest.source,'native');
  assert.equal(manifest.tools[0].name,'lookup');
  assert.deepEqual(manifest.permissions,['network:external','write:external']);
}
assert.deepEqual(importProviderFunctions(meta,[{type:'function',...fn,strict:true}],'openai').tools,native.tools);
assert.deepEqual(importProviderFunctions(meta,{tools:[{type:'function',function:fn}]},'openai').tools,native.tools);
assert.deepEqual(importProviderFunctions(meta,[{name:fn.name,description:fn.description,input_schema:fn.parameters}], 'anthropic').tools,native.tools);
const upper={type:'OBJECT',properties:{type:{type:'STRING',enum:['OBJECT','STRING']},nested:{type:'ARRAY',items:{type:'INTEGER'}}}};
const gem=importProviderFunctions(meta,{functionDeclarations:[{name:'lookup',parameters:upper}]},'gemini');
assert.deepEqual(gem.tools[0].inputSchema,{type:'object',properties:{type:{type:'string',enum:['OBJECT','STRING']},nested:{type:'array',items:{type:'integer'}}}});
assert.deepEqual(importProviderFunctions(meta,{function_declarations:[{name:fn.name,description:fn.description,parameters_json_schema:fn.parameters}]},'gemini').tools,native.tools);
assert.throws(()=>importProviderFunctions(meta,[{type:'web_search'}],'openai'),/Only custom functions/);
assert.throws(()=>importProviderFunctions(meta,[{type:'mcp',server_url:'https://example.test'}],'openai'),/Only custom functions/);
assert.throws(()=>importProviderFunctions(meta,{tools:[{type:'function',function:fn}],api_key:'secret'},'openai'),/Unexpected/);
assert.throws(()=>importProviderFunctions(meta,[{type:'function',function:{...fn,parameters:{type:'object',$ref:'https://example.test'}}}],'openai'),/references/);
assert.throws(()=>importProviderFunctions(meta,[{type:'function',function:{...fn,parameters:{type:'object',properties:{x:{type:'string',default:'secret'}}}}}],'openai'),/defaults/);
assert.throws(()=>importProviderFunctions(meta,[{type:'function',function:fn},{type:'function',function:fn}],'openai'),/Duplicate/);
assert.throws(()=>importProviderFunctions(meta,[{type:'web_search_20250305',name:'web_search'}],'anthropic'),/Unexpected/);
assert.throws(()=>importProviderFunctions(meta,{tools:[{googleSearch:{}}]},'gemini'),/Unexpected/);
assert.throws(()=>importProviderFunctions(meta,[{name:'lookup',parameters:upper,parametersJsonSchema:upper}],'gemini'),/exactly one/);
assert.throws(()=>importProviderFunctions(meta,JSON.parse('[{"type":"function","function":{"name":"lookup","parameters":{"type":"object","__proto__":{}}}}]'),'openai'),/Unsafe/);
assert.equal(new Set(pluginCatalog.map(x=>x.id)).size,pluginCatalog.length);
for(const entry of pluginCatalog){
  const sample=pluginExample(entry.format);
  const res=entry.format==='mcp'?importMcpTools(sample.meta,sample.payload):entry.format==='openapi'?importOpenApi(sample.meta,sample.payload):importProviderFunctions(sample.meta,sample.payload,entry.format);
  assert.equal(res.tools.length,1);
  assert.equal(new URL(entry.docs).protocol,'https:');
}
console.log('Eight catalog entries and provider import formats passed; unsafe or executable metadata rejected.');
