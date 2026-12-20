import type {Chat} from './shared';

export const scopes = ['All', 'Questions', 'Replies', 'Saved'] as const;
export type Scope = typeof scopes[number];

export function findChats(chats: Chat[], query: string, scope: Scope) {
  const term = query.trim().toLowerCase();
  return chats.flatMap(chat => {
    const titleMatch = scope === 'All' && chat.title.toLowerCase().includes(term);
    if (titleMatch && !term) return [{chat, preview: ''}];
    for (const turn of chat.turns) {
      if (scope === 'Questions' && turn.role !== 'user') continue;
      if (scope === 'Replies' && turn.role !== 'assistant') continue;
      if (scope === 'Saved' && !turn.saved) continue;
      const at = turn.content.toLowerCase().indexOf(term);
      if (at < 0) continue;
      const start = Math.max(0, at - 24);
      const excerpt = turn.content.slice(start, start + 125).replace(/\s+/g, ' ');
      const preview = (turn.role === 'user' ? 'You · ' : 'Veyra · ') + (start ? '…' : '') + excerpt;
      return [{chat, preview}];
    }
    return titleMatch ? [{chat, preview: ''}] : [];
  });
}
