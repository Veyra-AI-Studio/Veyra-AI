import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, ChartNoAxesCombined, Cloud, CreditCard, Download, Gauge, Layers3, LockKeyhole, LogOut, RefreshCw, Settings2, ShieldCheck, UserRound } from 'lucide-react';
import { AccountBilling } from './account-billing';
import { groupProviders, listProviders } from './hosted-test';
import { dollars, limits, names, tiers, type Account, type Tier } from './plans';
import { cloudWorkspaceUrl } from './shared';

type Quota = { used: number; max: number; remaining: number; resetAt: number };
type CloudUsage = { minute: Quota; day: Quota; outputTokensPerReply: number };
type TestUsage = { minute: Quota; day: Quota; estimatedCostMicros: Quota; outputTokensPerRequest: number };
type Identity = { scope: string; username?: string; admin?: boolean; cloud?: boolean; usage?: CloudUsage | null };
type TestAccess = { status: 'enabled' | 'not-enabled' | 'unavailable'; models: ReturnType<typeof groupProviders>; usage?: TestUsage };
type State = { identity: Identity; billing?: Account; test: TestAccess };
const emptyTest = (status: TestAccess['status']): TestAccess => ({status, models: []});
const login = '/login?return_to=%2Faccount';
const quota = (v: unknown): v is Quota => {
  if (!v || typeof v !== 'object') return false;
  const q = v as Quota;
  return [q.used, q.max, q.remaining, q.resetAt].every(n => Number.isSafeInteger(n) && n >= 0)
    && q.max > 0 && q.remaining === Math.max(0, q.max - q.used)
    && q.resetAt <= 8_640_000_000_000_000;
};
function validUsage(data: unknown, test: true): data is TestUsage;
function validUsage(data: unknown, test: false): data is CloudUsage;
function validUsage(data: unknown, test: boolean) {
  if (!data || typeof data !== 'object') return false;
  const v = data as TestUsage & CloudUsage;
  const cap = test ? v.outputTokensPerRequest : v.outputTokensPerReply;
  return quota(v.minute) && quota(v.day) && (!test || quota(v.estimatedCostMicros))
    && Number.isSafeInteger(cap) && cap > 0;
}
function readablePlan(data: unknown): Account | undefined {
  if (!data || typeof data !== 'object') return;
  const account = data as Account;
  if (account.loggedIn !== true || !tiers.includes(account.tier) || typeof account.managed !== 'boolean'
    || typeof account.available !== 'boolean' || typeof account.issue !== 'boolean' || typeof account.test !== 'boolean'
    || !Number.isSafeInteger(account.end) || account.end < 0 || account.end > 8_640_000_000_000
    || !account.prices || ![account.prices.standard, account.prices.plus].every(n => Number.isSafeInteger(n) && n > 0)) return;
  return account;
}
async function get(path: string, signal: AbortSignal) {
  return fetch(path,{cache:'no-store',credentials:'same-origin',redirect:'error',signal});
}
function signedOut(data: Identity) { return data.scope === 'guest'; }
function localOnly(data: Identity) { return ['local','offline'].includes(data.scope); }
const resetAt = (ms: number) => new Date(ms).toISOString().replace('T',' ').slice(0,16) + ' UTC';
const asUSD = (micros: number) => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:6}).format(micros/1_000_000);
function QuotaMeter({label,value,money=false}:{label:string;value:Quota;money?:boolean}) {
  const format = money ? asUSD : (v:number)=>v.toLocaleString();
  return <div className="accountQuotaMeter"><div className="accountRow"><strong>{label}</strong><span><b>{format(value.remaining)}</b> remaining</span></div>
    <progress value={Math.min(value.used,value.max)} max={value.max} aria-label={label+' reserved'}/>
    <small>{format(value.used)} reserved of {format(value.max)} · resets {resetAt(value.resetAt)}</small>
  </div>;
}
const planFeatures = (tier:Tier) => ({prompts:limits[tier].prompt,profiles:limits[tier].profile});
export function AccountPortal() {
  const [state, setState] = useState<State>();
  const [error, setError] = useState(false);
  const [loading,setLoading] = useState(true);
  const pending = useRef<AbortController | null>(null);
  const refresh = useCallback(async()=>{
    pending.current?.abort();
    const controller = new AbortController();pending.current=controller;
    const {signal} = controller;
    setError(false); setLoading(true);
    try{
      const config = await get('/api/config?usage=1',signal);
      if (!config.ok) throw Error();
      const data = await config.json() as Identity;
      if (signal.aborted) return;
      if (!data || typeof data.scope !== 'string' || !data.scope) throw Error();
      if (signedOut(data)) { location.replace(login); return; }
      const identity: Identity = {scope:data.scope,
        username: typeof data.username === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(data.username) ? data.username : undefined,
        admin:data.admin===true, cloud:data.cloud===true,
        usage:validUsage(data.usage,false)?data.usage:undefined};
      if (localOnly(data)) { setState({identity,test:emptyTest('not-enabled')}); return; }
      const [billing,test] = await Promise.all([
        get('/api/billing',signal).then(async r=>r.ok?readablePlan(await r.json()):undefined).catch(()=>undefined),
        get('/api/test-providers?usage=1',signal).then(async r=>{
          if (r.status===403) return emptyTest('not-enabled');
          if (!r.ok) return emptyTest('unavailable');
          const v=await r.json(),models=groupProviders(listProviders(v));
          return {status:'enabled',models,usage:validUsage(v.usage,true)?v.usage:undefined} as TestAccess;
        }).catch(()=>emptyTest('unavailable')),
      ]);
      if (!signal.aborted) setState({identity,billing,test});
    }catch{ if (!signal.aborted) { setState(undefined); setError(true); } }
    finally{ if (!signal.aborted) setLoading(false); }
  },[]);
  useEffect(()=>{
    document.title='Account · Veyra AI';void refresh();
    return()=>pending.current?.abort();
  },[refresh]);
  const who=state?.identity, local=!!who&&localOnly(who);
  return <div className="accountPortal">
    <header className="accountPortalHeader">
      <a className="accountPortalBrand" href={local?'/':'/?page=home'}><img src="/veyra-ai.png" alt="" width="38" height="38"/><span>Veyra <strong>{local?'Local':'Account'}</strong><small>{local?'ON YOUR DEVICE':'CLOUD WORKSPACE'}</small></span></a>
      <nav aria-label="Account navigation"><a href="/"><ArrowLeft size={17}/> Workspace</a>{!local&&<><a href="/plugins"><Layers3 size={17}/> Plugins</a><a href="/trading"><ChartNoAxesCombined size={17}/> Trading</a></>}{!local&&who&&<form action="/logout" method="post"><button type="submit"><LogOut size={16}/> Sign out</button></form>}</nav>
    </header>
    <main className="accountPortalMain">
      <div className="accountPortalTitle"><span className="accountEyebrow"><UserRound size={15}/> YOUR WORKSPACE</span><h1>My account</h1><p>Manage your workspace identity, check your access and understand your usage.</p></div>
      {loading && !state ? <div className="accountState" role="status">Checking your account…</div> : error ? <div className="accountState" role="alert"><h2>We couldn’t open your account.</h2><p>Check your connection and try again.</p><button onClick={refresh} className="accountPrimary"><RefreshCw size={17}/> Retry</button></div> : state && (
        local ? <section className="accountHero"><span className="accountHeroIcon"><Cloud size={28}/></span><div><h2>Veyra Local</h2><p>No cloud account is needed. Your local chats, settings and model keys are separate from your Veyra Cloud account.</p><a className="accountPrimary" href={cloudWorkspaceUrl} target="_blank" rel="noopener noreferrer">Open Veyra Cloud <ArrowUpRight size={17}/></a></div></section> :
        <><section className="accountHero"><span className="accountHeroIcon"><UserRound size={30} /></span><div className="accountIdentityBlock"><span className="accountEyebrow">Signed in</span><h2>{state.identity.username || 'Veyra account'}</h2><p>{state.identity.admin ? 'Workspace administrator' : 'Workspace member'} · Cloud account</p></div><span className="accountBadge"><BadgeCheck size={16}/> Verified session</span></section>
        <div className="accountPortalGrid">
          <section className="accountPanel"><div className="accountPanelHeading"><span className="accountGlyph"><CreditCard size={21}/></span><div><h2>Membership</h2><p>Your currently reported Veyra plan.</p></div></div>
              {state.billing ? <><div className="accountPlanBadge">{names[state.billing.tier]}{state.billing.test && ' · test mode'}</div>
                {state.billing.issue ? <p role="status">Billing could not be refreshed. This is the last reported plan.</p> : <p>{state.billing.tier==='free'?'No paid membership is active.':'A paid membership is reported as active.'}</p>}
                {state.billing.tier!=='free'&&state.billing.end>0&&<p>Current membership period ends {new Date(state.billing.end*1000).toLocaleDateString()}.</p>}
                <dl className="accountFacts"><div><dt>Custom saved prompts</dt><dd>{planFeatures(state.billing.tier).prompts}</dd></div><div><dt>Saved profiles</dt><dd>{planFeatures(state.billing.tier).profiles}</dd></div><div><dt>Included provider tokens</dt><dd>Not a tracked balance</dd></div></dl>
                {state.billing.managed&&<AccountBilling/>}
                {(state.billing.available||state.billing.managed)&&<details className="accountDetails"><summary>Compare configured membership limits</summary>
                  <dl className="accountPlans">{tiers.map(t=><div key={t}><dt>{names[t]}{t===state.billing?.tier?' (your plan)':''}</dt><dd>{planFeatures(t).prompts} prompts · {planFeatures(t).profiles} profiles{state.billing?.available&&t!=='free'? ' · '+dollars(state.billing.prices[t])+'/month':''}</dd></div>)}</dl>
                  <p>These limits describe Veyra workspace features, not free API tokens or provider credits.</p></details>}
              </>:<p className="accountNotice" role="status">Membership status is unavailable right now. No plan or balance has been assumed.</p>}
            </section>
          <section className="accountPanel"><div className="accountPanelHeading"><span className="accountGlyph"><Gauge size={21}/></span><div><h2>Usage & limits</h2><p>Live, personal counters when access is configured.</p></div><button type="button" className="accountIconButton" onClick={refresh} disabled={loading} aria-label="Refresh account usage"><RefreshCw size={18}/></button></div>
            <div className="accountRow"><strong>Free provider tokens</strong><span className="accountPill">Not tracked</span></div>
            <p>Veyra does not issue a universal free-token balance. Model providers set their own token prices, credits and quotas.</p>
            {state.identity.cloud ? <div className="accountUsageGroup"><div className="accountRow"><strong>Hosted cloud requests</strong><span className="accountPill available">Configured</span></div>
              {state.identity.usage?<><QuotaMeter label="Daily requests" value={state.identity.usage.day}/><QuotaMeter label="Per-minute requests" value={state.identity.usage.minute}/><small>Normal non-agent cloud replies request a maximum of {state.identity.usage.outputTokensPerReply.toLocaleString()} output tokens; this is not a free credit allocation. Request counters include hosted tests.</small></>:<p>Cloud request counters are temporarily unavailable.</p>}
            </div>:<div className="accountUsageGroup"><div className="accountRow"><strong>Standard hosted cloud chat</strong><span className="accountPill">Not enabled</span></div><small>Availability depends on the server and your account, not membership alone.</small></div>}
            <small role="status">{loading?'Refreshing…':'Actual upstream token charges are not shown here.'}</small>
          </section>
          <section className="accountPanel accountWide"><div className="accountPanelHeading"><span className="accountGlyph"><ChartNoAxesCombined size={21}/></span><div><h2>Hosted model testing</h2><p>Administrator-approved access and conservative request reservations.</p></div><span className={'accountPill '+(state.test.status==='enabled'&&state.test.models.length?'available':'')}>{state.test.status==='enabled'?(state.test.models.length?'Approved':'No models configured'):state.test.status==='not-enabled'?'Not enabled':'Unavailable'}</span></div>
            {state.test.status==='enabled'?<><div className="accountTestGrid">
              <div>{state.test.usage?<><QuotaMeter label="Daily test requests" value={state.test.usage.day}/><QuotaMeter label="Per-minute test requests" value={state.test.usage.minute}/><QuotaMeter label="Estimated daily cost reservation" value={state.test.usage.estimatedCostMicros} money/><small>Each request has a {state.test.usage.outputTokensPerRequest.toLocaleString()} output-token cap.</small></>:<p>Personal reservation counters are unavailable. No zero usage has been assumed.</p>}</div>
              <div><strong>Approved model providers ({state.test.models.length})</strong>{state.test.models.length?<ul className="accountProviderList">{state.test.models.map(p=><li key={p.id}><span>{p.label}</span><small>{p.models.length} {p.models.length===1?'model':'models'}</small></li>)}</ul>:<p>No hosted models are currently configured for testing.</p>}</div>
            </div><p className="accountNotice"><ShieldCheck size={17}/> Reservations are estimates, may count failed attempts and are not refunds or available money. Shared and upstream limits can prevent additional requests. Server-held keys are never displayed.</p></>:<p>{state.test.status==='not-enabled'?'Hosted testing is limited to individually approved accounts.':'The hosted test access service could not be checked. Try refreshing later.'}</p>}
            <a className="accountSecondary" href="/?workspace=providers">Provider settings <ArrowRight size={16}/></a>
          </section>
          <section className="accountPanel"><div className="accountPanelHeading"><span className="accountGlyph"><LockKeyhole size={21}/></span><div><h2>Privacy & settings</h2><p>Keep your identity and workspace under your control.</p></div></div>
            <p>Your sign-in username is separate from your editable workspace display name. Chats and attachments are stored in this browser; a selected cloud provider may receive your prompt and attachments when you send a message.</p>
            <a className="accountResource" href="/?workspace=settings"><Settings2 size={18}/> Workspace settings <ArrowRight size={16}/></a>
            <a className="accountResource" href="/?page=privacy"><ShieldCheck size={18}/> Privacy policy <ArrowRight size={16}/></a>
            <a className="accountResource" href="/?page=terms">Terms of service <ArrowRight size={16}/></a>
          </section>
          <section className="accountPanel"><div className="accountPanelHeading"><span className="accountGlyph"><Download size={21}/></span><div><h2>Veyra Local</h2><p>A separate desktop workspace without a Veyra sign-in.</p></div></div>
            <p>Use on-device models or connect your own API key. Download Veyra Local for a compatible desktop computer; your cloud account is optional and does not sync local data.</p>
            <a className="accountPrimary" href="/?page=download"><Download size={17}/> Get Veyra Local <ArrowRight size={16}/></a>
          </section>
        </div></>
      )}
    </main>
    <footer className="accountPortalFooter"><span>Veyra AI Studio</span><a href={local?cloudWorkspaceUrl+'?page=privacy':'/?page=privacy'}>Privacy</a><a href={local?cloudWorkspaceUrl+'?page=terms':'/?page=terms'}>Terms</a><a href={local?cloudWorkspaceUrl+'?page=status':'/?page=status'}>Status</a></footer>
  </div>;
}
