import { useEffect, useRef, useState } from 'react';
import { hasLocal, local, releaseModel } from './engine';
import { type Model, inspect, validId } from './models';
import { ArrowLeft, Download, Play, Cloud, Search } from 'lucide-react';
export function Trial({
  m,
  back,
  use,
  active,
}: {
  m: Model;
  back: () => void;
  use: () => void;
  active: boolean;
}) {
  const [prompt, edit] = useState(
      'Write a small Python function that removes duplicates while preserving order.',
    ),
    [output, write] = useState(''),
    [progress, show] = useState(''),
    [ready, set] = useState(false),
    [running, run] = useState(false);
  const task = useRef<AbortController | null>(null);
  const device = validId(m.id);
  useEffect(() => {
    if (device) hasLocal(m.id).then(set);
    return () => {
      task.current?.abort();
    };
  }, [m.id]);
  async function test(chat: boolean) {
    if (task.current) return;
    const controller = new AbortController();
    task.current = controller;
    run(true);
    write('');
    show('Preparing model…');
    try {
      const result = await local(
        chat ? [{ role: 'user', content: prompt }] : null,
        false,
        controller.signal,
        (s, t) => {
          if (s !== 'uncached') show(s);
          if (t) write(t);
        },
        m.id,
      );
      set(true);
      show((await hasLocal(m.id)) ? 'Ready on this device' : 'Ready in this tab');
      if (chat) write(result || 'No response. Try a shorter prompt.');
    } catch (e) {
      show(
        controller.signal.aborted ? 'Stopped' : e instanceof Error ? e.message : 'Download failed.',
      );
    } finally {
      task.current = null;
      run(false);
    }
  }
  return (
    <div className="trial">
      <button className="backMarket" onClick={back}>
        <ArrowLeft />
        Model library
      </button>
      <div className="modelCover">
        <small>{device ? 'ON DEVICE · Q8' : 'SYSTEM MODEL'}</small>
        <h2>{m.name}</h2>
        {m.note} {m.size}
      </div>
      {device ? (
        <>
          <p>
            Downloading loads model files from Hugging Face into browser storage. A preview runs
            locally, outside your chat. Storage and memory requirements vary.
          </p>
          <a href={'https://huggingface.co/' + m.id} target="_blank" rel="noreferrer">
            Model card & license ↗
          </a>
          <textarea
            maxLength={500}
            aria-label="Preview prompt"
            value={prompt}
            onChange={(e) => edit(e.target.value)}
            rows={3}
          />
          {progress && <small role="status">{progress}</small>}
          {output && <pre>{output}</pre>}
          {running ? (
            <button className="soft" onClick={() => task.current?.abort()}>
              Stop
            </button>
          ) : (
            <div className="tryActions">
              {!ready && (
                <button className="soft" onClick={() => test(false)}>
                  <Download />
                  Download
                </button>
              )}
              <button disabled={!prompt.trim()} className="soft" onClick={() => test(true)}>
                <Play />
                {ready ? 'Run preview' : 'Download & try'}
              </button>
            </div>
          )}
        </>
      ) : (
        <p>
          {m.id === 'cloud'
            ? 'Sends chat and attachments to the configured server.'
            : 'Uses the model built into this browser.'}
        </p>
      )}
      <button className="solid" disabled={running} onClick={use}>
        {active ? 'Keep current model' : 'Use this model'}
      </button>
    </div>
  );
}
type Listing = {
  id: string;
  name: string;
  context: number;
  description: string;
};
export function Discover({
  source,
  preview,
  connect,
}: {
  source: string;
  preview: (m: Model) => void;
  connect: (id?: string) => void;
}) {
  const [items, list] = useState<Listing[]>([]),
    [query, search] = useState(''),
    [message, status] = useState('Loading catalog…'),
    [chosen, pick] = useState<Listing>(),
    [limit, more] = useState(12);
  const cloud = source === 'Hosted';
  useEffect(() => {
    let live = true;
    fetch('/api/models?source=' + (cloud ? 'cloud' : 'local'))
      .then(async (r) => {
        if (!r.ok) throw Error();
        const d: any = await r.json();
        if (live) {
          list(cloud ? d.models : d.models.map((id: string) => ({ id, name: id.split('/')[1] })));
          status(d.offline ? 'Showing built-in models. Catalog offline.' : '');
        }
      })
      .catch(() => {
        if (live) status('Catalog unavailable. Try again later.');
      });
    return () => {
      live = false;
    };
  }, [cloud]);
  const filtered = items.filter((m) => (m.id + m.name).toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="trial">
      {cloud && !chosen && !query && (
        <div className="astra">
          <small>OPENAI · STANDARD &amp; PLUS</small>
          <h2>GPT-6.3 Astra</h2>
          <p>Complex code, research and design. Cloud replies use the site’s OpenAI key on paid plans.</p>
          <button onClick={() => connect('gpt-6.3-astra')}>Connect Astra ↗</button>
          <button onClick={() => connect('gpt-6.2-sol')}>Try GPT-6.2 Sol ↗</button>
        </div>
      )}
      <p>
        {cloud
          ? 'Cloud AI runs through the site’s OpenAI connection on Standard and Plus. Other providers use your own keys.'
          : 'Public Hugging Face models. Open a listing to check format, size and browser compatibility.'}
      </p>
      <input
        placeholder="Search models or publishers"
        value={query}
        onChange={(e) => {
          search(e.target.value);
          pick(undefined);
          more(12);
        }}
      />
      {message && <p role="status">{message}</p>}
      {chosen && cloud ? (
        <>
          <button className="backMarket" onClick={() => pick(undefined)}>
            <ArrowLeft />
            Results
          </button>
          <div className="modelCover">
            <Cloud />
            <h2>{chosen.name}</h2>
            {chosen.context?.toLocaleString()} context tokens
          </div>
          <p>{chosen.description}</p>
          <code>{chosen.id}</code>
          <button className="solid" onClick={() => connect()}>
            Open provider settings
          </button>
          <p>
            Select OpenRouter, load your available models and choose the ID above. Hosted weights
            are not downloadable here.
          </p>
        </>
      ) : (
        <>
          {filtered.slice(0, limit).map((m) => (
            <button
              key={m.id}
              className="listing"
              disabled={!cloud && !!chosen}
              onClick={async () => {
                pick(m);
                if (!cloud) {
                  status('Checking compatibility…');
                  try {
                    preview(await inspect(m.id));
                  } catch (e) {
                    status(e instanceof Error ? e.message : 'Unavailable');
                    pick(undefined);
                  }
                }
              }}
            >
              <span>
                {m.name}
                <small>{m.id.split('/')[0]}</small>
              </span>
              Preview ↗
            </button>
          ))}
          {!filtered.length && !message && <p>No matching models.</p>}
          {limit < filtered.length && (
            <button className="soft" onClick={() => more(limit + 12)}>
              More results
            </button>
          )}
        </>
      )}
    </div>
  );
}
