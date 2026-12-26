import { useState } from 'react';
import { Activity, ShieldCheck, FlaskConical, NotebookPen, ArrowRight, Trash2 } from 'lucide-react';
import { paperRisk } from './risk-studio.mjs';

const money = (v: number) => v.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
const pct = (v: number) => (v * 100).toFixed(2) + '%';
const defaults = { capital:'10000', entry:'100', stop:'95', target:'110', units:'20', feeBps:'5', slippageBps:'2', gapPercent:'10' };
const fields = [
  ['capital', 'Virtual cash (USD)'], ['entry','Paper entry (USD)'], ['stop','Paper stop (USD)'],
  ['target','Paper target (USD)'], ['units','Hypothetical units'], ['feeBps','Fee per side (bps)'],
  ['slippageBps','Slippage per side (bps)'], ['gapPercent','Gap below stop (%)'],
] as const;
type Values = typeof defaults;
type Result = Exclude<ReturnType<typeof paperRisk>, {error: string}>;
type Entry = { id:number; title:string; values:Values; result:Result; note:string };
export function RiskStudio({ask}:{ask:(s:string)=>void}) {
  const [values, setValues] = useState<Values>(defaults);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [journal, setJournal] = useState<Entry[]>([]);
  const [nextId, setId] = useState(1);
  const result = paperRisk(Object.fromEntries(Object.entries(values).map(([k,v])=>[k,v.trim()===''?NaN:Number(v)])));
  const valid = !('error' in result);
  function draft() {
    if (!valid) return;
    ask('Review this hypothetical USD long/cash paper scenario for educational risk analysis only. Source: manually entered assumptions, not actual account data or live prices. '+JSON.stringify({inputs:values,lossAtStop:result.loss,gapLoss:result.gapLoss,rewardAtTarget:result.reward,cashRemaining:result.cash,stresses:result.stresses})+' Explain key assumptions, adverse scenarios, cost sensitivity, gaps and limitations. Do not recommend a real order, claim a guaranteed return, or invent current prices.');
  }
  return <section className="riskStudio" aria-label="Paper risk studio">
    <div className="riskStudioIntro"><span className="riskStudioBadge"><ShieldCheck size={15}/> SIMULATION ONLY</span><h2>Risk &amp; paper journal</h2><p>Stress-test a hypothetical cash-funded long position, see the effect of costs and gaps, and compare saved paper plans. No live quotes, actual balances or broker connections.</p></div>
    <div className="riskStudioGrid">
      <section className="riskStudioCard"><h3><FlaskConical size={19}/> Scenario builder</h3><div className="riskStudioFields">{fields.map(([key,label])=><label key={key}>{label}<input type="number" min={key==='feeBps'||key==='slippageBps'||key==='gapPercent'?0:0.000001} max={key==='gapPercent'?100:key==='feeBps'||key==='slippageBps'?500:1e9} step="any" value={values[key]} onChange={e=>setValues(old=>({...old,[key]:e.target.value}))}/></label>)}</div><button className="soft" onClick={()=>setValues(defaults)}>Reset assumptions</button></section>
      <section className="riskStudioCard"><h3><Activity size={19}/> Risk snapshot</h3>{valid?<><div className="riskStudioMetrics"><div><small>Cash committed</small><strong>{money(result.invested)}</strong><small>{pct(result.fraction)} of paper cash</small></div><div><small>Remaining paper cash</small><strong>{money(result.cash)}</strong></div><div><small>Loss at stop</small><strong className="riskNegative">{money(result.loss)}</strong><small>{pct(result.riskFraction)} of paper cash</small></div><div><small>Net outcome at target</small><strong className={result.reward>=0?'riskPositive':'riskNegative'}>{money(result.reward)}</strong><small>{result.rewardRisk.toFixed(2)}× reward/risk</small></div><div className="riskStudioGap"><small>Gap below stop</small><strong className="riskNegative">{money(result.gapLoss)} loss</strong><small>Hypothetical exit {money(result.gapPrice)} · stops cannot guarantee execution.</small></div></div><button className="solid" onClick={draft}>Review with AI <ArrowRight size={16}/></button></>:<p role="status">{result.error}</p>}</section>
    </div>
    {valid&&<section className="riskStudioCard"><h3>Price shock matrix</h3><p>Instantaneous hypothetical exit, with both entry and exit costs. No probability or timing is implied.</p><div className="riskStudioStress">{result.stresses.map(row=><div key={row.move} className={row.pnl<0?'riskStressDown':'riskStressUp'}><small>{row.move>0?'+':''}{row.move}% price move</small><strong>{money(row.pnl)}</strong><small>{pct(row.impact)} account impact</small><small>Equity {money(row.equity)}</small></div>)}</div></section>}
    <section className="riskStudioCard"><h3><NotebookPen size={19}/> Paper journal <small>{journal.length}/20</small></h3><p>Private to this open panel. Plans disappear if you leave or reload; nothing is automatically sent to AI.</p><div className="riskStudioFields"><label>Scenario name<input maxLength={60} value={title} placeholder="e.g. Example A" onChange={e=>setTitle(e.target.value)}/></label><label>Research note<input maxLength={300} value={note} placeholder="Assumption or observation" onChange={e=>setNote(e.target.value)}/></label></div>
    <button className="soft" disabled={!valid||!title.trim()||journal.length>=20} onClick={()=>{if(!valid||!title.trim()||journal.length>=20)return;setJournal(old=>[...old,{id:nextId,title:title.trim(),values:{...values},result,note}]);setId(n=>n+1);setTitle('');setNote('')}}>Save paper scenario</button>
    {!journal.length?<p>No scenarios saved.</p>:<div className="riskStudioJournal">{journal.map(item=><article key={item.id}><div><strong>{item.title}</strong><small>Stop loss {money(item.result.loss)} · gap loss {money(item.result.gapLoss)} · target {money(item.result.reward)}</small>{item.note&&<p>{item.note}</p>}</div><div className="riskStudioActions"><button className="soft" onClick={()=>{setValues(item.values);setTitle(item.title);setNote(item.note)}}>Load</button><button className="soft" aria-label={'Remove '+item.title} onClick={()=>setJournal(old=>old.filter(x=>x.id!==item.id))}><Trash2 size={16}/></button></div></article>)}</div>}
    </section>
  </section>;
}
