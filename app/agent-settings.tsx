import { ReadmeWatches } from './readme-watches';
import { useEffect, useState, type FormEvent } from 'react';
import { toolLabel } from '../agents/protocol.mjs';
import { Modal } from './parts';

type Settings = { name: string; calculator: boolean; clock: boolean; saveHistory: boolean };
type Run = { id: string; started: number; finished: number | null; status: string; tools: string[] };
const labels: Record<string, string> = {
  running: 'Running',
  completed: 'Completed',
  blocked: 'Blocked',
  'step-limit': 'Step limit reached',
  failed: 'Failed',
  cancelled: 'Stopped',
  interrupted: 'Interrupted',
};

export function AgentSettings({ close, openPublicationLog, repos = [] }: { repos?: string[]; close: () => void; openPublicationLog?: () => void }) {
  const [settings, edit] = useState<Settings | null>(null);
  const [memory, setMemory] = useState('');
  const [savedMemory, setSavedMemory] = useState('');
  const [memoryNotice, setMemoryNotice] = useState('');
  const [savingMemory, setSavingMemory] = useState(false);
  const [runs, setRuns] = useState<Run[]>([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/agent', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const data = await response.json() as { settings: Settings; memory: string; runs: Run[] };
        if (!controller.signal.aborted) {
          setMemory(data.memory);
          setSavedMemory(data.memory);
          edit(data.settings);
          setRuns(data.runs);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('Agent settings could not load. Close and reopen to retry.');
      });
    return () => controller.abort();
  }, []);
  async function saveMemory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingMemory || memory === savedMemory) return;
    setSavingMemory(true);
    setMemoryNotice('');
    try {
      const response = await fetch('/api/agent', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memory }),
      });
      const data = await response.json();
      if (!response.ok || typeof data.memory !== 'string') throw Error(data.error || 'Could not save memory.');
      setMemory(data.memory);
      setSavedMemory(data.memory);
      setMemoryNotice(data.memory ? 'Memory saved.' : 'Memory cleared.');
    } catch (problem) {
      setMemoryNotice(problem instanceof Error ? problem.message : 'Could not save memory.');
    } finally {
      setSavingMemory(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings || saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/agent', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await response.json() as { settings?: Settings; error?: string };
      if (!response.ok || !data.settings) throw Error(data.error || 'Could not save Agent settings.');
      edit(data.settings);
      setNotice('Agent settings saved.');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not save Agent settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Agent settings and history" close={close}>
      {openPublicationLog && <button type="button" className="tone" onClick={openPublicationLog}>README publishing activity</button>}
      {error && <p role="alert">{error}</p>}
      {!settings && !error && <p role="status">Loading Agent settings…</p>}
      {settings && (
        <>
          <form className="agentProfile" onSubmit={save}>
            <fieldset disabled={saving}>
              <legend>Agent profile</legend>
              <label>
                Profile name
                <input required maxLength={40} value={settings.name}
                  onChange={(event) => edit({ ...settings, name: event.target.value })} />
              </label>
              <label><input type="checkbox" checked={settings.calculator}
                onChange={(event) => edit({ ...settings, calculator: event.target.checked })} /> Allow calculator</label>
              <label><input type="checkbox" checked={settings.clock}
                onChange={(event) => edit({ ...settings, clock: event.target.checked })} /> Allow UTC clock</label>
              <label><input type="checkbox" checked={settings.saveHistory}
                onChange={(event) => edit({ ...settings, saveHistory: event.target.checked })} /> Save run history</label>
              <p>Stores the time, outcome, and names of completed tools for up to 50 runs. It never stores prompts, answers, or tool inputs and outputs here. Temporary chats are excluded. Turning this off stops new entries; it doesn’t remove past runs.</p>
              <button type="submit" className="tone">{saving ? 'Saving…' : 'Save agent settings'}</button>
            </fieldset>
            <p role="status">{notice}</p>
          </form>
          <form className="agentProfile" onSubmit={saveMemory}>
            <fieldset disabled={savingMemory}>
              <legend>Agent memory</legend>
              <p id="memoryHint">Your note is stored on this server and sent to the cloud model in Agent Mode. Temporary chats skip it. Leave out secrets.</p>
              <label>Saved preferences
                <textarea rows={4} maxLength={1000} value={memory} aria-describedby="memoryHint"
                  placeholder="Use TypeScript examples and keep answers short."
                  onChange={event => { setMemory(event.target.value); setMemoryNotice(''); }} />
              </label>
              <span>{memory.length} / 1,000</span>
              <div className="memoryActions">
                <button type="submit" className="tone" disabled={memory === savedMemory}>
                  {savingMemory ? 'Saving…' : memory.trim() ? 'Save memory' : 'Delete saved memory'}
                </button>
                <button type="button" className="tone" disabled={!memory}
                  onClick={() => { setMemory(''); setMemoryNotice(savedMemory ? 'Confirm deletion to remove your saved note.' : ''); }}>Clear</button>
                {memory !== savedMemory && <button type="button" className="tone"
                  onClick={() => { setMemory(savedMemory); setMemoryNotice(''); }}>Undo edits</button>}
              </div>
              <p role="status">{memoryNotice}</p>
            </fieldset>
          </form>
          <ReadmeWatches repos={repos} />
          <h3>Recent runs</h3>
          {runs.length === 0 ? <p>No recorded runs yet.</p> : (
            <ol className="agentRunList">
              {runs.map((run) => (
                <li key={run.id}>
                  <time dateTime={new Date(run.started).toISOString()}>{new Date(run.started).toLocaleString()}</time>
                  <strong>{Object.hasOwn(labels, run.status) ? labels[run.status] : 'Unknown'}</strong>
                  <span>{run.tools.length ? run.tools.map(toolLabel).join(', ') : 'No tools completed'}</span>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </Modal>
  );
}
