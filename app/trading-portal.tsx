import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChartNoAxesCombined, ChartCandlestick, FlaskConical, Layers3, ShieldCheck, UserRound } from 'lucide-react';
import { Markets } from './markets';
import { queueTradingDraft } from './trading-draft.mjs';

type TradingIdentity = { scope: string; username?: string; tier: 'free'|'standard'|'plus' };
export function TradingPortal(){
  const [identity,setIdentity] = useState<TradingIdentity>();
  const [failed,setFailed] = useState(false);
  const [draft,setDraft] = useState('');
  const [draftError,setDraftError] = useState('');
  const [loadError,setLoadError] = useState('');
  const draftHeading = useRef<HTMLHeadingElement>(null);
  function reviewDraft(text:string){
    setDraft(text);setDraftError('');
    requestAnimationFrame(()=>{draftHeading.current?.scrollIntoView({block:'start'});draftHeading.current?.focus({preventScroll:true})});
  }
  useEffect(()=>{
    const abort = new AbortController();
    document.title = 'Trading · Veyra AI';
    const options = { cache: 'no-store' as const, signal: abort.signal };
    async function init(){
      const response = await fetch('/api/config',options);
      if (!response.ok) throw Error();
      const config = await response.json();
      if (abort.signal.aborted) return;
      if (typeof config.scope !== 'string' || ['guest','offline'].includes(config.scope)) {
        location.replace('/login?return_to=%2Ftrading'); return;
      }
      // Billing details are optional; no server-funded entitlements are guessed.
      let tier: TradingIdentity['tier'] = 'free';
      try {
        const bill = await fetch('/api/billing',options);
        if (!bill.ok) throw Error();
        const data = await bill.json();
        if (data.loggedIn === true && ['standard','plus'].includes(data.tier)) tier = data.tier;
      } catch { if (!abort.signal.aborted) setLoadError('Account rates are unavailable. You can still use the simulated terminal and manual research.'); }
      if (!abort.signal.aborted) setIdentity({scope: 'veyra-v1-'+config.scope,username:typeof config.username==='string'?config.username:undefined,tier});
    }
    init().catch(()=>{if(!abort.signal.aborted)setFailed(true)});
    return ()=>abort.abort();
  },[]);
  const sendToChat = () => {
    if (!identity || !queueTradingDraft(identity.scope,draft)) {
      setDraftError('This draft could not be transferred securely to chat. You can select and copy it manually.'); return;
    }
    location.assign('/?workspace=trading-draft');
  };
  return <div className="tradingPortal">
    <header className="tradingPortalBar">
      <a className="tradingPortalBrand" href="/?page=home"><img src="/veyra-ai.png" width="35" height="35" alt=""/><span>Veyra <strong>Trading</strong><small>RESEARCH WORKSPACE</small></span></a>
      <nav aria-label="Trading navigation">
        <a className="soft" href="/"><ArrowLeft size={16}/> Back to chat</a>
        <a className="soft" href="/plugins"><Layers3 size={16}/> Plugins</a>
        {identity&&<a className="soft tradingPortalUser" href="/account"><UserRound size={16}/>{identity.username||'Account'}</a>}
      </nav>
    </header>
    <main className="tradingPortalMain">
      {identity ? <>
        <div className="tradingPortalTitle"><div className="tradingPortalTitleIcon"><ChartCandlestick size={26}/></div><div><span className="tradingPortalKicker">VEYRA FINANCE STUDIO</span><h1>Trading workspace</h1><p>Research stocks and currencies, compare cost-aware historical strategies, and stress-test hypothetical positions.</p></div></div>
        <div className="tradingPortalGuide" aria-label="Workspace capabilities">
          <article><ChartNoAxesCombined size={20}/><div><strong>Market research</strong><p>Load a CSV or use your own data key. No simulated prices are live.</p></div></article>
          <article><FlaskConical size={20}/><div><strong>Paper strategies</strong><p>Compare historical setups, stress-test gaps and costs, and keep a paper journal.</p></div></article>
          <article><ShieldCheck size={20}/><div><strong>No real orders</strong><p>Research only. No bank access, broker order execution or promised returns.</p></div></article>
        </div>
        {loadError&&<p className="tradingPortalNotice" role="status">{loadError}</p>}
        <div className="tradingPortalTools"><Markets key={identity.scope} suggestion="" scope={identity.scope} max={identity.tier==='plus'} ratesEnabled={identity.tier!=='free'} preview="" show={true} close={()=>location.assign('/')} ask={reviewDraft} embedded /></div>
        {draft&&<section className="tradingPortalDraft" aria-label="Review trading chat draft">
          <h2 ref={draftHeading} tabIndex={-1}>Review draft before opening chat</h2><p>Nothing has been sent to an AI. Check the text for personal financial information before transferring it to the chat composer. You still choose whether to send it and which model to use.</p>
          <label htmlFor="trading-chat-draft">Draft</label><textarea id="trading-chat-draft" value={draft} onChange={event=>{setDraft(event.target.value);setDraftError('')}} rows={7} maxLength={16000}/>
          {(draftError||draft.length>16000)&&<p role="alert">{draftError||'This draft is too long. Shorten it to 16,000 characters before transferring.'}</p>}
          <div className="tradingPortalDraftActions"><button type="button" className="soft" onClick={()=>{setDraft('');setDraftError('')}}>Discard</button><button type="button" className="solid" onClick={sendToChat} disabled={!draft.trim()||draft.length>16000}>Open in chat <ArrowRight size={16}/></button></div>
        </section>}
      </>:<div className="tradingPortalState" role={failed?'alert':'status'}>{failed?<><h1>Couldn’t open Trading.</h1><p>Check your connection and try again.</p><button className="soft" onClick={()=>location.reload()}>Retry</button></>:<>Opening Trading workspace…</>}</div>}
    </main>
    <footer className="tradingPortalFooter"><span>Veyra AI Studio · Educational research only</span><a href="/?page=privacy">Privacy</a><a href="/?page=terms">Terms</a></footer>
  </div>;
}
