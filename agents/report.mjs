import { toolLabel } from './protocol.mjs';

// Project only the finished reply. Never serialize a chat, profile, or raw tool event.
export function agentReport(turn, format, now = new Date()) {
  if (turn?.role !== 'assistant' || turn.agent !== true ||
      typeof turn.content !== 'string' || !turn.content.trim())
    throw Error('Choose a completed Agent Mode reply.');
  if (format !== 'txt' && format !== 'json') throw Error('Unsupported report format.');
  const exportedAt = now.toISOString();
  const tools = Array.isArray(turn.agentTools)
    ? turn.agentTools.filter(name => typeof name === 'string').map(toolLabel)
    : [];
  const answer = turn.content;
  const data = format === 'json'
    ? JSON.stringify({ exportedAt, tools, answer }, null, 2) + '\n'
    : ['Veyra AI · Agent report', 'Exported ' + exportedAt, '',
       'Completed tools', ...(tools.length ? tools.map((name, i) => (i + 1) + '. ' + name) : ['None recorded']),
       '', 'Answer', answer, ''].join('\n');
  return {
    name: 'veyra-agent-' + exportedAt.replace(/[:.]/g, '-') + '.' + format,
    blob: new Blob([data], { type: (format === 'json' ? 'application/json' : 'text/plain') + ';charset=utf-8' }),
  };
}
