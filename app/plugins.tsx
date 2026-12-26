import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Blocks, Check, FileCode, FileJson, ShieldCheck, Trash2, Upload, Plug, BookOpen, ChevronRight } from 'lucide-react';
import { validateManifest, importMcpTools, importOpenApi, importProviderFunctions } from './plugin-manifest.mjs';
import { pluginExample } from './plugin-examples.mjs';
import { pluginCatalog } from './plugin-catalog.mjs';
import { PluginGithub } from './plugin-github';
type Manifest = ReturnType<typeof validateManifest>;
type Installed = {manifest: Manifest; tools:string[]; reviewedPermissions:string[]; enabled:boolean};
const byteSize=(s:string)=>new TextEncoder().encode(s).length;
const limit=128*1024;
type Format = 'native'|'mcp'|'openapi'|'openai'|'anthropic'|'gemini';
const formats = [
  {id:'native',title:'Veyra manifest',detail:'A ready-to-review Veyra plugin',icon:Blocks},
  {id:'mcp',title:'MCP tools',detail:'A captured tools/list response',icon:Plug},
  {id:'openapi',title:'OpenAPI',detail:'An inline API specification',icon:FileCode},
  {id:'openai',title:'OpenAI-compatible',detail:'Responses and chat functions',icon:FileJson},
  {id:'anthropic',title:'Claude tools',detail:'Custom input_schema definitions',icon:FileJson},
  {id:'gemini',title:'Gemini functions',detail:'Function declarations',icon:FileJson},
] as const;
const sourceLabel:Record<string,string>={native:'Veyra',mcp:'MCP',openapi:'OpenAPI'};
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
  const [format,setFormat]=useState<Format>('native');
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
  const reviewHeading=useRef<HTMLHeadingElement>(null);
  const fileInput=useRef<HTMLInputElement>(null);
  const importHeading=useRef<HTMLHeadingElement>(null);
  const fileVersion=useRef(0);
  useEffect(()=>{ if(preview) reviewHeading.current?.focus(); },[preview]);
  function switchFormat(next:Format){
    if(next===format)return;
    fileVersion.current++;setFormat(next);clear();setJson('');setPluginId('');setName('');setDescription('');setVersion('1.0.0');
  }
  function example(selected:Format=format, provider?:{id:string;provider:string}){
    fileVersion.current++;clear();setFormat(selected);
    const {payload,meta}=pluginExample(selected);
    if(meta&&provider){meta.id='sample-'+provider.id;meta.name=provider.provider+' reference helper';}
    if(meta){setPluginId(meta.id);setName(meta.name);setDescription(meta.description);setVersion(meta.version);}
    setJson(JSON.stringify(payload,null,2));
  }
  async function readFile(file:File){
    const revision=++fileVersion.current;clear();
    try{
      if(file.size>limit)throw Error('Plugin metadata must be 128 KiB or smaller.');
      const value=await file.text();
      if(revision!==fileVersion.current)return;
      if(byteSize(value)>limit)throw Error('Plugin metadata must be 128 KiB or smaller.');
      setJson(value);setStatus('JSON loaded for local review. No file was uploaded.');
    }catch(e){if(revision===fileVersion.current)setStatus(e instanceof Error?e.message:'Unable to read this file.');}
  }
  const clear=()=>{setPreview(undefined);setTools([]);setPermissions([]);setAck(false);setStatus('')};
  function parse(){
    clear();
    try{
      if(byteSize(json)>limit)throw Error('Plugin metadata must be 128 KiB or smaller.');
      const payload=JSON.parse(json),meta={id:pluginId,name,description,version};
      const next=format==='mcp'?importMcpTools(meta,payload):format==='openapi'?importOpenApi(meta,payload):format==='native'?validateManifest(payload):importProviderFunctions(meta,payload,format);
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
    <section className="pluginHero">
      <div className="pluginHeroCopy"><span className="pluginKicker"><Blocks size={15}/> LOCAL EXTENSIONS <span>PREVIEW</span></span><h3>Make Veyra yours.</h3><p>Explore plugin formats, review their tools and keep your own collection of trusted metadata.</p><a className="pluginGuide" href="https://github.com/Veyra-AI-Studio/Veyra-Plugins" target="_blank" rel="noreferrer"><BookOpen size={15}/> Developer guide &amp; examples <ArrowUpRight size={14}/></a></div>
      <div className="pluginSafety"><ShieldCheck size={25}/><div><strong>Review only</strong><p>Nothing connects or runs. Records stay in this browser and no credentials are needed.</p></div></div>
    </section>
    <section className="pluginCatalog" aria-label="AI platform compatibility">
      <div className="pluginSectionHeading"><h4>AI plugin ecosystem</h4><span>{pluginCatalog.length} compatibility options</span></div>
      <p>Explore provider formats and load a sample into the review workspace. These are import adapters, not installed apps: ChatGPT subscriptions, private plugins and provider-hosted tools do not transfer automatically.</p>
      <div className="pluginCatalogGrid">{pluginCatalog.map(entry=><article key={entry.id} className="pluginCatalogCard">
        <div className="pluginCatalogTop"><span className={'pluginCatalogMark mark-'+entry.id} aria-hidden="true">{entry.mark}</span><div><strong>{entry.provider}</strong><small>{entry.category}</small></div></div>
        <p>{entry.description}</p><div className="pluginCatalogActions"><button className="soft" type="button" onClick={()=>{example(entry.format as Format,entry);importHeading.current?.scrollIntoView({block:'start'});importHeading.current?.focus({preventScroll:true})}}>Load template <ChevronRight size={13}/></button><a href={entry.docs} target="_blank" rel="noreferrer" aria-label={entry.provider+' documentation'}>Docs <ArrowUpRight size={12}/></a></div>
      </article>)}</div>
    </section>
    <nav className="pluginSteps" aria-label="Plugin review steps"><span className={!preview?'current':''}><b>1</b> Import</span><ChevronRight size={15}/><span className={preview?'current':''}><b>2</b> Review</span><ChevronRight size={15}/><span><b>3</b> Save</span></nav>
    {!!status&&<p className="pluginStatus" role="status">{status}</p>}
    <div className="pluginLayout">
      <section className="pluginImport">
        <div className="pluginSectionHeading"><h4 ref={importHeading} tabIndex={-1}>Import plugin metadata</h4><span>Step 1 of 3</span></div>
        <p>Choose your format. Paste JSON or open a local file.</p>
        <div className="pluginFormats" role="group" aria-label="Metadata format">
          {formats.map(({id,title,detail,icon:Icon})=><button type="button" key={id} aria-pressed={format===id} className="pluginFormat" onClick={()=>switchFormat(id)}><Icon size={21}/><span><strong>{title}</strong><small>{detail}</small></span>{format===id&&<Check className="pluginFormatCheck" size={15}/>}</button>)}
        </div>
        {format!=='native'&&<div className="pluginFields">
          <label>Plugin ID<input value={pluginId} onChange={e=>{setPluginId(e.target.value);clear()}} placeholder="my-extension"/></label>
          <label>Name<input value={name} onChange={e=>{setName(e.target.value);clear()}} placeholder="My extension"/></label>
          <label>Version<input value={version} onChange={e=>{setVersion(e.target.value);clear()}}/></label>
          <label>Description<input value={description} onChange={e=>{setDescription(e.target.value);clear()}} placeholder="What it does"/></label>
        </div>}
        <div className="pluginEditorHeading"><label htmlFor="plugin-metadata-json">Plugin JSON</label><div className="pluginEditorActions"><button className="soft" onClick={()=>fileInput.current?.click()}><Upload size={14}/> Open JSON</button><button className="soft" onClick={()=>example()}>Load example</button></div></div>
        <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void readFile(file)}}/>
        <textarea id="plugin-metadata-json" aria-label="Plugin JSON" rows={8} maxLength={limit} value={json} onChange={e=>{fileVersion.current++;setJson(e.target.value);clear()}} placeholder='Paste JSON here, or load an example to see how it works.' spellCheck={false}/>
        <div className="pluginNote"><ShieldCheck size={17}/><p>Use public metadata only. Do not include API keys, tokens, private endpoints or personal data. Remote references and scripts are unsupported.</p></div>
        <div className="pluginActionRow"><span>{(byteSize(json)/1024).toFixed(1)} / 128 KiB</span><button className="solid" disabled={!json.trim()} onClick={parse}>Review metadata <ChevronRight size={16}/></button></div>
        {preview&&<section className="pluginReview" aria-label="Review plugin">
          <div className="pluginSectionHeading"><h4 ref={reviewHeading} tabIndex={-1}>Review {preview.name}</h4><span>Step 2 of 3</span></div><p>{preview.description}</p>
          <p>Select at least one tool and acknowledge every declared permission. These selections do not grant execution access.</p>
          <div className="pluginReviewGroup"><strong>Tools · {tools.length}/{preview.tools.length}</strong>
            {preview.tools.map((tool:any)=><label key={tool.name}><input type="checkbox" checked={tools.includes(tool.name)} onChange={e=>setTools(v=>e.target.checked?[...v,tool.name]:v.filter(n=>n!==tool.name))}/> <span>{tool.name}<small>{tool.description}</small></span></label>)}
          </div>
          <div className="pluginReviewGroup"><strong>Permissions · {permissions.length}/{preview.permissions.length}</strong>
            {!preview.permissions.length&&<p>None declared.</p>}
            {preview.permissions.map((perm:string)=><label key={perm}><input type="checkbox" checked={permissions.includes(perm)} onChange={e=>setPermissions(v=>e.target.checked?[...v,perm]:v.filter(n=>n!==perm))}/><span>{perm}</span></label>)}
          </div>
          <label className="pluginAck"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/><span>I reviewed this metadata; it does not grant tool execution.</span></label>
          <button className="solid" disabled={!ack||!tools.length||permissions.length!==preview.permissions.length} onClick={install}><Check size={15}/> Save reviewed plugin</button>
        </section>}
      </section>
      <div className="pluginCollectionColumn"><section className="pluginList">
        <div className="pluginSectionHeading"><h4>My collection</h4><span>{items.length} / 20</span></div><p>Previously reviewed plugins stored on this device.</p>
        {items.length===0?<div className="pluginEmpty"><div className="pluginEmptyIcon"><Blocks size={27}/></div><strong>Nothing saved yet</strong><p>Start with an example, review its capabilities, then save it to your collection.</p><button className="soft" onClick={()=>{example();importHeading.current?.focus()}}>Try an example <ChevronRight size={14}/></button></div>:items.map(({manifest,tools,reviewedPermissions,enabled})=><article className="pluginRecord" key={manifest.id}>
          <div className="pluginRecordTop"><div className="pluginRecordIcon"><FileJson size={21}/></div><div><strong>{manifest.name}</strong><small>{sourceLabel[manifest.source as Format]} · v{manifest.version} · {tools.length} reviewed {tools.length===1?'tool':'tools'}</small></div><span className="pluginRecordBadge">{enabled?'Visible':'Hidden'}</span></div>
          <p>{manifest.description}</p><details><summary>Reviewed capabilities</summary><p>{tools.join(', ')}</p><p>{reviewedPermissions.join(', ')||'No permissions declared'}</p></details>
          <div className="pluginRecordActions"><button className="soft" onClick={()=>save(items.map(item=>item.manifest.id===manifest.id?{...item,enabled:!enabled}:item),'Registry visibility updated.')}>{enabled?'Hide listing':'Show listing'}</button><button className="soft" aria-label={'Remove '+manifest.name} onClick={()=>save(items.filter(item=>item.manifest.id!==manifest.id),'Removed plugin metadata.')}><Trash2 size={15}/> Remove</button></div>
        </article>)}
      </section><PluginGithub scope={scope}/></div>
    </div>
  </div>
}
