// Responses may come from a third-party provider or intermediary. Never parse
// an unbounded body or expose the response body in an error message.
import { looksSensitive } from './sensitive.mjs';
export const providerReplyBytes = 1024 * 1024;

export async function boundedProviderJson(response) {
  if (!response.ok || !response.body || Number(response.headers.get('content-length')) > providerReplyBytes) {
    await response.body?.cancel().catch(() => {});
    throw Error('Provider response unavailable or too large');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0, text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > providerReplyBytes) throw Error('Provider response too large');
      text += decoder.decode(value, { stream: true });
    }
    const data = JSON.parse(text + decoder.decode());
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Invalid provider response');
    return data;
  } catch {
    // Do not propagate parse errors that might include provider response text.
    throw Error('Provider response invalid or too large');
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export function safeReplyText(text, ...keys) {
  if (typeof text !== 'string' || !text.trim() || looksSensitive(text) ||
      keys.some(key => typeof key === 'string' && key.length >= 8 && text.includes(key)))
    throw Error('Invalid or sensitive provider reply');
  return text.trim();
}
