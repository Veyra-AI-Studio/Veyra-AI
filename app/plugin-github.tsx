import {useState} from 'react';
import { ArrowUpRight,GitFork,Link2,Star,Trash2 } from 'lucide-react';
import {loadRepositoryLinks,lookupPublicRepository,repositoryRef} from './plugin-repositories.mjs';

export function PluginGithub({scope}:{scope:string}){
  const key=scope+'-plugin-github-links-v1';
  const [links,setLinks]=useState(()=>{try{return loadRepositoryLinks(localStorage.getItem(key)||'[]')}catch{return []}});
  const [input,setInput]=useState('');
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState('');
  function save(next:typeof links,message:string){
    try{localStorage.setItem(key,JSON.stringify(next));setLinks(next);setStatus(message);return true}
    catch{setStatus('Unable to save on this device.');return false}
  }
  async function add(){
    if(busy)return;
    setStatus('');
    try{
      const ref=repositoryRef(input);
      if(links.length>=20)throw Error('You can link up to 20 repositories.');
      if(links.some(item=>item.fullName.toLowerCase()===ref.key))throw Error('That repository is already linked.');
      setBusy(true);
      const repo=await lookupPublicRepository(input);
      if(save([...links,repo],'Public GitHub repository linked.'))setInput('');
    }catch(e){setStatus(e instanceof Error?e.message:'Unable to check GitHub.')}
    finally{setBusy(false)}
  }
  return <section className="pluginGithub" aria-label="GitHub repositories">
    <div className="pluginSectionHeading"><h4><GitFork size={17}/> GitHub repositories</h4><span>{links.length} / 20</span></div>
    <p>Link a public project to keep it alongside your plugin collection.</p>
    <form className="pluginRepoForm" onSubmit={e=>{e.preventDefault();void add()}}>
      <label htmlFor="github-repo-link">GitHub repository URL</label>
      <input id="github-repo-link" value={input} onChange={e=>setInput(e.target.value)} maxLength={250} placeholder="github.com/owner/repository" disabled={busy}/>
      <button className="solid" type="submit" disabled={busy||!input.trim()}><Link2 size={15}/> {busy?'Checking GitHub…':'Link repository'}</button>
    </form>
    <p className="pluginRepoNote">Read-only public GitHub lookup. No account authorization, private repository access, code downloads or changes. Links are saved locally.</p>
    {!!status&&<p className="pluginStatus" role="status">{status}</p>}
    {links.length?links.map(repo=><article className="pluginRepoCard" key={repo.fullName.toLowerCase()}>
      <div><a href={repo.url} target="_blank" rel="noreferrer"><strong>{repo.fullName}</strong><ArrowUpRight size={14}/></a><button className="icon" aria-label={'Unlink '+repo.fullName} disabled={busy} onClick={()=>save(links.filter(item=>item.fullName!==repo.fullName),'Repository unlinked.')}><Trash2 size={15}/></button></div>
      {repo.description&&<p>{repo.description}</p>}
      <small>{repo.language&&<span>{repo.language}</span>}<span><Star size={13}/> {repo.stars}</span><span>Public</span></small>
    </article>):<div className="pluginRepoEmpty"><GitFork size={18}/> No linked repositories yet.</div>}
  </section>
}
