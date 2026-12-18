"use client";
import {useState,useEffect} from 'react';
import {Check,Star,Layers3,Sparkles,Settings2,LoaderCircle,ShieldCheck,Eye,CloudOff} from 'lucide-react';
import {initial,type Account,type Tier,type Item,type Paid,names,tiers,dollars} from './plans';
import {Modal} from './parts';

export function usePlans(){
  const [account,set]=useState<Account>(initial),[items,setItems]=useState<Item[]>([]);
  const [problem,report]=useState(""),[libraryError,issue]=useState(""),[preview,previewAs]=useState<Tier|null>(null);
  const tier=account.admin&&preview?preview:account.tier;
  const [profileId,choose]=useState("");
  const profile=items.filter(v=>v.kind==='profile').slice(0,tier==='pro'?1:tier==='max'?10:0).find(v=>v.id===profileId);
  async function refresh(sync=false){
    try{
      const r=await fetch('/api/billing'+(sync?'?refresh=1':''),{cache:'no-store'});
      if(!r.ok)throw Error();
      const data=await r.json() as Account;
      set(data);report("");
      return data;
    }catch{report("Couldn’t check your plan. Try refreshing.");return null}
  }
  useEffect(()=>{
    const onFocus=()=>{void refresh()};
    const timer=setInterval(()=>{if(document.visibilityState==="visible")onFocus()},180000);
    void refresh(new URLSearchParams(location.search).has("plans"));
    window.addEventListener('focus',onFocus);
    return ()=>{clearInterval(timer);window.removeEventListener('focus',onFocus)};
  },[]);
  useEffect(()=>{
    let valid=true;
    setItems([]);issue("");choose("");
    if(tier!=='free')fetch('/api/library',{cache:'no-store',headers:preview?{'x-plan-preview':preview}:{}}).then(async r=>{
      if(!r.ok)throw Error();
      const data=await r.json() as {items:Item[]};
      if(valid)setItems(data.items);
    }).catch(()=>{if(valid)issue("Couldn’t load your saved tools. Try refreshing.")});
    return ()=>{valid=false}
  },[tier,preview]);
  return {account,items,setItems,preview,previewAs,tier,profile,choose,problem,libraryError,refresh};
}

const features={
  free:['Unlimited on-device chat','9 built-in prompts','Saved replies and chat history','Text and code attachments'],
  pro:['Everything in Free','25 personal prompts','1 custom assistant profile','Tools synced across devices','Individual chat exports'],
  max:['Everything in Pro','100 personal prompts','10 custom assistant profiles','Export all chats at once']
};
const labels={free:'Explore everyday ideas.',pro:'Make repeat tasks easier.',max:'Switch between projects.'};
const icons={free:Layers3,pro:Sparkles,max:Star};
type State=ReturnType<typeof usePlans>;
export function Plans({state,brand,close,result,alert}:{state:State;brand:string;result:string;close:()=>void;alert:(s:string)=>void}){
  const {account:a,preview,previewAs,refresh,problem}=state;
  const [edit,setEdit]=useState(false),[prices,update]=useState({pro:(a.prices.pro/100).toFixed(2),max:(a.prices.max/100).toFixed(2)});
  const [loading,setLoading]=useState(""),[error,setError]=useState("");
  useEffect(()=>{if(!edit)update({pro:(a.prices.pro/100).toFixed(2),max:(a.prices.max/100).toFixed(2)})},[a.prices.pro,a.prices.max,edit]);
  async function act(what:Paid|'portal'|'pricing'){
    if(loading)return;
    setLoading(what);setError('');
    try{
      const action=what==='pricing'?{action:what,pro:Math.round(+prices.pro*100),max:Math.round(+prices.max*100)}:what==='portal'?{action:what}:{action:'checkout',tier:what,amount:a.prices[what]};
      const r=await fetch('/api/billing',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(action)});
      const data=await r.json() as {error?:string;url?:string};
      if(!r.ok)throw Error(data.error||'Please try again.');
      if(what==='pricing'){await refresh();setEdit(false);alert('Monthly prices saved');return}
      if(!data.url||!/^https:\/\/(billing|checkout)\.stripe\.com\//.test(data.url))throw Error('Couldn’t open Stripe.');
      location.assign(data.url);
    }catch(e){setError(e instanceof Error?e.message:'Try again later.')}
    finally{setLoading("")}
  }
  const previewPlan=(t:Tier|null)=>{previewAs(t);alert(t?'Previewing '+names[t]+' · No charge':'Preview ended');close()};
  function button(t:Tier){
    if(t===a.tier)return <button type="button" className="tier-action selected" onClick={close}><Check size={16}/>Current plan</button>;
    if(!a.available)return a.admin?<button type="button" className="tier-action" onClick={()=>previewPlan(t)}><Eye size={16}/>Preview {names[t]}</button>:<span className="tier-action soon">Coming soon</span>;
    if(!a.loggedIn)return <a className="tier-action" href={a.signin} target="_top">Sign in to upgrade</a>;
    const manage=a.managed||t==='free';
    return <button type="button" disabled={!!loading||a.issue} className="tier-action" onClick={()=>act(manage?'portal':t)}>
      {loading===(manage?'portal':t)&&<LoaderCircle size={16} className="spin"/>}{manage?'Manage in Stripe':'Get '+names[t]}
    </button>
  }
  return <Modal title={edit?'Manage plans':brand+' plans'} close={close}>
    {edit?<form className="form" onSubmit={e=>{e.preventDefault();act('pricing')}}>
      <h3>Monthly prices in USD</h3>
      <div className="price-inputs">{(['pro','max'] as const).map(t=><label key={t}>{names[t]}
        <input type="number" min=".50" max="999.99" step=".01" required value={prices[t]} onChange={e=>update({...prices,[t]:e.target.value})}/>
      </label>)}</div>
      <p className="small">Changes apply to future checkouts. Existing memberships keep their original price until the customer changes plans.</p>
      <div className="info"><strong>Stripe setup</strong>
        <p>{a.webhook?'Webhook signing secret saved.':'Webhook signing secret required.'} {a.available?(a.test?'Test checkout is available to the owner.':'Checkout enabled.'):'Checkout is off. Complete Stripe activation and save a restricted key as STRIPE_SECRET_KEY in hosting secrets, then restart.'}</p>
        <p><a href="https://dashboard.stripe.com/" target="_blank" rel="noreferrer">Stripe Dashboard</a></p></div>
      <div className="row space"><button className="plain" type="button" onClick={()=>{setEdit(false);setError("")}}>Back to plans</button><button className="solid" disabled={!!loading}>Save prices</button></div>
      {error&&<p className="error">{error}</p>}
    </form>:<div className="plans-body">
      <div className="plan-intro"><h3>Choose your plan</h3><p>Start free and add more ways to personalize {brand}.</p></div>
      {(a.issue||problem)&&<div className="billing-note">{problem||'Unable to verify the latest payment status.'} <button onClick={()=>refresh(true)}>Refresh</button></div>}
      {result==='success'&&!a.issue&&<div className="billing-note">{a.tier!=='free'?names[a.tier]+' is active.':<>Waiting for Stripe to confirm payment. <button onClick={()=>refresh(true)}>Check status</button></>}</div>}
      {result==='cancel'&&<div className="billing-note">You left checkout. Your plan hasn’t changed.</div>}
      {a.test&&<div className="billing-note">Stripe test mode · Only the owner can test checkout.</div>}
      {a.managed&&<div className="billing-note row space"><span>{a.tier==='free'?'Check your payment details.':(a.cancel?'Access ends ':'Current period ends ')+new Date(a.end*1000).toLocaleDateString()}</span><button disabled={!!loading} onClick={()=>act('portal')}>Manage billing</button></div>}
      <div className="tiers">{tiers.map(t=>{
        const Icon=icons[t];
        return <section key={t} className={'tier '+t}>
          <div className="tier-title"><Icon size={21}/><h3>{names[t]}</h3>{t==='pro'&&<span>Recommended</span>}</div>
          <p className="tier-desc">{labels[t]}</p>
          <div className="price">{t==='free'?'$0':dollars(a.prices[t])}<small>/ month</small></div>
          {button(t)}
          <ul>{features[t].map(f=><li key={f}><Check size={15}/>{f}</li>)}</ul>
        </section>
      })}</div>
      {error&&<p className="error" role="alert">{error}</p>}
      <div className="plan-hint">{a.available?<ShieldCheck size={17}/>:<CloudOff size={17}/>}<span>{a.available?'Paid plans renew monthly in USD. View invoices, switch plans or cancel in Stripe.':'Free is available now. Paid checkout hasn’t opened yet.'} All plans use the same on-device AI.</span></div>
      {!a.loggedIn&&!a.available&&a.signin&&<div className="plan-owner"><a href={a.signin} target="_top">Sign in</a></div>}
      {a.admin&&<div className="plan-owner"><button onClick={()=>setEdit(true)}><Settings2 size={16}/>Manage plans</button>
        {preview&&<button onClick={()=>previewPlan(null)}>Exit {names[preview]} preview</button>}
        {a.available&&!preview&&<><button onClick={()=>previewPlan('pro')}>Preview Pro</button><button onClick={()=>previewPlan('max')}>Preview Max</button></>}
      </div>}
    </div>}
  </Modal>
}
