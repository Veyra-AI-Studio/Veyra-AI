import { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Download, KeyRound, Monitor, Play, ShieldCheck, Square, Timer } from 'lucide-react';
import { collection } from './models';
import { local, releaseModel } from './engine';
import { localProvider, providerAllowed, providers, request, requiresProviderKey, type Connection } from './connect';
import { defaults, instruction, looksSensitive } from './shared';
import { compareMarkdown, compareSequential } from './compare-runtime.mjs';
import { useStudioSavedState } from './studio-storage';

type Choice = { kind: 'device' | 'provider'; index: number; model: string; key: string };
type Result = { label: string; state: 'waiting' | 'running' | 'complete' | 'failed' | 'cancelled'; text: string; elapsedMs: number; status?: string; error?: string };
type Snapshot = { prompt: string; results: Result[] };

const makeDevice = (model: string): Choice => ({ kind: 'device', index: 0, model, key: '' });
const starterChoices = () => [makeDevice(collection[3].id), makeDevice(collection[2].id)];
const labelFor = (choice: Choice) => choice.kind === 'device'
  ? collection.find(m => m.id === choice.model)?.name + ' · ' + choice.model
  : providers[choice.index].name + ' · ' + choice.model;
const allowed = (choice: Choice, paid: boolean, portable: boolean) => choice.kind === 'device'
  ? collection.some(model => model.id === choice.model)
  : providerAllowed(choice.index, paid, portable) && !!choice.model.trim() && choice.model.length <= 300 &&
    (!requiresProviderKey(choice.index) || !!choice.key.trim()) && choice.key.length <= 4096 && !/[\r\n]/.test(choice.key);
const presets = [
  ['Explain clearly', 'Explain how a browser loads a web page in five steps. Use a simple analogy.'],
  ['Creative ideas', 'Pitch three cozy science-fiction short story ideas, each in one sentence.'],
  ['Everyday planning', 'Create a realistic 30-minute plan for organizing a shared workspace.'],
];
const cardGrid = { display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 280px),1fr))' };

export function CompareStudio({portable=false,compact=false}:{portable?:boolean;compact?:boolean}={}) {
  const [choicePrefs,saveChoicePrefs]=useStudioSavedState<Omit<Choice,'key'>[]>('compare.choices',()=>starterChoices().map(({key,...c})=>c));
  const [choices,setChoices]=useState<Choice[]>(()=>choicePrefs.length===2?choicePrefs.map(c=>({...c,key:''})):starterChoices());
  const [prompt,setPrompt]=useStudioSavedState('compare.prompt','');
  useEffect(()=>{const next=choices.map(({key,...c})=>c);if(JSON.stringify(next)!==JSON.stringify(choicePrefs))saveChoicePrefs(next)},[choices]);
  const [consent, setConsent] = useState(false);
  const [paid, setPaid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [savedSnapshot,saveSnapshot]=useStudioSavedState<Snapshot|null>('compare.snapshot',null);
  const [snapshot, setSnapshot] = useState<Snapshot|undefined>(savedSnapshot||undefined);
  useEffect(()=>{if(!busy&&snapshot&&snapshot!==savedSnapshot)saveSnapshot(snapshot)},[busy,snapshot]);
  const task = useRef<AbortController | null>(null);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    const abort = new AbortController();
    async function eligibility() {
      try {
        const response = await fetch('/api/billing', { credentials: 'same-origin', cache: 'no-store', signal: abort.signal });
        if (!response.ok) return;
        const value = await response.json();
        if (!abort.signal.aborted) setPaid(value.loggedIn === true && ['standard', 'plus'].includes(value.tier));
      } catch {}
    }
    void eligibility();
    return () => {
      active.current = false;
      abort.abort();
      task.current?.abort();
    };
  }, []);
  const hasExternal = choices.some(choice => choice.kind === 'provider');
  const duplicate = choices[0].kind === choices[1].kind &&
    choices[0].model.trim() === choices[1].model.trim() &&
    (choices[0].kind === 'device' || choices[0].index === choices[1].index);
  function change(index: number, next: Choice) {
    setChoices(list => list.map((choice, i) => i === index ? next : choice));
    setConsent(false);
    setProblem('');
  }
  function updateResult(index: number, patch: Omit<Result, 'label'>) {
    if (active.current) setSnapshot(value => value && ({
      ...value,
      results: value.results.map((result, i) => i === index ? { label: result.label, ...patch } : result),
    }));
  }
  async function compare() {
    if (task.current || !prompt.trim() || prompt.trim().length > 5000) return;
    if (duplicate || choices.some(choice => !allowed(choice, paid, portable))) {
      setProblem('Choose two different eligible models; enter each required provider key.');
      return;
    }
    if (hasExternal && (!consent || looksSensitive(prompt))) {
      setProblem('Confirm provider requests and remove keys or private credentials from the prompt.');
      return;
    }
    const runChoices = choices.map(choice => ({ ...choice, model: choice.model.trim(), key: choice.key.trim() }));
    const input = prompt.trim();
    const abort = new AbortController();
    task.current = abort;
    setProblem('');
    setBusy(true);
    setSnapshot({ prompt: input, results: runChoices.map(choice => ({
      label: labelFor(choice), state: 'waiting', text: '', elapsedMs: 0,
    })) });
    // Provider permission is per run. Nothing is silently sent on a subsequent run.
    setConsent(false);
    const messages = [
      { role: 'system', content: instruction(defaults, 'Balanced') },
      { role: 'user', content: input },
    ];
    try {
      await compareSequential({
        choices: runChoices, signal: abort.signal, update: updateResult,
        run: async (choice: Choice, signal: AbortSignal, stream: (status: string, text: string) => void) => {
          if (choice.kind === 'provider') {
            if (!allowed(choice, paid, portable)) throw Error('Model is not eligible.');
            const c: Connection = { index: choice.index, key: choice.key, model: choice.model };
            return await request(c, messages, signal, text => stream('Receiving response…', text)) as string;
          }
          try {
            return await local(messages, false, signal, (status, text) => stream(
              status === 'uncached' ? 'Downloading uncached model files…' : status, text), choice.model);
          } finally { releaseModel(); }
        },
      });
    } finally {
      if (task.current === abort) task.current = null;
      if (active.current) setBusy(false);
      for (const choice of runChoices) choice.key = '';
    }
  }
  function exportComparison() {
    if (!snapshot) return;
    const url = URL.createObjectURL(new Blob([compareMarkdown(snapshot.prompt, snapshot.results)], { type: 'text/markdown;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'veyra-comparison.md'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  return <div className="studio-suite-panel studio-compare" aria-label="Model comparison">
    {!compact&&<div style={{ display: 'flex', alignItems: 'center', gap: '.6rem' }}>
      <ArrowLeftRight aria-hidden="true" size={22}/>
      <div><small>COMPARE / 02</small><h2 style={{ margin: '0' }}>One prompt. Two perspectives.</h2></div>
    </div>}
    <p>See how two models respond to the same exact instructions. Each runs once, in order. No Veyra-funded cloud requests are used here.</p>
    <div className="studio-suite-grid" style={cardGrid}>
      {choices.map((choice, index) => <section key={index} className="studio-suite-panel" style={{ border: '1px solid #b6a2ff35', borderRadius: 14, padding: '1rem', minWidth: 0 }}>
        <h3 style={{ marginTop: 0 }}>Model {index === 0 ? 'A' : 'B'}</h3>
        <label className="studio-suite-field"><span>Connection</span>
          <select aria-label={'Connection for model ' + (index + 1)} disabled={busy} value={choice.kind} onChange={event => change(index, event.target.value === 'device' ? makeDevice(collection[index === 0 ? 3 : 2].id) : {kind:'provider',index:0,model:'',key:''})}>
            <option value="device">On-device model</option><option value="provider">Bring your own provider</option>
          </select>
        </label>
        {choice.kind === 'device' ? <>
          <label className="studio-suite-field"><span>Model</span><select disabled={busy} aria-label={'Device model ' + (index + 1)} value={choice.model} onChange={e => change(index, {...choice, model:e.target.value})}>
            {collection.map(model => <option key={model.id} value={model.id}>{model.name} · {model.size}</option>)}
          </select></label>
          <p><Monitor size={14} aria-hidden="true"/> No API key. The first run may download model files. After download, prompts stay on this device.</p>
        </> : <>
          <label className="studio-suite-field"><span>Provider</span><select disabled={busy} aria-label={'Provider ' + (index + 1)} value={choice.index} onChange={e => change(index, {...choice,index:Number(e.target.value),model:'',key:''})}>
            {providers.map((p,i) => providerAllowed(i,paid,portable) ? <option key={i} value={i}>{p.name}</option> : null)}
          </select></label>
          <label className="studio-suite-field"><span>Exact model ID</span><input disabled={busy} aria-label={'Provider model ID ' + (index + 1)} maxLength={300} value={choice.model} onChange={e => change(index,{...choice,model:e.target.value})} placeholder="Enter a model available to your account"/></label>
          <label className="studio-suite-field"><span>{requiresProviderKey(choice.index)? 'Provider API key':'Server key (if required)'}</span><input aria-label={'Provider key ' + (index + 1)} type="password" disabled={busy} maxLength={4096} autoComplete="off" spellCheck={false} value={choice.key} onChange={e => change(index,{...choice,key:e.target.value})}/></label>
          <p><KeyRound size={14} aria-hidden="true"/> Saved in this browser key. {localProvider(choice.index) ? 'Server runs on your computer; allow this browser origin in your local server configuration.' : 'Provider availability, quotas and any fees are yours.'}</p>
        </>}
      </section>)}
    </div>
    <label className="studio-suite-field"><span>Shared prompt <small>{prompt.trim().length} / 5000</small></span>
      <textarea value={prompt} aria-label="Shared prompt" disabled={busy} maxLength={5000} rows={5} placeholder="Ask a question, draft an idea, or compare how models explain a topic." onChange={e => {setPrompt(e.target.value);setProblem('');setConsent(false);}}/>
    </label>
    <div style={{display:'flex',gap:'.5rem',flexWrap:'wrap'}}>{presets.map(([name,value]) => <button key={name} disabled={busy} type="button" className="studio-suite-button" onClick={() => {setPrompt(value);setConsent(false);setProblem('');}}>{name}</button>)}</div>
    <p><ShieldCheck size={15} aria-hidden="true"/> Completed comparisons are saved in this browser. Provider keys and approvals are never saved.</p>
    {hasExternal && <label style={{display:'flex',gap:'.6rem',alignItems:'start',margin:'1rem 0'}}><input type="checkbox" checked={consent} disabled={busy} onChange={event => setConsent(event.target.checked)}/><span>I want the selected provider(s) to receive this prompt and model ID. They may retain it or charge me. My key is sent directly to the selected service; Veyra does not store it.</span></label>}
    {duplicate && <p>Choose two different models.</p>}
    {problem && <p role="alert">{problem}</p>}
    <div style={{display:'flex',gap:'.6rem',flexWrap:'wrap',marginTop:'1rem'}}>
      {busy ? <button type="button" className="studio-suite-button" onClick={() => task.current?.abort()}><Square size={16}/> Stop comparison</button> : <button type="button" className="studio-suite-button primary" disabled={!prompt.trim() || duplicate || choices.some(choice => !allowed(choice,paid,portable)) || (hasExternal&&!consent)} onClick={compare}><Play size={16}/> Compare responses</button>}
      <button type="button" className="studio-suite-button" disabled={busy} onClick={() => {setSnapshot(undefined);saveSnapshot(null);setPrompt('');setChoices(starterChoices());setConsent(false);setProblem('');}}>Clear session</button>
      <button type="button" className="studio-suite-button" disabled={!snapshot || busy} onClick={exportComparison}><Download size={16}/> Export Markdown</button>
    </div>
    {snapshot && <section aria-label="Comparison results" aria-busy={busy} style={{ marginTop:'1.5rem' }}>
      <h3>Responses</h3>
      <div className="studio-suite-grid" style={cardGrid}>
        {snapshot.results.map((result,index) => <article key={index} className="studio-suite-panel" style={{border:'1px solid #b6a2ff35',padding:'1rem',borderRadius:14,minWidth:0,overflowWrap:'anywhere'}}>
          <small>MODEL {index === 0 ? 'A' : 'B'}</small><h4>{result.label}</h4>
          <p role="status"><Timer size={14} aria-hidden="true"/> {result.state === 'waiting' ? 'Waiting for other model' : result.state} · {(result.elapsedMs/1000).toFixed(2)}s</p>
          {result.status && result.state==='running' && <small>{result.status}</small>}
          {result.error && <p role="alert">{result.error}</p>}
          <div style={{whiteSpace:'pre-wrap'}}>{result.text || (result.state === 'cancelled' ? 'Cancelled.' : 'Response will appear here.')}</div>
        </article>)}
      </div>
      <small>Timing includes setup, cached or uncached model downloads and the request itself; it is not an apples-to-apples benchmark.</small>
    </section>}
  </div>;
}
