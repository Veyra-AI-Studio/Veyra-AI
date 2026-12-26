import { Atom, Bot, Braces, CircuitBoard, Cloud, Cpu, Orbit, Route, Sparkles, Zap } from 'lucide-react';

// Original, non-affiliated visual identities, not provider logos.
export const providerArt = [
  { name: 'OpenRouter', detail: 'One key, many providers', Icon: Route, theme: 'sky' },
  { name: 'Groq', detail: 'Fast inference', Icon: Zap, theme: 'orange' },
  { name: 'Mistral', detail: 'Open-weight & hosted models', Icon: CircuitBoard, theme: 'orange' },
  { name: 'OpenAI', detail: 'GPT & coding models', Icon: Orbit, theme: 'lilac' },
  { name: 'Anthropic', detail: 'Claude models', Icon: Atom, theme: 'rose' },
  { name: 'Google', detail: 'Gemini models', Icon: Sparkles, theme: 'sky' },
  { name: 'llama.cpp', detail: 'Local server', Icon: Braces, theme: 'mint' },
  { name: 'DeepSeek', detail: 'Reasoning & code', Icon: Cloud, theme: 'sky' },
  { name: 'Ollama', detail: 'Desktop models', Icon: Bot, theme: 'mint' },
] as const;
export function ProviderArt({index}:{index:number}) {
  const art = providerArt[index];
  const Icon = art?.Icon || Cpu;
  return <span className="providerArt" data-tone={art?.theme || 'lilac'} aria-hidden="true"><Icon size={25} strokeWidth={1.6}/></span>;
}
