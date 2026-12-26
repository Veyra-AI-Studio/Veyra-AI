import { useEffect,useState } from 'react';
import { ArrowLeft,ArrowUpRight,Blocks,UserRound,LogOut,ChartNoAxesCombined } from 'lucide-react';
import { Plugins } from './plugins';

type Identity={scope:string;username?:string};
export function PluginPortal(){
  const [identity,setIdentity]=useState<Identity>();
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    let live=true;
    document.title='Plugins · Veyra AI';
    fetch('/api/config',{cache:'no-store'}).then(async r=>{
      if(!r.ok)throw Error('Unable to open Plugins');
      const data=await r.json();
      if(!live)return;
      if(typeof data.scope!=='string'||['guest','offline'].includes(data.scope)){location.replace('/plugins/login');return}
      setIdentity({scope:data.scope,username:typeof data.username==='string'?data.username:undefined});
    }).catch(()=>{if(live)setFailed(true)});
    return ()=>{live=false};
  },[]);
  return <div className="pluginPortal">
    <header className="pluginPortalBar">
      <a className="pluginPortalBrand" href="/?page=home"><img src="/veyra-ai.png" width="35" height="35" alt=""/><span>Veyra <strong>Plugins</strong><small>WORKSPACE / PREVIEW</small></span></a>
      <nav aria-label="Plugins navigation"><a href="/" className="soft"><ArrowLeft size={15}/> Back to Veyra</a><a href="https://github.com/Veyra-AI-Studio/Veyra-Plugins" target="_blank" rel="noreferrer" className="soft">Developer SDK <ArrowUpRight size={14}/></a>
      {identity&&<><a href="/trading" className="soft"><ChartNoAxesCombined size={15}/> Trading</a><a href="/account" className="soft">Account</a><span className="pluginPortalAccount"><UserRound size={15}/> {identity.username||'Signed in'}</span><form action="/plugins/logout" method="post"><button className="soft" type="submit"><LogOut size={15}/> Sign out</button></form></>}</nav>
    </header>
    <main className="pluginPortalMain">
      {identity?<><div className="pluginPortalTitle"><Blocks size={27}/><div><h1>Plugins workspace</h1><p>Import, review and organize extensions and repositories in one place.</p></div></div><Plugins key={identity.scope} scope={'veyra-v1-'+identity.scope}/></>:failed?<div className="pluginPortalState" role="alert"><h1>Couldn't open Plugins.</h1><p>Check your connection and try again.</p><button className="solid" onClick={()=>location.reload()}>Retry</button></div>:<div className="pluginPortalState" role="status">Opening Plugins workspace…</div>}
    </main>
    <footer className="pluginPortalFooter"><span>Veyra AI Studio · Plugin metadata preview</span><a href="/?page=privacy">Privacy</a><a href="/?page=terms">Terms</a></footer>
  </div>;
}
