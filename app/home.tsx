import { useEffect, useState } from 'react';
import { Download, X, ArrowRight, ArrowUpRight, ChartNoAxesCombined, UserRound, Blocks, CodeXml, Cpu, GitFork, Globe, KeyRound, Layers3, MessageCircle, ShieldCheck, Terminal } from 'lucide-react';
import { ProviderArt, providerArt } from './provider-art';
import { AccessChoices } from './access-choices';
import type { Brand } from './shared';

const projects = [
  {name:'Veyra Echo', repo:'Veyra-AI-Studio/Veyra-Echo', type:'COMMUNITY PROJECT · DISCORD', image:'/veyra-echo.png', art:'echo', desc:'An open-source Discord AI assistant. Explore its own setup and provider requirements.'},
  {name:'OpenAI Codex', repo:'openai/codex', type:'FEATURED · DEVELOPMENT', image:'', art:'code', desc:'An open-source coding agent. Explore the separate Codex project and its setup.'},
  {name:'Ollama', repo:'ollama/ollama', type:'FEATURED · LOCAL AI', image:'', art:'local', desc:'Run your downloaded models on a computer and connect a local server.'},
  {name:'MCP servers', repo:'modelcontextprotocol/servers', type:'FEATURED · EXTENSIONS', image:'', art:'mcp', desc:'Reference implementations of Model Context Protocol servers. Not auto-installed in Veyra.'},
] as const;

export function Home({brand,signin,signedIn,registration,error,hosted}:{brand:Brand;signin:string;signedIn:boolean;registration:boolean;error:boolean;hosted:boolean}){
  const enter=signedIn?'/':signin;
  const [localOffer,setLocalOffer]=useState(false);
  useEffect(()=>{
    if(signedIn||error) return;
    try { setLocalOffer(localStorage.getItem('veyra-local-offer-dismissed-v1')!=='1'); }
    catch { setLocalOffer(true); }
  },[signedIn,error]);
  function dismissLocalOffer(){
    setLocalOffer(false);
    try { localStorage.setItem('veyra-local-offer-dismissed-v1','1'); } catch {}
  }
  return <main className="studioHome">
    <section className="studioHero">
      <div className="studioCopy">
        <span className="studioTag"><i/> VEYRA STUDIO / OPEN SOURCE</span>
        <h1>Your AI.<br/><em>Made simple.</em></h1>
        <p>Chat, create and explore models in one workspace. Start with free on-device chat, or sign in to your existing Veyra account.</p>
        <div className="studioActions">
          <a className="enterBtn" href="/?studio=chat">Open Veyra Studio <ArrowRight size={19}/></a>
          {error?<button className="studioSecondary" onClick={()=>location.reload()}>Retry Cloud connection <ArrowRight size={17}/></button>:<a className="studioSecondary" href={enter} target="_top">{signedIn?'Open classic workspace':hosted?'Sign in with ChatGPT':'Sign in to Veyra Cloud'} <ArrowRight size={17}/></a>}
          {!signedIn&&registration&&<a className="studioSecondary" href="/register">Create account <ArrowRight size={17}/></a>}
          <a className="studioSecondary" href="/?page=download">Download Veyra Local <ArrowUpRight size={15}/></a>
        </div>
        <div className="studioTrust"><ShieldCheck size={16}/> Bring your own key <span>·</span> <Cpu size={16}/> On-device options <span>·</span> MIT licensed</div>
      </div>
      <div className="studioVisual" aria-hidden="true">
        <div className="studioAurora"/><div className="studioOrbit"/><div className="studioOrbit second"/><img src={brand.logo||'/veyra-ai.png'} alt="" className="studioOrb"/>
        <div className="floatPanel floatTop"><Spark/><span><strong>Connect</strong><small>Choose your model</small></span></div>
        <div className="floatPanel floatBottom"><CodeXml size={21}/><span><strong>Build</strong><small>Code workspace</small></span></div>
        <span className="studioVisualLabel"><i/> YOUR WORKSPACE. YOUR MODELS.</span>
      </div>
    </section>
    <AccessChoices signin={signin} signedIn={signedIn} registration={registration} hosted={hosted} error={error} />
    <section className="studioSection"><div className="sectionHeading"><div><span className="studioEyebrow">NEW / CREATIVE STUDIO</span><h2>Make Veyra your own.</h2><p>A focused workspace for chat, writing, characters, image creation and model comparison. Choose a tool from Studio’s organized menu.</p></div><a href="/?studio=chat">Try it without an account <ArrowRight size={15}/></a></div><div className="featureGallery">{[["Private chat","Chat in your language, with optional read-aloud.","chat"],["Characters & writing","Build fictional personas and write original stories.","characters"],["Compare models","Compare responses to the same question.","compare"],["Image Studio","Design and edit images in your browser.","design"]].map(([name,desc,mode])=><a className="featureTile" key={mode} href={"/?studio="+mode}><MessageCircle size={22}/><strong>{name}</strong><span>{desc}</span><ArrowUpRight size={15}/></a>)}</div></section>
    <section className="studioSection" id="providers">
      <div className="sectionHeading"><div><span className="studioEyebrow">01 / CONNECT</span><h2>Pick your intelligence.</h2><p>Bring a compatible provider key; select a model your account can access. Local servers need no provider subscription.</p></div><a href={enter}>Open workspace <ArrowRight size={15}/></a></div>
      <div className="providerGallery">{providerArt.map((p,i)=><a key={p.name} className="providerTile" href={signedIn?'/?workspace=providers&provider='+i:signin.replace(/return_to=.*/, 'return_to='+encodeURIComponent('/?workspace=providers&provider='+i))}><ProviderArt index={i}/><div><strong>{p.name}</strong><small>{p.detail}</small></div><ArrowUpRight size={16}/></a>)}</div>
      <p className="studioFinePrint"><KeyRound size={14}/> Provider keys and charges are separate from Veyra; ChatGPT plans do not include API access. Provider artwork is illustrative, not official logos.</p>
    </section>
    <section className="studioSection">
      <div className="sectionHeading"><div><span className="studioEyebrow">02 / WORKSPACE</span><h2>More than a chat box.</h2></div></div>
      <div className="featureGallery">
        {[['Chat', 'Write, plan, and brainstorm.', MessageCircle,'chat'],['Code', 'Build, debug, and review snippets with coding models.', CodeXml,'code'],['Models', 'Browse local and hosted models.', Layers3,'providers'],['Plugins', 'Review extension metadata and link GitHub repositories.', Blocks,'plugins'],['Trading','Market research, practice portfolios and strategy drafts.',ChartNoAxesCombined,'trading'],['Account','Manage your account, access and usage.',UserRound,'account']].map(([name,desc,Icon,section]:any)=><a key={name} className="featureTile" href={['plugins','trading','account'].includes(section)&&!hosted?'/'+section:signedIn?'/?workspace='+section:signin.replace(/return_to=.*/, 'return_to='+encodeURIComponent('/?workspace='+section))}><Icon size={22}/><strong>{name}</strong><span>{desc}</span><ArrowUpRight size={15}/></a>)}
      </div>
    </section>
    <section className="studioSection">
      <div className="sectionHeading"><div><span className="studioEyebrow">03 / DISCOVER</span><h2>Explore real projects.</h2><p>A curated collection of public open-source projects from the ecosystem. Illustrations are not screenshots or usage rankings.</p></div><a href="https://github.com/topics/artificial-intelligence" target="_blank" rel="noreferrer">Explore GitHub <ArrowUpRight size={15}/></a></div>
      <div className="projectGallery">{projects.map(p=><a key={p.repo} className="projectTile" href={'https://github.com/'+p.repo} target="_blank" rel="noreferrer"><div className={'projectIllustration '+p.art}>{p.image?<img src={p.image} alt=""/>:p.art==='code'?<><Terminal size={44}/><span>~/workspace<br/>$ codex</span></>:p.art==='local'?<><Cpu size={44}/><span>LOCAL MODEL<br/>READY TO RUN</span></>:<><Blocks size={44}/><span>CLIENT<br/>SERVER</span></>}</div><div><small>{p.type}</small><h3>{p.name} <ArrowUpRight size={16}/></h3><p>{p.desc}</p><span className="projectRepo"><GitFork size={13}/> {p.repo}</span></div></a>)}</div>
    </section>
    {localOffer&&!signedIn&&!error&&<aside className="localOffer" aria-label="Veyra Local download" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();dismissLocalOffer();}}}>
      <div className="localOfferIcon"><Download size={19} aria-hidden="true"/></div>
      <div className="localOfferBody"><strong>Prefer to work locally?</strong><p>Run Veyra on your device. No account required.</p></div>
      <a className="localOfferAction" href="/?page=download" onClick={dismissLocalOffer}>Download Veyra Local <ArrowRight size={15} aria-hidden="true"/></a>
      <button type="button" className="localOfferClose" onClick={dismissLocalOffer} aria-label="Dismiss local download reminder"><X size={19} aria-hidden="true"/></button>
    </aside>}
    {!signedIn&&<p className="studioFinePrint studioLegal">By signing in, you agree to the <a href="/?page=terms">Terms</a> and acknowledge the <a href="/?page=privacy">Privacy Policy</a>.</p>}
  </main>
}
function Spark(){return <Globe size={21}/>}
