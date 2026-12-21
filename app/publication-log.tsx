import { useEffect, useState } from 'react';
import { ArrowUpRight, GitPullRequest } from 'lucide-react';
import { Modal } from './parts';

type Entry = {
  id: string; repo: string; branch: string; created: number; number: number | null;
  status: 'unconfirmed' | 'created' | 'matched'; url: string; canCheck: boolean;
};

export function PublicationLog({ close }: { close: () => void }) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(0);
  const [pending, setPending] = useState<string | null>(null);
  const [notices, setNotices] = useState<Record<string, { text: string; failed?: boolean }>>({});
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/agent/readme-publication-log', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const { entries: data } = await response.json() as { entries: Entry[] };
        if (!controller.signal.aborted) setEntries(data);
      }).catch(() => {
        if (!controller.signal.aborted) setLoadError('Could not load publishing activity.');
      });
    return () => controller.abort();
  }, [loading]);

  async function check(id: string) {
    if (pending) return;
    setPending(id);
    setNotices((current) => ({ ...current, [id]: { text: 'Checking GitHub…' } }));
    try {
      const response = await fetch('/api/agent/readme-publication-log', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const result = await response.json() as { entry?: Entry; found?: boolean; error?: string };
      if (!response.ok || !result.entry) throw Error(result.error || 'Could not check this attempt.');
      setEntries((current) => current?.map((entry) => entry.id === id ? result.entry! : entry) ?? null);
      setNotices((current) => ({ ...current, [id]: {
        text: result.found ? 'GitHub confirmed a matching PR.' : 'No matching PR was found. You can inspect the branch.',
      } }));
    } catch (error) {
      setNotices((current) => ({ ...current, [id]: {
        text: error instanceof Error ? error.message : 'Could not check this attempt.',
        failed: true,
      } }));
    } finally {
      setPending(null);
    }
  }

  return (
    <Modal title="README publishing activity" close={close}>
      <div className="publishJournal">
        <p>The latest 20 approved attempts. Checking GitHub reads the recorded branch and commit; it never resubmits a change.</p>
        {loadError && <div className="patchAlert" role="alert">
          <span>{loadError}</span>
          <button type="button" className="tone" onClick={() => { setLoadError(''); setLoading((n) => n + 1); }}>Try again</button>
        </div>}
        {!entries && !loadError && <p role="status">Loading publishing activity…</p>}
        {entries?.length === 0 && <div className="patchEmpty"><GitPullRequest size={26} aria-hidden="true" /><strong>No publishing attempts yet</strong>
          <span>Approved attempts will appear here. Patch previews and downloads are not recorded.</span></div>}
        {!!entries?.length && <ol>
          {entries.map((entry) => (
            <li key={entry.id}>
              <div className="publishJournalHead">
                <strong>{entry.repo}</strong>
                <span className={entry.status === 'unconfirmed' ? 'publishWaiting' : 'publishConfirmed'}>
                  {entry.status === 'created' ? 'Draft created' : entry.status === 'matched' ? 'Matching PR found' : 'PR not confirmed'}
                </span>
              </div>
              <time dateTime={new Date(entry.created).toISOString()}>{new Date(entry.created).toLocaleString()}</time>
              <div className="patchActions">
                <a href={entry.url} target="_blank" rel="noreferrer">
                  {entry.number ? 'View PR #' + entry.number : 'Inspect branch'} <ArrowUpRight size={13} aria-hidden="true" />
                </a>
                {entry.canCheck && <button type="button" className="tone" disabled={!!pending} onClick={() => check(entry.id)}>
                  {pending === entry.id ? 'Checking…' : 'Check GitHub'}
                </button>}
              </div>
              {notices[entry.id] && <p role={notices[entry.id].failed ? 'alert' : 'status'}>{notices[entry.id].text}</p>}
            </li>
          ))}
        </ol>}
      </div>
    </Modal>
  );
}
