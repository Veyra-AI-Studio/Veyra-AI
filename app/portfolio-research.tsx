import { useState } from "react";
import { brokerNames, parseSnapshot, totals, adjustPaper, paperBalance } from "./paper-portfolio.mjs";
const usd = (cents:number) => new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(cents/100);
const sample = JSON.stringify({broker:"Alpaca",asOf:"2025-01-02",cashUSD:1000,holdings:[{symbol:"AAPL",quantity:2,marketValueUSD:400}]},null,2);
export function PortfolioResearch({ask}:{ask:(text:string)=>void}) {
  const [snapshots,setSnapshots] = useState<ReturnType<typeof parseSnapshot>[]>([]);
  const [ledger,setLedger] = useState([{action:"add",amountCents:1000000}]);
  const [amount,setAmount] = useState("1000"), [message,setMessage] = useState("");
  const sum=totals(snapshots.filter(s=>s.broker!=="Alpaca Paper"));
  const paperReported=totals(snapshots.filter(s=>s.broker==="Alpaca Paper"));
  function importSnapshot(text:string) {
    try {
      const s=parseSnapshot(text);
      setSnapshots(previous => [...previous.filter(x=>x.broker!==s.broker),s]);
      setMessage("Imported manual snapshot. No live account connection.");
    } catch(e) { setMessage(e instanceof Error? e.message:"Invalid snapshot."); }
  }
  function adjust(action:string) {
    try { setLedger(adjustPaper(ledger,action,Number(amount))); setMessage("Virtual balance updated. No money moved."); }
    catch(e) { setMessage(e instanceof Error?e.message:"Unable to change virtual balance."); }
  }
  return <div className="equity portfolioResearch">
    <div className="fxchart">
      <strong>Portfolio research · manual snapshots</strong>
      <p>Broker data stays in this panel for this session. Not a bank, live balance or broker connection. Balances may be stale; only USD long holdings are supported. No account numbers, tokens, or credentials.</p>
      <div className="fxgrid"><span>Reported cash<br/>{usd(sum.cashCents)}</span><span>Reported holdings<br/>{usd(sum.holdingCents)}</span><span>Total reported value<br/>{usd(sum.totalCents)}</span><span>Alpaca Paper (simulated)<br/>{usd(paperReported.totalCents)}</span></div>
      <p>Broker connectors are not connected directly. Import a normalized read-only JSON snapshot. For Alpaca Paper, the open-source snapshot script reads only paper account cash and positions. Its simulated balances are kept separate.</p>
      <div className="fxgrid">{brokerNames.map(broker=><span key={broker}>{broker}<br/><small>Disconnected {snapshots.some(s=>s.broker===broker)?"· manual snapshot":""}</small></span>)}</div>
      <div className="fxbar">
        <label className="portfolioFile">Import snapshot JSON<input aria-label="Import snapshot JSON" type="file" accept=".json,application/json" onChange={async e=>{const f=e.target.files?.[0]; e.target.value=""; if(!f)return;if(f.size>100000)return setMessage("Choose a JSON file under 100 KB.");try{importSnapshot(await f.text());}catch{setMessage("Could not read file.");}}}/></label>
        <a href="https://github.com/Veyra-AI-Studio/Veyra-AI/blob/main/TRADING.md" target="_blank" rel="noreferrer">Broker import guide</a>
        <a download="sample-broker-snapshot.json" href={"data:application/json;charset=utf-8,"+encodeURIComponent(sample)}>Download example format</a>
        <button onClick={()=>{setSnapshots([]);setMessage("Manual snapshots cleared.");}}>Clear snapshots</button>
      </div>
      {snapshots.map(s=><div key={s.broker}>
        <b>{s.broker} · manual · {s.asOf}</b><p>Cash {usd(s.cashCents)}</p>
        {s.holdings.map(h=><p key={h.symbol}>{h.symbol} · {h.quantity} units · reported value {usd(h.valueCents)}</p>)}
      </div>)}
    </div>
    <div className="fxchart">
      <strong>Paper wallet · virtual USD</strong>
      <p>{usd(paperBalance(ledger))} · simulated cash only. Separate from imported broker records. Nothing here accepts, transfers or withdraws real funds.</p>
      <div className="fxbar"><label>Virtual amount <input aria-label="Virtual USD amount" type="number" min=".01" step=".01" max="1000000000" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
      <button onClick={()=>adjust("add")}>Add virtual cash</button><button onClick={()=>adjust("remove")}>Remove virtual cash</button><button onClick={()=>setLedger([{action:"add",amountCents:1000000}])}>Reset paper wallet</button></div>
      <small>Recent simulated adjustments</small>
      {ledger.slice(-5).map((row,i)=><p key={i}>{row.amountCents>=0?"+":""}{usd(row.amountCents)} · {row.action==="add"?"Virtual credit":"Virtual debit"}</p>)}
    </div>
    <button disabled={!snapshots.length} onClick={()=>ask("Draft an educational research checklist for these user-imported, unverified USD portfolio snapshots (not live prices). Examine diversification and concentration, identify missing information, and discuss downside scenarios. No trade recommendations, individualized allocations or return promises. Reported holdings by symbol and market value only: "+JSON.stringify(snapshots.map(s=>({mode:s.broker==="Alpaca Paper"?"paper simulation":"user-reported snapshot",date:s.asOf,holdings:s.holdings.map(h=>({symbol:h.symbol,marketValueUSD:h.valueCents/100}))}))) )}>Draft AI concentration review (share imported holding summaries)</button>
    <p role="status">{message}</p>
  </div>;
}
