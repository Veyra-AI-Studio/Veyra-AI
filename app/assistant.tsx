'use client';
import { useState, useEffect, useRef, type CSSProperties } from 'react';
import {
  FolderOpen,
  GitBranch,
  CodeXml,
  Sparkles,
  Layers3,
  PanelLeft,
  Plus,
  Search,
  Bookmark,
  LayoutGrid,
  Settings2,
  Settings,
  Menu,
  ChevronDown,
  Check,
  Palette,
  X,
  Trash2,
  FileText,
  Send,
  Mic,
  MicOff,
  Monitor,
  Cloud,
  MessageCircleDashed,
  Pin,
  PinOff,
  LoaderCircle,
  Square,
  RotateCcw,
  MessageSquare,
  Download,
  Ellipsis,
  UserRound,
  SlidersHorizontal,
  Paperclip,
  TriangleAlert,
  AlignLeft,
  List,
  Feather,
  Scale,
} from 'lucide-react';
import {
  tasks,
  languages,
  type Focus,
  looksSensitive,
  type Brand,
  styles,
  type Style,
  type Chat,
  type Turn,
} from './shared';
import { type Engine, answer, hasNative, hasLocal } from './engine';
import { BrandForm, Clipboard, Message, Modal, prompts, starters, Switch } from './parts';

import { Plans, usePlans } from './membership';
import { names, type Item } from './plans';
import { Collection, downloadChat } from './collection';

type Overlay =
  | 'plans'
  | 'tools'
  | 'search'
  | 'saved'
  | 'library'
  | 'settings'
  | 'studio'
  | 'download'
  | 'manage'
  | 'clear'
  | 'delete'
  | 'temp'
  | null;
type Config = { brand: Brand; admin: boolean; cloud: boolean; scope: string };
type Voice = {
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: (e: { results: { 0: { transcript: string } }[] }) => void;
  onerror: () => void;
  onend: () => void;
  lang: string;
};
type Prefs = { name: string; pinned: number[]; automatic: boolean; compact: boolean };
const initPrefs: Prefs = { name: '', pinned: [0, 1, 2], automatic: true, compact: false };
const styleIcons = { Balanced: Scale, Concise: AlignLeft, Detailed: List, Creative: Feather };
function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
const assistantName = (s: string) => (/\bai$/i.test(s) ? s : s + ' AI');
const id = () => crypto.randomUUID();
const starStyles = Array.from({ length: 102 }, (_, i) => ({
  top: (((i * i * 371 + 67 * i + 716) % 997) / 997) * 100 + '%',
  left: (((i * i * 547 + 211 * i + 173) % 991) / 991) * 100 + '%',
  width: i % 8 === 0 ? '1.8px' : '1.1px',
  opacity: 0.18 + ((i * 41) % 53) / 100,
}));

export default function Assistant({
  initialBrand,
  portable = false,
}: {
  initialBrand: Brand;
  portable?: boolean;
}) {
  const plans = usePlans();
  const [planResult, setResult] = useState('');
  useEffect(() => {
    const url = new URL(location.href);
    const result = url.searchParams.get('plans');
    if (result && !portable) {
      setResult(result);
      show('plans');
      url.searchParams.delete('plans');
      history.replaceState(null, '', url);
    }
  }, []);
  const [config, setConfig] = useState<Config | null>(null);
  const brand = config?.brand || initialBrand;
  const [prefs, setPrefs] = useState<Prefs>(initPrefs);
  const [chats, setChats] = useState<Chat[]>([]);
  const [folder, filterFolder] = useState('');
  const [project, assignProject] = useState('');
  const isMax = plans.tier === 'max';
  const projects = Array.from(
    new Set(chats.map((c) => c.project).filter((v): v is string => !!v)),
  ).sort();
  const selectedFolder = isMax && projects.includes(folder) ? folder : '';
  const visibleChats = selectedFolder ? chats.filter((c) => c.project === selectedFolder) : chats;
  const [current, select] = useState<string | null>(null);
  const [temporary, temp] = useState(false),
    [privateChat, saveTemp] = useState<Chat | null>(null);
  const active = temporary ? privateChat : chats.find((c) => c.id === current);
  const turns = active?.turns || [];
  const [collapsed, collapse] = useState(false),
    [mobile, drawer] = useState(false);
  const [modal, show] = useState<Overlay>(null);
  const [pop, open] = useState<'engine' | 'style' | null>(null);
  const [draft, type] = useState(''),
    [file, attach] = useState<{ name: string; text: string } | null>(null);
  const [focus, setFocus] = useState<Focus | undefined>();
  function codeMode(on: boolean) {
    setFocus(on ? { task: 'Build', language: 'Auto' } : undefined);
    present(null);
    requestAnimationFrame(() => input.current?.focus());
  }
  const [style, pick] = useState<Style>('Balanced');
  const [native, setNative] = useState(false),
    [local, setLocal] = useState(false);
  const [uncached, cacheWarning] = useState(false);
  const [status, busy] = useState(''),
    [output, stream] = useState(''),
    [error, fail] = useState('');
  const [query, search] = useState(''),
    [target, edit] = useState<Chat | null>(null);
  const [renamed, rename] = useState(''),
    [name, identify] = useState('');
  const [recording, record] = useState(false),
    [voice, voiceAvailable] = useState(false);
  const [toast, notify] = useState(''),
    [storageError, setStorageError] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null),
    picker = useRef<HTMLInputElement>(null),
    feed = useRef<HTMLDivElement>(null);
  const audio = useRef<Voice | null>(null),
    task = useRef<AbortController | null>(null),
    stick = useRef(true);
  const runAgain = useRef(false);
  const engine: Engine =
    prefs.automatic && config?.cloud ? 'cloud' : native && !prefs.compact ? 'native' : 'local';
  const pending = !!status || !!output;
  const scope = 'veyra-v1-' + config?.scope;
  const capacity = engine === 'cloud' ? 16000 : 6100;
  const over = draft.length + (file?.text.length || 0) > capacity;
  function load() {
    fetch('/api/config', { cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return (await r.json()) as Config;
      })
      .catch(() => ({ brand: initialBrand, cloud: false, admin: false, scope: 'offline' }))
      .then((c) => {
        const key = 'veyra-v1-' + c.scope;
        const p = read(key + '-prefs', initPrefs);
        setPrefs(p);
        identify(p.name);
        setChats(read<Chat[]>(key + '-chats', []));
        setConfig(c);
      });
  }
  useEffect(() => {
    load();
    hasNative().then(setNative);
    hasLocal().then(setLocal);
    voiceAvailable(
      !!(window as any).SpeechRecognition || !!(window as any).webkitSpeechRecognition,
    );
    return () => {
      task.current?.abort();
      audio.current?.abort();
    };
  }, []);
  useEffect(() => {
    document.title = assistantName(brand.name);
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (icon) icon.href = brand.logo || '/favicon.svg';
  }, [brand]);
  useEffect(() => {
    if (!config) return;
    setStorageError(!write(scope + '-prefs', prefs) || !write(scope + '-chats', chats));
  }, [chats, prefs, scope, config]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => notify(''), 3200);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    const t = input.current;
    if (t) {
      t.style.height = 'auto';
      t.style.height = Math.min(168, t.scrollHeight) + 'px';
    }
  }, [draft, active?.id]);
  useEffect(() => {
    const f = feed.current;
    if (f && stick.current) f.scrollTop = f.scrollHeight;
  }, [status, output, active, error]);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        open(null);
        if (!modal) drawer(false);
      }
      if (modal) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        present('search');
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        reset();
      }
    }
    const outside = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.popover')) open(null);
    };
    document.addEventListener('keydown', keys);
    document.addEventListener('pointerdown', outside);
    return () => {
      document.removeEventListener('keydown', keys);
      document.removeEventListener('pointerdown', outside);
    };
  });
  function present(m: Overlay) {
    drawer(false);
    open(null);
    search('');
    show(m);
    if (m === 'settings') identify(prefs.name);
    if (m === 'plans') {
      setResult('');
      void plans.refresh();
    }
  }
  function cancel() {
    task.current?.abort();
    task.current = null;
    busy('');
    stream('');
    audio.current?.abort();
    record(false);
  }
  function reset(next: string | null = null, t = false) {
    setFocus(chats.find((c) => c.id === next)?.focus);
    cancel();
    temp(t);
    saveTemp(null);
    select(next);
    fail('');
    type('');
    attach(null);
    present(null);
    stick.current = true;
    if (!next) requestAnimationFrame(() => input.current?.focus());
  }
  function promptText(text: string) {
    present(null);
    type(text);
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(text.length, text.length);
    });
  }
  function saveChat(c: Chat) {
    if (temporary) saveTemp(c);
    else {
      setChats((list) => [c, ...list.filter((v) => v.id !== c.id)]);
      select(c.id);
    }
  }
  function pin(i: number) {
    const pinned = prefs.pinned.includes(i)
      ? prefs.pinned.filter((n) => n !== i)
      : [...prefs.pinned, i];
    setPrefs({ ...prefs, pinned });
  }
  function manage(chat: Chat) {
    assignProject(chat.project || '');
    edit(chat);
    rename(chat.title);
    present('manage');
  }
  function bookmark(chat: Chat, i: number) {
    const copy = {
      ...chat,
      turns: chat.turns.map((v, n) => (n === i ? { ...v, saved: !v.saved } : v)),
    };
    setChats((list) => list.map((c) => (c.id === chat.id ? copy : c)));
    notify(copy.turns[i].saved ? 'Reply saved' : 'Removed from saved');
  }
  function addFile(f?: File) {
    if (!f) return;
    if (
      f.size > capacity * 4 ||
      !f.name.match(
        /\.(txt|md|csv|json|log|tsx?|jsx?|mjs|cjs|py|html|css|xml|sql|go|rs|java|cs|cpp|c|h|lua|php|rb|swift|kt|sh|yaml|yml|vue|svelte)$/i,
      )
    ) {
      notify('Attach a small text, code or CSV file.');
      return;
    }
    f.text()
      .then((text) => {
        if (!text.trim() || text.length > capacity - 80) {
          notify('Choose a text file under ' + (capacity - 80).toLocaleString() + ' characters.');
          return;
        }
        if (looksSensitive(text)) {
          notify('Remove private keys before attaching this file.');
          return;
        }
        attach({ name: f.name.slice(0, 110), text });
        input.current?.focus();
      })
      .catch(() => notify('That file couldn’t be read. Please try another.'));
  }
  function mic() {
    if (recording) {
      audio.current?.stop();
      return;
    }
    const S = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!S) {
      notify('Dictation is unavailable in this browser.');
      return;
    }
    try {
      const s: Voice = new S();
      audio.current = s;
      s.lang = navigator.language || 'en-US';
      s.onresult = (e) => type((v) => (v ? v + ' ' : '') + e.results[0][0].transcript);
      s.onerror = () => {
        record(false);
        notify('Dictation stopped. Check microphone permissions.');
      };
      s.onend = () => {
        record(false);
        audio.current = null;
      };
      s.start();
      record(true);
    } catch {
      record(false);
      notify('Couldn’t start dictation. Check microphone access.');
    }
  }
  async function send(retry = false, confirmed = false) {
    if (task.current || !config || (!retry && ((!draft.trim() && !file) || over))) return;
    if (!retry && looksSensitive(draft)) {
      notify('This looks like a private key. Remove it before sending.');
      return;
    }
    if (engine === 'local' && !local && !confirmed) {
      runAgain.current = retry;
      present('download');
      return;
    }
    const user: Turn = {
      role: 'user',
      focus,
      content:
        draft.trim() ||
        (focus ? focus.task + ' the attached code.' : 'Summarize the attached file.'),
      ...(file ? { attachment: file.name, fileText: file.text } : {}),
    };
    const convo = retry
      ? turns.at(-1)?.role === 'assistant'
        ? turns.slice(0, -1)
        : turns
      : [...turns, user];
    if (!convo.length) return;
    const chat: Chat = {
      project: active ? active.project : selectedFolder || undefined,
      focus,
      id: active?.id || id(),
      updated: Date.now(),
      title:
        active?.title ||
        (draft.trim() || file?.name || 'New chat').replace(/\s+/g, ' ').slice(0, 67),
      turns: convo,
    };
    if (confirmed) present(null);
    const controller = new AbortController();
    task.current = controller;
    stick.current = true;
    fail('');
    busy(engine === 'local' ? 'Loading local AI…' : 'Thinking…');
    stream('');
    if (!retry) {
      type('');
      attach(null);
    }
    if (!retry || turns.at(-1)?.role !== 'assistant') saveChat(chat);
    let partial = '';
    try {
      const persona =
        plans.profile && engine !== 'cloud'
          ? { ...brand, instructions: brand.instructions + ' ' + plans.profile.content }
          : brand;
      const result = await answer(engine, persona, style, convo, controller.signal, (s, t) => {
        if (controller.signal.aborted) return;
        if (s === 'uncached') {
          cacheWarning(true);
          return;
        }
        partial = t;
        busy(s || 'Writing…');
        stream(t);
        if (engine === 'local' && (s === 'Thinking…' || t)) setLocal(true);
      });
      if (controller.signal.aborted) return;
      if (!result?.trim()) throw Error('No response was generated. Try rephrasing the question.');
      saveChat({ ...chat, turns: [...convo, { role: 'assistant', content: result.trim() }] });
    } catch (e) {
      if (controller.signal.aborted) {
        if (engine === 'local') hasLocal().then(setLocal);
        if (partial && task.current === controller)
          saveChat({ ...chat, turns: [...convo, { role: 'assistant', content: partial }] });
      } else {
        fail(
          engine === 'native'
            ? 'The built-in model couldn’t answer. Switch to the compact model in settings.'
            : e instanceof Error
              ? e.message
              : 'Please try again.',
        );
        if (engine === 'local') hasLocal().then(setLocal);
      }
    } finally {
      if (task.current === controller) {
        task.current = null;
        busy('');
        stream('');
      }
    }
  }
  const saved = chats.flatMap((c) =>
    c.turns.flatMap((t, i) => (t.saved ? [{ chat: c, turn: t, i }] : [])),
  );
  const matches = chats.filter((c) =>
    [c.title, ...c.turns.map((t) => t.content)].some((t) =>
      t.toLowerCase().includes(query.toLowerCase()),
    ),
  );
  const showPrompts = prompts
    .map((p, i) => ({ ...p, i }))
    .filter((p) => (p.name + ' ' + p.text).toLowerCase().includes(query.toLowerCase()));
  const icon = brand.logo || '/favicon.svg';
  const engineLabel =
    engine === 'cloud' ? 'Cloud AI' : engine === 'native' ? 'Built-in AI' : 'Compact AI';
  const engineInfo =
    engine === 'cloud'
      ? 'Messages and attached text are sent to the cloud to generate replies.'
      : engine === 'native'
        ? 'This browser’s built-in language model runs on your device.'
        : 'A compact model runs on this device. It’s best for short questions and simple drafts.';
  const drawerView = (
    <aside className={(collapsed ? 'narrow ' : '') + (mobile ? 'show' : '')} aria-label="Sidebar">
      <div className="side-head">
        <button className="brand" onClick={() => reset()} aria-label={brand.name + ' home'}>
          <img src={icon} alt="" />
          <strong>{brand.name}</strong>
        </button>
        <button
          className="icon hide-phone"
          onClick={() => collapse(true)}
          aria-label="Collapse sidebar"
        >
          <PanelLeft size={19} />
        </button>
        <button
          className="icon only-phone"
          onClick={() => drawer(false)}
          aria-label="Close sidebar"
        >
          <X size={20} />
        </button>
      </div>
      <button className="new" onClick={() => reset()}>
        <Plus size={20} />
        New chat<span className="shortcut">Ctrl ⇧ O</span>
      </button>
      <nav>
        <button className="devMode" aria-pressed={!!focus} onClick={() => codeMode(!focus)}>
          <CodeXml />
          {focus ? 'Switch to chat' : brand.name + ' Code'}
        </button>
        <button onClick={() => present('search')}>
          <Search />
          Search chats<kbd>Ctrl K</kbd>
        </button>
        <button onClick={() => present('saved')}>
          <Bookmark />
          Saved{saved.length > 0 && <kbd>{saved.length}</kbd>}
        </button>
        <button onClick={() => present('library')}>
          <LayoutGrid />
          Prompt library
        </button>
      </nav>
      <div className="side-scroll">
        {!!prefs.pinned.length && (
          <section>
            <h4>Pinned prompts</h4>
            {prefs.pinned.map((i) => {
              const p = prompts[i];
              return (
                p && (
                  <div className="side-line" key={i}>
                    <button className="side-item" onClick={() => promptText(p.text)}>
                      <p.icon size={16} />
                      <span>{p.name}</span>
                    </button>
                    <button className="mini" onClick={() => pin(i)} aria-label={'Unpin ' + p.name}>
                      <PinOff size={15} />
                    </button>
                  </div>
                )
              );
            })}
          </section>
        )}
        <section>
          <h4>Recent chats</h4>
          {isMax && (
            <div className="folders">
              <FolderOpen size={16} />
              <select
                value={selectedFolder}
                aria-label="Filter by project"
                onChange={(e) => filterFolder(e.target.value)}
              >
                <option value="">All projects</option>
                {projects.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              {selectedFolder && (
                <button
                  className="icon"
                  title="Export project"
                  aria-label="Export project"
                  onClick={() => downloadChat(visibleChats, selectedFolder, true)}
                >
                  <Download size={15} />
                </button>
              )}
            </div>
          )}
          {isMax && !projects.length && chats.length > 0 && (
            <p className="folderHelp">Open a chat’s ••• menu to add it to a project.</p>
          )}
          {!chats.length && (
            <div className="empty-history">Your conversations will appear here.</div>
          )}
          {visibleChats.map((c) => (
            <div className={'side-line ' + (current === c.id ? 'selected' : '')} key={c.id}>
              <button className="side-item" onClick={() => reset(c.id)}>
                <span>{c.title}</span>
              </button>
              <button className="mini" onClick={() => manage(c)} aria-label={'Manage ' + c.title}>
                <Ellipsis size={17} />
              </button>
            </div>
          ))}
        </section>
      </div>
      <div className="side-foot">
        {plans.tier !== 'free' && (
          <button className="studio" onClick={() => present('tools')}>
            <Layers3 />
            My tools
          </button>
        )}
        {portable ? (
          <a
            className="studio"
            style={{ color: '#b9adff', textDecoration: 'none' }}
            target="_blank"
            rel="noreferrer"
            href="https://veyra-ai-studio.viridmap32.chatgpt.site/?plans=compare"
          >
            Veyra web plans ↗
          </a>
        ) : (
          <button className="studio plan-link" onClick={() => present('plans')}>
            <Sparkles />
            Plans
            <span>
              {plans.preview ? 'Preview · ' : ''}
              {names[plans.tier]}
            </span>
          </button>
        )}
        {config?.admin && !plans.account.available && (
          <button
            className="studio"
            onClick={() => {
              present('plans');
              setResult('stripe');
            }}
          >
            <Settings2 />
            Connect Stripe
          </button>
        )}
        {config?.admin && (
          <button className="studio" onClick={() => present('studio')}>
            <Palette size={19} />
            Brand studio
          </button>
        )}
        <button className="account" onClick={() => present('settings')} aria-label="Settings">
          <span className="avatar">
            {prefs.name ? prefs.name[0].toUpperCase() : <UserRound size={18} />}
          </span>
          <span className="alias">{prefs.name || 'My workspace'}</span>
          <Settings size={18} />
        </button>
      </div>
    </aside>
  );

  const top = (
    <header>
      <button className="icon only-phone" aria-label="Open menu" onClick={() => drawer(true)}>
        <Menu size={21} />
      </button>
      {collapsed && (
        <button
          className="icon hide-phone"
          onClick={() => collapse(false)}
          aria-label="Expand sidebar"
        >
          <PanelLeft size={20} />
        </button>
      )}
      <div className="popover model">
        <button
          className="model-picker"
          aria-expanded={pop === 'engine'}
          onClick={() => open(pop === 'engine' ? null : 'engine')}
        >
          <img src={icon} alt="" className="only-phone" />
          {assistantName(brand.name)}
          <ChevronDown size={16} />
        </button>
        {pop === 'engine' && (
          <div className="menu engine">
            <h4>AI connection</h4>
            <button
              onClick={() => {
                setPrefs({ ...prefs, automatic: true, compact: false });
                open(null);
              }}
            >
              <Settings2 />
              <div>
                Auto
                <small>
                  {config?.cloud ? 'Use cloud AI' : 'Use the best available local model'}
                </small>
              </div>
              {prefs.automatic && <Check />}
            </button>
            <button
              onClick={() => {
                setPrefs({ ...prefs, automatic: false });
                open(null);
              }}
            >
              <Monitor />
              <div>
                On device<small>Keep messages on this device</small>
              </div>
              {!prefs.automatic && <Check />}
            </button>
            <button className="menu-foot" onClick={() => present('settings')}>
              Connection settings
            </button>
          </div>
        )}
      </div>
      <div className={'temp ' + (temporary ? 'checked' : '')}>
        <button
          aria-label="Temporary chat"
          title="Temporary chat"
          onClick={() => (turns.length ? present('temp') : reset(null, !temporary))}
        >
          <MessageCircleDashed size={18} />
          <span>Temporary chat</span>
        </button>
        <Switch
          label="Temporary chat mode"
          checked={temporary}
          toggle={() => (turns.length ? present('temp') : reset(null, !temporary))}
        />
      </div>
    </header>
  );

  const composer = (
    <div className="compose-wrap">
      <div
        className={'composer ' + (over ? 'over' : '')}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          addFile(e.dataTransfer.files[0]);
        }}
      >
        {focus && (
          <div className="devTools">
            <CodeXml size={18} />
            <strong>Code</strong>
            <select
              aria-label="Coding task"
              value={focus.task}
              onChange={(e) => setFocus({ ...focus, task: e.target.value as Focus['task'] })}
            >
              {Object.keys(tasks).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <select
              aria-label="Programming language"
              value={focus.language}
              onChange={(e) =>
                setFocus({ ...focus, language: e.target.value as Focus['language'] })
              }
            >
              {languages.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
            <button className="icon" aria-label="Exit coding mode" onClick={() => codeMode(false)}>
              <X size={16} />
            </button>
          </div>
        )}
        {plans.profile && engine !== 'cloud' && (
          <div className="attachment">
            <UserRound size={15} />
            <span>{plans.profile.title}</span>
            <button className="icon" onClick={() => plans.choose('')} aria-label="Turn profile off">
              <X size={14} />
            </button>
          </div>
        )}
        {file && (
          <div className="attachment">
            <FileText size={15} />
            <span>{file.name}</span>
            <button className="icon" aria-label="Remove file" onClick={() => attach(null)}>
              <X size={14} />
            </button>
          </div>
        )}
        <textarea
          spellCheck={focus ? false : undefined}
          className={focus ? 'devInput' : ''}
          id="prompt"
          aria-label="Message"
          rows={1}
          ref={input}
          placeholder={
            recording
              ? 'Listening…'
              : focus
                ? {
                    Build: 'Describe what you want to build…',
                    Debug: 'Paste your code, error and expected result…',
                    Explain: 'Paste a snippet or attach a file to walk through…',
                    Refactor: 'Paste your code and describe what to improve…',
                    Test: 'Paste a function and describe its expected behavior…',
                  }[focus.task]
                : 'Ask ' + brand.name + ' anything...'
          }
          value={draft}
          onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === 'Enter' &&
              !e.shiftKey &&
              (!focus || e.ctrlKey || e.metaKey) &&
              !e.nativeEvent.isComposing &&
              window.matchMedia('(pointer: fine)').matches
            ) {
              e.preventDefault();
              send();
            }
          }}
        />
        <div className="composer-bar">
          <input
            hidden
            type="file"
            ref={picker}
            accept=".txt,.csv,.md,.json,.py,.ts,.js,.css,.xml,.html,.log,.jsx,.tsx,.mjs,.cjs,.sql,.go,.rs,.java,.cs,.cpp,.c,.h,.lua,.php,.rb,.swift,.kt,.sh,.yaml,.yml,.vue,.svelte"
            onChange={(e) => {
              addFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            className="icon attach"
            title="Attach a text, CSV or code file"
            aria-label="Attach file"
            onClick={() => picker.current?.click()}
          >
            <Plus size={20} />
          </button>
          <div className="popover style-picker">
            <button
              className="tone"
              onClick={() => open(pop === 'style' ? null : 'style')}
              aria-expanded={pop === 'style'}
            >
              <SlidersHorizontal size={16} />
              {style}
              <ChevronDown size={14} />
            </button>
            {pop === 'style' && (
              <div className="menu tones">
                <h4>Response style</h4>
                {(Object.keys(styles) as Style[]).map((k) => {
                  const Icon = styleIcons[k];
                  return (
                    <button
                      key={k}
                      onClick={() => {
                        pick(k);
                        open(null);
                      }}
                    >
                      <Icon />
                      {k}
                      {style === k && <Check />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <div className="fill" />
          {voice && (
            <button
              className={'icon mic ' + (recording ? 'live' : '')}
              aria-label={recording ? 'Stop dictation' : 'Dictate'}
              title="Dictate using your browser’s speech service"
              onClick={mic}
            >
              {recording ? <MicOff size={20} /> : <Mic size={20} />}
            </button>
          )}
          {pending ? (
            <button
              className="send"
              aria-label="Stop generating"
              onClick={() => task.current?.abort()}
            >
              <Square size={15} fill="currentColor" />
            </button>
          ) : (
            <button
              className="send"
              aria-label="Send message"
              disabled={(!draft.trim() && !file) || over || !config}
              onClick={() => send()}
            >
              <Send size={19} strokeWidth={2.15} />
            </button>
          )}
        </div>
      </div>
      {over && (
        <div className="error">
          Shorten your message and attachment to {capacity.toLocaleString()} characters.
        </div>
      )}
      {focus ? (
        <div className="devHint">{engineLabel} · Enter for a new line · Ctrl/⌘ + Enter to send</div>
      ) : (
        !active &&
        !file && (
          <div className="suggestions">
            {starters.map((s) => (
              <button
                key={s.name}
                onClick={() => (s.name === 'Code' ? codeMode(true) : promptText(s.text))}
              >
                <s.icon size={17} style={{ color: s.color }} />
                {s.name}
              </button>
            ))}
          </div>
        )
      )}
    </div>
  );
  const title = focus ? brand.name + ' Code' : temporary ? 'Temporary chat' : brand.greeting;
  const footer = (
    <footer>
      {storageError
        ? 'This browser can’t save your chat history.'
        : uncached && engine === 'local'
          ? 'This browser couldn’t save the model. Keep this tab open to avoid another download.'
          : temporary
            ? 'This chat won’t appear in your history.'
            : brand.name + ' can make mistakes. Check important information.'}{' '}
      <a className="credit" href="https://guns.lol/lowtidecoder" target="_blank" rel="noreferrer">
        Made with love by LowTideCoder <span aria-hidden="true">♥</span>
      </a>
    </footer>
  );
  const filteredSaved = saved.filter((v) =>
    (v.chat.title + ' ' + v.turn.content).toLowerCase().includes(query.toLowerCase()),
  );
  const findBox = (placeholder: string) => (
    <div className="find">
      <Search size={18} />
      <input
        type="search"
        autoFocus
        value={query}
        onChange={(e) => search(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
    </div>
  );
  const close = () => present(null);
  const updateBrand = (b: Brand) => {
    if (config) setConfig({ ...config, brand: b });
    close();
    notify('Brand settings saved');
  };
  return (
    <div className="app" style={{ '--accent': brand.color } as CSSProperties}>
      {mobile && (
        <button className="screen" onClick={() => drawer(false)} aria-label="Dismiss sidebar" />
      )}
      {drawerView}
      <main className={(active ? 'chatting' : 'welcome') + (focus ? ' coding' : '')}>
        {brand.landscape && <div className="scene" />}
        <div className="stars" aria-hidden="true">
          {starStyles.map((s, i) => (
            <i key={i} style={s} />
          ))}
        </div>
        {top}
        {config?.scope === 'offline' && (
          <button className="offline" onClick={load}>
            Site settings unavailable. Retry connection
          </button>
        )}
        {active ? (
          <div className="conversation">
            <div
              ref={feed}
              className="feed"
              onScroll={(e) => {
                const t = e.currentTarget;
                stick.current = t.scrollHeight - t.scrollTop - t.clientHeight < 90;
              }}
            >
              <div className="transcript">
                {turns.map((t, i) =>
                  t.role === 'user' ? (
                    <div className="own" key={i}>
                      <div>
                        {t.attachment && (
                          <div className="row">
                            <Paperclip size={15} />
                            {t.attachment}
                          </div>
                        )}
                        {t.content}
                      </div>
                    </div>
                  ) : (
                    <article key={i}>
                      <div className="author">
                        <img src={icon} alt="" />
                        {brand.name}
                      </div>
                      {t.focus && (
                        <small className="devLabel">
                          {t.focus.task} · {t.focus.language}
                        </small>
                      )}
                      <Message text={t.content} />
                      <div className="actions">
                        <Clipboard text={t.content} />
                        {!temporary && (
                          <button
                            className="icon"
                            title={t.saved ? 'Unsave' : 'Save reply'}
                            aria-label={t.saved ? 'Unsave' : 'Save reply'}
                            onClick={() => bookmark(active, i)}
                          >
                            <Bookmark size={16} fill={t.saved ? 'currentColor' : 'none'} />
                          </button>
                        )}
                        {isMax && !temporary && !pending && (
                          <button
                            className="branchBtn"
                            title="Start a separate chat from this reply"
                            onClick={() => {
                              const branch: Chat = {
                                ...active,
                                id: id(),
                                title: ('Branch · ' + active.title).slice(0, 90),
                                updated: Date.now(),
                                turns: turns.slice(0, i + 1).map((v) => ({ ...v, saved: false })),
                                focus: turns[i - 1]?.focus,
                              };
                              filterFolder(branch.project || '');
                              setFocus(branch.focus);
                              saveChat(branch);
                              fail('');
                              stick.current = true;
                              notify('New branch created');
                              input.current?.focus();
                            }}
                          >
                            <GitBranch size={15} />
                            Branch
                          </button>
                        )}
                        {i === turns.length - 1 && !pending && (
                          <button
                            className="icon"
                            aria-label="Regenerate"
                            title="Regenerate"
                            onClick={() => send(true)}
                          >
                            <RotateCcw size={16} />
                          </button>
                        )}
                      </div>
                    </article>
                  ),
                )}
                {pending && (
                  <article>
                    <div className="author">
                      <img src={icon} alt="" />
                      {brand.name}
                    </div>
                    {output ? (
                      <Message text={output} />
                    ) : (
                      <div className="row dim" role="status">
                        <LoaderCircle className="spin" size={18} />
                        {status}
                      </div>
                    )}
                  </article>
                )}
                {!!error && (
                  <div className="error" role="alert">
                    <TriangleAlert size={17} />
                    <span>{error}</span>
                  </div>
                )}
                {!pending && (!!error || turns.at(-1)?.role === 'user') && (
                  <div className="row">
                    <button className="soft" onClick={() => send(true)}>
                      <RotateCcw size={15} />
                      Try again
                    </button>
                    {turns.at(-1)?.role === 'user' && (
                      <button
                        className="plain"
                        onClick={() => {
                          const last = turns.at(-1)!;
                          if (turns.length === 1) {
                            setChats((list) => list.filter((c) => c.id !== active.id));
                            select(null);
                            saveTemp(null);
                          } else saveChat({ ...active, turns: turns.slice(0, -1) });
                          if (last.fileText)
                            attach({ name: last.attachment!, text: last.fileText });
                          fail('');
                          promptText(last.content);
                        }}
                      >
                        Edit message
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
            {composer}
          </div>
        ) : (
          <div className="start">
            <div className="hero">
              <div className="aura" />
              {focus ? (
                <div className="devLogo">
                  <CodeXml size={42} />
                </div>
              ) : (
                <img
                  className={brand.logo ? 'custom-hero' : 'orb'}
                  src={brand.logo || '/orb.png'}
                  alt=""
                />
              )}
              <h1 className={title.length > 36 ? 'long' : ''}>{title}</h1>
            </div>
            {composer}
          </div>
        )}
        {footer}
      </main>

      {modal === 'plans' && (
        <Plans state={plans} brand={brand.name} close={close} result={planResult} alert={notify} />
      )}
      {modal === 'tools' && plans.tier !== 'free' && (
        <Collection
          items={plans.items}
          tier={plans.tier}
          preview={plans.preview}
          active={plans.profile?.id || ''}
          update={plans.setItems}
          error={plans.libraryError}
          close={close}
          compare={() => present('plans')}
          hasChats={!!chats.length}
          bulk={() => downloadChat(chats, brand.name, true)}
          apply={(item: Item) => {
            if (item.kind === 'prompt') {
              promptText(item.content);
              return;
            }
            const off = plans.profile?.id === item.id;
            plans.choose(off ? '' : item.id);
            if (!off && engine === 'cloud') setPrefs({ ...prefs, automatic: false });
            close();
            notify(off ? 'Profile off' : item.title + ' · On device');
          }}
        />
      )}
      {modal === 'studio' && config?.admin && (
        <BrandForm brand={brand} finish={updateBrand} close={close} />
      )}
      {modal === 'library' && (
        <Modal title="Prompt library" close={close}>
          {findBox('Search prompts')}
          <div className="list">
            {showPrompts.map((p) => (
              <div className="list-row" key={p.i}>
                <button className="entry" onClick={() => promptText(p.text)}>
                  <p.icon size={19} />
                  <div>
                    {p.name}
                    <small>{p.text}</small>
                  </div>
                </button>
                <button
                  className={'icon ' + (prefs.pinned.includes(p.i) ? 'active' : '')}
                  title={prefs.pinned.includes(p.i) ? 'Unpin' : 'Pin to sidebar'}
                  aria-label={(prefs.pinned.includes(p.i) ? 'Unpin ' : 'Pin ') + p.name}
                  onClick={() => pin(p.i)}
                >
                  <Pin fill={prefs.pinned.includes(p.i) ? 'currentColor' : 'none'} size={16} />
                </button>
              </div>
            ))}
            {!showPrompts.length && <p className="empty">No matching prompts.</p>}
          </div>
        </Modal>
      )}
      {modal === 'search' && (
        <Modal title="Search chats" close={close}>
          {findBox('Search titles and messages')}
          <div className="list">
            {matches.map((c) => (
              <div className="list-row" key={c.id}>
                <button className="entry" onClick={() => reset(c.id)}>
                  <MessageSquare size={17} />
                  <div>
                    {c.title}
                    <small>{new Date(c.updated).toLocaleString()}</small>
                  </div>
                </button>
                <button className="icon" aria-label={'Manage ' + c.title} onClick={() => manage(c)}>
                  <Ellipsis size={18} />
                </button>
              </div>
            ))}
            {!matches.length && (
              <p className="empty">
                {chats.length
                  ? 'No matching chats.'
                  : 'Start a chat to see it here. Chats are saved in this browser.'}
              </p>
            )}
          </div>
        </Modal>
      )}
      {modal === 'saved' && (
        <Modal title="Saved replies" close={close}>
          {saved.length > 0 && findBox('Search saved replies')}
          <div className="list">
            {filteredSaved.map(({ chat: c, turn: t, i }) => (
              <div key={c.id + i} className="list-row">
                <button className="entry" onClick={() => reset(c.id)}>
                  <div>
                    {c.title}
                    <small>{t.content}</small>
                  </div>
                </button>
                <Clipboard text={t.content} />
                <button
                  className="icon active"
                  aria-label="Remove bookmark"
                  onClick={() => bookmark(c, i)}
                >
                  <Bookmark fill="currentColor" size={17} />
                </button>
              </div>
            ))}
            {!filteredSaved.length && (
              <p className="empty">
                {saved.length
                  ? 'No matching replies.'
                  : 'Use the bookmark under a reply to keep it here.'}
              </p>
            )}
          </div>
        </Modal>
      )}
      {modal === 'settings' && (
        <Modal title="Settings" close={close}>
          <div className="form">
            {portable ? (
              <a
                className="studio"
                style={{ color: '#b9adff', textDecoration: 'none' }}
                target="_blank"
                rel="noreferrer"
                href="https://veyra-ai-studio.viridmap32.chatgpt.site/?plans=compare"
              >
                Veyra web plans ↗
              </a>
            ) : (
              <button className="soft" onClick={() => present('plans')}>
                <Sparkles size={16} />
                {names[plans.tier]} · View plans
              </button>
            )}
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <a
                href={
                  portable
                    ? 'https://veyra-ai-studio.viridmap32.chatgpt.site/?page=home'
                    : '/?page=home'
                }
                target="_blank"
                rel="noreferrer"
              >
                Home
              </a>
              <a href={brand.discord || '/?page=discord'} target="_blank" rel="noreferrer">
                Discord
              </a>
              <a href="https://github.com/lowtidecoder/Veyra-AI" target="_blank" rel="noreferrer">
                GitHub
              </a>
              <a
                style={{ textDecoration: 'underline' }}
                target="_blank"
                rel="noreferrer"
                href="https://veyra-ai-studio.viridmap32.chatgpt.site/legal.html"
              >
                Legal &amp; privacy
              </a>
              <a
                href={
                  portable
                    ? 'https://veyra-ai-studio.viridmap32.chatgpt.site/?page=terms'
                    : '/?page=terms'
                }
                target="_blank"
                rel="noreferrer"
              >
                Terms
              </a>
              <a
                href={
                  portable
                    ? 'https://veyra-ai-studio.viridmap32.chatgpt.site/?page=privacy'
                    : '/?page=privacy'
                }
                target="_blank"
                rel="noreferrer"
              >
                Privacy
              </a>
            </div>
            <a
              className="soft"
              target="_blank"
              rel="noreferrer"
              href={
                portable
                  ? 'https://veyra-ai-studio.viridmap32.chatgpt.site/?page=download'
                  : '/?page=download'
              }
            >
              <Download size={16} />
              Download Veyra Local
            </a>
            <label>
              Display name
              <input
                placeholder="My workspace"
                value={name}
                maxLength={36}
                onChange={(e) => identify(e.target.value)}
                onBlur={() => setPrefs((p) => ({ ...p, name: name.trim() }))}
              />
            </label>
            <div className="info">
              <strong className="row">
                {engine === 'cloud' ? <Cloud size={17} /> : <Monitor size={17} />} {engineLabel}
              </strong>
              <p>{engineInfo}</p>
              {engine === 'local' && (
                <p>
                  {uncached
                    ? 'This model is available in this tab only. Your browser could not save it.'
                    : local
                      ? 'Local model ready.'
                      : 'Your next message will ask permission to download the local model (about 550 MB).'}
                </p>
              )}
              {config?.admin && !config.cloud && (
                <p>Cloud AI is off. Connect a server API key to enable cloud replies.</p>
              )}
              {config?.cloud && (
                <div className="row space">
                  Prefer cloud AI
                  <Switch
                    label="Prefer cloud AI"
                    checked={prefs.automatic}
                    toggle={() => setPrefs({ ...prefs, automatic: !prefs.automatic })}
                  />
                </div>
              )}
              {native && engine !== 'cloud' && (
                <div className="row space">
                  Use compact model
                  <Switch
                    label="Use compact model"
                    checked={prefs.compact}
                    toggle={() => setPrefs({ ...prefs, compact: !prefs.compact })}
                  />
                </div>
              )}
            </div>
            <div className="small">
              Chat history, saved replies and attached text are stored in this browser. Personal
              prompts and profiles sync to your account. Temporary chats are discarded when you
              leave them.{voice ? ' Dictation uses your browser’s speech service.' : ''}
            </div>
            <div className="row space">
              <button
                className="plain danger"
                disabled={!chats.length}
                onClick={() => present('clear')}
              >
                <Trash2 size={16} />
                Clear history
              </button>
              <button
                className="solid"
                onClick={() => {
                  setPrefs({ ...prefs, name: name.trim() });
                  close();
                }}
              >
                Done
              </button>
            </div>
          </div>
        </Modal>
      )}
      {modal === 'download' && (
        <Modal title="Set up on-device AI" close={close}>
          <div className="form">
            <p>
              {brand.name} needs a model download to answer in this browser. Your messages will stay
              on this device.
            </p>
            <div className="info">
              <strong className="row">
                <Monitor size={18} />
                Compact AI · About 550 MB
              </strong>
              <p>
                Qwen2.5 0.5B loads from Hugging Face and runs locally. It works best for short
                prompts. Larger requests may be slow on some devices.
              </p>
              <p>
                Use Wi-Fi and keep this tab open. Your browser may need to download the model again
                if it clears cached files.
              </p>
            </div>
            <div className="row end">
              <button className="plain" onClick={close}>
                Cancel
              </button>
              <button className="solid" onClick={() => send(runAgain.current, true)}>
                <Download size={16} />
                Download and send
              </button>
            </div>
          </div>
        </Modal>
      )}
      {modal === 'manage' && target && (
        <Modal title="Manage chat" close={close}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              if (renamed.trim()) {
                setChats((list) =>
                  list.map((c) =>
                    c.id === target.id
                      ? {
                          ...c,
                          title: renamed.trim(),
                          project: isMax ? project.trim() || undefined : c.project,
                        }
                      : c,
                  ),
                );
                if (isMax && selectedFolder) filterFolder(project.trim());
                close();
              }
            }}
          >
            {plans.tier !== 'free' && (
              <button
                type="button"
                className="soft"
                onClick={() => downloadChat([target], brand.name, false)}
              >
                <Download size={16} />
                Export chat
              </button>
            )}
            {isMax && (
              <label>
                Project
                <input
                  list="projectNames"
                  placeholder="Choose or create a project"
                  maxLength={48}
                  value={project}
                  onChange={(e) => assignProject(e.target.value)}
                />
                <datalist id="projectNames">
                  {projects.map((v) => (
                    <option key={v} value={v} />
                  ))}
                </datalist>
                <small>
                  Leave blank to remove this chat from a project. Projects stay in this browser.
                </small>
              </label>
            )}
            <label>
              Chat title
              <input
                autoFocus
                value={renamed}
                maxLength={90}
                onChange={(e) => rename(e.target.value)}
              />
            </label>
            <div className="row space">
              <button type="button" className="plain danger" onClick={() => present('delete')}>
                <Trash2 size={16} />
                Delete chat
              </button>
              <button className="solid" disabled={!renamed.trim()}>
                Save title
              </button>
            </div>
          </form>
        </Modal>
      )}
      {(modal === 'clear' || modal === 'delete') && (
        <Modal title={modal === 'delete' ? 'Delete chat?' : 'Clear history?'} close={close}>
          <div className="form">
            <p>
              {modal === 'delete'
                ? 'This will remove this chat and its saved replies.'
                : 'This will remove all chats and saved replies from this browser.'}{' '}
              This can’t be undone.
            </p>
            <div className="row end">
              <button className="plain" onClick={close}>
                Cancel
              </button>
              <button
                className="solid remove"
                onClick={() => {
                  if (modal === 'clear') {
                    setChats([]);
                    reset();
                  } else if (target) {
                    setChats((list) => list.filter((c) => c.id !== target.id));
                    if (current === target.id) reset();
                  }
                  close();
                }}
              >
                {modal === 'delete' ? 'Delete' : 'Clear history'}
              </button>
            </div>
          </div>
        </Modal>
      )}
      {modal === 'temp' && (
        <Modal
          title={temporary ? 'Leave temporary chat?' : 'Start a temporary chat?'}
          close={close}
        >
          <div className="form">
            <p>
              {temporary
                ? 'This conversation will be discarded.'
                : 'Your current chat will stay in history. The new conversation won’t be saved.'}
            </p>
            <div className="row end">
              <button className="plain" onClick={close}>
                Cancel
              </button>
              <button className="solid" onClick={() => reset(null, !temporary)}>
                {temporary ? 'Leave chat' : 'Start chat'}
              </button>
            </div>
          </div>
        </Modal>
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </div>
  );
}
