import { useState } from 'react';
import { Download } from 'lucide-react';
import { agentReport } from '../agents/report.mjs';
import { Modal } from './parts';
import { looksSensitive, type Turn } from './shared';

export function AgentReport({ turn, temporary }: { turn: Turn; temporary: boolean }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('');

  function download(format: 'txt' | 'json') {
    try {
      const { name, blob } = agentReport(turn, format);
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      try {
        link.href = url;
        link.download = name;
        document.body.append(link);
        link.click();
        setStatus('Download requested for ' + name);
      } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
    } catch {
      setStatus('Could not create the report. Try copying the reply instead.');
    }
  }

  return <>
    <button type="button" className="icon" title="Download agent report" aria-label="Download agent report"
      onClick={() => { setStatus(''); setOpen(true); }}><Download size={16} /></button>
    {open && <Modal title="Download agent report" close={() => setOpen(false)}>
      <p>This file includes the reply text, completed tool names and the export time. Review the answer for sensitive details before sharing.</p>
      {temporary && <p>Downloaded files remain on your device after this temporary chat closes.</p>}
      {looksSensitive(turn.content) ? <p role="alert">This answer may contain a credential. Remove it before exporting.</p> : (
        <div className="row">
          <button type="button" className="tone" onClick={() => download('txt')}>Plain text (.txt)</button>
          <button type="button" className="tone" onClick={() => download('json')}>JSON (.json)</button>
        </div>
      )}
      <p role="status">{status}</p>
    </Modal>}
  </>;
}
