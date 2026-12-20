'use client';
import { useRef, useState, useEffect, type ReactNode, type CSSProperties } from 'react';
import {
  Download,
  X,
  Check,
  PenLine,
  CodeXml,
  Lightbulb,
  Map,
  BookOpen,
  FileText,
  Shapes,
  Camera,
  MessageCircle,
  Target,
  Trash2,
  Upload,
  LoaderCircle,
  Copy,
} from 'lucide-react';
import { defaults, colors, type Brand } from './shared';

export const starters = [
  { name: 'Write', icon: PenLine, color: '#c6a5ff', text: 'Help me write ' },
  {
    name: 'Brainstorm',
    icon: Lightbulb,
    color: '#f9bf77',
    text: 'Brainstorm five original ideas for ',
  },
  { name: 'Code', icon: CodeXml, color: '#78cefa', text: 'Help me write code for ' },
  { name: 'Plan', icon: Map, color: '#80dec3', text: 'Build a realistic step-by-step plan for ' },
  { name: 'Learn', icon: BookOpen, color: '#ffa9cb', text: 'Teach me the basics of ' },
];
export const prompts = [
  {
    icon: PenLine,
    name: 'Polish my writing',
    text: 'Rewrite the following in a confident, natural voice. Keep the meaning and cut any unnecessary words.\n\n',
  },
  {
    icon: Lightbulb,
    name: 'Brainstorm ideas',
    text: 'Give me five original ideas for the following project. Include a first step and one potential challenge for each.\n\n',
  },
  {
    icon: BookOpen,
    name: 'Explain a concept',
    text: 'Teach me this topic like I’m a beginner. Start with a simple example, then ask me one question to check my understanding.\n\n',
  },
  {
    icon: Camera,
    name: 'Write a social caption',
    text: 'Write three short social captions, each with a different vibe, for this photo or product.\n\n',
  },
  {
    icon: FileText,
    name: 'Summarize notes',
    text: 'Summarize these notes in three bullet points, then list any follow-up tasks.\n\n',
  },
  {
    icon: MessageCircle,
    name: 'Draft a reply',
    text: 'Write a short, thoughtful reply to this message in a conversational tone.\n\n',
  },
  {
    icon: CodeXml,
    name: 'Troubleshoot code',
    text: 'Explain what this code does and help me fix the error. Show a corrected version and a small test.\n\n',
  },
  {
    icon: Target,
    name: 'Plan a project',
    text: 'Turn this project into a week-by-week plan. Include the first three things I should do today.\n\n',
  },
  {
    icon: Shapes,
    name: 'Develop a brand',
    text: 'Suggest five distinct brand names, a tagline and a visual direction for this business idea.\n\n',
  },
];
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      aria-label={title}
    >
      <div className="panel">
        <div className="bar">
          <h2>{title}</h2>
          <button type="button" className="icon" onClick={close} aria-label="Close">
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function BrandForm({
  brand,
  finish,
  close,
}: {
  brand: Brand;
  finish: (b: Brand) => void;
  close: () => void;
}) {
  const [b, set] = useState(brand),
    [error, warn] = useState(''),
    [saving, save] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  function read(f?: File) {
    if (!f) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 150000) {
      warn('Use a PNG, JPG or WebP logo under 150 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      set((prev) => ({ ...prev, logo: String(reader.result) }));
      warn('');
    };
    reader.onerror = () => warn('Choose a different image.');
    reader.readAsDataURL(f);
  }
  async function submit() {
    save(true);
    warn('');
    try {
      const res = await fetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(b),
      });
      const data = (await res.json()) as { brand: Brand; error?: string };
      if (!res.ok) throw new Error(data.error || 'Please try again.');
      finish(data.brand);
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Could not save. Try again.');
    } finally {
      save(false);
    }
  }
  return (
    <Modal title="Brand studio" close={close}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="preview-brand" style={{ '--accent': b.color } as CSSProperties}>
          <div className="brand">
            <img src={b.logo || '/veyra-ai.png'} alt="" />
            <strong>{b.name}</strong>
          </div>
          <button className="soft" type="button" onClick={() => file.current?.click()}>
            <Upload size={16} />
            Upload logo
          </button>
          {b.logo && (
            <button
              type="button"
              className="icon"
              aria-label="Remove logo"
              onClick={() => set({ ...b, logo: '' })}
            >
              <Trash2 size={16} />
            </button>
          )}
          <input
            type="file"
            hidden
            accept="image/png,image/webp,image/jpeg"
            onChange={(e) => {
              read(e.target.files?.[0]);
              e.target.value = '';
            }}
            ref={file}
          />
        </div>
        <label>
          Assistant name
          <input
            value={b.name}
            required
            maxLength={26}
            onChange={(e) => set({ ...b, name: e.target.value })}
          />
        </label>
        <label>
          Discord invite
          <input
            type="url"
            placeholder="https://discord.gg/…"
            value={b.discord || ''}
            onChange={(e) => set({ ...b, discord: e.target.value.trim() })}
          />
        </label>
        <label>
          Public support email
          <input
            type="email"
            placeholder="Shown on Terms and Privacy pages"
            value={b.support || ''}
            onChange={(e) => set({ ...b, support: e.target.value.trim() })}
          />
        </label>
        <label>
          Greeting
          <input
            value={b.greeting}
            required
            maxLength={70}
            onChange={(e) => set({ ...b, greeting: e.target.value })}
          />
        </label>
        <div>
          <div className="label">Accent color</div>
          <div className="swatches">
            {colors.map((c, i) => (
              <button
                type="button"
                key={c}
                style={{ backgroundColor: c }}
                aria-label={['Lavender', 'Sky', 'Mint', 'Peach', 'Pink', 'Silver'][i]}
                aria-pressed={b.color === c}
                onClick={() => set({ ...b, color: c })}
              >
                {b.color === c && <Check size={17} />}
              </button>
            ))}
          </div>
        </div>
        <div className="row space">
          Mountain background
          <Switch
            label="Mountain background"
            checked={b.landscape}
            toggle={() => set({ ...b, landscape: !b.landscape })}
          />
        </div>
        <label>
          Assistant instructions
          <textarea
            rows={3}
            maxLength={800}
            value={b.instructions}
            onChange={(e) => set({ ...b, instructions: e.target.value })}
          />
        </label>
        <p className="small">
          These settings apply to everyone who can access the assistant. Keep private information
          out of the instructions.
        </p>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        <div className="row space">
          <button
            className="plain"
            type="button"
            onClick={() => {
              set(defaults);
              warn('');
            }}
          >
            Restore defaults
          </button>
          <button className="solid" disabled={saving || !b.name.trim() || !b.greeting.trim()}>
            {saving && <LoaderCircle className="spin" size={16} />}Save changes
          </button>
        </div>
      </form>
    </Modal>
  );
}
export function Switch({
  checked,
  toggle,
  label,
}: {
  checked: boolean;
  toggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      className="switch"
      onClick={toggle}
    >
      <span />
    </button>
  );
}

export function Clipboard({ text }: { text: string }) {
  const [status, set] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      set('Copied');
    } catch {
      set('Select the text to copy');
    }
    setTimeout(() => set(''), 1700);
  }
  return (
    <button className="icon copy" title="Copy" aria-label="Copy" onClick={copy}>
      {status ? (
        <>
          <Check size={16} />
          {status}
        </>
      ) : (
        <Copy size={16} />
      )}
    </button>
  );
}
function inline(text: string) {
  return text
    .split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g)
    .map((s, i) =>
      s.startsWith('**') ? (
        <strong key={i}>{s.slice(2, -2)}</strong>
      ) : s.startsWith('`') ? (
        <code key={i}>{s.slice(1, -1)}</code>
      ) : (
        s
      ),
    );
}
function saveSnippet(text: string) {
  const href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = href;
  a.download = 'snippet.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 2000);
}
export function Message({ text }: { text: string }) {
  return (
    <div className="message">
      {text.split('```').map((block, i) => {
        if (i % 2 === 1) {
          const br = block.indexOf('\n'),
            name = br >= 0 ? block.slice(0, br) : '',
            code = block.slice(br + 1).trimEnd();
          return (
            <div className="codeblock" key={i}>
              <div className="row space">
                <span>{name || 'Code'}</span>
                <div className="snippetActions">
                  <button
                    className="icon"
                    title="Save as text"
                    aria-label="Save snippet as text"
                    onClick={() => saveSnippet(code)}
                  >
                    <Download size={16} />
                  </button>
                  <Clipboard text={code} />
                </div>
              </div>
              <pre>{code}</pre>
            </div>
          );
        }
        return (
          <div key={i}>
            {block
              .trim()
              .split('\n')
              .map((s, j) =>
                /^#{1,5} /.test(s) ? (
                  <h3 key={j}>{inline(s.replace(/^#+ /, ''))}</h3>
                ) : (
                  <div key={j}>{s ? inline(s.replace(/^(\s*)[-*] /, '$1• ')) : <br />}</div>
                ),
              )}
          </div>
        );
      })}
    </div>
  );
}
