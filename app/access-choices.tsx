import { ArrowRight, Cloud, Download, Monitor, ShieldCheck, Smartphone } from 'lucide-react';

export function AccessChoices({signin,signedIn,registration,hosted=false,error=false}:{
  signin:string;signedIn:boolean;registration:boolean;hosted?:boolean;error?:boolean
}) {
  return <section className="accessChoices" id="access" aria-labelledby="accessHeading">
    <div className="accessChoicesHeading"><span className="studioEyebrow">CHOOSE YOUR WORKSPACE</span><h2 id="accessHeading">Two ways to use Veyra.</h2><p>Cloud and Local are independent. Signing in to Cloud does not transfer local chats, API keys or browser settings.</p></div>
    <div className="accessChoiceGrid">
      <article className="accessChoiceCard cloud">
        <div className="accessChoiceHeader"><span className="accessChoiceIcon" aria-hidden="true"><Cloud size={26}/></span><span className="accessChoiceBadge">ACCOUNT REQUIRED</span></div>
        <h3>Veyra Cloud</h3>
        <p>Open the hosted AI workspace on your web browser. No downloads needed.</p>
        <ul><li><Smartphone size={17} aria-hidden="true"/> Browser access on computers, iOS and Android</li><li><ShieldCheck size={17} aria-hidden="true"/> Sign in with your Veyra account</li><li><Cloud size={17} aria-hidden="true"/> Available models and limits depend on server settings</li></ul>
        <div className="accessChoiceActions">
          {error?<button type="button" className="accessPrimary" onClick={()=>location.reload()}>Retry connection <ArrowRight size={17}/></button>:<a className="accessPrimary" href={signedIn?'/':signin}>{signedIn?'Open Cloud workspace':hosted?'Sign in with ChatGPT':'Sign in to Cloud'} <ArrowRight size={17}/></a>}
          {!error&&!signedIn&&registration&&!hosted&&<a className="accessSecondary" href="/register">Create account <ArrowRight size={15}/></a>}
        </div>
        <p className="accessChoiceState">{error?'Cloud availability could not be checked. Try again or download Local below.':signedIn?'Your Cloud account is active.':registration&&!hosted?'New accounts can be created. An invitation may be required.':hosted?'Use the configured sign-in provider to continue.':'Registration is currently closed. Existing members can sign in.'}</p>
        <small>Provider API keys, quotas and charges are separate from your Veyra account.</small>
      </article>
      <article className="accessChoiceCard local">
        <div className="accessChoiceHeader"><span className="accessChoiceIcon" aria-hidden="true"><Monitor size={26}/></span><span className="accessChoiceBadge">NO ACCOUNT REQUIRED</span></div>
        <h3>Veyra Local</h3>
        <p>Run supported downloaded models on your own computer. Local chats stay on this device unless you send them to a selected remote provider.</p>
        <ul><li><Download size={17} aria-hidden="true"/> Desktop EXE or ZIP download</li><li><Monitor size={17} aria-hidden="true"/> Windows, macOS and Linux desktop setup</li><li><ShieldCheck size={17} aria-hidden="true"/> Account-free; optional separate Cloud sign-in</li></ul>
        <div className="accessChoiceActions"><a className="accessPrimary" href="/?page=download">Get Veyra Local <Download size={17}/></a></div>
        <p className="accessChoiceState">On a phone or tablet? Use the Cloud web workspace instead.</p>
        <small>The first model download needs internet. Connected providers have their own credentials and costs.</small>
      </article>
    </div>
  </section>
}
