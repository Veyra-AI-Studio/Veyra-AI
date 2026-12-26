import { agentMediaType, readAgentStream } from '../agents/protocol.mjs';
import { request, type Connection } from './connect';
import { cacheFile, standard } from './models';
import {
  codeGuide,
  context,
  styles,
  instruction,
  type Brand,
  type Turn,
  type Style,
} from './shared';

type Native = {
  availability: (opts?: unknown) => Promise<string>;
  create: (opts: unknown) => Promise<{
    promptStreaming: (prompt: string, opts: unknown) => ReadableStream<string>;
    destroy: () => void;
  }>;
};
function nativeModel() {
  return (window as unknown as { LanguageModel?: Native }).LanguageModel;
}
const options = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
};
export async function hasNative() {
  try {
    return (await nativeModel()?.availability(options)) === 'available';
  } catch {
    return false;
  }
}

let worker: Worker | null = null;
let ready = false;
let current = '';
export function releaseModel() {
  worker?.terminate();
  worker = null;
  ready = false;
}
export async function hasLocal(id = standard.id) {
  if (ready && current === id) return true;
  try {
    const dir = await navigator.storage.getDirectory();
    const h = await dir.getFileHandle(cacheFile(id));
    if ((await h.getFile()).size > 0) return true;
  } catch {}
  try {
    if (!('caches' in window)) return false;
    const cache = await caches.open('transformers-cache');
    return (await cache.keys()).some(
      (k) => k.url.includes('/' + id + '/') && k.url.endsWith('/model_quantized.onnx'),
    );
  } catch {
    return false;
  }
}
export type AgentActivity = { type: 'tool-start' | 'tool-end' | 'tool-failed'; name: string; summary?: string; step: number };
type Update = (status: string, text: string) => void;
export function local(
  messages: unknown,
  creative: boolean,
  signal: AbortSignal,
  update: Update,
  id = standard.id,
) {
  return new Promise<string>((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    if (current !== id) {
      worker?.terminate();
      worker = null;
      ready = false;
      current = id;
    }
    worker ??= new Worker('/engine/local.js?v=2', { type: 'module' });
    let timer: ReturnType<typeof setTimeout>;
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(
        () => fail('Model stopped responding. Try SmolLM2 Mini from Models.'),
        180000,
      );
    };
    const terminate = () => {
      clearTimeout(timer);
      worker?.terminate();
      worker = null;
      ready = false;
    };
    const abort = () => {
      terminate();
      reject(signal.reason);
    };
    signal.addEventListener('abort', abort, { once: true });
    const fail = (why: string) => {
      signal.removeEventListener('abort', abort);
      terminate();
      reject(new Error(why));
    };
    arm();
    worker.onerror = () =>
      fail(
        'This browser could not start local AI. Try a current desktop browser with WebAssembly enabled.',
      );
    worker.onmessage = ({ data }) => {
      arm();
      if (data.error) {
        fail(data.error);
        return;
      }
      if (data.uncached) update('uncached', '');
      if (data.ready) {
        ready = true;
        update('Thinking…', '');
      }
      if (data.status || data.reply) update(data.status || '', data.reply || '');
      if (data.done) {
        signal.removeEventListener('abort', abort);
        clearTimeout(timer);
        resolve(data.reply || '');
      }
    };
    hasLocal(id).then((cached) => {
      if (!signal.aborted)
        worker?.postMessage({
          messages,
          creative,
          cached,
          id,
          file: cacheFile(id),
        });
    });
  });
}
export type Engine = 'cloud' | 'native' | 'local';
export async function answer(
  engine: Engine,
  brand: Brand,
  style: Style,
  turns: Turn[],
  signal: AbortSignal,
  update: Update,
  id = standard.id,
  connection?: Connection,
  onActivity?: (event: AgentActivity) => void,
  privateAgentRun = false,
  githubRepo?: string,
  agentId?: string,
  article?: string,
  fallback = false,
  hostedProvider?: string,
) {
  const messages = context(turns, engine === 'cloud' ? 32000 : 6500);
  if (!messages.length)
    throw new Error('Shorten your message and the attached text and try again.');
  const system = {
    role: 'system',
    content:
      engine === 'local'
        ? 'You are ' +
          brand.name +
          ', a helpful AI assistant. ' +
          brand.instructions +
          ' ' +
          styles[style]
        : instruction(brand, style),
  };
  const focus = turns.at(-1)?.focus;
  if (focus) system.content += ' ' + codeGuide(focus);
  if (onActivity && (connection || engine !== 'cloud'))
    throw new Error('Agent Mode requires Veyra Cloud.');
  if (connection)
    return (await request(connection, [system, ...messages], signal, (text) =>
      update('', text),
    )) as string;
  if (engine === 'cloud') {
    const r = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(onActivity ? { Accept: agentMediaType } : {}),
      },
      body: JSON.stringify({ messages, style, focus, ...(hostedProvider ? {provider:hostedProvider} : {}), ...(onActivity ? { agent: true, privateAgentRun, agentId: agentId || undefined, article, fallback, ...(githubRepo ? { githubRepo } : {}) } : {}) }),
      signal,
    });
    if (r.ok && onActivity && r.body && r.headers.get('content-type') === agentMediaType)
      return readAgentStream(r.body, onActivity);
    const result = (await r.json()) as { text: string; error?: string };
    if (!r.ok) throw new Error(result.error || 'Please try again later.');
    if (onActivity) throw new Error('Agent Mode is not available on this server yet.');
    return result.text;
  }
  if (engine === 'native') {
    const session = await nativeModel()!.create({
      ...options,
      signal,
      initialPrompts: [system, ...messages.slice(0, -1)],
    });
    try {
      const reader = session.promptStreaming(messages.at(-1)!.content, { signal }).getReader();
      let text = '';
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        text += chunk.value;
        update('', text);
      }
      return text;
    } finally {
      session.destroy();
    }
  }
  return local([system, ...messages], style === 'Creative', signal, update, id);
}
