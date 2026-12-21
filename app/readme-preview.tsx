import { useEffect, useState, type FormEvent } from 'react';
import { maxReadme, readmePatch } from '../agents/readme-patch.mjs';
import { Modal } from './parts';

type Snapshot = {
  repo: string;
  path: string;
  blobSha: string;
  text: string;
  source: string;
};
type Patch = ReturnType<typeof readmePatch>;

export function ReadmePreview({ repo, close }: { repo: string; close: () => void }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [draft, setDraft] = useState('');
  const [preview, setPreview] = useState<Patch | null>(null);
  const [error, setError] = useState('');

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
  }, [repo]);

  function makePreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!snapshot) return;
    setError('');
    setPreview(null);
    try {
      setPreview(readmePatch(snapshot.path, snapshot.text, draft));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not make a patch.');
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
  }

  return (
    <Modal title="Preview a README patch" close={close}>
      <p>Edit the public README or paste a suggested replacement. Your draft stays in this tab.
        Previewing and downloading won’t change GitHub.</p>
      {error && <p role="alert">{error}</p>}
      {!snapshot && !error && <p role="status">Loading the public README…</p>}
      {snapshot && (
        <>
          <p><a href={snapshot.source} rel="noreferrer" target="_blank">{snapshot.repo}/{snapshot.path}</a>
            {' · Source revision '}<code title={snapshot.blobSha}>{snapshot.blobSha.slice(0, 12)}</code></p>
          <form className="readmePatchForm" onSubmit={makePreview}>
            <label htmlFor="readmeDraft">Proposed README text</label>
            <textarea id="readmeDraft" rows={9} value={draft} maxLength={maxReadme} spellCheck={false}
              onChange={(event) => { setDraft(event.target.value); setPreview(null); setError(''); }} />
            <button type="submit" className="tone">Preview changes</button>
          </form>
          {preview && (preview.patch ? (
            <div className="readmePatchResult">
              <p role="status">{preview.added} added · {preview.removed} removed</p>
              <pre aria-label="Unified diff" tabIndex={0}><code>{preview.patch}</code></pre>
              <button type="button" className="tone" onClick={download}>Download patch</button>
            </div>
          ) : <p role="status">No changes to preview.</p>)}
        </>
      )}
    </Modal>
  );
}
