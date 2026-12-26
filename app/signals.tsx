import { useState, useEffect } from 'react';
import {
  X,
  AudioLines,
  ArrowUpRight,
  Pause,
  Play,
} from 'lucide-react';
import build from '../public/release.json';
const repo = 'https://github.com/Veyra-AI-Studio/Veyra-AI';
const lines = [
  'Veyra × Cerberus Music · Official partners',
  'Built with Veyra AI · Meet Cerberus Music',
  'Take a coding break · Listen with Cerberus',
  'Bring music to your Discord server',
  'Try Cerberus Music with your friends',
];
export function Banner() {
  const [open, set] = useState(false),
    [index, step] = useState(0),
    [pause, stop] = useState(false);
  useEffect(() => {
    try {
      set(!localStorage.getItem('cerberus-dismissed'));
    } catch {
      set(true);
    }
    stop(matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, []);
  useEffect(() => {
    if (!open || pause) return;
    const t = setInterval(() => {
      if (!document.hidden) step((v) => (v + 1) % lines.length);
    }, 7000);
    return () => clearInterval(t);
  }, [open, pause]);
  if (!open) return null;
  return (
    <div className="partner">
      <button
        onClick={() => stop(!pause)}
        aria-label={pause ? 'Play announcements' : 'Pause announcements'}
      >
        {pause ? <Play /> : <Pause />}
      </button>
      <a href="https://github.com/Cerberus-Bots/Cerberus-Music" target="_blank" rel="noreferrer">
        <AudioLines />
        <span key={index}>{lines[index]}</span>
        <ArrowUpRight />
      </a>
      <button
        aria-label="Dismiss partnership banner"
        onClick={() => {
          set(false);
          try {
            localStorage.setItem('cerberus-dismissed', '1');
          } catch {}
        }}
      >
        <X />
      </button>
    </div>
  );
}
const newer = (v: string) => {
  if (!/^\d+\.\d+\.\d+$/.test(v)) return false;
  const a = v.split('.').map(Number),
    b = build.version.split('-')[0].split('.').map(Number);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return build.version.includes('-');
};
type Release = {version:string; notes:string; sha?:string; enabled?:boolean; submitted?:boolean};
export function Updates({blocked,admin,portable}:{blocked:boolean;admin:boolean;portable:boolean}) {
  const [release,set] = useState<Release>();
  const [hidden,hide] = useState('');
  const [status,report] = useState('');
  useEffect(()=>{
    let live=true;
    async function poll(){
      if(document.hidden) return;
      try {
        const local=await fetch('/release.json',{cache:'no-store',signal:AbortSignal.timeout(7000)});
        if(local.ok){
          const data=await local.json();
          if(newer(data.version)){
            if(live) set({version:data.version,notes:data.notes});
            return;
          }
        }
        if(portable){
          const result=await fetch('https://api.github.com/repos/Veyra-AI-Studio/Veyra-AI/releases/latest',
            {credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)});
          if(result.ok){
            const d=await result.json();
            if(live && !d.prerelease && !d.draft && /^v[0-9]+\.[0-9]+\.[0-9]+$/.test(d.tag_name) && newer(d.tag_name.slice(1)))
              set({version:d.tag_name.slice(1),sha:'portable',notes:'Download the latest Veyra Local package and extract it to a new folder.'});
          }
          return;
        }
        if(!admin) return;
        const response=await fetch('/api/releases',{cache:'no-store',signal:AbortSignal.timeout(24000)});
        if(!response.ok || !live) return;
        const latest=await response.json();
        if(!live) return;
        if(!latest || !newer(latest.tag.slice(1))) return set(undefined);
        set({...latest,version:latest.tag.slice(1),notes:'A stable GitHub release is available.'});
      } catch { /* Offline sessions can continue without an update check. */ }
    }
    poll();
    const timer=setInterval(poll,900000);
    return ()=>{live=false;clearInterval(timer)};
  },[admin,portable]);
  if(!release || (release.sha && !admin && !portable) || hidden===(release.sha || release.version)) return null;
  async function deploy(){
    if(!admin || !release?.enabled || blocked || !confirm('Deploy v'+release.version+' on Render? This restarts the service for everyone.')) return;
    report('Requesting deployment…');
    try {
      const params=new URLSearchParams({tag:'v'+release.version,sha:release.sha!});
      const res=await fetch('/api/releases?'+params,{method:'POST',headers:{'X-Veyra-Approve':'deploy'},signal:AbortSignal.timeout(36000)});
      if(!res.ok) throw Error();
      report('Render accepted the request. Check your deployment logs before reloading.');
    } catch {report('Deployment unconfirmed. Check Render and refresh before retrying.')}
  }
  return <div className="updateBox" role="status">
    <b>Veyra {release.version}</b><p>{release.notes}</p>
    {blocked && <p>Finish your draft, close temporary work and disconnect session keys first.</p>}
    {release.sha ? <>
      <a href={repo+'/releases/tag/v'+release.version} target="_blank" rel="noreferrer">Review release ↗</a>
      {release.enabled && !release.submitted && !status &&
        <button className="solid" disabled={blocked} onClick={deploy}>Deploy on Render</button>}
      <p>{release.submitted?'Deployment requested. Check Render for progress.':status || (!portable && !release.enabled?'Update manually or configure a Render deploy hook.':'')}</p>
    </> : <button className="solid" disabled={blocked} onClick={()=>location.reload()}>Reload update</button>}
    <button className="plain" onClick={()=>hide(release.sha || release.version)}>Later</button>
  </div>;
}
export { Status, Health } from './service-status';
