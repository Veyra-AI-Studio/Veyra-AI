import { useEffect, useState } from 'react';

type Daily = { id:string; prompt:string; due:number; paused:number; output:string|null; log:{at:number;status:string}[] };
export function DailyTasks({id}:{id:string}) {
  const [tasks,setTasks] = useState<Daily[]>([]);
  const [enabled,enable] = useState(false);
  const [busy,wait] = useState(false);
  const [error,problem] = useState('');
  const [remove,confirm] = useState('');
  const [prompt,edit] = useState('');
  const [consent,approve] = useState(false);
  async function request(action?:object,signal?:AbortSignal) {
    wait(true);
    problem('');
    try {
      const res = await fetch('/api/agent/daily?id='+encodeURIComponent(id),{
        cache:'no-store', signal,
        ...(action ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(action)} : {}),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || 'Could not update daily tasks.');
      if (signal?.aborted) return;
      setTasks(data.tasks);
      enable(data.enabled);
      confirm('');
      if (action && 'prompt' in action) { edit(''); approve(false); }
    } catch (e) {
      if (!signal?.aborted) problem(e instanceof Error ? e.message : 'Daily tasks unavailable.');
    } finally { if (!signal?.aborted) wait(false); }
  }
  useEffect(()=>{
    const controller = new AbortController();
    void request(undefined,controller.signal);
    return () => controller.abort();
  },[id]);
  if (!enabled && !tasks.length && !error) return null;
  return <details className="watchList">
    <summary>Daily AI tasks ({tasks.length})</summary>
    <p>Runs once when queued and every 24 hours while the server is online. The server stores your task and latest result as plain text. No saved memory, chat history, GitHub or fallback provider is used.</p>
    {error && <p role="alert">{error}</p>}
    <fieldset disabled={busy}>
      {enabled && tasks.length < 2 && <form className="agentProfile" onSubmit={event=>{
        event.preventDefault();
        if (consent && prompt.trim()) void request({action:'create',prompt,consent});
      }}>
        <label>Daily task<textarea required rows={3} maxLength={500} placeholder="Give me a short TypeScript practice exercise." value={prompt}
          onChange={event=>{edit(event.target.value);approve(false);}} /></label>
        <label><input type="checkbox" checked={consent} onChange={event=>approve(event.target.checked)}/> I approve recurring OpenAI requests and possible charges for this task.</label>
        <button className="tone" disabled={!consent || !prompt.trim()}>Schedule daily</button>
      </form>}
      <button type="button" className="tone" onClick={()=>request()}>Refresh tasks</button>
      {tasks.map(task=><section key={task.id}>
        <strong>{task.prompt}</strong>
        <p>{task.paused ? 'Paused' : !enabled ? 'Disabled by operator' : task.due <= Date.now() ? 'Queued' : 'Next run ' + new Date(task.due).toLocaleString()}</p>
        {task.output && <p style={{whiteSpace:'pre-wrap'}}>{task.output}</p>}
        <div className="watchActions">
          <button type="button" className="tone" disabled={!!task.paused && !enabled}
            onClick={()=>request({action:task.paused?'resume':'pause',id:task.id})}>{task.paused?'Resume':'Pause'}</button>
          {remove === task.id ? <>
            <button className="tone" type="button" onClick={()=>request({action:'delete',id:task.id})}>Delete task and results</button>
            <button className="tone" type="button" onClick={()=>confirm('')}>Cancel</button>
          </> : <button className="tone" type="button" onClick={()=>confirm(task.id)}>Remove</button>}
        </div>
        {!!task.log.length && <details><summary>Last run · {task.log[0].status}</summary>
          <ol>{task.log.map(item=><li key={item.at}>{new Date(item.at).toLocaleString()} · {item.status}</li>)}</ol>
        </details>}
      </section>)}
    </fieldset>
  </details>;
}
