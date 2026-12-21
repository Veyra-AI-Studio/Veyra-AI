import { useEffect, useState } from 'react';

type Watch = {
  id: string; repo: string; hours: number; paused: boolean; due: number; revision: string | null;
  log: { at: number; status: string; revision: string | null }[];
};

export function ReadmeWatches({ repos }: { repos: string[] }) {
  const [items, setItems] = useState<Watch[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState('');
  async function request(action?: object, signal?: AbortSignal) {
    setBusy(true);
    setError('');
    setConfirm('');
    try {
      const response = await fetch('/api/agent/watches', {
        cache: 'no-store', signal,
        ...(action ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action) } : {}),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || 'Could not load checks.');
      if (!signal?.aborted) setItems(data.watches);
    } catch (problem) {
      if (!signal?.aborted) setError(problem instanceof Error ? problem.message : 'Check unavailable.');
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    void request(undefined, controller.signal);
    return () => controller.abort();
  }, []);
  if (!repos.length && !items.length && !error) return null;
  return <details className="watchList">
    <summary>Scheduled README checks ({items.length}/3)</summary>
    <p>Check a public README even when this tab is closed. The server keeps 20 results per schedule. No model calls.</p>
    {error && <p role="alert">{error}</p>}
    <fieldset disabled={busy}>
      {repos.length > 0 && items.length < 3 && <form onSubmit={event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void request({ action: 'create', repo: form.get('repo'), hours: Number(form.get('hours')) });
      }}>
        <select aria-label="Repository to monitor" name="repo" required>
          <option value="">Choose repository</option>
          {repos.filter(repo => !items.some(item => item.repo === repo)).map(repo =>
            <option key={repo} value={repo}>{repo}</option>)}
        </select>
        <select aria-label="Check interval" name="hours">
          <option value="24">Daily</option><option value="1">Hourly</option>
        </select>
        <button className="tone" type="submit">Schedule check</button>
      </form>}
      <button type="button" className="tone" onClick={() => request()}>{busy ? 'Loading…' : 'Refresh results'}</button>
      {items.map(({ id, repo, hours, paused, due, log }) => <section key={id}>
        <a href={'https://github.com/' + repo + '#readme'} target="_blank" rel="noreferrer">{repo} ↗</a>
        <p>{hours === 1 ? 'Hourly' : 'Daily'} · {paused ? 'Paused' : due <= Date.now() ? 'Queued' : 'Next check ' + new Date(due).toLocaleString()}</p>
        <div className="watchActions">
          <button type="button" className="tone" disabled={paused && !repos.includes(repo)}
            onClick={() => request({ action: paused ? 'resume' : 'pause', id })}>{paused ? 'Resume' : 'Pause'}</button>
          {confirm === id ? <>
            <button type="button" className="tone" onClick={() => request({ action: 'delete', id })}>Delete check and log</button>
            <button type="button" className="tone" onClick={() => setConfirm('')}>Cancel</button>
          </> : <button type="button" className="tone" onClick={() => setConfirm(id)}>Remove</button>}
        </div>
        {log.length > 0 && <details>
          <summary>Latest result · {log[0].status}</summary>
          <ol>{log.map(({ at, status, revision }, index) =>
            <li key={index}>{new Date(at).toLocaleString()} · {status} {revision && <code>{revision.slice(0, 8)}</code>}</li>)}</ol>
        </details>}
      </section>)}
    </fieldset>
  </details>;
}
