import { useState, useRef, useEffect } from 'react';
import type { Turn } from './shared';
import { useStudioSavedState } from './studio-storage';

type Conversation={id:string;title:string;turns:Turn[];draft:string;updated:number};
type Desk={active:string|null;newDraft:string;conversations:Conversation[]};
const initial:Desk={active:null,newDraft:'',conversations:[]};
const titleOf=(text:string)=>text.trim().replace(/\s+/g,' ').slice(0,72)||'Untitled chat';
const updateRecord=(s:Desk,id:string,change:(record:Conversation)=>Conversation):Desk=>({
 ...s,conversations:s.conversations.map(c=>c.id===id?change(c):c)
});
export function useStudioChatHistory(){
 const [saved,setSaved]=useStudioSavedState<Desk>('chat.history',initial);
 const [temporary,setTemporary]=useState(false),[tempDraft,setTempDraft]=useState(''),[tempTurns,setTempTurns]=useState<Turn[]>([]);
 const [pending,setPending]=useState(''),[historyOpen,setHistoryOpen]=useState(false);
 const active=saved.conversations.find(c=>c.id===saved.active);
 const prompt=temporary?tempDraft:active?.draft??saved.newDraft;
 const completeTurns=temporary?tempTurns:active?.turns??[];
 const turns:Turn[]=pending?[...completeTurns,{role:'user',content:pending}]:completeTurns;
 const live=useRef(true),generation=useRef(0);
 useEffect(()=>{live.current=true;return()=>{live.current=false;generation.current++}},[]);
 function setPrompt(value:string|((p:string)=>string)){
  const apply=(p:string)=>typeof value==='function'?value(p):value;
  if(temporary){setTempDraft(apply);return}
  setSaved(s=>s.active?updateRecord(s,s.active,c=>({...c,draft:apply(c.draft),updated:Date.now()})):{...s,newDraft:apply(s.newDraft)});
 }
 function startNew(){
  setPending('');setHistoryOpen(false);
  if(temporary){if((tempDraft||tempTurns.length)&&!confirm('Discard this temporary chat?'))return;setTempDraft('');setTempTurns([]);return}
  setSaved(s=>{
   const list=s.conversations;
   const draft=!s.active&&s.newDraft.trim()?{id:crypto.randomUUID(),title:titleOf(s.newDraft),turns:[],draft:s.newDraft,updated:Date.now()}:null;
   return {active:null,newDraft:'',conversations:draft?[draft,...list]:list};
  });
 }
 function toggleTemporary(){
  if(temporary&&(tempDraft||tempTurns.length)&&!confirm('Discard this temporary chat and return to saved chats?'))return;
  setTemporary(v=>!v);setTempDraft('');setTempTurns([]);setPending('');setHistoryOpen(false);
 }
 function selectChat(id:string){
  if(temporary)return;
  setSaved(s=>{
   const draft=!s.active&&s.newDraft.trim()?{id:crypto.randomUUID(),title:titleOf(s.newDraft),turns:[],draft:s.newDraft,updated:Date.now()}:null;
   return {...s,active:id,newDraft:'',conversations:draft?[draft,...s.conversations]:s.conversations};
  });
  setHistoryOpen(false);
 }
 function deleteChat(id:string){
  if(!confirm('Delete this saved conversation from this browser?'))return;
  setSaved(s=>({...s,active:s.active===id?null:s.active,conversations:s.conversations.filter(c=>c.id!==id)}));
 }
 function begin(){
  const text=prompt.trim(),before=completeTurns,token=++generation.current;
  const localTemp=temporary;
  let id=active?.id;
  if(!localTemp&&!id){
   id=crypto.randomUUID();
   const record:Conversation={id,title:titleOf(text),turns:before,draft:prompt,updated:Date.now()};
   setSaved(s=>({active:record.id,newDraft:'',conversations:[record,...s.conversations]}));
  }
  setPending(text);
  return {text,before,finish:(reply?:string)=>{
    if(!live.current||token!==generation.current)return;
    setPending('');
    if(!reply)return; // retain the draft on failure, cancellation or navigation
    const next:Turn[]=[...before,{role:'user',content:text},{role:'assistant',content:reply}];
    if(localTemp){setTempTurns(next);setTempDraft('');}
    else if(id)setSaved(s=>updateRecord(s,id!,c=>({...c,turns:next,draft:'',updated:Date.now()})));
  }};
 }
 return {prompt,setPrompt,turns,completeTurns,temporary,toggleTemporary,startNew,begin,historyOpen,setHistoryOpen,selectChat,deleteChat,activeId:saved.active,conversations:[...saved.conversations].sort((a,b)=>b.updated-a.updated)};
}
