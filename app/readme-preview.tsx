import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowDownToLine, ArrowUpRight, CheckCircle2, CodeXml, Copy, FileText, GitBranch } from 'lucide-react';
import { maxReadme, readmePatch, reviewRows, verifyReadmePreview } from '../agents/readme-patch.mjs';
import { publicationProblem } from '../agents/readme-checks.mjs';
import { Modal } from './parts';

type Snapshot = {
  repo: string;
  path: string;
  blobSha: string;
  text: string;
  source: string;
};
type Patch = ReturnType<typeof readmePatch>;
type View = 'changes' | 'raw';
type Preflight =
  | { state: 'idle' | 'running' }
  | { state: 'stale'; current: Snapshot }
  | { state: 'failed'; message: string }
  | { state: 'verified'; expires: number };
const validFor = 60_000;

async function loadSnapshot(repo: string, signal: AbortSignal) {
  const response = await fetch('/api/agent/readme?' + new URLSearchParams({ repo }), {
    cache: 'no-store',
    signal,
  });
  const data = await response.json() as Snapshot & { error?: string };
  if (!response.ok || data.repo !== repo || typeof data.text !== 'string' ||
      typeof data.path !== 'string' || typeof data.blobSha !== 'string')
    throw Error(data.error || 'Could not load this README.');
  return data;
}

function DiffView({ patch }: { patch: string }) {
  const rows = useMemo(() => reviewRows(patch).filter((row) => row.kind !== 'file'), [patch]);

  return (
    <div className="patchScroll" role="region" aria-label="README changes with line numbers" tabIndex={0}>
      <div className="patchRows">
        {rows.map((row, index) => {
          if (row.kind === 'hunk' || row.kind === 'note')
            return <div key={index} className={'patchRange ' + row.kind}><code>{row.text}</code></div>;
          return (
            <div key={index} className={'patchRow ' + row.kind}>
              <span className="patchNumber" aria-hidden="true">{row.old}</span>
              <span className="patchNumber" aria-hidden="true">{row.next}</span>
              <span className="patchSign" aria-hidden="true">{row.kind === 'add' ? '+' : row.kind === 'remove' ? '−' : ' '}</span>
              <span className="patchSr">{row.kind === 'add' ? 'Added: ' : row.kind === 'remove' ? 'Removed: ' : 'Unchanged: '}</span>
              <code>{row.text || ' '}</code>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ReadmePreview({ agentId, repo, canPublish = false, close }: { agentId?: string; repo: string; canPublish?: boolean; close: () => void }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [draft, setDraft] = useState('');
  const [preview, setPreview] = useState<Patch | null>(null);
  const [view, setView] = useState<View>('changes');
  const [error, setError] = useState('');
  const [goal, setGoal] = useState('');
  const [generating, setGenerating] = useState(false);
  const generation = useRef<AbortController | null>(null);
  const [notice, setNotice] = useState('');
  const [attempt, reload] = useState(0);
  const [approve, setApprove] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishResult, setPublishResult] = useState<{ message: string; url: string; ok: boolean } | null>(null);
  const submission = useRef(false);
  const [preflight, setPreflight] = useState<Preflight>({ state: 'idle' });
  const verification = useRef<AbortController | null>(null);
  const dirty = !!snapshot && draft !== snapshot.text;
  const problem = preview?.patch ? publicationProblem(draft) : '';
  const exportReady = preflight.state === 'verified' && Date.now() < preflight.expires;

  useEffect(() => {
    const controller = new AbortController();
    loadSnapshot(repo, controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      setSnapshot(data);
      setDraft(data.text);
    }).catch((problem: unknown) => {
      if (!controller.signal.aborted)
        setError(problem instanceof Error ? problem.message : 'Could not load this README.');
    });
    return () => {
      controller.abort();
      generation.current?.abort();
      verification.current?.abort();
    };
  }, [repo, attempt]);

  useEffect(() => {
    if (preflight.state !== 'verified') return;
    const timer = setTimeout(() => setPreflight({ state: 'idle' }), Math.max(0, preflight.expires - Date.now()));
    return () => clearTimeout(timer);
  }, [preflight]);

  function invalidate() {
    verification.current?.abort();
    verification.current = null;
    setPreflight({ state: 'idle' });
    setApprove(false);
  }

  async function checkAgainstGithub() {
    if (!snapshot || !preview?.patch || preflight.state === 'running') return;
    const controller = new AbortController();
    verification.current?.abort();
    verification.current = controller;
    setNotice('');
    setApprove(false);
    setPreflight({ state: 'running' });
    try {
      const current = await loadSnapshot(repo, controller.signal);
      if (controller.signal.aborted) return;
      const result = verifyReadmePreview(snapshot, current, draft, preview.patch);
      if (result === 'stale') setPreflight({ state: 'stale', current });
      else if (result === 'verified') setPreflight({ state: 'verified', expires: Date.now() + validFor });
      else setPreflight({ state: 'failed', message: 'This patch did not reproduce your draft. Generate a new preview.' });
    } catch (problem) {
      if (!controller.signal.aborted) setPreflight({
        state: 'failed', message: problem instanceof Error ? problem.message : 'GitHub verification failed.',
      });
    } finally {
      if (verification.current === controller) verification.current = null;
    }
  }

  function loadNewBase() {
    if (preflight.state !== 'stale') return;
    setSnapshot(preflight.current);
    setPreview(null);
    invalidate();
    setNotice('Loaded the newer source and kept your draft. Preview again and review what changed.');
  }

  function change(value: string) {
    invalidate();
    setDraft(value);
    setPreview(null);
    setError('');
    setNotice('');
  }

  function makePreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!snapshot) return;
    invalidate();
    setError('');
    setNotice('');
    setPreview(null);
    setView('changes');
    try {
      setPreview(readmePatch(snapshot.path, snapshot.text, draft));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not make a patch.');
    }
  }

  async function propose() {
    if (!snapshot || dirty || generating || !goal.trim()) return;
    const controller = new AbortController();
    generation.current = controller;
    setGenerating(true);
    setError('');
    try {
      const response = await fetch('/api/agent/propose', {
        method:'POST', headers:{'Content-Type':'application/json'}, signal:controller.signal,
        body:JSON.stringify({repo,goal,blobSha:snapshot.blobSha,agentId:agentId || undefined}),
      });
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok || data.blobSha !== snapshot.blobSha || typeof data.draft !== 'string')
        throw Error(data.error || 'Proposal unavailable.');
      const diff = readmePatch(snapshot.path,snapshot.text,data.draft);
      change(data.draft);
      setPreview(diff);
      setView('changes');
      setNotice('Isolated README checks passed. Review the proposed lines and check against GitHub.');
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Proposal unavailable.');
    } finally {
      generation.current = null;
      setGenerating(false);
    }
  }

  async function copy() {
    if (!preview?.patch || preflight.state !== 'verified' || Date.now() >= preflight.expires) return;
    try {
      await navigator.clipboard.writeText(preview.patch);
      setNotice('Patch copied.');
    } catch {
      setView('raw');
      setNotice('Clipboard unavailable. Select the raw patch or download it.');
    }
  }

  function download() {
    if (!preview?.patch || preflight.state !== 'verified' || Date.now() >= preflight.expires) return;
    const uri = URL.createObjectURL(new Blob([preview.patch], { type: 'text/x-diff;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = uri;
    link.download = 'veyra-readme.patch';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(uri), 10_000);
    setNotice('Patch download started.');
  }

  async function openDraft() {
    if (problem || !canPublish || !approve || !snapshot || !preview?.patch || submission.current ||
      preflight.state !== 'verified' || Date.now() >= preflight.expires) return;
    const id = crypto.randomUUID();
    const branch = 'https://github.com/' + repo + '/tree/veyra/readme-' + id;
    submission.current = true;
    setApprove(false);
    setPublishing(true);
    try {
      const response = await fetch('/api/agent/readme-publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id, approve: true, repo,
          path: snapshot.path, blobSha: snapshot.blobSha, draft, patch: preview.patch,
        }),
      });
      const outcome = await response.json() as { number?: number; error?: string; branchUrl?: string };
      if (response.status === 201 && Number.isSafeInteger(outcome.number) && outcome.number! > 0) {
        setPublishResult({ ok: true, message: 'Draft pull request opened.',
          url: 'https://github.com/' + repo + '/pull/' + outcome.number });
      } else {
        setPublishResult({ ok: false, message: outcome.error || 'GitHub did not confirm a draft.',
          url: outcome.branchUrl === branch ? branch : '' });
      }
    } catch {
      setPublishResult({ ok: false, message: 'The response was interrupted. Check GitHub before retrying.',
        url: branch });
    } finally {
      setPublishing(false);
    }
  }

  return (
    <Modal title="Review a README patch" close={() => { if (!submission.current || !publishing) close(); }}>
      <div className="patchStudio">
        <div className="patchIntro">
          <span className="patchBadge"><GitBranch size={13} aria-hidden="true" /> Public repo · Read only</span>
          <p>Edit here, review the exact change, then take the patch with you. Your draft stays in this tab unless you explicitly approve publishing it.</p>
        </div>
        {error && <div className="patchAlert" role="alert">
          <span>{error}</span>
          {!snapshot && <button type="button" className="tone" onClick={() => { setError(''); reload(attempt + 1); }}>Try again</button>}
        </div>}
        {!snapshot && !error && <p className="patchPending" role="status">Loading the public README…</p>}
        {snapshot && (
          <>
            <div className="patchSource">
              <FileText size={17} aria-hidden="true" />
              <a href={snapshot.source} rel="noreferrer" target="_blank">{snapshot.repo}/{snapshot.path}<ArrowUpRight size={13} aria-label="opens in a new tab" /></a>
              <code title={snapshot.blobSha}>Source {snapshot.blobSha.slice(0, 12)}</code>
            </div>
            <div className="patchGrid">
              <form className="readmePatchForm patchCard" onSubmit={makePreview}>
                <div className="patchCardHead"><strong>1. Edit</strong><span>{dirty ? 'Unsaved draft' : 'Original loaded'}</span></div>
                <details className="articleLookup">
                  <summary>Suggest an edit with AI</summary>
                  <label>Describe one change
                    <input placeholder="Clarify the setup instructions" maxLength={500} value={goal}
                      disabled={generating || publishing} onChange={event => setGoal(event.target.value)} />
                  </label>
                  <p>Sends your instruction and the public README to OpenAI. Review the diff before approving any write.</p>
                  {generating ? <button type="button" className="tone" onClick={() => generation.current?.abort()}>Cancel proposal</button> :
                    <button type="button" className="tone" disabled={dirty || !goal.trim() || publishing} onClick={propose}>Generate and check</button>}
                  {dirty && <small>Reset the draft to request another proposal.</small>}
                </details>
                <label htmlFor="readmeDraft">Proposed README text</label>
                <textarea id="readmeDraft" rows={11} value={draft} maxLength={maxReadme} spellCheck={false} disabled={publishing || generating}
                  onChange={(event) => change(event.target.value)} />
                <div className="patchActions">
                  <button type="submit" className="tone patchPrimary" disabled={publishing || generating}>Preview changes</button>
                  <button type="button" className="tone" disabled={!dirty || publishing} onClick={() => change(snapshot.text)}>Reset draft</button>
                </div>
              </form>
              <section className="patchCard patchReview" aria-label="Review and export changes">
                <div className="patchCardHead">
                  <strong>2. Review</strong>
                  {preview?.patch && <span className="patchCounts" role="status">
                    <span className="add">{preview.added} added</span>
                    <span className="remove">{preview.removed} removed</span>
                  </span>}
                </div>
                {preview?.patch ? <>
                  <div className="patchViews" role="group" aria-label="Patch view">
                    <button type="button" aria-pressed={view === 'changes'} onClick={() => setView('changes')}>Changes</button>
                    <button type="button" aria-pressed={view === 'raw'} onClick={() => setView('raw')}>Raw patch</button>
                  </div>
                  {view === 'changes'
                    ? <DiffView patch={preview.patch} />
                    : <pre className="patchRaw" aria-label="Raw unified diff" tabIndex={0}><code>{preview.patch}</code></pre>}
                  <div className="patchPreflight" data-state={preflight.state}>
                    {preflight.state === 'verified' && <p role="status"><CheckCircle2 size={15} aria-hidden="true" /> Patch matches the latest README checked.</p>}
                    {preflight.state === 'stale' && <p role="status">GitHub’s README changed. Use the newer source and review the differences again.</p>}
                    {preflight.state === 'failed' && <p role="alert">{preflight.message}</p>}
                    {preflight.state === 'idle' && <p>Check that the patch still applies to GitHub’s README before export.</p>}
                    {preflight.state === 'running' && <p role="status">Checking the current README…</p>}
                    {preflight.state === 'stale' && <button type="button" className="tone" onClick={loadNewBase}>Use newer source, keep draft</button>}
                    {preflight.state !== 'stale' && preflight.state !== 'verified' &&
                      <button type="button" className="tone" disabled={preflight.state === 'running'} onClick={checkAgainstGithub}>Check against GitHub</button>}
                  </div>
                  <div className="patchActions">
                    <button type="button" className="tone patchPrimary" disabled={!exportReady} onClick={download}><ArrowDownToLine size={16} aria-hidden="true" /> Download patch</button>
                    <button type="button" className="tone" disabled={!exportReady} onClick={copy}><Copy size={15} aria-hidden="true" /> Copy patch</button>
                  </div>
                </> : <div className="patchEmpty" role="status">
                  <CodeXml size={28} aria-hidden="true" />
                  <strong>{preview ? 'No changes to preview' : 'Your diff goes here'}</strong>
                  <span>{preview ? 'Edit the README and preview again.' : 'Use Preview changes to see what was added and removed.'}</span>
                </div>}
              </section>
            </div>
            {canPublish && !!preview?.patch && !publishResult && (
              <section className="patchPreflight" aria-label="Approve GitHub draft pull request">
                <strong>Optional: open a draft pull request</strong>
                <p>Publishes the exact verified README to a new branch in <code>{repo}</code>. It does not merge or deploy.</p>
                {problem ? <p role="alert">{problem}</p> : (
                  <p role="status">Content, Unicode and conflict checks passed locally. After approval, the server checks these and replays the patch in a separate process before writing.</p>
                )}
                <label><input type="checkbox" checked={approve} disabled={!!problem || !exportReady || publishing}
                  onChange={(event) => setApprove(event.target.checked)} /> I approve publishing this verified change to GitHub.</label>
                <button type="button" className="tone" disabled={!!problem || !exportReady || !approve || publishing}
                  onClick={openDraft}>{publishing ? 'Opening draft…' : 'Approve & open draft PR'}</button>
              </section>
            )}
            {publishResult && <div className="patchPreflight" data-state={publishResult.ok ? 'verified' : 'failed'} role="status">
              <span>{publishResult.message}</span>
              {publishResult.url && <a href={publishResult.url} rel="noreferrer" target="_blank">
                {publishResult.ok ? 'View draft pull request ↗' : 'Check the proposed branch ↗'}
              </a>}
            </div>}
            <div className="patchFoot"><span>Manual edits stay local. Previewing and exporting never write to GitHub.</span><span role="status">{notice}</span></div>
          </>
        )}
      </div>
    </Modal>
  );
}
