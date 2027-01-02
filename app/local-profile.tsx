import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, KeyRound, LockKeyhole, ShieldCheck, UserRound } from 'lucide-react';
import { createLocalProfile, listLocalProfiles, loadLocalProfile, localProfilesAvailable, lockLocalProfile, unlockLocalProfile } from './local-profile-crypto';

const studio = '/?studio=chat';
export function LocalProfileAccount() {
  const [available,setAvailable] = useState(false), [loading,setLoading] = useState(true), [busy,setBusy] = useState(false);
  const [profiles,setProfiles] = useState<{id:string;name:string}[]>([]),[active,setActive] = useState<{id:string;name:string}|null>(null);
  const [create,setCreate] = useState(false),[selected,setSelected] = useState(''),[name,setName] = useState(''),[password,setPassword] = useState(''),[confirm,setConfirm] = useState('');
  const [problem,setProblem]=useState('');
  const task=useRef(false);
  useEffect(()=>{
    let live=true;
    async function check() {
      try {
        if(!localProfilesAvailable()) { if(live)setProblem('Open Veyra Local on localhost to use a device profile.'); return; }
        const all=listLocalProfiles(), unlocked=await loadLocalProfile();
        if(!live)return;
        setAvailable(true);setProfiles(all);setSelected(all[0]?.id||'');setCreate(!all.length);
        if(unlocked)setActive({id:unlocked.id,name:unlocked.name});
      } catch { if(live)setProblem('Local profile storage is unavailable. Continue as a guest or check your browser’s storage settings.'); }
      finally {if(live)setLoading(false);}
    }
    void check();return()=>{live=false;};
  },[]);
  function chooseMode(value:boolean){setCreate(value);setPassword('');setConfirm('');setProblem('');}
  async function submit(event:FormEvent){
    event.preventDefault();if(task.current||!available||active)return;
    setProblem('');
    if(create&&password!==confirm){setProblem('Passwords do not match.');return;}
    task.current=true;setBusy(true);
    try {
      if(create)await createLocalProfile(name,password);else await unlockLocalProfile(selected,password);
      setPassword('');setConfirm('');location.replace(studio);
    }catch(e){
      setPassword('');setConfirm('');setProblem(e instanceof Error?e.message:'Could not unlock this local profile.');
      // A profile may have been created successfully even if session storage was blocked.
      try {const all=listLocalProfiles();setProfiles(all);if(create&&all.some(p=>p.name.toLowerCase()===name.trim().toLowerCase())){setCreate(false);setSelected(all.find(p=>p.name.toLowerCase()===name.trim().toLowerCase())!.id);}}catch{}
    }finally{task.current=false;setBusy(false);}
  }
  function lock(){
    try{lockLocalProfile();location.replace(studio);}
    catch{setProblem('The browser could not clear this tab’s unlock session. Close this tab and clear session storage.');}
  }
  return <div className="studio-suite veyra-local-account">
    <style>{`.veyra-local-account{display:flex!important;align-items:center;justify-content:center;padding:32px 16px;min-height:100dvh}.veyra-local-account .local-profile-card{width:min(100%,480px);display:grid;gap:18px;padding:28px}.local-profile-card h1{font:730 clamp(27px,6vw,34px)/1.2 Manrope,Inter,sans-serif;margin:2px 0 8px}.local-profile-card p{font-size:13px;line-height:1.55;margin:0}.local-profile-back{display:inline-flex;gap:6px;align-items:center;font-size:12px;color:#b9a6ff!important}.local-profile-icon{width:44px;height:44px;display:grid;place-items:center;border-radius:12px;background:#322943;color:#c6b4ff}.local-profile-tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px}.local-profile-tabs button[aria-pressed="true"]{border-color:#b9a6ff;background:#302941}.local-profile-card form{display:grid;gap:7px}.local-profile-card form label{margin-bottom:5px!important}.local-profile-card form .primary{margin-top:7px;width:100%}.local-profile-privacy{border-top:1px solid #30313d;padding-top:15px;display:grid;gap:7px}.local-profile-privacy strong{display:flex;align-items:center;gap:7px;color:#a5dccb;font-size:13px}.local-profile-privacy p{font-size:12px;color:#a4a5b5}.local-profile-card .local-profile-actions{display:grid;gap:9px}.local-profile-card .local-profile-actions a,.local-profile-card .local-profile-actions button{width:100%}.local-profile-card .local-profile-identity{display:flex;align-items:center;gap:10px;background:#232531;padding:12px;border:1px solid #363845;border-radius:11px}.local-profile-identity strong{overflow-wrap:anywhere}.local-profile-card input,.local-profile-card select{font-size:16px!important}@media(max-width:480px){.veyra-local-account{padding:15px 12px}.veyra-local-account .local-profile-card{padding:20px 16px}}`}</style>
    <section className="studio-suite-panel local-profile-card" aria-labelledby="local-profile-title">
      <a className="local-profile-back" href={studio}><ArrowLeft size={16}/> Back to Studio</a>
      <div className="local-profile-icon"><UserRound size={25}/></div>
      <div><h1 id="local-profile-title">Your local profile</h1><p>Unlock a workspace saved in this browser. This is separate from Veyra Cloud and works without a cloud account.</p></div>
      {loading?<p role="status">Checking device profiles…</p>:null}
      {!loading&&available&&!active&&<>
        {profiles.length>0&&<div className="local-profile-tabs" aria-label="Local account options"><button type="button" className="studio-suite-button secondary" aria-pressed={!create} disabled={busy} onClick={()=>chooseMode(false)}>Unlock</button><button type="button" className="studio-suite-button secondary" aria-pressed={create} disabled={busy} onClick={()=>chooseMode(true)}>Create new</button></div>}
        <form onSubmit={submit}>
          {create?<label htmlFor="local-profile-name">Profile name<input id="local-profile-name" autoComplete="off" required minLength={2} maxLength={40} value={name} disabled={busy} onChange={e=>setName(e.target.value)} placeholder="Your name"/></label>:<label htmlFor="local-profile-select">Saved profile<select id="local-profile-select" value={selected} disabled={busy} onChange={e=>{setSelected(e.target.value);setPassword('');setProblem('');}} required>{profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
          <label htmlFor="local-profile-password">Local password<input id="local-profile-password" type="password" autoComplete={create?'new-password':'current-password'} required minLength={12} maxLength={256} value={password} disabled={busy} onChange={e=>setPassword(e.target.value)} placeholder="At least 12 characters"/></label>
          {create&&<label htmlFor="local-profile-confirm">Confirm local password<input id="local-profile-confirm" type="password" autoComplete="new-password" required minLength={12} maxLength={256} value={confirm} disabled={busy} onChange={e=>setConfirm(e.target.value)}/></label>}
          <button type="submit" className="studio-suite-button primary" disabled={busy||!password||(create?!name.trim()||!confirm:!selected)}>{busy?'Unlocking…':create?'Create local profile':'Unlock profile'} <ArrowRight size={17}/></button>
        </form>
      </>}
      {!loading&&active&&<><div className="local-profile-identity"><LockKeyhole size={20}/><div><strong>{active.name}</strong><p>Unlocked in this tab</p></div></div><div className="local-profile-actions"><a href={studio} className="studio-suite-button primary">Continue to Studio <ArrowRight size={16}/></a><button type="button" className="studio-suite-button secondary" onClick={lock}><LockKeyhole size={16}/> Lock profile in this tab</button></div></>}
      {problem&&<p className="studio-suite-error" role="alert">{problem}</p>}
      {!loading&&!active&&<a href={studio} className="studio-suite-button secondary">Continue without signing in</a>}
      <div className="local-profile-privacy"><strong><ShieldCheck size={16}/> Device-only profile</strong><p>Choose a password distinct from your cloud account. Your local password is never sent anywhere or stored. Profile data supported by Local is encrypted in browser storage; this tab retains an unlock key until you lock it or the browser ends its tab session. Lock other open tabs individually.</p><p>There is no cross-device sync or password recovery. Clearing site data removes local profiles and saves. Browser profiles are not a substitute for an operating-system lock; a person controlling an unlocked browser can access its content.</p><p><KeyRound size={13} style={{display:'inline'}}/> Provider/API keys are separate, session-only credentials and are never saved by this profile.</p></div>
    </section>
  </div>;
}
export default LocalProfileAccount;
