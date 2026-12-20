'use client';
import { useState } from 'react';
import { Plus, UserRound, PenLine, Trash2, Pencil, FileText, Download, Check } from 'lucide-react';
import { type Tier, type Item, limits, names } from './plans';
import { type Chat } from './shared';
import { Modal } from './parts';

export function downloadChat(chats: Chat[], brand: string, bulk: boolean) {
  const out = chats
    .map(
      (c) =>
        '# ' +
        c.title +
        '\n\n' +
        c.turns
          .map(
            (t) =>
              '## ' +
              (t.role === 'assistant' ? brand : 'You') +
              '\n\n' +
              (t.attachment ? 'Attachment: ' + t.attachment + '\n\n' : '') +
              t.content,
          )
          .join('\n\n'),
    )
    .join('\n\n---\n\n');
  const url = URL.createObjectURL(new Blob([out], { type: 'text/markdown;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download =
    ((bulk ? brand + '-chats' : chats[0].title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 48) || 'chat') + '.md';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
type Options = {
  items: Item[];
  tier: Tier;
  preview: Tier | null;
  active: string;
  update: (items: Item[]) => void;
  close: () => void;
  apply: (v: Item) => void;
  compare: () => void;
  error: string;
  bulk: () => void;
  hasChats: boolean;
};
export function Collection({
  items,
  tier,
  preview,
  active,
  update,
  apply,
  close,
  compare,
  error,
  bulk,
  hasChats,
}: Options) {
  const [kind, setKind] = useState<Item['kind']>('prompt');
  const [item, edit] = useState<Partial<Item> | null>(null),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState('');
  const [deleting, remove] = useState(false);
  const list = items.filter((v) => v.kind === kind),
    cap = limits[tier][kind];
  const label = kind === 'prompt' ? 'prompt' : 'profile';
  async function submit() {
    if (busy || !item) return;
    setBusy(true);
    setErr('');
    try {
      const r = await fetch('/api/library', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(preview ? { 'x-plan-preview': preview } : {}),
        },
        body: JSON.stringify({ ...item, kind, action: deleting ? 'remove' : 'save' }),
      });
      const data = (await r.json()) as { items: Item[]; error?: string };
      if (!r.ok) throw Error(data.error || 'Try again.');
      update(data.items);
      edit(null);
      remove(false);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={
        item
          ? deleting
            ? 'Delete ' + label + '?'
            : (item.id ? 'Edit ' : 'New ') + label
          : 'My tools'
      }
      close={close}
    >
      {item ? (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {deleting ? (
            <p>Remove “{item.title}” from your account? This can’t be undone.</p>
          ) : (
            <>
              <label>
                Name
                <input
                  required
                  maxLength={60}
                  value={item.title || ''}
                  placeholder={
                    kind === 'profile' ? 'Social media editor' : 'Write a launch caption'
                  }
                  onChange={(e) => edit({ ...item, title: e.target.value })}
                />
              </label>
              <label>
                {kind === 'profile' ? 'How should the assistant respond?' : 'Prompt text'}
                <textarea
                  required
                  maxLength={1200}
                  rows={5}
                  value={item.content || ''}
                  placeholder={
                    kind === 'profile'
                      ? 'Write short captions in a casual voice. Avoid hashtags.'
                      : 'Write three captions for this new product…'
                  }
                  onChange={(e) => edit({ ...item, content: e.target.value })}
                />
              </label>
              <p className="small">
                Saved to this account across devices. Keep sensitive details out of reusable text.
              </p>
            </>
          )}
          {err && <p className="error">{err}</p>}
          <div className="row end">
            <button
              type="button"
              className="plain"
              onClick={() => {
                edit(null);
                remove(false);
                setErr('');
              }}
            >
              Back
            </button>
            <button
              className={'solid ' + (deleting ? 'remove' : '')}
              disabled={busy || (!deleting && (!item.title?.trim() || !item.content?.trim()))}
            >
              {deleting ? 'Delete' : 'Save ' + label}
            </button>
          </div>
        </form>
      ) : (
        <div className="form">
          <div className="tool-tabs">
            <button aria-pressed={kind === 'prompt'} onClick={() => setKind('prompt')}>
              <FileText size={16} />
              Prompts
            </button>
            <button aria-pressed={kind === 'profile'} onClick={() => setKind('profile')}>
              <UserRound size={16} />
              Profiles
            </button>
          </div>
          <div className="row space">
            <span className="small">
              {names[tier]} · {list.length} of {cap} saved
            </span>
            {list.length < cap ? (
              <button className="soft" onClick={() => edit({ kind })}>
                <Plus size={15} />
                New {label}
              </button>
            ) : tier === 'standard' ? (
              <button className="soft" onClick={compare}>
                View Plus
              </button>
            ) : null}
          </div>
          {error && <p className="error">{error}</p>}
          {!list.length ? (
            <p className="info small">
              {kind === 'prompt'
                ? 'Save prompts you reuse. Select one to add it to your message before sending.'
                : 'Create a profile to set a writing voice or role for on-device replies. Select it here to turn it on or off.'}
            </p>
          ) : (
            <div className="list">
              {list.map((v, i) => (
                <div className="list-row" key={v.id}>
                  <button className="entry" disabled={i >= cap} onClick={() => apply(v)}>
                    {active === v.id ? <Check size={18} /> : <PenLine size={16} />}
                    <div>
                      {v.title}
                      <small>{v.content}</small>
                    </div>
                  </button>
                  <button className="icon" aria-label={'Edit ' + v.title} onClick={() => edit(v)}>
                    <Pencil size={16} />
                  </button>
                  <button
                    className="icon"
                    aria-label={'Delete ' + v.title}
                    onClick={() => {
                      remove(true);
                      edit(v);
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
          <p className="small">To download one chat, open its menu in Recent chats.</p>
          {tier === 'plus' && (
            <button className="soft" disabled={!hasChats} onClick={bulk}>
              <Download size={16} />
              Export all chats from this browser
            </button>
          )}
        </div>
      )}
    </Modal>
  );
}
