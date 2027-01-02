import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { answer, hasNative, releaseModel, type Engine } from './engine';
import { collection } from './models';
import { localProvider, providerAllowed, providers, requiresProviderKey, type Connection } from './connect';
import { defaults, looksSensitive, type Style, type Turn } from './shared';
import { StudioConnectionGuide } from './studio-connection-guide';
import { useStudioSavedState } from './studio-storage';

const RuntimeContext = createContext(false);
export function StudioRuntimeProvider({portable, children}:{portable:boolean; children:ReactNode}) {
  return <RuntimeContext.Provider value={portable}>{children}</RuntimeContext.Provider>;
}
export function useStudioRunner(workspace='chat') {
  const portable = useContext(RuntimeContext);
  const [savedMode,setMode]=useStudioSavedState<'local'|'native'|'provider'|'cloud'>(workspace+'.connection.mode','local');
  const mode=['local','native','provider','cloud'].includes(savedMode)?savedMode:'local';
  const [native,setNative]=useState(false),[cloud,setCloud]=useState(false),[paid,setPaid]=useState(false);
  const [storedModel,setModel]=useStudioSavedState(workspace+'.connection.model',collection[3].id);
  const model=collection.some(m=>m.id===storedModel)?storedModel:collection[3].id;
  const [storedProvider,setProvider]=useStudioSavedState(workspace+'.connection.provider',0),[providerModel,setProviderModel]=useStudioSavedState(workspace+'.connection.providerModel',''),[key,setKey]=useState('');
  const provider=Number.isInteger(storedProvider)&&storedProvider>=0&&storedProvider<providers.length?storedProvider:0;
  const [consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState('');
  const active=useRef<AbortController|null>(null);
  useEffect(()=>{let live=true; hasNative().then(v=>{if(live)setNative(v)});if(!portable)fetch('/api/config',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(v=>{if(live)setCloud(v?.cloud===true)}).catch(()=>{});if(!portable)fetch('/api/billing',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(v=>{if(live)setPaid(v?.loggedIn===true&&['standard','plus'].includes(v.tier))}).catch(()=>{});return()=>{live=false;active.current?.abort();releaseModel()};},[portable]);
  function stop(){active.current?.abort();}
  async function run(prompt:string, options:{history?:Turn[];style?:Style;instructions?:string}={}) {
    if(active.current) throw Error('A reply is already running.');
    setError('');setStatus('');
    const errorOut=(s:string)=>{setError(s);throw Error(s)};
    if(!prompt.trim()||prompt.length>12000)return errorOut('Enter a prompt of 1–12,000 characters.');
    const content=(options.instructions?.trim()?`Context for this request (user-provided): ${options.instructions.trim().slice(0,1500)}\n\n`: '')+prompt.trim();
    const turns:Turn[]=[...(options.history||[]).slice(-10),{role:'user',content}];
    if ((mode==='cloud'||mode==='provider'&&!localProvider(provider))&&turns.some(t=>looksSensitive(t.content))) return errorOut('Remove private keys or credentials before sending to an external service.');
    if(mode==='provider'&&(!providerAllowed(provider,paid,portable)||!providerModel.trim()||requiresProviderKey(provider)&&!key.trim()))return errorOut('Choose an available provider, model and required key.');
    if(mode==='cloud'&&!cloud)return errorOut('Hosted AI is not enabled for this account.');
    if(mode==='native'&&!native)return errorOut('Built-in browser AI is unavailable. Choose a downloaded model.');
    if((mode==='cloud'||mode==='provider')&&!consent)return errorOut('Confirm this request may reach the selected provider and use its quota.');
    let connection:Connection|undefined=mode==='provider'?{index:provider,key:key.trim(),model:providerModel.trim()}:undefined;
    const controller=new AbortController();active.current=controller;setBusy(true);setStatus('Preparing model…');
    if(mode==='provider'||mode==='cloud')setConsent(false);
    try {
      const engine:Engine=mode==='cloud'?'cloud':mode==='native'?'native':'local';
      const reply=await answer(engine,defaults,options.style||'Balanced',turns,controller.signal,(s)=>{if(s)setStatus(s==='uncached'?'Downloading model to this device…':s)},model,connection);
      if(!reply?.trim())throw Error('The model returned no text.');
      setStatus('Reply complete');return reply;
    }catch(e){const message=controller.signal.aborted?'Reply stopped.':e instanceof Error?e.message:'The selected model could not respond.';setError(message);throw Error(message)}finally{if(active.current===controller){active.current=null;setBusy(false)}}
  }
  const controls=<div className="studio-suite-engine">
    <div className="studio-suite-engine-head"><strong>AI connection</strong><small>{mode==='local'||mode==='native'?'On-device · no API charge':mode==='cloud'?'Existing account quota':'Bring your own connection'}</small></div>
    <div className="studio-suite-grid studio-suite-engine-grid"><label>Run with<select disabled={busy} value={mode} onChange={e=>{setMode(e.target.value as typeof mode);setConsent(false);setKey('')}}><option value="local">Free on-device model</option>{native&&<option value="native">Browser's built-in AI</option>}<option value="provider">My provider / local server</option>{cloud&&<option value="cloud">Veyra Cloud (account quota)</option>}</select></label>
    {mode==='local'&&<label>Model<select disabled={busy} value={model} onChange={e=>setModel(e.target.value)}>{collection.map(m=><option key={m.id} value={m.id}>{m.name} · {m.size}</option>)}</select></label>}
    {mode==='provider'&&<><label>Provider<select disabled={busy} value={provider} onChange={e=>{setProvider(Number(e.target.value));setKey('');setProviderModel('');setConsent(false)}}>{providers.map((p,i)=>providerAllowed(i,paid,portable)?<option key={i} value={i}>{p.name}</option>:null)}</select></label><label>Model ID<input value={providerModel} disabled={busy} onChange={e=>{setProviderModel(e.target.value);setConsent(false)}} maxLength={300} autoComplete="off" placeholder="Exact model name"/></label>{requiresProviderKey(provider)&&<label>Session API key<input disabled={busy} type="password" value={key} onChange={e=>{setKey(e.target.value);setConsent(false)}} maxLength={4096} autoComplete="off" placeholder="Your own provider key"/></label>}</>}
    </div>
    {mode==='local'&&<small>First use downloads the selected public model (150–620 MB). Replies are generated on this device; performance depends on hardware.</small>}
    {mode==='provider'&&<><small>Your prompt is sent directly to the selected service. Keys stay in page memory; provider pricing, data and model-access rules apply.</small><div className="studio-key-actions"><a href={providers[provider].keys} target="_blank" rel="noopener noreferrer">{requiresProviderKey(provider)?'Get an API key from this provider':'Local server setup guide'} ↗</a>{requiresProviderKey(provider)&&<button type="button" className="studio-suite-button secondary" disabled={busy||!key} onClick={()=>{setKey('');setConsent(false);}}>Clear session key</button>}</div></>}
    {(mode==='provider'||mode==='cloud')&&<label className="studio-suite-check"><input disabled={busy} type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> I approve requests to this selected connection; they may use quota or incur provider charges.</label>}
    {error&&<div className="studio-suite-error" role="alert">{error}</div>}{busy&&<div className="studio-suite-runstatus" role="status">{status||'Working…'} <button type="button" onClick={stop}>Stop</button></div>}
  </div>;
  const connectionLabel=mode==='local'?(collection.find(m=>m.id===model)?.name||'On device')+' · On device':mode==='native'?'Browser AI · On device':mode==='provider'?(providers[provider]?.name||'Provider')+' · Own connection':'Veyra Cloud · Account quota';
  const guidedControls=<StudioConnectionGuide mode={mode} native={native} cloud={cloud} paid={paid} portable={portable} busy={busy}
    model={model} provider={provider} providerModel={providerModel} apiKey={key} consent={consent}
    onMode={value=>{setMode(value);setConsent(false);setKey('')}}
    onModel={setModel} onProvider={value=>{setProvider(value);setKey('');setProviderModel('');setConsent(false)}}
    onProviderModel={value=>{setProviderModel(value);setConsent(false)}}
    onKey={value=>{setKey(value);setConsent(false)}} onConsent={setConsent}/>;
  function pickOpenRouterModel(id:string){
    if(busy||!providerAllowed(0,paid,portable)||!id.trim()||id.length>300)return;
    if(mode!=='provider'||provider!==0){setKey('');setProvider(0);setMode('provider');}
    setProviderModel(id);setConsent(false);
  }
  return {controls,guidedControls,pickOpenRouterModel,run,stop,busy,error,status,connectionLabel};
}
