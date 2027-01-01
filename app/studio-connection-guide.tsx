import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, Cloud, Cpu, KeyRound, Monitor, Search, Server, ShieldCheck } from 'lucide-react';
import { collection } from './models';
import { localProvider, providerAllowed, providers, request, requiresProviderKey } from './connect';
import { ProviderArt } from './provider-art';

type Mode = 'local'|'native'|'provider'|'cloud';
type Source = 'device'|'api'|'server'|'native'|'cloud';
type Props = {
  mode:Mode; native:boolean; cloud:boolean; paid:boolean; portable:boolean; busy:boolean;
  model:string; provider:number; providerModel:string; apiKey:string; consent:boolean;
  onMode:(value:Mode)=>void; onModel:(value:string)=>void; onProvider:(value:number)=>void;
  onProviderModel:(value:string)=>void; onKey:(value:string)=>void; onConsent:(value:boolean)=>void;
};

export function StudioConnectionGuide(p:Props) {
  const source:Source=p.mode==='provider'?(localProvider(p.provider)?'server':'api'):p.mode==='local'?'device':p.mode;
  const choices=([
    {id:'device',title:'On your device',subtitle:'No API key or API fees',detail:'Start with a small downloadable model.',Icon:Cpu},
    {id:'api',title:'Use an API key',subtitle:'Your own provider',detail:'Connect a supported online AI service.',Icon:KeyRound},
    {id:'server',title:'Local AI server',subtitle:'Ollama, llama.cpp'+(p.portable?' or LM Studio':''),detail:'Use AI you already run on this computer.',Icon:Server},
    ...(p.native?[{id:'native',title:'Browser AI',subtitle:'Built into this browser',detail:'No provider key required.',Icon:Monitor}]:[]),
    ...(p.cloud?[{id:'cloud',title:'Veyra Cloud',subtitle:'Existing account quota',detail:'Use the hosted AI enabled for your account.',Icon:Cloud}]:[]),
  ] as {id:Source;title:string;subtitle:string;detail:string;Icon:typeof Cpu}[]);
  const [models,setModels]=useState<string[]>([]),[filter,setFilter]=useState(''),[problem,setProblem]=useState(''),[loaded,setLoaded]=useState(false),[loading,setLoading]=useState(false);
  const controller=useRef<AbortController|null>(null);
  function clearCatalog(){controller.current?.abort();controller.current=null;setLoading(false);setModels([]);setFilter('');setLoaded(false);setProblem('')}
  useEffect(()=>()=>{controller.current?.abort();controller.current=null},[]);
  useEffect(()=>{clearCatalog()},[p.provider,p.apiKey,p.mode]);
  const keyNeeded=requiresProviderKey(p.provider);
  const available=providerAllowed(p.provider,p.paid,p.portable);
  const canDiscover=available&&(!keyNeeded||!!p.apiKey.trim())&&!/[\r\n]/.test(p.apiKey)&&!p.busy;
  async function discover(){
    if(!canDiscover||controller.current)return;
    const task=new AbortController();controller.current=task;
    setModels([]);setFilter('');setProblem('');setLoaded(false);setLoading(true);
    try {
      const result=await request({index:p.provider,key:p.apiKey.trim(),model:''},undefined,task.signal);
      if(controller.current!==task||task.signal.aborted)return;
      if(!Array.isArray(result))throw Error('Unavailable model list');
      // Returned IDs are data, not instructions. Keep only usable text IDs and a bounded list.
      const secret=p.apiKey.trim();
      const list=result.filter(x=>typeof x==='string'&&x.trim()&&x.length<=300&&!/[\r\n]/.test(x)&&(!secret||!x.includes(secret))).slice(0,3000);
      setModels(list);setLoaded(true);
      if(!list.length)setProblem('No models were returned. Enter a chat model ID manually.');
    }catch{
      if(controller.current===task&&!task.signal.aborted)setProblem('Could not load models. Check your key, provider access, network or local server. You can still enter a model ID manually.');
    }finally{if(controller.current===task){controller.current=null;setLoading(false)}}
  }
  function choose(value:Source){
    if(value===source||p.busy)return;
    clearCatalog();
    if(value==='api'||value==='server'){p.onProvider(value==='server'?6:0);p.onMode('provider')}
    else p.onMode(value==='device'?'local':value);
  }
  const selected=providers[p.provider];
  const matching=models.filter(id=>id.toLowerCase().includes(filter.trim().toLowerCase()));
  const configured=p.mode==='local'||p.mode==='native'||p.mode==='cloud'||(available&&!!p.providerModel.trim()&&(!keyNeeded||!!p.apiKey.trim()));
  return <div className="studio-connection-guide">
    <section className="studio-guide-step">
      <div className="studio-guide-stephead"><span className="studio-step-number">1</span><div><h3>How do you want to run AI?</h3><p>Pick the option that works best for you.</p></div></div>
      <div className="studio-source-cards" role="group" aria-label="Connection type">
        {choices.map(({id,title,subtitle,detail,Icon})=><button key={id} className="studio-source-card" type="button" aria-pressed={source===id} disabled={p.busy} onClick={()=>choose(id)}><span className="studio-source-icon"><Icon size={22}/></span><span className="studio-select-check">{source===id&&<Check size={15}/>}</span><strong>{title}</strong><span className="studio-source-subtitle">{subtitle}</span><small>{detail}</small></button>)}
      </div>
    </section>
    {source==='device'&&<section className="studio-guide-step">
      <div className="studio-guide-stephead"><span className="studio-step-number">2</span><div><h3>Choose an on-device model</h3><p>First use downloads model files. Smaller models are faster on modest hardware.</p></div></div>
      <div className="studio-device-models" role="group" aria-label="On-device models">
        {collection.map(m=><button key={m.id} type="button" aria-pressed={p.model===m.id} disabled={p.busy} onClick={()=>p.onModel(m.id)} className="studio-device-model"><span><strong>{m.name}</strong><small>{m.note}</small></span><span className="studio-model-size">{m.size}</span><span className="studio-select-check">{p.model===m.id&&<Check size={14}/>}</span></button>)}
      </div>
    </section>}
    {(source==='api'||source==='server')&&<>
      <section className="studio-guide-step">
        <div className="studio-guide-stephead"><span className="studio-step-number">2</span><div><h3>{source==='server'?'Choose your local server':'Connect your provider'}</h3><p>{source==='server'?'Start the server on your device before loading models.':'Use a key from your own provider account.'}</p></div></div>
        <div className="studio-guide-fields">
          <label>Provider<select aria-label="Provider" value={p.provider} disabled={p.busy} onChange={e=>p.onProvider(+e.target.value)}>{providers.map((v,i)=>providerAllowed(i,p.paid,p.portable)&&localProvider(i)===(source==='server')?<option key={i} value={i}>{v.name}</option>:null)}</select></label>
          <div className="studio-guide-provider"><ProviderArt index={p.provider}/><div><strong>{selected.name}</strong><small>{source==='server'?selected.base:'Provider API · usage and billing depend on your account'}</small></div><a href={selected.keys} target="_blank" rel="noopener noreferrer">{source==='server'?'Setup guide':'Get API key'} <ArrowUpRight size={14}/></a></div>
          {(keyNeeded||source==='server')&&<><label>{source==='server'?(keyNeeded?'Server API token (required)':'Server API key (optional)'):'Your API key'}<input aria-label="Session API key" type="password" spellCheck={false} autoComplete="off" value={p.apiKey} disabled={p.busy} maxLength={4096} onChange={e=>p.onKey(e.target.value)} placeholder={keyNeeded?'Paste your own key here':'Only if your server uses a key'}/></label><div className="studio-key-status"><span><ShieldCheck size={15}/> {p.apiKey.trim()?'Key entered · kept in memory':'No key saved'}</span><button type="button" className="studio-suite-button secondary" disabled={p.busy||!p.apiKey} onClick={()=>p.onKey('')}>Clear key</button></div></>}
        </div>
      </section>
      <section className="studio-guide-step">
        <div className="studio-guide-stephead"><span className="studio-step-number">3</span><div><h3>Choose a model</h3><p>Load the models your connection offers, or enter an exact chat model ID.</p></div></div>
        <div className="studio-model-discovery"><div><strong>Find available models</strong><p>Clicking Load models sends your key to the selected service for its model list. No chat text is sent.</p></div><button className="studio-suite-button secondary" type="button" disabled={!canDiscover||loading} onClick={()=>void discover()}>{loading?'Loading…':'Load models'} <Search size={15}/></button>{loading&&<button className="studio-suite-button secondary" type="button" onClick={clearCatalog}>Cancel</button>}</div>
        {loaded&&models.length>0&&<div className="studio-discovered"><label>Search models<input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Filter by model name" maxLength={150}/></label><label>Available models ({matching.length})<select aria-label="Available models" value={matching.includes(p.providerModel)?p.providerModel:''} disabled={p.busy} onChange={e=>{if(e.target.value)p.onProviderModel(e.target.value)}}><option value="">Choose a chat model</option>{matching.map(id=><option value={id} key={id}>{id}</option>)}</select></label><small>A returned model is not a guarantee of text-chat compatibility or free usage.</small></div>}
        {problem&&<p className="studio-suite-error" role="alert">{problem}</p>}
        <label>Model ID<input aria-label="Model ID" value={p.providerModel} disabled={p.busy} onChange={e=>p.onProviderModel(e.target.value)} maxLength={300} autoComplete="off" placeholder="Select above or paste the exact model ID"/></label>
      </section>
    </>}
    {source==='native'&&<section className="studio-guide-step"><h3>Browser AI selected</h3><p>The browser manages this model. Availability and downloads depend on the browser and device.</p></section>}
    {source==='cloud'&&<section className="studio-guide-step"><h3>Veyra Cloud selected</h3><p>Your existing account's model access and usage limits apply. No new API key is required.</p></section>}
    <section className="studio-guide-review">
      <div><strong>{configured?'Ready to try':'Finish setup'}</strong><small>{configured?'Your selection applies to Private chat in this tab; it has not been inference-tested.':'Choose a model and enter any required key.'}</small></div>
      {(p.mode==='provider'||p.mode==='cloud')&&<label className="studio-suite-check"><input type="checkbox" checked={p.consent} disabled={p.busy} onChange={e=>p.onConsent(e.target.checked)}/> Approve the next chat request to this connection. It may use quota or incur charges.</label>}
    </section>
  </div>;
}
