// A same-tab, one-shot handoff of text the user explicitly chose to review in Chat.
// No drafts in URL/browser history, no network call, no cross-account fallback.
const draftKey = 'veyra-trading-draft-v1';
const maxAge = 60_000;
const accountScope = value => typeof value === 'string' && /^veyra-v1-(?:\d{1,3}-){11}\d{1,3}$/.test(value);
export function queueTradingDraft(scope, text, storage, now = Date.now()) {
  if (!accountScope(scope) || typeof text !== 'string' || !text.trim() || text.length > 16000 || !Number.isFinite(now)) return false;
  try {
    storage ||= globalThis.sessionStorage;
    storage.setItem(draftKey,JSON.stringify({scope,text,createdAt:now}));
    return true;
  } catch { return false; }
}
export function takeTradingDraft(scope, storage, now = Date.now()) {
  try {
    storage ||= globalThis.sessionStorage;
    const raw = storage.getItem(draftKey);
    storage.removeItem(draftKey);
    if (!accountScope(scope) || !raw || raw.length > 100000) return '';
    const value = JSON.parse(raw);
    if (value?.scope !== scope || typeof value.text !== 'string' || !value.text.trim() || value.text.length > 16000 ||
      !Number.isFinite(now) || !Number.isFinite(value.createdAt) || value.createdAt > now || now - value.createdAt > maxAge) return '';
    return value.text;
  } catch { return ''; }
}
