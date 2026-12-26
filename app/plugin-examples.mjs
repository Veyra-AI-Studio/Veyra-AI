// Public, illustrative metadata only. These examples never execute or perform network requests.
const native={schemaVersion:1,id:'sample-reference',name:'Reference helper',description:'Sample local plugin manifest for reviewing tool metadata. Does not execute.',version:'1.0.0',source:'native',permissions:['read:public'],tools:[{name:'lookup',description:'Look up a reference by title',inputSchema:{type:'object',properties:{title:{type:'string'}},required:['title']}}]};
export function pluginExample(format) {
  if (format === 'native') return {payload:native};
  if (['openai','anthropic','gemini'].includes(format)) {
    const tool=native.tools[0], {name,description,inputSchema}=tool;
    const payload=format==='openai'?{tools:[{type:'function',function:{name,description,parameters:inputSchema}}]}:
      format==='anthropic'?{tools:[{name,description,input_schema:inputSchema}]}:
      {tools:[{functionDeclarations:[{name,description,parameters:inputSchema}]}]};
    return {payload,meta:{id:'sample-'+format,name:({openai:'OpenAI',anthropic:'Claude',gemini:'Gemini'})[format]+' reference helper',description:'Illustrative custom function metadata. No function will execute.',version:'1.0.0'}};
  }
  if (!['mcp','openapi'].includes(format)) throw Error('Unsupported example format');
  const meta={id:'sample-'+format,name:format==='mcp'?'MCP reference helper':'OpenAPI reference helper',description:'Example metadata for reviewing tools. Does not execute.',version:'1.0.0'};
  const payload=format==='mcp'?{result:{tools:native.tools}}:{openapi:'3.1.0',paths:{'/reference':{get:{operationId:'lookup',summary:'Look up a reference',parameters:[{name:'title',in:'query',required:true,schema:{type:'string'}}]}}}};
  return {payload,meta};
}
