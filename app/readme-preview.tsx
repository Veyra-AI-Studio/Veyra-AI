import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowDownToLine, ArrowUpRight, CodeXml, Copy, FileText, GitBranch } from 'lucide-react';
import { maxReadme, readmePatch, reviewRows } from '../agents/readme-patch.mjs';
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

export function ReadmePreview({ repo, close }: { repo: string; close: () => void }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [draft, setDraft] = useState('');
  const [preview, setPreview] = useState<Patch | null>(null);
  const [view, setView] = useState<View>('changes');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [attempt, reload] = useState(0);
  const dirty = !!snapshot && draft !== snapshot.text;

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/agent/readme?' + new URLSearchParams({ repo }), {
      cache: 'no-store',
      signal: controller.signal,
    }).then(async (response) => {
      const data = await response.json() as Snapshot & { error?: string };
      if (!response.ok || data.repo !== repo || typeof data.text !== 'string')
        throw Error(data.error || 'Could not load this README.');
      if (controller.signal.aborted) return;
      setSnapshot(data);
      setDraft(data.text);
    }).catch((problem: unknown) => {
      if (!controller.signal.aborted)
        setError(problem instanceof Error ? problem.message : 'Could not load this README.');
    });
    return () => controller.abort();
  }, [repo, attempt]);

  function change(value: string) {
    setDraft(value);
    setPreview(null);
    setError('');
    setNotice('');
  }

  function makePreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!snapshot) return;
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

  async function copy() {
    if (!preview?.patch) return;
    try {
      await navigator.clipboard.writeText(preview.patch);
      setNotice('Patch copied.');
    } catch {
      setView('raw');
      setNotice('Clipboard unavailable. Select the raw patch or download it.');
    }
  }

  function download() {
    if (!preview?.patch) return;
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

  return (
    <Modal title="Review a README patch" close={close}>
      <div className="patchStudio">
        <div className="patchIntro">
          <span className="patchBadge"><GitBranch size={13} aria-hidden="true" /> Public repo · Read only</span>
          <p>Edit here, review the exact change, then take the patch with you. Your draft stays in this tab.</p>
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
                <label htmlFor="readmeDraft">Proposed README text</label>
                <textarea id="readmeDraft" rows={11} value={draft} maxLength={maxReadme} spellCheck={false}
                  onChange={(event) => change(event.target.value)} />
                <div className="patchActions">
                  <button type="submit" className="tone patchPrimary">Preview changes</button>
                  <button type="button" className="tone" disabled={!dirty} onClick={() => change(snapshot.text)}>Reset draft</button>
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
                  <div className="patchActions">
                    <button type="button" className="tone patchPrimary" onClick={download}><ArrowDownToLine size={16} aria-hidden="true" /> Download patch</button>
                    <button type="button" className="tone" onClick={copy}><Copy size={15} aria-hidden="true" /> Copy patch</button>
                  </div>
                </> : <div className="patchEmpty" role="status">
                  <CodeXml size={28} aria-hidden="true" />
                  <strong>{preview ? 'No changes to preview' : 'Your diff goes here'}</strong>
                  <span>{preview ? 'Edit the README and preview again.' : 'Use Preview changes to see what was added and removed.'}</span>
                </div>}
              </section>
            </div>
            <div className="patchFoot"><span>Nothing is sent to a model or written to GitHub.</span><span role="status">{notice}</span></div>
          </>
        )}
      </div>
    </Modal>
  );
}
