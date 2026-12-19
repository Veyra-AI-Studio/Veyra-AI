import { Desktop } from './desktop';
import { Trial, Discover } from './marketplace';
import { Connect, manifest, type Connection } from './connect';
import { useState } from 'react';
import {
  Boxes,
  UserRound,
  ShieldCheck,
  ArrowUpRight,
  Plus,
  Check,
  Download,
  LogOut,
  Trash2,
  ChevronRight,
  Monitor,
  Cloud,
  Globe,
  MessageCircle,
  GitBranch,
  FileText,
  BookOpen,
  Lock,
  Orbit,
  Feather,
  Hexagon,
} from 'lucide-react';
import { collection, inspect, newest, type Model } from './models';
type Props = {
  wanted: string;
  directory: (id?: string) => void;
  startConnect: boolean;
  only: boolean;
  appearance: React.ReactNode;
  connection?: Connection;
  connect: (c?: Connection) => void;
  active: string;
  label: string;
  local: boolean;
  native: boolean;
  cloud: boolean;
  busy: boolean;
  extra: Model[];
  select: (id: string, extra?: Model[]) => void;
  tier: string;
  plans: () => void;
  name: string;
  rename: (s: string) => void;
  save: () => void;
  clear: () => void;
  history: boolean;
  close: () => void;
  discord: string;
  voice: boolean;
  uncached: boolean;
};
export function Preferences(p: Props) {
  const [tab, view] = useState(p.only ? 'Models' : p.startConnect ? 'Connect' : 'Appearance'),
    [adding, add] = useState(false),
    [id, type] = useState(''),
    [problem, warn] = useState(''),
    [waiting, wait] = useState(false),
    [latest, list] = useState<string[]>([]);
  const [git, github] = useState(false);
  const [trial, preview] = useState<Model>(),
    [section, sectionSet] = useState('Library');
  const models = [...collection, ...p.extra];
  const selected = models.find((m) => m.id === p.active);
  const tabs = [
    ['Appearance', Orbit],
    ['Connect', Globe],
    ['Account', UserRound],
    ['Privacy', ShieldCheck],
  ] as const;
  async function lookup(browse: boolean) {
    wait(true);
    warn('');
    try {
      if (browse) {
        const items = await newest();
        list(items);
        if (!items.length) warn('No recent Q8 files found. Enter a model ID below.');
      } else {
        const key = git ? await manifest(id.trim()) : id.trim();
        const found = models.find((m) => m.id === key);
        const model = found || (await inspect(key));
        preview(model);
        add(false);
        type('');
      }
    } catch (e) {
      warn(
        e instanceof Error && e.name === 'Error'
          ? e.message
          : 'Can’t reach Hugging Face. Check your connection and try again.',
      );
    } finally {
      wait(false);
    }
  }
  if (trial)
    return (
      <div className={p.only ? 'vp marketView' : 'vp'}>
        <Trial
          m={trial}
          active={trial.id === p.active}
          back={() => preview(undefined)}
          use={() => {
            p.select(
              trial.id,
              !trial.id.includes('/') || models.some((m) => m.id === trial.id)
                ? p.extra
                : [trial, ...p.extra],
            );
            p.close();
          }}
        />
      </div>
    );
  const links = (items: readonly (readonly [string, string, typeof Monitor])[]) => (
    <div className="vp-links">
      {items.map(([title, url, Icon]) => (
        <a href={url} key={title} target="_blank" rel="noreferrer">
          <Icon />
          {title}
          <ArrowUpRight />
        </a>
      ))}
    </div>
  );
  return (
    <div className={p.only ? 'vp marketView' : 'vp'}>
      {!p.only && (
        <nav>
          {tabs.map(([label, Icon]) => (
            <button key={label} aria-pressed={tab === label} onClick={() => view(label)}>
              <Icon />
              {label}
            </button>
          ))}
        </nav>
      )}
      {p.only && (
        <nav>
          {['Library', 'Discover', 'Hosted', 'Desktop'].map((k) => (
            <button
              disabled={p.busy || waiting}
              key={k}
              aria-pressed={section === k}
              onClick={() => {
                sectionSet(k);
                add(false);
              }}
            >
              {k}
            </button>
          ))}
        </nav>
      )}
      <div className="vp-body" key={tab + adding + section}>
        {p.only && section === 'Desktop' ? (
          <Desktop connect={p.directory} />
        ) : p.only && section !== 'Library' ? (
          <Discover source={section} preview={preview} connect={p.directory} />
        ) : (
          <>
            {tab === 'Appearance' ? (
              p.appearance
            ) : tab === 'Connect' ? (
              <Connect
                wanted={p.startConnect ? p.wanted : ''}
                paid={p.tier !== 'Free'}
                plans={p.plans}
                busy={p.busy}
                connection={p.connection}
                set={p.connect}
              />
            ) : tab === 'Models' ? (
              <>
                {!adding && (
                  <div className="vp-hero">
                    <svg viewBox="0 0 260 124" preserveAspectRatio="none" aria-hidden="true">
                      {Array.from({ length: 32 }, (_, i) => (
                        <path
                          key={i}
                          d={`M0 ${86 + i} C96 ${125 - i * 3},125 ${-80 + i * 7},260 ${64 - i * 1.7}`}
                          stroke={i < 15 ? '#b9abff' : '#88ebff'}
                          strokeOpacity={0.25 + i * 0.012}
                          strokeWidth=".8"
                          fill="none"
                        />
                      ))}
                    </svg>
                    <small>
                      <i />
                      ACTIVE MODEL
                    </small>
                    <strong>{p.label}</strong>
                    <span>
                      {p.active === 'cloud' || p.active === 'external'
                        ? 'Cloud · Sends chat and attachments off device'
                        : p.active === 'native'
                          ? 'Built into your browser'
                          : p.uncached
                            ? 'On device · This tab only'
                            : p.local
                              ? 'On device · Ready'
                              : 'On device · Download on first use'}
                    </span>
                  </div>
                )}
                <div className="vp-heading">
                  <b>{adding ? 'Add a model' : 'Your library'}</b>
                  <button
                    disabled={p.busy || waiting}
                    onClick={() => {
                      add(!adding);
                      warn('');
                    }}
                  >
                    {adding ? (
                      'Cancel'
                    ) : (
                      <>
                        <Plus />
                        Add model
                      </>
                    )}
                  </button>
                </div>
                {p.busy && <p>Finish the current reply before switching models.</p>}
                {adding && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void lookup(false);
                    }}
                  >
                    <div className="sourceTabs">
                      {['Hugging Face', 'GitHub'].map((k, i) => (
                        <button
                          type="button"
                          key={k}
                          aria-pressed={!!i === git}
                          disabled={waiting}
                          onClick={() => {
                            github(!!i);
                            type('');
                            list([]);
                            warn('');
                          }}
                        >
                          {k}
                        </button>
                      ))}
                    </div>
                    {git ? (
                      <p>
                        Import a veyra.json model preset from a public GitHub repository. Model
                        files come from Hugging Face.
                      </p>
                    ) : (
                      <>
                        <p>
                          Choose a public ONNX chat model with Q8 weights. Checking a model sends
                          its ID to Hugging Face. Chats stay on this device.
                        </p>
                        <button type="button" disabled={waiting} onClick={() => lookup(true)}>
                          Browse newest releases <ChevronRight />
                        </button>
                      </>
                    )}
                    {latest.length > 0 && (
                      <div className="vp-recent">
                        {latest.map((k) => (
                          <button
                            type="button"
                            key={k}
                            aria-pressed={id === k}
                            onClick={() => type(k)}
                          >
                            {k}
                          </button>
                        ))}
                      </div>
                    )}
                    <input
                      aria-label={git ? 'GitHub repository' : 'Hugging Face model ID'}
                      placeholder={git ? 'owner/repository' : 'owner/model'}
                      value={id}
                      onChange={(e) => type(e.target.value)}
                      maxLength={158}
                    />
                    <button className="solid" disabled={waiting || !id.trim() || p.busy}>
                      {waiting ? 'Checking…' : 'Check & preview'}
                    </button>
                    {problem && <p role="alert">{problem}</p>}
                  </form>
                )}
                {!adding && (
                  <div className="vp-list">
                    {[
                      ...models,
                      ...(p.native
                        ? [
                            {
                              id: 'native',
                              name: 'Built-in AI',
                              note: 'Browser language model',
                              size: '',
                            },
                          ]
                        : []),
                      ...(p.cloud
                        ? [
                            {
                              id: 'cloud',
                              name: 'Cloud AI',
                              note: 'Sends chat and attachments to the server',
                              size: '',
                            },
                          ]
                        : []),
                    ].map((m, i) => {
                      const Icon =
                        [Orbit, Hexagon, Feather][i] || (m.id === 'cloud' ? Cloud : Monitor);
                      return (
                        <div key={m.id} className="vp-row">
                          <button
                            className="vp-option"
                            disabled={p.busy}
                            aria-pressed={p.active === m.id}
                            onClick={() => preview(m)}
                          >
                            <em>
                              <Icon />
                            </em>
                            <span>
                              <b>{m.name}</b>
                              <small>{m.note}</small>
                            </span>
                            <small>{m.size}</small>
                            <i>{p.active === m.id && <Check />}</i>
                          </button>
                          {p.extra.includes(m) && (
                            <button
                              disabled={p.busy}
                              aria-label={'Remove ' + m.name + ' from library'}
                              onClick={() =>
                                p.select(
                                  m.id === p.active ? collection[1].id : p.active,
                                  p.extra.filter((a) => a.id !== m.id),
                                )
                              }
                            >
                              <Trash2 />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                {!adding && (
                  <p>
                    {selected
                      ? 'Open any model to see its details, download it or try a prompt before switching.'
                      : 'Choose a local model to keep chat processing on this device.'}
                  </p>
                )}
              </>
            ) : tab === 'Account' ? (
              <>
                <label>
                  Display name
                  <input
                    value={p.name}
                    onChange={(e) => p.rename(e.target.value)}
                    onBlur={p.save}
                    placeholder="My workspace"
                    maxLength={36}
                  />
                </label>
                <button className="vp-plan" onClick={p.plans}>
                  <Boxes />
                  {p.tier} plan <span>View plans</span>
                  <ChevronRight />
                </button>
                <b>Veyra resources</b>
                {links([
                  ['Download Veyra Local', '/?page=download', Download],
                  ['Home', '/?page=home', Globe],
                  ['Discord', p.discord, MessageCircle],
                  ['GitHub', 'https://github.com/lowtidecoder/Veyra-AI', GitBranch],
                ])}
                <p>Close your browser to end the self-hosted login session.</p>
              </>
            ) : (
              <>
                <b>On this device</b>
                <p>
                  Chats, saved replies and attached text stay in this browser. Temporary chats
                  disappear when you leave them. Clear site data in your browser to remove
                  downloaded models.
                </p>
                <b>Connected services</b>
                <p>
                  Personal prompts and profiles sync to your account. Cloud AI sends messages and
                  attached text to the server.
                  {p.voice ? ' Dictation uses your browser’s speech service.' : ''}
                </p>
                {links([
                  ['Legal & privacy', '/legal.html', BookOpen],
                  ['Terms', '/?page=terms', FileText],
                  ['Privacy policy', '/?page=privacy', Lock],
                ])}
                <button className="vp-clear" disabled={!p.history} onClick={p.clear}>
                  <Trash2 />
                  Clear chat history
                </button>
              </>
            )}
          </>
        )}
      </div>
      <div className="vp-end">
        <span>
          <ShieldCheck />{' '}
          {p.active === 'cloud' || p.active === 'external'
            ? 'Cloud processing'
            : 'On-device processing'}
        </span>
        <button
          className="solid"
          onClick={() => {
            p.save();
            p.close();
          }}
        >
          Done
        </button>
      </div>
    </div>
  );
}
