import { probe, endpoints } from './health';
import { useState, useEffect } from 'react';
import {
  X,
  AudioLines,
  ArrowUpRight,
  Activity,
  RefreshCw,
  MessagesSquare,
  Pause,
  Play,
} from 'lucide-react';
import build from '../public/release.json';
const repo = 'https://github.com/lowtidecoder/Veyra-AI';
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
      <a href="https://cerberusmusic.org/" target="_blank" rel="noreferrer">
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
type Service = {
  ms: number;
  name: string;
  url: string;
  state: string;
  detail: string;
};
async function snapshot() {
  const reports = new Map<string, Pick<Service, 'state' | 'ms' | 'detail'>>();
  try {
    const r = await fetch(
      'https://raw.githubusercontent.com/lowtidecoder/Veyra-AI/veyra-health/report.json',
      { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(4500) },
    );
    if (!r.ok) return reports;
    const { checked, services } = (await r.json()) as { checked: number; services: Service[] };
    const age = Date.now() - checked;
    if (!Number.isFinite(age) || age < 0 || age > 5400000) return reports;
    for (const { name, state, ms } of services) {
      if (
        [
          'Online',
          'Reachable',
          'Limited',
          'Degraded',
          'Offline',
          'Outage',
          'Disruption',
          'Maintenance',
        ].includes(state) &&
        Number.isFinite(ms)
      )
        reports.set(name, {
          state,
          ms,
          detail: 'GitHub check · ' + Math.floor(age / 60000) + ' min ago',
        });
    }
  } catch {}
  return reports;
}
export function Status() {
  const [issues, filter] = useState(false);
  const [rows, set] = useState<Service[]>([]),
    [time, stamp] = useState(''),
    [busy, spin] = useState(false),
    [failed, fail] = useState(false);
  async function check() {
    spin(true);
    try {
      const r = await fetch('/api/status', {
        cache: 'no-store',
        signal: AbortSignal.timeout(12000),
      });
      const d: any = await r.json();
      if (!r.ok || !Array.isArray(d.services)) throw Error();
      const services: Service[] = d.services;
      set(services);
      const retry = services.some((x) => x.state === 'Unknown');
      if (retry) {
        const reports = snapshot();
        set(
          await Promise.all(
            services.map(async (x) => {
              const endpoint = endpoints.find(([name]) => name === x.name);
              if (x.state !== 'Unknown' || !endpoint) return x;
              const result = await probe(endpoint);
              const saved = (await reports).get(x.name);
              if (result.state === 'Unknown' && saved) return { ...x, ...saved };
              return { ...result, detail: 'Browser · ' + result.detail };
            }),
          ),
        );
      }
      stamp(new Date(retry ? Date.now() : d.checked).toLocaleTimeString());
      fail(false);
    } catch {
      set([]);
      fail(true);
    } finally {
      spin(false);
    }
  }
  useEffect(() => {
    check();
    const timer = setInterval(() => {
      if (!document.hidden) check();
    }, 90000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="signalPage">
      <section>
        <a href="/">← Veyra AI</a>
        <div className="signalHead">
          <Activity />
          <h1>Service status</h1>
          <button disabled={busy} onClick={check}>
            <RefreshCw size={16} />
            {busy ? 'Checking…' : 'Refresh'}
          </button>
        </div>
        <p>
          {failed
            ? 'Veyra status check failed. Check your connection.'
            : time
              ? 'Last checked ' +
                time +
                ' · Refreshes every 90 seconds while visible. Missing checks retry from your browser and use GitHub reports up to 90 minutes old.'
              : 'Checking provider reports and API endpoints…'}
        </p>
        {rows.length > 0 && (
          <div className="signalTotals">
            <button aria-pressed={!issues} onClick={() => filter(false)}>
              {rows.filter((r) => r.state === 'Online').length} online · {rows.length} checked
            </button>
            <button aria-pressed={issues} onClick={() => filter(true)}>
              {rows.filter((r) => !['Online', 'Reachable'].includes(r.state)).length} need attention
            </button>
          </div>
        )}
        {failed && (
          <div className="statusError">● Status service unreachable. Provider states unknown.</div>
        )}
        {issues &&
          rows.length > 0 &&
          rows.every((r) => ['Online', 'Reachable'].includes(r.state)) && (
            <p>No reported issues in this check.</p>
          )}
        <div className="signalGrid">
          {rows
            .filter((r) => !issues || !['Online', 'Reachable'].includes(r.state))
            .map((r) => (
              <a key={r.name} href={r.url} target="_blank" rel="noreferrer">
                <strong>{r.name}</strong>
                <span data-state={r.state}>{r.state}</span>
                <small>
                  {r.detail} · {r.ms} ms ↗
                </small>
              </a>
            ))}
        </div>
        <p>
          Public reports and endpoint checks only. Reachable means the API responded but requires
          credentials. Unknown means the check could not verify availability. Local models, Ollama
          and llama.cpp depend on your device.
        </p>
        <a
          className="supportLink"
          href="https://discord.gg/SpGRKHrmAe"
          target="_blank"
          rel="noreferrer"
        >
          <MessagesSquare />
          Veyra AI Discord <ArrowUpRight />
        </a>
        <a className="supportLink" href="https://discord.gg/bttVsumf8E" target="_blank" rel="noreferrer">
          <MessagesSquare /> Veyra Echo Discord <ArrowUpRight />
        </a>
      </section>
    </div>
  );
}
const newer = (v: string) => {
  if (!/^\d+\.\d+\.\d+$/.test(v)) return false;
  const a = v.split('.').map(Number),
    b = build.version.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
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
          const result=await fetch('https://api.github.com/repos/lowtidecoder/Veyra-AI/releases/latest',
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
export function Health() {
  const [state, mark] = useState('Checking');
  useEffect(() => {
    let live = true;
    async function check() {
      if (document.hidden) return;
      if (!navigator.onLine) {
        mark('Offline');
        return;
      }
      try {
        const r = await fetch('/api/status', {
          cache: 'no-store',
          signal: AbortSignal.timeout(12000),
        });
        const body: any = await r.json();
        if (!r.ok || !body.services) throw Error();
        const states = body.services.map((s: Service) => s.state);
        if (live)
          mark(
            states.some((v: string) => ['Offline', 'Outage', 'Disruption'].includes(v))
              ? 'Disruption'
              : states.every((v: string) => v === 'Online' || v === 'Reachable')
                ? 'Online'
                : 'Partial',
          );
      } catch {
        if (live) mark('Offline');
      }
    }
    check();
    const t = setInterval(check, 180000);
    window.addEventListener('offline', check);
    window.addEventListener('online', check);
    return () => {
      live = false;
      clearInterval(t);
      window.removeEventListener('offline', check);
      window.removeEventListener('online', check);
    };
  }, []);
  return (
    <a
      className="statusPill"
      data-health={state}
      title={'Service status · ' + state}
      href="/?page=status"
      target="_blank"
      rel="noreferrer"
      aria-label={'Service status · ' + state}
    >
      <Activity size={16} />
      <span>Status</span>
    </a>
  );
}
