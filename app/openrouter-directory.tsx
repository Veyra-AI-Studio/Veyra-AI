import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, RefreshCw } from 'lucide-react';

const catalogUrl='https://openrouter.ai/api/v1/models?output_modalities=all';
const maxBytes=8*1024*1024;
type CatalogModel={id:string;name:string;outputs:string[];chat:boolean;context:number|null;zeroText:boolean};
function parseCatalog(value:any):CatalogModel[]{
 if(!Array.isArray(value?.data)||value.data.length>5000)throw Error('Unexpected catalog response.');
 const seen=new Set<string>(),models:CatalogModel[]=[];
 for(const row of value.data){
  if(typeof row?.id!=='string'||!row.id.trim()||row.id.length>300||/[\r\n]/.test(row.id)||seen.has(row.id))continue;
  const outputs=Array.isArray(row.architecture?.output_modalities)?row.architecture.output_modalities.filter((x:unknown)=>typeof x==='string'&&/^[a-z0-9_-]{1,25}$/.test(x)).slice(0,12):[];
  const inputs=Array.isArray(row.architecture?.input_modalities)?row.architecture.input_modalities:[];
  const endpoints=Array.isArray(row.endpoints)?row.endpoints:[];
  const zero=(v:unknown)=>typeof v==='string'&&/^0(?:\.0+)?$/.test(v.trim())||v===0;
  const chat=outputs.includes('text')&&inputs.includes('text')&&endpoints.includes('/api/v1/chat/completions');
  const pricing=row.pricing&&typeof row.pricing==='object'?row.pricing:{};
  const zeroText=chat&&zero(pricing.prompt)&&zero(pricing.completion)&&(!('request' in pricing)||zero(pricing.request));
  models.push({id:row.id,name:typeof row.name==='string'?row.name.slice(0,180):row.id,outputs,chat,context:Number.isSafeInteger(row.context_length)&&row.context_length>0?row.context_length:null,zeroText});seen.add(row.id);
 }
 return models;
}
async function loadCatalog(signal:AbortSignal){
 const response=await fetch(catalogUrl,{signal:AbortSignal.any([signal,AbortSignal.timeout(20000)]),method:'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});
 if(!response.ok||!response.body)throw Error('Catalog unavailable.');
 const reader=response.body.getReader(),decoder=new TextDecoder();let size=0,body='';
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes)throw Error('Catalog response too large.');body+=decoder.decode(value,{stream:true});}
  body+=decoder.decode();return parseCatalog(JSON.parse(body));
 }finally{await reader.cancel().catch(()=>{});}
}
export function OpenRouterDirectory({onPick,disabled}:{onPick:(id:string)=>void;disabled:boolean}){
 const [models,setModels]=useState<CatalogModel[]>([]),[loaded,setLoaded]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(''),[search,setSearch]=useState(''),[modality,setModality]=useState('all'),[free,setFree]=useState(false),[page,setPage]=useState(0);
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>{active.current?.abort();active.current=null},[]);
 const load=async()=>{if(active.current)return;const task=new AbortController();active.current=task;setLoading(true);setError('');
  try{const result=await loadCatalog(task.signal);if(active.current===task){setModels(result);setLoaded(true);setPage(0)}}
  catch{if(active.current===task&&!task.signal.aborted)setError('Could not load the directory. Retry or open the official website.')}
  finally{if(active.current===task){active.current=null;setLoading(false)}}
 };
 const modalities=[...new Set(models.flatMap(m=>m.outputs))].sort();
 const filtered=models.filter(m=>(modality==='all'||m.outputs.includes(modality))&&(!free||m.zeroText)&&(!search.trim()||(m.name+' '+m.id).toLowerCase().includes(search.trim().toLowerCase())));
 const pageSize=24,maxPage=Math.max(0,Math.ceil(filtered.length/pageSize)-1),safePage=Math.min(page,maxPage);
 return <section id="openrouter-catalog" className="studio-suite-panel studio-reference-catalog studio-openrouter-catalog">
    <div className="studio-catalog-heading"><div><h3>OpenRouter model directory</h3><p>Browse its public catalog without an API key. Choose a compatible chat model to fill in your connection, or browse other modalities for reference.</p></div><button className="studio-suite-button primary" type="button" disabled={loading} onClick={()=>void load()}>{loading?'Loading…':loaded?'Refresh catalog':'Load catalog'} <RefreshCw size={15}/></button></div>
    <div className="studio-reference-links"><a href="https://openrouter.ai/models" target="_blank" rel="noopener noreferrer">OpenRouter website <ArrowUpRight size={14}/></a><a href="https://openrouter.ai/docs/api/api-reference/models/list-all-models-and-their-properties" target="_blank" rel="noopener noreferrer">Catalog API docs <ArrowUpRight size={14}/></a></div>
    <p className="studio-catalog-note">Browsing is read-only; no key or prompt is sent. Using a model requires your own OpenRouter key and request approval. Prices, limits and availability can change.</p>
    {error&&<p role="alert" className="studio-suite-error">{error}</p>}
    {loaded&&<>
      <div className="studio-catalog-filters">
        <label>Search name or model ID<input aria-label="Search OpenRouter models" type="search" value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}} placeholder="Search models…" maxLength={150}/></label>
        <label>Output type<select value={modality} onChange={e=>{setModality(e.target.value);setPage(0)}}><option value="all">All modalities</option>{modalities.map(m=><option value={m} key={m}>{m}</option>)}</select></label>
        <label className="studio-suite-check"><input type="checkbox" checked={free} onChange={e=>{setFree(e.target.checked);setPage(0)}}/> Zero listed text-token cost</label>
      </div>
      <p className="studio-catalog-count" role="status">{filtered.length} of {models.length} public models · {models.filter(m=>m.chat).length} compatible text-chat entries. A $0 token listing does not guarantee unlimited free usage.</p>
      <div className="studio-catalog-list">
        {filtered.slice(safePage*pageSize,(safePage+1)*pageSize).map(m=><article key={m.id} className="studio-catalog-row"><div><strong>{m.name}</strong><small>{m.id}</small><div className="studio-catalog-tags">{m.outputs.map(x=><span key={x}>{x}</span>)}{m.zeroText&&<span className="studio-zero-cost">$0 text tokens listed</span>}{m.context&&<span>{m.context.toLocaleString()} context</span>}</div></div>{m.chat?<button type="button" disabled={disabled} className="studio-suite-button secondary" onClick={()=>onPick(m.id)}>Use in chat</button>:<span className="studio-catalog-reference">Reference only</span>}</article>)}
        {!filtered.length&&<p>No matching models. Try another search or clear the filters.</p>}
      </div>
      <div className="studio-catalog-pagination"><button className="studio-suite-button secondary" type="button" disabled={safePage===0} onClick={()=>setPage(safePage-1)}>Previous</button><span>Page {safePage+1} of {maxPage+1}</span><button className="studio-suite-button secondary" type="button" disabled={safePage>=maxPage} onClick={()=>setPage(safePage+1)}>Next</button></div>
    </>}
 </section>;
}
