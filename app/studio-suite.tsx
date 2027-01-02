import { useEffect,useRef,useState,type MouseEvent } from 'react';
import { ArrowLeft, ArrowUpRight, Sparkles, MessagesSquare, UsersRound, Feather, Image, Images, GitCompareArrows, ShieldCheck, Download, Trash2, Send, Languages, Mic, Volume2, SlidersHorizontal, ChevronDown, Menu, Code2, Blocks, ChartNoAxesCombined, UserRound, Plus, Palette, KeyRound } from 'lucide-react';
import { StudioRuntimeProvider, useStudioRunner } from './studio-runtime';
import { OpenRouterDirectory } from './openrouter-directory';
import { useStudioSavedState,useStudioStorage } from './studio-storage';
import { useStudioChatHistory } from './studio-chat-history';
import { CreativeStudio } from './creative-studio';
import { CompareStudio } from './compare-studio';
import { MediaStudio } from './media-studio';
import { StudioCode } from './studio-code';
import { type Turn, type Style } from './shared';
const groups=[
 {label:'Chat',items:[{id:'chat',name:'Private chat',Icon:MessagesSquare,desc:'Start a conversation',summary:'Ask questions, get ideas, or work through a problem.'}]},
 {label:'Create',items:[{id:'characters',name:'Characters',Icon:UsersRound,desc:'Chat with fictional personas',summary:'Choose an original character or create your own.'},{id:'writing',name:'Writing desk',Icon:Feather,desc:'Write and revise',summary:'Build an idea into a story, an outline or a polished draft.'}]},
 {label:'Developer',items:[{id:'code',name:'Coding workspace',Icon:Code2,desc:'Code assistance',summary:'Build, debug, explain, refactor and test with your chosen AI.'}]},
 {label:'Visuals',items:[{id:'design',name:'Design canvas',Icon:Palette,desc:'Create posters and graphics',summary:'Create original posters and animated graphics in your browser.'},{id:'photo',name:'Photo editor',Icon:Image,desc:'Edit your own images',summary:'Crop, resize and adjust an image on your device.'},{id:'images',name:'AI images',Icon:Images,desc:'Connect an image model',summary:'Generate images with your own eligible provider connection.'}]},
 {label:'AI connections',items:[{id:'connections',name:'Models, APIs & keys',Icon:KeyRound,desc:'Configure your AI connection',summary:'Choose a model, add your own API key, or connect a local AI server.'}]},
 {label:'Explore',items:[{id:'compare',name:'Compare models',Icon:GitCompareArrows,desc:'Compare two responses',summary:'Ask two models the same question and compare the results.'}]},
] as const;
const modes=groups.flatMap(g=>g.items);
const aliases:Record<string,string>={creative:'characters',media:'design'};
export function studioMode(value:string|null){return modes.find(m=>m.id===(aliases[value||'']||value))||modes[0]}
// Studio is the default entry, but explicit legacy routes keep their existing behavior.
export function isStudioRequest(){
 const query=new URLSearchParams(location.search);
 return query.has('studio')||!['page','workspace','plans'].some(key=>query.has(key));
}
function downloadText(name:string,value:string){const link=document.createElement('a');const url=URL.createObjectURL(new Blob([value],{type:'text/plain;charset=utf-8'}));link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
const promptExamples=['Explain how a web API works using a simple example.','Help me plan a productive week.','Brainstorm three ideas for a community project.','Summarize the pros and cons of working remotely.'];
const langs=['Auto','English','Spanish','French','German','Portuguese','Arabic','Hindi','Japanese','Korean','Chinese','Italian','Dutch','Polish','Russian','Turkish','Ukrainian'];
function EverydayChat({connections,onNavigate}:{connections:boolean;onNavigate:(event:MouseEvent<HTMLAnchorElement>,id:string)=>void}){
 const runner=useStudioRunner('chat');const chat=useStudioChatHistory();const {turns,prompt,setPrompt}=chat;const storage=useStudioStorage();const [lang,setLang]=useStudioSavedState('chat.language','Auto'),[style,setStyle]=useStudioSavedState<Style>('chat.style','Balanced'),[voiceError,setVoiceError]=useState('');const last=chat.completeTurns.at(-1)?.role==='assistant'?chat.completeTurns.at(-1)?.content||'':'';const [settingsOpen,setSettingsOpen]=useState(false);const transcript=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(transcript.current)transcript.current.scrollTop=turns.length?transcript.current.scrollHeight:0},[turns.length,connections]);
 useEffect(()=>{if(runner.error&&/connection|provider|quota|model|key/i.test(runner.error))setSettingsOpen(true)},[runner.error]);
 useEffect(()=>()=>{if(typeof speechSynthesis!=='undefined')speechSynthesis.cancel()},[]);
 async function submit(){if(!prompt.trim()||runner.busy)return;const request=chat.begin();try{const answer=await runner.run(request.text,{history:request.before,style,instructions:lang==='Auto'?'Respond in the language of the request.':`Respond in ${lang}.`});request.finish(answer)}catch{request.finish()}}
 function reset(){if(runner.busy)return;chat.startNew();setVoiceError('');}
 function dictate(){setVoiceError('');const Speech=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition;if(!Speech){setVoiceError('Speech recognition is not available in this browser.');return}if(!confirm('Your browser may send microphone audio to its speech service. Continue?'))return;try{const recognition=new Speech();recognition.lang=({'Spanish':'es','French':'fr','German':'de','Portuguese':'pt','Japanese':'ja','Korean':'ko','Chinese':'zh','Arabic':'ar','Hindi':'hi','Italian':'it','Dutch':'nl','Polish':'pl','Russian':'ru','Turkish':'tr','Ukrainian':'uk'} as Record<string,string>)[lang]||'en';recognition.onresult=(e:any)=>setPrompt(p=>[p,e.results[0][0].transcript].filter(Boolean).join(' '));recognition.onerror=()=>setVoiceError('Microphone recognition failed. You can still type.');recognition.start()}catch{setVoiceError('Microphone is unavailable.')}}
 if(connections)return <div className="studio-connections">
  <div className="studio-suite-panel studio-connection-panel">
   <div className="studio-connection-heading"><div><h2>Private chat connection</h2><p>Choose where your replies are generated. This connection is used by Private chat in this tab.</p><a className="studio-catalog-jump" href="#openrouter-catalog">Browse OpenRouter models ↓</a></div><span className="studio-connection-current"><span className="studio-status-dot"/>{runner.connectionLabel}</span></div>
   {runner.guidedControls}
   {runner.error&&<p className="studio-suite-error" role="alert">{runner.error}</p>}{runner.busy&&<p role="status">{runner.status||'Working…'} <button type="button" className="studio-suite-button secondary" onClick={runner.stop}>Stop</button></p>}
   <div className="studio-connection-actions"><a className="studio-suite-button primary" href="/?studio=chat" onClick={e=>onNavigate(e,'chat')}>Return to chat <ArrowUpRight size={16}/></a></div>
  </div>
  <div className="studio-connection-info">
   <section className="studio-suite-panel"><KeyRound size={22}/><h3>API keys & privacy</h3><p>Keys entered here stay in this page's memory. They are not saved to your account or sent to Veyra's servers. Reload or leave Studio to clear them. Each chat request to an API requires your consent.</p></section>
   <section className="studio-suite-panel"><SlidersHorizontal size={22}/><h3>Other models & tools</h3><p>Characters, Writing, Compare and AI images retain their own model settings. Use the classic catalog for advanced configuration.</p><a href="/?workspace=providers" className="studio-suite-button secondary">Open classic provider catalog <ArrowUpRight size={16}/></a></section>
   <OpenRouterDirectory disabled={runner.busy} onPick={id=>{runner.pickOpenRouterModel(id);requestAnimationFrame(()=>document.querySelector('.studio-guide-fields')?.scrollIntoView({block:'center'}));}}/>
  </div>
 </div>;
 return <div className="studio-chat-workspace">
  <div className="studio-chat-toolbar">
    <div className="studio-chat-model"><span className="studio-status-dot"/><span>{runner.connectionLabel}</span></div>
    <div className="studio-chat-toolbar-actions"><button type="button" className="studio-suite-button secondary" aria-expanded={settingsOpen} aria-controls="studio-chat-settings" onClick={()=>setSettingsOpen(v=>!v)}><SlidersHorizontal size={16}/> Settings <ChevronDown size={14}/></button><button type="button" className="studio-suite-button secondary" disabled={runner.busy} onClick={reset}><Plus size={17}/> New chat</button><button type="button" className="studio-suite-button secondary" aria-expanded={chat.historyOpen} disabled={runner.busy||chat.temporary} onClick={()=>chat.setHistoryOpen(v=>!v)}>History <ChevronDown size={14}/></button><button type="button" className="studio-suite-button secondary" aria-pressed={chat.temporary} title="Temporary chat" aria-label="Temporary chat" disabled={runner.busy} onClick={chat.toggleTemporary}><ShieldCheck size={16}/>{chat.temporary?'Temporary on':null}</button></div>
  </div>
  {chat.historyOpen&&!chat.temporary&&<section className="studio-chat-history" aria-label="Saved chats"><h3>Recent conversations</h3>{chat.conversations.length===0?<p>No saved chats yet.</p>:chat.conversations.map(c=><div className={'studio-history-row '+(c.id===chat.activeId?'active':'')} key={c.id}><button type="button" onClick={()=>chat.selectChat(c.id)}><strong>{c.title}</strong><small>{new Date(c.updated).toLocaleString()}{c.draft?' · Draft':''}</small></button><button className="studio-suite-button icon-only" type="button" aria-label={'Delete '+c.title} onClick={()=>chat.deleteChat(c.id)}><Trash2 size={15}/></button></div>)}</section>}
  <div className="studio-chat-settings" id="studio-chat-settings" hidden={!settingsOpen}>
    <div className="studio-settings-grid"><label>Reply language<select value={lang} onChange={e=>setLang(e.target.value)} disabled={runner.busy}>{langs.map(x=><option key={x}>{x}</option>)}</select></label><label>Response style<select value={style} onChange={e=>setStyle(e.target.value as Style)} disabled={runner.busy}>{['Balanced','Concise','Detailed','Creative'].map(x=><option key={x}>{x}</option>)}</select></label></div>{runner.controls}
  </div>
  <div className={'studio-suite-transcript'+(!turns.length?' is-empty':'')} ref={transcript} aria-live="polite">
    {turns.length?turns.map((m,i)=><article key={i} className={'studio-suite-message '+m.role}><span>{m.role==='user'?'You':'Veyra'}</span><div>{m.content}</div></article>):<div className="studio-suite-empty"><div className="studio-suite-orb"><Sparkles size={28}/></div><h2>What can I help you with?</h2><p>Type a message below, or start with an idea.</p><details className="studio-starter-disclosure"><summary>Prompt ideas <ChevronDown size={14}/></summary><div className="studio-suggestions">{promptExamples.map(t=><button key={t} type="button" className="studio-suite-example" onClick={()=>setPrompt(t)}>{t}<ArrowUpRight size={14}/></button>)}</div></details></div>}
  </div>
  <form className="studio-chat-composer" onSubmit={e=>{e.preventDefault();void submit()}}>
    <label htmlFor="studio-prompt" className="studio-visually-hidden">Your message</label><textarea id="studio-prompt" enterKeyHint="send" value={prompt} onChange={e=>setPrompt(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();if(!e.repeat&&!runner.busy)void submit();}}} maxLength={12000} disabled={runner.busy} rows={3} placeholder="Ask Veyra anything…"/>
    {runner.error&&<p role="alert" className="studio-suite-error">{runner.error}</p>}{voiceError&&<p role="alert" className="studio-suite-error">{voiceError}</p>}{runner.busy&&<p className="studio-chat-working" role="status">{runner.status||'Preparing response…'}</p>}
    <div className="studio-composer-actions"><div><button className="studio-suite-button icon-only" type="button" aria-label="Dictate message" title="Dictate message" disabled={runner.busy} onClick={dictate}><Mic size={19}/></button>{turns.length>0&&<button type="button" className="studio-suite-button icon-only" aria-label="Export conversation" title="Export conversation" onClick={()=>downloadText('veyra-chat.txt',turns.map(t=>`${t.role.toUpperCase()}:\n${t.content}`).join('\n\n'))}><Download size={19}/></button>}{last&&typeof speechSynthesis!=='undefined'&&<button type="button" className="studio-suite-button icon-only" aria-label="Read reply aloud" title="Read reply aloud" onClick={()=>{if(!confirm('Your browser voice may use a speech service. Read this reply aloud?'))return;speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance(last.slice(0,5000)))}}><Volume2 size={19}/></button>}</div>{runner.busy?<button className="studio-suite-button secondary" type="button" onClick={runner.stop}>Stop</button>:<button className="studio-suite-button primary" disabled={!prompt.trim()} type="submit">Send <Send size={17}/></button>}</div>
  </form>{storage.error&&<p role="alert" className="studio-suite-error">{storage.error}</p>}<p className="studio-chat-disclaimer"><ShieldCheck size={14}/> {chat.temporary?"Temporary chat · not saved.":storage.pending?"Saving to this browser…":"Saved in this browser · not cloud-synced."} Enter to send · Shift+Enter for a new line.</p>
 </div>
}
function StudioNavigation({active,portable,onNavigate}:{active:string;portable:boolean;onNavigate:(event:MouseEvent<HTMLAnchorElement>,id:string)=>void}){return <>
  {groups.map(group=>{
    const links=group.items.map(({id,name,Icon,desc})=><a key={id} className={active===id?'selected':''} aria-current={active===id?'page':undefined} title={desc} href={'/?studio='+id} onClick={e=>onNavigate(e,id)}><Icon size={19}/><span>{name}</span></a>);
    return group.items.length>1?<details className="studio-nav-group studio-nav-disclosure" key={group.label} open={group.items.some(item=>item.id===active)||undefined}><summary><span>{group.label}</span><ChevronDown size={15}/></summary>{links}</details>:<div className="studio-nav-group studio-single-nav" key={group.label}>{links}</div>;
  })}
  <details className="studio-more"><summary>More Veyra tools <ChevronDown size={15}/></summary><a href="/?page=status">Service status</a>{portable&&<a href="/?page=local-account"><UserRound size={18}/> Local profile</a>}<a href="/?workspace=code"><Code2 size={18}/> Classic Veyra Code</a><a href="/?workspace=providers"><SlidersHorizontal size={18}/> Models & providers</a>{!portable&&<><a href="/plugins"><Blocks size={18}/> Plugins</a><a href="/trading"><ChartNoAxesCombined size={18}/> Trading</a><a href="/account"><UserRound size={18}/> Account</a><a href="/?page=home"><ArrowUpRight size={18}/> Home &amp; sign-in</a></>}</details>
 </>}
export function StudioSuite({portable=false}:{portable?:boolean}){
 const storage=useStudioStorage();
 const [mode,setMode]=useState(()=>studioMode(new URLSearchParams(location.search).get('studio')));
 useEffect(()=>{const sync=()=>setMode(studioMode(new URLSearchParams(location.search).get('studio')));window.addEventListener('popstate',sync);return()=>window.removeEventListener('popstate',sync)},[]);
 function navigate(e:MouseEvent<HTMLAnchorElement>,id:string){
  // Keep the same chat component alive while configuring its session connection.
  if(e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  if(mode.id!==id){history.pushState(null,'','/?studio='+id);setMode(studioMode(id));}
  const menu=e.currentTarget.closest('.studio-mobile-nav');if(menu instanceof HTMLDetailsElement)menu.open=false;
 }
 return <StudioRuntimeProvider portable={portable}><div className="studio-suite"><aside className="studio-suite-rail" aria-label="Workspace navigation"><a className="studio-suite-wordmark" href={portable?'/':'/?page=home'}><img alt="" src="/veyra-ai.png"/><span>Veyra<span>Studio</span></span></a><nav className="studio-suite-nav" aria-label="Studio tools"><StudioNavigation active={mode.id} portable={portable} onNavigate={navigate}/></nav><div className="studio-nav-footer"><ShieldCheck size={18}/><span><strong>Private by default</strong><small>Text work stays in this browser.</small></span></div></aside>
 <div className="studio-suite-body"><header className="studio-suite-header"><div className="studio-header-left"><details className="studio-mobile-nav"><summary aria-label="Open tool menu"><Menu size={22}/> Veyra tools <ChevronDown size={14}/></summary><nav aria-label="Mobile Studio tools" className="studio-suite-nav"><StudioNavigation active={mode.id} portable={portable} onNavigate={navigate}/></nav></details><span className="studio-breadcrumb">Workspace <span>/</span> {mode.name}</span></div><div className="studio-suite-header-right"><span className="studio-suite-badge"><ShieldCheck size={15}/> {storage.error?'Storage warning':storage.pending?'Saving…':storage.profile?'Encrypted local saves':'Saved in browser'}</span>{portable&&<a href="/?page=local-account" onClick={e=>{if(storage.pending){e.preventDefault();}}} aria-label={storage.profile?'Local profile: '+storage.profile.name:'Sign in to Local'}><UserRound size={16}/> <span>{storage.profile?.name||'Sign in'}</span></a>}<a href="/?workspace=chat" aria-label="Open classic chat"><ArrowLeft size={15}/> <span>Classic chat</span></a></div></header>
 <main className={'studio-suite-main '+(mode.id==='chat'?'studio-chat-page':'')}><div className="studio-page-heading"><div><h1>{mode.name}</h1>{mode.id!=='chat'&&<p>{mode.summary}</p>}</div></div><div className="studio-tool-content" aria-label={mode.name}>{mode.id==='characters'?<CreativeStudio key="characters" initialMode="characters" singleMode/>:mode.id==='writing'?<CreativeStudio key="writing" initialMode="writing" singleMode/>:mode.id==='code'?<StudioCode/>:mode.id==='compare'?<CompareStudio portable={portable} compact/>:mode.id==='design'?<MediaStudio key="design" initialTab="design" singleMode/>:mode.id==='photo'?<MediaStudio key="photo" initialTab="photo" singleMode/>:mode.id==='images'?<MediaStudio key="images" initialTab="ai" singleMode/>:<EverydayChat connections={mode.id==='connections'} onNavigate={navigate}/>}</div><footer><span>Veyra Studio · Your workspace, your choice</span><span>{!portable&&<a href="/?page=privacy">Privacy</a>}<span> · </span>Local model performance varies</span></footer></main></div></div></StudioRuntimeProvider>
}
