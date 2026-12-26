import { useEffect, useRef, useState } from 'react';
import { hasLocal, local, releaseModel } from './engine';
import { type Model, collection, inspect, validId, modelRepoFromInput, searchBrowserModels, validModelSearch } from './models';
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
  portable = false,
}: {
  source: string;
  preview: (m: Model) => void;
  connect: (id?: string) => void;
  portable?: boolean;
}) {
  const [items, list] = useState<Listing[]>([]),
    [query, search] = useState(''),
    [request, submit] = useState({ term: '', seq: 0 }),
    [message, status] = useState('Loading catalog…'),
    [previewStatus, checking] = useState(''),
    [chosen, pick] = useState<Listing>(),
    [limit, more] = useState(12);
  const check = useRef<AbortController | null>(null);
  const cloud = source === 'Hosted';
  const browserListing = (id: string) => ({ id, name: id.split('/')[1], context: 0, description: '' });
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    list([]);
    if (cloud && portable) { status(''); return () => controller.abort(); }
    status(request.term && !cloud ? 'Searching Hugging Face…' : 'Loading catalog…');
    const offline = () => {
      if (signal.aborted) return;
      if (!cloud && !request.term) {
        list(collection.map((m) => browserListing(m.id)));
        status('Showing built-in models. The online catalog is unavailable.');
      } else status(cloud ? 'Catalog unavailable. Try again later.' : 'Online search unavailable. Try again or open a public model ID.');
    };
    if (!cloud && request.term) {
      searchBrowserModels(request.term, signal)
        .then((ids) => {
          if (signal.aborted) return;
          list(ids.map(browserListing));
          status('');
        })
        .catch(offline);
    } else {
      fetch('/api/models?source=' + (cloud ? 'cloud' : 'local'), { signal })
        .then(async (r) => {
          if (!r.ok) throw Error();
          const d: any = await r.json();
          if (!signal.aborted) {
            list(cloud ? d.models : d.models.map(browserListing));
            status(d.offline ? 'Showing built-in models. The online catalog is unavailable.' : '');
          }
        }).catch(offline);
    }
    return () => controller.abort();
  }, [cloud, portable, request]);
  useEffect(() => () => check.current?.abort(), []);
  async function openBrowserModel(model: Listing) {
    check.current?.abort();
    const flag = new AbortController();
    check.current = flag;
    pick(model);
    checking('Checking browser compatibility…');
    try {
      const found = await inspect(model.id, flag.signal);
      if (!flag.signal.aborted) preview(found);
    } catch (e) {
      if (!flag.signal.aborted) {
        checking(e instanceof Error ? e.message : 'Model unavailable.');
        pick(undefined);
      }
    } finally {
      if (check.current === flag) check.current = null;
    }
  }
  function searchOnline(e: React.FormEvent) {
    e.preventDefault();
    check.current?.abort();
    checking('');
    pick(undefined);
    more(12);
    const term = query.trim();
    const repo = modelRepoFromInput(term);
    if (repo) return void openBrowserModel(browserListing(repo));
    if (term && !validModelSearch(term)) {
      checking('Enter a model or publisher name, a public owner/model ID, or a Hugging Face model link.');
      return;
    }
    submit({ term, seq: request.seq + 1 });
  }
  if (cloud && portable) return (
    <div className="trial">
      <h3>Use your own provider API</h3>
      <p>Hosted AI in Veyra Local uses your personal provider key. Load the models your key can access directly from the provider. The local download includes no Veyra cloud key, and provider charges may apply.</p>
      <button className="solid" onClick={() => connect('provider:0')}>Open provider settings</button>
      <button className="soft" onClick={() => connect('codex')}>Connect OpenAI Coding API</button>
    </div>
  );
  const filtered = cloud
    ? items.filter((m) => (m.id + ' ' + m.name).toLowerCase().includes(query.trim().toLowerCase()))
    : items;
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
          ? 'Search hosted OpenRouter models. Browsing the list doesn’t send chat or require a key; using a hosted model may require a key and incur charges.'
          : 'Search public Hugging Face models by name or publisher, or paste a Hugging Face model link. Preview checks compatibility before anything downloads.'}
      </p>
      {cloud ? <input
        type="search"
        aria-label="Filter hosted models"
        placeholder="Filter OpenRouter models"
        value={query}
        maxLength={160}
        onChange={(e) => { search(e.target.value); pick(undefined); more(12); }}
      /> : <form className="modelSearch" onSubmit={searchOnline}>
        <label htmlFor="model-search">Search online models</label>
        <div className="tryActions">
          <input id="model-search" type="search" placeholder="Try Qwen, SmolLM or owner/model"
            value={query} maxLength={220} onChange={(e) => { check.current?.abort(); pick(undefined); checking(''); search(e.target.value); }} />
          <button type="submit" className="soft"><Search aria-hidden="true" /> Search</button>
          {request.term && <button type="button" onClick={() => {
            check.current?.abort(); search(''); pick(undefined); checking(''); more(12);
            submit({term:'',seq:request.seq+1});
          }}>Clear</button>}
        </div>
        <small>Only the search text goes to Hugging Face. Downloads are always your choice.</small>
      </form>}
      {!cloud && request.term && <small>Hugging Face results for “{request.term}”</small>}
      {(previewStatus || message) && <p role="status">{previewStatus || message}</p>}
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
              onClick={() => cloud ? pick(m) : void openBrowserModel(m)}
            >
              <span>
                {m.name}
                <small>{m.id.split('/')[0]}</small>
              </span>
              Preview ↗
            </button>
          ))}
          {!filtered.length && !message && !previewStatus && <p>{cloud ? 'No matching hosted models.' : 'No browser candidates found. Try a shorter name or switch to Hosted.'}</p>}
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
