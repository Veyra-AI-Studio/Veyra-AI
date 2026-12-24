import { useState } from 'react';
import { ArrowUpRight, Blocks, Check, FileJson, ShieldCheck, Trash2 } from 'lucide-react';
import { validateManifest, importMcpTools, importOpenApi } from './plugin-manifest.mjs';
type Manifest = ReturnType<typeof validateManifest>;
type Installed = {manifest: Manifest; tools:string[]; reviewedPermissions:string[]; enabled:boolean};
const byteSize=(s:string)=>new TextEncoder().encode(s).length;
const limit=128*1024;
const sample={schemaVersion:1,id:'sample-reference',name:'Reference helper',description:'Sample local plugin manifest for reviewing tool metadata. Does not execute.',version:'1.0.0',source:'native',permissions:['read:public'],tools:[{name:'lookup',description:'Look up a reference by title',inputSchema:{type:'object',properties:{title:{type:'string'}},required:['title']}}]};
function load(key:string):Installed[]{
  try {
    const raw=localStorage.getItem(key)||'[]';
    if(byteSize(raw)>limit)return [];
    const data=JSON.parse(raw);
    if(!Array.isArray(data)||data.length>20)return [];
    const ids=new Set();
    return data.map((entry:any)=>{
      const m=validateManifest(entry.manifest), t=entry.tools,p=entry.reviewedPermissions;
      if(ids.has(m.id)||!Array.isArray(t)||!t.length||new Set(t).size!==t.length||!t.every((name:string)=>m.tools.some((v:any)=>v.name===name))||!Array.isArray(p)||p.length!==m.permissions.length||new Set(p).size!==p.length||!p.every((name:string)=>m.permissions.includes(name))||typeof entry.enabled!=='boolean')throw Error();
      ids.add(m.id);return {manifest:m,tools:t,reviewedPermissions:p,enabled:entry.enabled};
    })
  }catch{return []}
}
export function Plugins({scope}:{scope:string}){
  const storageKey=scope+'-plugin-registry-v1';
  const [items,setItems]=useState(()=>load(storageKey));
  const [format,setFormat]=useState('native');
  const [json,setJson]=useState('');
  const [pluginId,setPluginId]=useState('');
  const [name,setName]=useState('');
  const [description,setDescription]=useState('');
  const [version,setVersion]=useState('1.0.0');
  const [preview,setPreview]=useState<Manifest>();
  const [tools,setTools]=useState<string[]>([]);
  const [permissions,setPermissions]=useState<string[]>([]);
  const [ack,setAck]=useState(false);
  const [status,setStatus]=useState('');
  const clear=()=>{setPreview(undefined);setTools([]);setPermissions([]);setAck(false);setStatus('')};
  function parse(){
    clear();
    try{
      if(byteSize(json)>limit)throw Error('Plugin metadata must be 128 KiB or smaller.');
      const payload=JSON.parse(json),meta={id:pluginId,name,description,version};
      const next=format==='mcp'?importMcpTools(meta,payload):format==='openapi'?importOpenApi(meta,payload):validateManifest(payload);
      if(items.some(e=>e.manifest.id===next.id))throw Error('This ID is already saved. Remove it before reviewing a replacement.');
      setPreview(next);
    }catch(e){setStatus(e instanceof Error?e.message:'Invalid JSON metadata.')}
  }
  function save(next:Installed[], message:string){
    if(next.length>20){setStatus('Save up to 20 plugin records.');return false}
    try{
      const data=JSON.stringify(next);
      if(byteSize(data)>limit)throw Error('The local registry would exceed 128 KiB. Remove an entry first.');
      localStorage.setItem(storageKey,data);setItems(next);setStatus(message);return true;
    }catch(e){setStatus(e instanceof Error?e.message:'Unable to save on this device.');return false}
  }
  function install(){
    if(!preview||!ack||!tools.length||permissions.length!==preview.permissions.length)return;
    if(!save([...items,{manifest:preview,tools,reviewedPermissions:permissions,enabled:true}],'Reviewed metadata saved locally. No tools were installed or executed.')) return;
    clear();setJson('');
    setStatus('Reviewed metadata saved. No tools were installed or executed.');
  }
  return <div className="pluginStudio">
    <div className="providerStudioIntro"><span className="providerStudioEyebrow"><Blocks size={16}/> Extension registry / preview</span><h3>Connect an ecosystem.</h3><p>Review plugin tool metadata from your own manifest, MCP tools/list output or inline OpenAPI 3.x JSON. This registry is local to this workspace and does not connect remote servers or execute code.</p><a className="providerStudioLink" href="https://github.com/Veyra-AI-Studio/Veyra-Plugins" target="_blank" rel="noreferrer">Developer SDK & examples <ArrowUpRight size={14}/></a></div>
    <div className="pluginList">
      <h4>Reviewed plugins · {items.length}</h4>
      {items.length===0?<p>No reviewed plugins yet. Import metadata below to start.</p>:items.map(({manifest,tools,reviewedPermissions,enabled})=><div className="pluginRecord" key={manifest.id}>
        <FileJson size={22}/><div><strong>{manifest.name} · {manifest.version}</strong><p>{manifest.description}</p><small>{manifest.source} · {tools.length} reviewed tool(s) · {enabled?'Visible':'Hidden'} in registry</small><details><summary>Reviewed capabilities</summary><p>{tools.join(', ')}</p><p>{reviewedPermissions.join(', ')||'No permissions declared'}</p></details></div>
        <button className="soft" onClick={()=>save(items.map(item=>item.manifest.id===manifest.id?{...item,enabled:!enabled}:item),'Registry visibility updated.')}>{enabled?'Disable listing':'Enable listing'}</button>
        <button className="icon" aria-label={'Remove '+manifest.name} onClick={()=>save(items.filter(item=>item.manifest.id!==manifest.id),'Removed plugin metadata.')}><Trash2 size={16}/></button>
      </div>)}
    </div>
    <section className="pluginImport">
      <h4>Import plugin metadata</h4>
      <label>Metadata format<select aria-label="Plugin format" value={format} onChange={e=>{setFormat(e.target.value);clear();setJson('')}}><option value="native">Veyra manifest</option><option value="mcp">MCP tools/list JSON</option><option value="openapi">OpenAPI inline JSON</option></select></label>
      {format!=='native'&&<div className="pluginFields">
        <label>Plugin ID<input value={pluginId} onChange={e=>{setPluginId(e.target.value);clear()}} placeholder="my-extension"/></label>
        <label>Name<input value={name} onChange={e=>{setName(e.target.value);clear()}}/></label>
        <label>Version<input value={version} onChange={e=>{setVersion(e.target.value);clear()}}/></label>
        <label>Description<input value={description} onChange={e=>{setDescription(e.target.value);clear()}}/></label>
      </div>}
      <p>Only paste public metadata. Never include API keys, tokens, private endpoints or personal data. Remote references, scripts and remote downloads are unsupported.</p>
      <textarea aria-label="Plugin JSON" rows={8} maxLength={limit} value={json} onChange={e=>{setJson(e.target.value);clear()}} placeholder="Paste JSON here"/>
      <div className="tryActions"><button className="solid" disabled={!json.trim()} onClick={parse}>Review metadata</button>{format==='native'&&<button className="soft" onClick={()=>{clear();setJson(JSON.stringify(sample,null,2))}}>Load example</button>}</div>
    </section>
    {preview&&<section className="pluginReview">
      <h4>Review {preview.name}</h4><p>{preview.description}</p>
      <p>Check each capability before saving. These selections are a review record, not execution authorization.</p>
      <strong>Tools</strong>
      {preview.tools.map((tool:any)=><label key={tool.name}><input type="checkbox" checked={tools.includes(tool.name)} onChange={e=>setTools(v=>e.target.checked?[...v,tool.name]:v.filter(n=>n!==tool.name))}/> <span>{tool.name}<small>{tool.description}</small></span></label>)}
      <strong>Declared permissions</strong>
      {!preview.permissions.length&&<p>None declared.</p>}
      {preview.permissions.map((perm:string)=><label key={perm}><input type="checkbox" checked={permissions.includes(perm)} onChange={e=>setPermissions(v=>e.target.checked?[...v,perm]:v.filter(n=>n!==perm))}/>{perm}</label>)}
      <label><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/><ShieldCheck size={16}/> I reviewed this metadata; it does not grant tool execution.</label>
      <button className="solid" disabled={!ack||!tools.length||permissions.length!==preview.permissions.length} onClick={install}><Check size={15}/> Save reviewed plugin</button>
    </section>}
    {!!status&&<p role="status">{status}</p>}
  </div>
}
