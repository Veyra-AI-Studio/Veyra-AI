import { useState, useEffect, useRef } from 'react';
import { Cloud, ShieldCheck, Cpu, ArrowUpRight } from 'lucide-react';

type HostedProvider = { id: string; label: string; model: string };
function listProviders(data: unknown): HostedProvider[] {
  if (!data || typeof data !== 'object' || !('providers' in data) || !Array.isArray(data.providers)) return [];
  return data.providers.filter((p): p is HostedProvider =>
    !!p && typeof p.id === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(p.id)
    && typeof p.label === 'string' && p.label.length <= 100
    && typeof p.model === 'string' && p.model.length <= 200).slice(0, 20);
}

export function HostedTest() {
  const [providers, setProviders] = useState<HostedProvider[]>([]);
  const [selected, select] = useState('');
  const [prompt, setPrompt] = useState('');
  const [reply, setReply] = useState('');
  const [status, setStatus] = useState('Checking tester access…');
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | undefined>(undefined);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/test-providers', {credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal: controller.signal})
      .then(async r => {
        if (controller.signal.aborted) return;
        if (!r.ok) { setStatus('Hosted testing is not enabled for this account.'); return; }
        const list = listProviders(await r.json());
        if (controller.signal.aborted) return;
        setProviders(list);
        select(list[0]?.id || '');
        setStatus(list.length ? '' : 'No hosted test models are configured.');
      }).catch(() => { if (!controller.signal.aborted) setStatus('Hosted testing is unavailable.'); });
    return () => { controller.abort(); pending.current?.abort(); };
  }, []);
  async function run(e: React.FormEvent) {
    e.preventDefault();
    if (pending.current || !prompt.trim() || !providers.some(p => p.id === selected)) return;
    const controller = new AbortController(); pending.current = controller; setBusy(true); setReply(''); setStatus('Testing…');
    try {
      const r = await fetch('/api/test-providers', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ provider: selected, messages: [{role: 'user', content: prompt.trim()}] }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(65000)])
      });
      if (controller.signal.aborted) return;
      if (!r.ok) {
        setStatus(r.status === 429 ? 'Test quota reached. Try again later.' : r.status === 403 ? 'Tester access is unavailable.' : 'The provider could not respond. Ask the administrator to check configuration.');
        return;
      }
      const data = await r.json();
      if (!controller.signal.aborted && typeof data.text === 'string') {
        setReply(data.text.slice(0, 16000)); setStatus('Test complete.');
      } else if (!controller.signal.aborted) setStatus('No text returned.');
    } catch { if (!controller.signal.aborted) setStatus('Test interrupted or timed out.'); }
    finally { if (pending.current === controller) pending.current = undefined; if (!controller.signal.aborted) setBusy(false); }
  }
  return <section className="providerStudio hostedTest" aria-label="Hosted model testing">
    <div className="providerStudioIntro">
      <div className="providerStudioEyebrow"><Cloud size={15}/> Hosted test access</div>
      <h3>Test a server model</h3>
      <p>Available only to approved testers. The server holds the API key, and sends your test prompt to the selected provider. Do not submit sensitive or personal information.</p>
    </div>
    <div className="nvidiaCatalogCard">
      <div className="nvidiaCatalogHeading"><Cpu size={22} aria-hidden="true"/><div><strong>NVIDIA NIM</strong><small>Free preview endpoints · development and testing</small></div></div>
      <p>Browse NVIDIA's chat and coding models. To test one here, the workspace administrator configures an eligible model and server-side key. Preview endpoints are not for public production use.</p>
      <a className="providerStudioLink" href="https://build.nvidia.com/models?filters=nimType%3Anim_type_preview" target="_blank" rel="noopener noreferrer">Browse NVIDIA preview models <ArrowUpRight size={14} aria-hidden="true"/></a>
      {providers.some(p => p.id === 'nvidia') ? <button className="soft providerStudioLoad" type="button" disabled={busy} onClick={() => {select('nvidia');setReply('');setStatus('');}}>Select NVIDIA NIM for testing</button> : <small>{status === 'Checking tester access…' ? 'Checking NVIDIA access…' : 'NVIDIA is not configured for this account.'}</small>}
    </div>
    {providers.length > 0 && <form className="providerStudioSetup" onSubmit={run}>
      <label className="providerStudioField">Configured provider<select value={selected} onChange={e => { select(e.target.value); setReply(''); setStatus(''); }} disabled={busy}>
        {providers.map(p => <option key={p.id} value={p.id}>{p.label} · {p.model}</option>)}
      </select></label>
      <label className="providerStudioField">Test prompt<textarea required rows={3} maxLength={1000} value={prompt} disabled={busy} onChange={e => setPrompt(e.target.value)} placeholder="Ask a short, non-sensitive test question" /></label>
      <p className="providerStudioNote"><ShieldCheck size={14}/> The model is selected by the administrator. Requests count toward shared test quotas and may incur charges for the operator.</p>
      <div className="hostedTestActions"><button className="solid" disabled={busy || !prompt.trim()}>{busy ? 'Testing…' : 'Send test request'}</button><button type="button" disabled={busy || (!prompt && !reply)} onClick={() => {setPrompt(''); setReply(''); setStatus('');}}>Clear</button></div>
    </form>}
    <p role="status" aria-live="polite">{status}</p>
    {reply && <div className="providerStudioSetup"><strong>Test response</strong><p className="hostedTestReply">{reply}</p></div>}
  </section>;
}
