import { DailyTasks } from './daily-tasks';
import { GithubAccount } from './github-account';
import { ReadmeWatches } from './readme-watches';
import { useEffect, useState, type FormEvent } from 'react';
import { toolLabel } from '../agents/protocol.mjs';
import { Modal } from './parts';

type Settings = { name: string; calculator: boolean; clock: boolean; saveHistory: boolean };
type Permission = { seq: number; at: number; action: string };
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

type Agent = { id: string; name: string; repo: string };
const primary = { id: '', name: '', repo: '' };
export function AgentSettings({ id, select, close, openPublicationLog, repos = [] }: { id: string; select: (agent: Agent) => void; repos?: string[]; close: () => void; openPublicationLog?: () => void }) {
  const url = '/api/agent' + (id ? '?id=' + encodeURIComponent(id) : '');
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [removing, remove] = useState(false);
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
    void fetch(url, { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const data = await response.json() as { permissions: Permission[]; agents: Agent[]; settings: Settings; memory: string; runs: Run[] };
        if (!controller.signal.aborted) {
          setPermissions(data.permissions);
          setAgents(data.agents);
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
  }, [url]);
  async function manage(payload: object) {
    setSaving(true);
    setError('');
    try {
      const response = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || 'Agent change failed.');
      select(data.id ? { id: data.id, name: data.name, repo: data.repo || '' } : primary);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Agent change failed.');
    } finally { setSaving(false); }
  }
  async function saveMemory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingMemory || memory === savedMemory) return;
    setSavingMemory(true);
    setMemoryNotice('');
    try {
      const response = await fetch(url, {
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
      const response = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await response.json() as { settings?: Settings; error?: string };
      if (!response.ok || !data.settings) throw Error(data.error || 'Could not save Agent settings.');
      edit(data.settings);
      if (id) {
        const updated = agents.map(agent => agent.id === id ? { ...agent, name: data.settings!.name } : agent);
        setAgents(updated);
        select(updated.find(agent => agent.id === id)!);
      }
      setNotice('Agent settings saved.');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not save Agent settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Agent settings and history" close={close}>
      {id && !settings && error && <button type="button" className="tone" onClick={() => select(primary)}>Use default agent</button>}
      {!id && <GithubAccount />}
      {!id && openPublicationLog && <button type="button" className="tone" onClick={openPublicationLog}>README publishing activity</button>}
      {error && <p role="alert">{error}</p>}
      {!settings && !error && <p role="status">Loading Agent settings…</p>}
      {settings && (
        <>
          <div className="watchList">
            <label>Active agent
              <select aria-label="Active agent" disabled={saving || savingMemory} value={id}
                onChange={event => select(agents.find(agent => agent.id === event.target.value) || primary)}>
                <option value="">Default agent</option>
                {agents.map(agent => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
              </select>
            </label>
            {id && <p>GitHub · {agents.find(agent => agent.id === id)?.repo || 'Off'} · Uses only your current message and this agent’s saved note.</p>}
            <details>
              <summary>Create an agent</summary>
              <form onSubmit={event => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                void manage({ create: data.get('name'), repo: data.get('repo') });
              }}>
                <input name="name" required maxLength={40} aria-label="New agent name" placeholder="New agent name" />
                <select name="repo" aria-label="Allowed repository">
                  <option value="">GitHub off</option>
                  {repos.map(repo => <option key={repo} value={repo}>{repo}</option>)}
                </select>
                <button className="tone" disabled={saving || savingMemory}>Create and select</button>
              </form>
            </details>
            {id && (removing ? <>
              <p>Delete this agent, its daily tasks, memory and run history? Existing chat messages will remain.</p>
              <button type="button" className="tone" disabled={saving || savingMemory} onClick={() => manage({ remove: true })}>Confirm deletion</button>
              <button type="button" className="tone" onClick={() => remove(false)}>Cancel</button>
            </> : <button type="button" className="tone" onClick={() => remove(true)}>Delete agent</button>)}
          </div>
          <form className="agentProfile" onSubmit={save}>
            <fieldset disabled={saving}>
              <legend>Profile and permissions</legend>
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
          <DailyTasks id={id} />
          {!id && <ReadmeWatches repos={repos} />}
          <details className="watchList">
            <summary>Permission history</summary>
            <p>Last 50 permission, schedule and publishing events as of opening this panel. Reopen to refresh. This log is separate from chat history.</p>
            {!permissions.length ? <p>No recorded changes.</p> : <ol>
              {permissions.map(event => <li key={event.seq}>{event.action} · {new Date(event.at).toLocaleString()}</li>)}
            </ol>}
          </details>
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
