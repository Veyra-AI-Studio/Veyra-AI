import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type SetStateAction, type Dispatch } from 'react';
import { loadLocalProfile, sealLocalValue, openLocalValue, type LocalProfile } from './local-profile-crypto';

type SavedContext = {
  profile:LocalProfile|null;
  scope:string;
  read:<T>(name:string,fallback:T)=>T;
  write:(name:string,value:unknown)=>void;
  error:string;
  pending:boolean;
};
const fallback:SavedContext={profile:null,scope:'session',read:(_,value)=>value,write:()=>{},error:'',pending:false};
const Saved=createContext<SavedContext>(fallback);
const prefix='veyra-studio-v1-';
const maxRecord=2_000_000;
export function useStudioStorage(){return useContext(Saved)}
export function StudioStorageProvider({portable=false,children}:{portable?:boolean;children:ReactNode}){
 const [ready,setReady]=useState(false),[profile,setProfile]=useState<LocalProfile|null>(null),[scope,setScope]=useState('session'),[error,setError]=useState(''),[pending,setPending]=useState(false);
 const records=useRef(new Map<string,unknown>()),blocked=useRef(new Set<string>()),queue=useRef(Promise.resolve()),waiting=useRef(0),canSave=useRef(true);
 const storagePrefix=useRef('');
 useEffect(()=>{if(!pending)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[pending]);
 useEffect(()=>{
  let live=true;
  async function init(){
   let current:LocalProfile|null=null,namespace='guest';
   try{
    if(portable){current=await loadLocalProfile();namespace=current?'device-'+current.id:'device-guest'}
    else {
      // Browser-local records remain scoped to the same authenticated principal.
      const response=await fetch('/api/config',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(5000)});
      if(!response.ok)throw Error('Could not verify account scope');
      const config=await response.json();if(typeof config.scope!=='string'||!/^[\w.-]{1,160}$/.test(config.scope))throw Error('Unknown account scope');
      namespace='cloud-'+config.scope;
    }
    const base=prefix+namespace+':';storagePrefix.current=base;
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i);if(!key||!key.startsWith(base))continue;
      const name=key.slice(base.length);if(!/^[\w.-]{1,100}$/.test(name))continue;
      const raw=localStorage.getItem(key);if(!raw)continue;
      try{if(raw.length>maxRecord*2)throw Error('Record too large');records.current.set(name,current?await openLocalValue(current,name,raw):JSON.parse(raw))}
      catch{blocked.current.add(name);if(live)setError('A saved item could not be opened. Existing data has not been overwritten.')}
    }
   }catch{
    canSave.current=false;
    if(live)setError('Saved workspace unavailable. This session will not overwrite existing data.');
   }
   if(live){setProfile(current);setScope(namespace);setReady(true)}
  }
  void init();return()=>{live=false};
 },[portable]);
 function read<T>(name:string,initial:T):T{
  return records.current.has(name)?records.current.get(name) as T:initial;
 }
 function write(name:string,value:unknown){
  if(!canSave.current||blocked.current.has(name)||!/^[\w.-]{1,100}$/.test(name)){setError('This item could not be saved. Export your work before leaving.');return}
  let text:string;
  try{text=JSON.stringify(value);if(text===undefined||text.length>maxRecord)throw Error('Record too large')}
  catch{setError('The saved item is too large. Export it before continuing.');return;}
  records.current.set(name,value);
  if(!profile){
   try{localStorage.setItem(storagePrefix.current+name,text)}catch{setError('Browser storage is full or unavailable. Export your work before leaving.')}
   return;
  }
  // Queue encrypted writes so older edits cannot overwrite newer edits.
  waiting.current++;setPending(true);
  queue.current=queue.current.catch(()=>{}).then(async()=>{
   try{
    const encrypted=await sealLocalValue(profile,name,JSON.parse(text));
    localStorage.setItem(storagePrefix.current+name,encrypted);
   }catch{setError('Could not securely save this item. Export your work before leaving.')}
   finally{waiting.current--;if(waiting.current===0)setPending(false)}
  });
 }
 if(!ready)return <div role="status" style={{padding:'2rem',color:'var(--ink)'}}>Opening your Veyra workspace…</div>;
 return <Saved.Provider value={{profile,scope,read,write,error,pending}}>{children}</Saved.Provider>;
}
// Use only for non-secret, deliberately persisted text/draft/preferences. API keys,
// provider consent, temporary-chat data, files, credentials and auth state stay out.
export function useStudioSavedState<T>(name:string,initial:T|(()=>T)): [T,Dispatch<SetStateAction<T>>] {
 const storage=useStudioStorage();
 const [value,setValue]=useState<T>(()=>{const base=typeof initial==='function'?(initial as ()=>T)():initial;const candidate=storage.read(name,base);if(base!=null&&(Array.isArray(base)?!Array.isArray(candidate):typeof candidate!==typeof base||candidate===null))return base;return candidate;});
 const current=useRef(value);
 function update(next:SetStateAction<T>){
  const resolved=typeof next==='function'?(next as (v:T)=>T)(current.current):next;
  current.current=resolved;setValue(resolved);storage.write(name,resolved);
 }
 return [value,update];
}
