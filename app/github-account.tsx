import { useEffect, useState } from 'react';

export function GithubAccount() {
  const [result, update] = useState<{state:string; code?:string; login?:string}>({state:'disabled'});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function request(action:string, signal?: AbortSignal) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/agent/github-account',{method:'POST',signal,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({action})});
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      if (!signal?.aborted) update(data);
    } catch (e) {
      if (!signal?.aborted) {
        update({state:'idle'});
        setError(e instanceof Error ? e.message : 'Connection failed.');
      }
    } finally { if (!signal?.aborted) setBusy(false); }
  }
  useEffect(() => {
    const controller = new AbortController();
    void request('status',controller.signal);
    return () => controller.abort();
  },[]);
  if (result.state === 'disabled') return null;
  return <details className="watchList">
    <summary>GitHub account · {result.login || 'Verify identity'}</summary>
    <p>Use GitHub OAuth and MCP to verify your public username. Veyra discards the token after this lookup. This does not enable publishing.</p>
    {error && <p role="alert">{error}</p>}
    {result.state === 'idle' ? <button className="tone" disabled={busy} onClick={() => request('start')}>Connect GitHub</button> : <>
      {result.code && <p>Enter <code>{result.code}</code> at <a href="https://github.com/login/device" target="_blank" rel="noreferrer">GitHub device login</a>. Only approve a code you requested here.</p>}
      {!result.login && <button className="tone" disabled={busy} onClick={() => request('check')}>Check authorization</button>}
      <button className="tone" disabled={busy} onClick={() => request('disconnect')}>Disconnect locally</button>
    </>}
    <p><a href="https://github.com/settings/applications" target="_blank" rel="noreferrer">Manage or revoke GitHub grants</a></p>
  </details>;
}
