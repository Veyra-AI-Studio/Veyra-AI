import {useEffect, useRef, useState} from 'react';
import type {Turn} from './shared';
import {characters, writingModes, characterPrompt, characterHistory, writingPrompt} from './creative-prompts.mjs';
import {useStudioRunner} from './studio-runtime';
import {useStudioSavedState} from './studio-storage';

type Persona = {id:string; name:string; role:string; tone:string; description:string; mark:string; color:string; starter:string};
type StudioMode = 'characters'|'writing';
const presets = characters as Persona[];
const customDefault:Persona = {id:'custom', name:'', role:'Your original character', tone:'Custom', description:'', mark:'+', color:'#b6a2ff', starter:''};
const formats = ['Short story','Novel scene','Screenplay','Dialogue','Worldbuilding','Poem','Article'];
const tones = ['Atmospheric','Warm','Witty','Suspenseful','Lyrical','Cinematic','Direct'];
const lengths = ['Short (150–250 words)','Medium (350–500 words)','Long (600–800 words)'];
function saveText(name:string, text:string) {
  const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');
  a.download=name;
  a.href=url;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function CreativeStudio({initialMode='characters',singleMode=false}:{initialMode?:StudioMode;singleMode?:boolean}={}) {
  const runner=useStudioRunner(initialMode);
  const [tab,setTab]=useState<StudioMode>(initialMode);
  const [selected,setSelected]=useStudioSavedState('characters.selected','nova');
  const [custom,setCustom]=useStudioSavedState('characters.custom',customDefault);
  const [customName,setCustomName]=useStudioSavedState('characters.customName','');
  const [customDescription,setCustomDescription]=useStudioSavedState('characters.customDescription','');
  const [showCustom,setShowCustom]=useState(false);
  const [transcripts,setTranscripts]=useStudioSavedState<Record<string,Turn[]>>('characters.transcripts',{});
  const [message,setMessage]=useStudioSavedState('characters.message','');
  const [characterError,setCharacterError]=useState('');
  const [mode,setMode]=useStudioSavedState('writing.mode','brainstorm');
  const [brief,setBrief]=useStudioSavedState('writing.brief','');
  const [draft,setDraft]=useStudioSavedState('writing.draft','');
  const [result,setResult]=useStudioSavedState('writing.result','');
  const [format,setFormat]=useStudioSavedState('writing.format',formats[0]);
  const [tone,setTone]=useStudioSavedState('writing.tone',tones[0]);
  const [length,setLength]=useStudioSavedState('writing.length',lengths[0]);
  const [writingError,setWritingError]=useState('');
  const [speechState,setSpeechState]=useState('');
  const [speaking,setSpeaking]=useState(false);
  const active=useRef(false);
  const live=useRef(true);
  const transcript=useRef<HTMLDivElement>(null);
  const utteranceRef=useRef<SpeechSynthesisUtterance|null>(null);
  const persona=selected==='custom'?custom:presets.find(p=>p.id===selected)||presets[0];
  const turns=transcripts[persona.id]||[];
  const busy=runner.busy||active.current;
  const latestReply=turns.at(-1)?.role==='assistant'?turns.at(-1)?.content||'':'';

  useEffect(()=>{
    live.current=true;
    return ()=>{
      live.current=false;
      if (utteranceRef.current && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  },[]);
  useEffect(()=>{if(turns.length&&transcript.current)transcript.current.scrollTop=transcript.current.scrollHeight;},[selected,turns.length]);

  function stopVoice() {
    if(utteranceRef.current && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    utteranceRef.current=null;setSpeaking(false);setSpeechState('');
  }
  function pick(id:string) {
    setSelected(id);setCharacterError('');stopVoice();
  }
  function addCustom() {
    try {
      characterPrompt({name:customName,description:customDescription},'Hello');
      setCustom({...customDefault,name:customName.trim(),description:customDescription.trim()});
      setTranscripts(prev=>({...prev,custom:[]}));
      pick('custom');
      setShowCustom(false);
    } catch(e) { setCharacterError(e instanceof Error?e.message:'Enter a valid character.'); }
  }
  async function sendCharacter() {
    if(active.current||runner.busy) return;
    setCharacterError('');
    let prompt:string;
    try {prompt=characterPrompt(persona,message);}
    catch(e){setCharacterError(e instanceof Error?e.message:'Check your character and message.');return;}
    const input=message.trim();
    const history=characterHistory(turns) as Turn[];
    active.current=true;
    try{
      const reply=await runner.run(prompt,{history,style:'Creative'});
      if(!live.current||!reply?.trim()) return;
      const newTurns:Turn[]=[...turns,{role:'user',content:input},{role:'assistant',content:reply}].slice(-40) as Turn[];
      setTranscripts(prev=>({...prev,[persona.id]:newTurns}));
      setMessage('');
    }catch(e){
      if(live.current)setCharacterError(e instanceof Error?e.message:'The model could not answer. Try again.');
    }finally{active.current=false;}
  }
  async function write() {
    if(active.current||runner.busy) return;
    setWritingError('');
    let prompt:string;
    try {prompt=writingPrompt({mode,brief,draft,format,tone,length});}
    catch(e){setWritingError(e instanceof Error?e.message:'Check your writing brief.');return;}
    active.current=true;
    try{
      const text=await runner.run(prompt,{style:'Creative'});
      if(live.current&&text?.trim())setResult(text);
    }catch(e){
      if(live.current)setWritingError(e instanceof Error?e.message:'The model could not generate a draft.');
    }finally{active.current=false;}
  }
  function readLatest() {
    setSpeechState('');
    if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window)) {
      setSpeechState('Speech is not available in this browser.');return;
    }
    if(speaking){stopVoice();return;}
    const voice=window.speechSynthesis.getVoices().find(v=>v.localService&&v.lang.startsWith('en'))||
      window.speechSynthesis.getVoices().find(v=>v.localService);
    if(!voice){setSpeechState('No on-device voice is available. Enable a system voice to read locally.');return;}
    const utterance=new SpeechSynthesisUtterance(latestReply);
    utterance.voice=voice;
    utterance.lang=voice.lang;
    utterance.onend=()=>{if(live.current){setSpeaking(false);utteranceRef.current=null;}};
    utterance.onerror=()=>{if(live.current){setSpeaking(false);utteranceRef.current=null;}};
    utteranceRef.current=utterance;
    setSpeaking(true);window.speechSynthesis.speak(utterance);
  }

  return <div className="creative-studio">
    <style>{`
      .creative-studio{width:100%;min-width:0;color:var(--ink);display:grid;gap:18px}
      .creative-studio .cs-kicker{font-size:.72rem;letter-spacing:.14em;font-weight:700;text-transform:uppercase;color:var(--accent)}
      .creative-studio .cs-head{display:flex;align-items:end;justify-content:space-between;gap:16px;flex-wrap:wrap}
      .creative-studio .cs-head h2{font:700 clamp(1.55rem,3vw,2.35rem)/1.2 Manrope,Inter,sans-serif;letter-spacing:-.04em;margin:6px 0}
      .creative-studio .cs-sub,.creative-studio .cs-note{color:var(--muted);font-size:.86rem;line-height:1.65}
      .creative-studio .cs-tabs,.creative-studio .cs-actions,.creative-studio .cs-fields{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
      .creative-studio .cs-tabs{padding:5px;border:1px solid var(--line);border-radius:12px;background:#11121c}
      .creative-studio .cs-tab,.creative-studio .cs-button{padding:10px 14px;border:1px solid transparent;border-radius:9px;color:var(--sub);font-size:.85rem;font-weight:600;background:#ffffff08}
      .creative-studio .cs-tab[aria-pressed=true],.creative-studio .cs-primary{background:var(--accent);color:#211a37!important}
      .creative-studio .cs-button:hover:not(:disabled){border-color:var(--accent)}
      .creative-studio .cs-grid{display:grid;grid-template-columns:minmax(245px,1fr) minmax(0,1.75fr);gap:14px}
      .creative-studio .cs-panel{background:#151522;border:1px solid var(--line);border-radius:18px;padding:18px;min-width:0}
      .creative-studio .cs-panel-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;flex-wrap:wrap}
      .creative-studio h3{font:650 1.03rem Manrope,Inter,sans-serif;letter-spacing:-.015em}
      .creative-studio .cs-card-list{display:grid;gap:8px}
      .creative-studio .cs-card{padding:10px;display:flex;align-items:center;justify-content:flex-start;width:100%;gap:12px;text-align:left;border-radius:12px;border:1px solid var(--line);background:#ffffff03;min-width:0}
      .creative-studio .cs-card[aria-pressed=true]{border-color:var(--accent);background:#b6a2ff10}
      .creative-studio .cs-mark{width:40px;height:40px;flex:none;display:grid;place-items:center;border-radius:12px;background:color-mix(in srgb,var(--tone,#b6a2ff),#171726 82%);color:var(--tone,#b6a2ff);font-size:1.5rem}
      .creative-studio .cs-card-title{font-weight:650;display:block;font-size:.9rem;line-height:1.3;overflow-wrap:anywhere}
      .creative-studio .cs-card-sub{font-size:.76rem;display:block;color:var(--muted);line-height:1.4;margin-top:2px}
      .creative-studio .cs-profile{display:flex;gap:13px;align-items:center;margin-bottom:15px;min-width:0}
      .creative-studio .cs-profile .cs-mark{width:53px;height:53px;font-size:1.85rem}
      .creative-studio .cs-chat{min-height:220px;max-height:420px;overflow:auto;padding:8px 3px 12px;display:flex;flex-direction:column;gap:12px;scrollbar-width:thin}
      .creative-studio .cs-empty{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:12px;min-height:220px;background:#ffffff04;border:1px dashed var(--line);border-radius:12px;padding:18px}
      .creative-studio .cs-turn{display:grid;gap:5px;padding:13px;border-radius:12px;background:#212136;border:1px solid var(--line);max-width:92%;white-space:pre-wrap;overflow-wrap:anywhere;font-size:.91rem;line-height:1.58}
      .creative-studio .cs-turn.user{align-self:flex-end;background:#30274c}
      .creative-studio .cs-turn.assistant{align-self:flex-start}
      .creative-studio .cs-turn strong{font-size:.74rem;color:var(--accent);font-weight:650}
      .creative-studio .cs-field{display:grid;gap:7px;min-width:0}
      .creative-studio .cs-field label,.creative-studio .cs-label{font-weight:600;color:var(--sub);font-size:.81rem}
      .creative-studio .cs-input,.creative-studio .cs-field textarea,.creative-studio .cs-field select{border:1px solid var(--line);border-radius:9px;color:var(--ink);background:#0f101a;font:inherit;font-size:.9rem;line-height:1.5;padding:10px;width:100%;min-width:0}
      .creative-studio .cs-field textarea{resize:vertical;min-height:94px}
      .creative-studio .cs-input:focus,.creative-studio textarea:focus,.creative-studio select:focus{outline:2px solid var(--accent);outline-offset:1px}
      .creative-studio .cs-error{padding:9px 11px;border:1px solid #ff97a94a;background:#ff97a90d;color:#ffb8c4;border-radius:9px;font-size:.84rem;overflow-wrap:anywhere}
      .creative-studio .cs-flow{display:flex;gap:7px;flex-wrap:wrap}
      .creative-studio .cs-stage{display:flex;flex:1;min-width:92px;flex-direction:column;align-items:flex-start;gap:1px;padding:9px 10px;border-radius:10px;border:1px solid var(--line);background:#ffffff05;font-size:.84rem;text-align:left}
      .creative-studio .cs-stage[aria-pressed=true]{border-color:var(--accent);background:#b6a2ff14;color:var(--accent)}
      .creative-studio .cs-stage small{font-size:.67rem;color:var(--muted);font-weight:400}
      .creative-studio .cs-stack{display:grid;gap:13px}
      .creative-studio .cs-settings{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
      .creative-studio .cs-result{min-height:215px;padding:11px;border-radius:12px;background:#10111b;white-space:pre-wrap;overflow-wrap:anywhere;font-size:.9rem;line-height:1.7}
      .creative-studio .cs-confirm-note{font-size:.73rem;color:var(--muted)}
      @media(max-width:820px){.creative-studio .cs-grid{grid-template-columns:1fr}.creative-studio .cs-card-list{grid-template-columns:repeat(2,minmax(0,1fr))}}
      @media(max-width:440px){.creative-studio .cs-card-list,.creative-studio .cs-settings{grid-template-columns:1fr}.creative-studio .cs-panel{padding:13px}.creative-studio .cs-tab,.creative-studio .cs-button{padding:9px 11px}}
    `}</style>
    {!singleMode&&<div className="cs-head">
      <div><div className="cs-kicker">Creative studio · Session workspace</div><h2>Make a world of your own.</h2><p className="cs-sub">Start a character conversation or develop an idea into an original draft.</p></div>
      <div className="cs-tabs" aria-label="Creative workspace">
        <button type="button" className="cs-tab" aria-pressed={tab==='characters'} disabled={busy} onClick={()=>setTab('characters')}>◈ Characters</button>
        <button type="button" className="cs-tab" aria-pressed={tab==='writing'} disabled={busy} onClick={()=>{stopVoice();setTab('writing');}}>✎ Writing desk</button>
      </div>
    </div>}
    <details className="studio-model-disclosure"><summary><span><strong>Model settings</strong><small>{runner.connectionLabel}</small></span><span>Change model</span></summary>{runner.controls}<p className="cs-note">Character chats and writing drafts save in this browser. Export a copy for backup. Remote models follow the selected provider’s data policy.</p></details>
    {tab==='characters'?<div className="cs-grid">
      <div className="cs-panel cs-stack">
        <div className="cs-panel-head"><h3>Character gallery</h3><span className="cs-kicker">Original fiction</span></div>
        <div className="cs-card-list">
          {[...presets,...(custom.name?[custom]:[])].map(p=><button key={p.id} type="button" className="cs-card" aria-pressed={selected===p.id} disabled={busy} onClick={()=>pick(p.id)}>
            <span className="cs-mark" style={{'--tone':p.color} as React.CSSProperties} aria-hidden="true">{p.mark}</span>
            <span><span className="cs-card-title">{p.name}</span><span className="cs-card-sub">{p.role}</span><span className="cs-card-sub">{p.tone}</span></span>
          </button>)}
        </div>
        <button className="cs-button" type="button" disabled={busy} aria-expanded={showCustom} onClick={()=>{setShowCustom(!showCustom);setCharacterError('');}}>+ Create a character</button>
        {showCustom&&<div className="cs-stack">
          <div className="cs-field"><label htmlFor="cs-name">Name</label><input className="cs-input" id="cs-name" maxLength={50} value={customName} disabled={busy} onChange={e=>setCustomName(e.target.value)} placeholder="e.g. Ash Rowan"/></div>
          <div className="cs-field"><label htmlFor="cs-persona">Personality & fictional setting</label><textarea id="cs-persona" maxLength={700} value={customDescription} disabled={busy} onChange={e=>setCustomDescription(e.target.value)} placeholder="A curious inventor who lives in a city built among the clouds…"/></div>
          <button className="cs-button cs-primary" disabled={busy||!customName.trim()||!customDescription.trim()} onClick={addCustom} type="button">Use my character</button>
          {custom.name&&<small className="cs-confirm-note">Saving replaces your current custom character and starts a new conversation.</small>}
          {characterError&&<p role="alert" className="cs-error">{characterError}</p>}
        </div>}
      </div>
      <div className="cs-panel cs-stack">
        <div className="cs-profile">
          <span className="cs-mark" aria-hidden="true" style={{'--tone':persona.color} as React.CSSProperties}>{persona.mark}</span>
          <div><h3>{persona.name}</h3><p className="cs-note">{persona.description}</p></div>
        </div>
        <div ref={transcript} className="cs-chat" aria-label="Character transcript" aria-live="polite">
          {!turns.length?<div className="cs-empty"><strong>Start the scene</strong><p className="cs-note">You're in control of the setting and dialogue. Open with a question, a scene or a small challenge.</p><button type="button" className="cs-card" onClick={()=>setMessage(persona.starter||'Introduce yourself and describe your fictional world.')} disabled={busy}>Try: {persona.starter||'Introduce your character'}</button></div>:
            turns.map((t,i)=><div key={i} className={'cs-turn '+t.role}><strong>{t.role==='user'?'You':persona.name}</strong>{t.content}</div>)}
        </div>
        <form className="cs-stack" onSubmit={e=>{e.preventDefault();void sendCharacter();}}>
          <div className="cs-field"><label htmlFor="cs-message">Message</label><textarea id="cs-message" enterKeyHint="send" onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();if(!e.repeat&&!busy)void sendCharacter();}}} disabled={busy} maxLength={2600} value={message} onChange={e=>setMessage(e.target.value)} placeholder={'Write to '+persona.name+'…'}/></div>
          {(characterError||runner.error)&&<p role="alert" className="cs-error">{characterError||runner.error}</p>}
          {runner.status&&busy&&<p role="status" className="cs-note">{runner.status}</p>}
          <div className="cs-actions">
            {busy?<button type="button" className="cs-button" onClick={runner.stop}>■ Stop</button>:
              <button type="submit" className="cs-button cs-primary" disabled={!message.trim()}>Send message →</button>}
            <button className="cs-button" disabled={!latestReply||busy} onClick={readLatest} type="button">{speaking?'■ Stop voice':'♫ Read aloud'}</button>
            <button className="cs-button" disabled={!turns.length||busy} type="button" onClick={()=>saveText('veyra-character-chat.txt',turns.map(t=>(t.role==='user'?'You':persona.name)+':\n'+t.content).join('\n\n'))}>Export</button>
            <button type="button" className="cs-button" disabled={!turns.length||busy} onClick={()=>{stopVoice();setTranscripts(p=>({...p,[persona.id]:[]}));setMessage('');}}>Clear conversation</button>
          </div>
          {speechState&&<p role="status" className="cs-note">{speechState}</p>}
        </form>
      </div>
    </div>:<div className="cs-panel cs-stack">
      <div className="cs-panel-head"><div><h3>Writing workflow</h3><p className="cs-note">Choose a stage; your working material stays editable.</p></div><span className="cs-kicker">Ideas → Words</span></div>
      <div className="cs-flow">{writingModes.map(s=><button type="button" key={s.id} className="cs-stage" aria-pressed={mode===s.id} disabled={busy} onClick={()=>{setMode(s.id);setWritingError('');}}><span>{s.mark} / {s.title}</span><small>{s.label}</small></button>)}</div>
      <div className="cs-grid">
        <form className="cs-stack" onSubmit={e=>{e.preventDefault();void write();}}>
          <div className="cs-field"><label htmlFor="cs-brief">Creative brief</label><textarea id="cs-brief" disabled={busy} maxLength={1400} value={brief} onChange={e=>setBrief(e.target.value)} placeholder="A watchmaker discovers a clock that rewinds dreams…"/></div>
          <div className="cs-settings">{[['Format',format,formats,setFormat],['Tone',tone,tones,setTone],['Length',length,lengths,setLength]].map(([label,value,options,setter])=><div className="cs-field" key={label as string}><label htmlFor={'cs-'+label}>{label as string}</label><select id={'cs-'+label} disabled={busy} value={value as string} onChange={e=>(setter as (s:string)=>void)(e.target.value)}>{(options as string[]).map(o=><option key={o}>{o}</option>)}</select></div>)}</div>
          <div className="cs-field"><label htmlFor="cs-draft">Working material</label><textarea id="cs-draft" rows={8} disabled={busy} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Paste an outline or draft. Use the generated result to build the next stage."/><p className="cs-note">{draft.length.toLocaleString()} / 3,800 characters per request. Edit an excerpt of longer work before submitting.</p></div>
          {(writingError||runner.error)&&<p role="alert" className="cs-error">{writingError||runner.error}</p>}
          {runner.status&&busy&&<p role="status" className="cs-note">{runner.status}</p>}
          <div className="cs-actions">{busy?<button type="button" className="cs-button" onClick={runner.stop}>■ Stop</button>:<button type="submit" className="cs-button cs-primary" disabled={(!draft.trim()&&!brief.trim())||draft.trim().length>3800}>Generate {writingModes.find(s=>s.id===mode)?.title.toLowerCase()} →</button>}<button className="cs-button" type="button" disabled={busy||!draft.trim()} onClick={()=>saveText('veyra-working-draft.txt',draft)}>Export working draft</button></div>
        </form>
        <div className="cs-stack">
          <h3>Generated text</h3>
          <div className="cs-result" aria-live="polite">{result||'Your ideas, outline or story will appear here. Use the controls to keep iterating.'}</div>
          <div className="cs-actions">
            <button className="cs-button cs-primary" type="button" disabled={busy||!result} onClick={()=>setDraft(result)}>Replace working draft</button>
            <button className="cs-button" type="button" disabled={busy||!result} onClick={()=>setDraft(d=>d.trim()?d+'\n\n'+result:result)}>Append to draft</button>
            <button className="cs-button" type="button" disabled={busy||!result} onClick={()=>saveText('veyra-created-text.txt',result)}>Export text</button>
          </div>
          <p className="cs-note">Nothing is sent merely by selecting a stage, creating a character, or editing your draft. Only Generate or Send starts a model request.</p>
        </div>
      </div>
    </div>}
  </div>;
}
