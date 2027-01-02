import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, ArrowUpRight, ArrowLeft, RefreshCw, MessagesSquare, Radio, Shield, Info } from 'lucide-react';
import { loadServiceStatus, localRuntimes, statusKind, summarizeStatus, verificationNote, type StatusRow } from './health';

type Report = Awaited<ReturnType<typeof loadServiceStatus>>;
type Filter = 'all' | 'incidents' | 'unverified';

function useServiceStatus(full: boolean) {
  const [report, setReport] = useState<Report>();
  const [busy, setBusy] = useState(true);
  const [offline, setOffline] = useState(false);
  const controller = useRef<AbortController | undefined>(undefined);
  const check = useCallback(async () => {
    if (controller.current) return;
    if (!navigator.onLine) {
      setOffline(true);
      setBusy(false);
      return;
    }
    const current = new AbortController();
    controller.current = current;
    setOffline(false);
    setBusy(true);
    try {
      const result = await loadServiceStatus(current.signal, full);
      if (!current.signal.aborted) setReport(result);
    } catch {
      if (!current.signal.aborted) setReport(undefined);
    } finally {
      if (controller.current === current) {
        controller.current = undefined;
        setBusy(false);
      }
    }
  }, [full]);
  useEffect(() => {
    function onOffline() {
      controller.current?.abort();
      controller.current = undefined;
      setOffline(true);
      setBusy(false);
    }
    function onOnline() { void check(); }
    void check();
    const interval = setInterval(() => { if (!document.hidden) void check(); }, full ? 90000 : 180000);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      controller.current?.abort();
      controller.current = undefined;
      clearInterval(interval);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [check, full]);
  return { report, busy, offline, check };
}

const descriptions = {
  incident: { title: 'Service disruption reported', short: 'Disruption' },
  limited: { title: 'Some services need attention', short: 'Limited' },
  unknown: { title: 'Status could not be verified', short: 'Unverified' },
  partial: { title: 'Some checks could not be verified', short: 'Partial checks' },
  online: { title: 'All official checks report operational', short: 'Online' },
  reachable: { title: 'Available public signals; inference unverified', short: 'Reachable' },
  checking: { title: 'Checking services', short: 'Checking' },
  offline: { title: 'Your device is offline', short: 'Device offline' },
} as const;

const timeLabel = (time: number) => new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

function ProviderCard({ row }: { row: StatusRow }) {
  return (
    <li>
      <a className="serviceProvider" href={row.statusPage} target="_blank" rel="noreferrer"
        aria-label={row.name + ' · ' + row.state + ' · provider status or documentation (opens in a new tab)'}>
        <div className="serviceProviderTop">
          <span className="serviceGlyph" aria-hidden="true">{row.name[0]}</span>
          <strong>{row.name}</strong>
          <ArrowUpRight size={15} aria-hidden="true" />
        </div>
        <div className="serviceProviderBody">
          <span className="serviceBadge" data-tone={statusKind(row.state)}>{row.state}</span>
          <span>{row.detail}</span>
        </div>
        <small>{row.checked ? (
          <>{row.evidence} · {row.source} · <time dateTime={new Date(row.checked).toISOString()}>{timeLabel(row.checked)}</time>
            {row.state !== 'Unknown' && <> · {row.ms} ms</>}</>
        ) : row.evidence + ' · Not verified'}</small>
      </a>
    </li>
  );
}

export function Status({portable=false}: {portable?:boolean} = {}) {
  const { report, busy, offline, check } = useServiceStatus(true);
  const [filter, setFilter] = useState<Filter>('all');
  const rows = report?.rows || [];
  const summary = summarizeStatus(rows);
  const tone = offline ? 'offline' : busy && !report ? 'checking' : summary.tone;
  const shown = rows.filter(row => filter === 'all' || (filter === 'unverified'
    ? row.state === 'Unknown' : ['incident', 'limited'].includes(statusKind(row.state))));
  const tabs = [
    { key: 'all', label: 'All services', value: rows.length },
    { key: 'incidents', label: 'Reported incidents', value: summary.incidents },
    { key: 'unverified', label: 'Unverified', value: summary.unknown },
  ] as const;
  return (
    <main className="serviceStatus">
      <div className="serviceFrame">
        <header className="serviceBrand">
          <a href={portable?"/?workspace=chat":"/?page=home"} className="serviceBack"><ArrowLeft size={17} aria-hidden="true" />
            <img src="/favicon.svg" width="26" height="26" alt="" /> Veyra AI</a>
          <span>STATUS</span>
        </header>
        <section className="serviceHero" aria-labelledby="service-title">
          <div>
            <span className="serviceEyebrow"><Radio size={15} aria-hidden="true" /> SYSTEM OVERVIEW</span>
            <h1 id="service-title">Service status</h1>
            <p>See public status and reachability for Veyra’s supported AI providers, including hosted-test integrations. No credentials or AI requests are used.</p>
          </div>
          <button type="button" className="serviceRefresh" disabled={busy || offline} onClick={() => void check()}>
            <RefreshCw size={16} aria-hidden="true" /> {busy ? 'Checking…' : 'Refresh checks'}
          </button>
        </section>
        <section className="serviceOverview" data-tone={tone} aria-label="Status overview" aria-live="polite">
          <span className="servicePanelIcon"><Activity size={22} aria-hidden="true" /></span>
          <div>
            <h2>{descriptions[tone].title}</h2>
            <p>{offline ? 'Reconnect to refresh. Any results shown are from the last check.'
              : busy ? 'Checking public provider signals…'
              : report?.checked ? <>Checked at <time dateTime={new Date(report.checked).toISOString()}>{timeLabel(report.checked)}</time>. Refreshes every 90 seconds while visible.</>
              : 'No recent check is available.'}</p>
            {!busy && !offline && report && !report.primaryAvailable &&
              <p>App status endpoint unavailable. Results may come from browser checks or a recent public GitHub report.</p>}
          </div>
        </section>
        {report && (
          <>
            <dl className="serviceMetrics" aria-label="Provider counts">
              <div><dt>Officially operational</dt><dd>{summary.online}</dd></div>
              <div><dt>Publicly reachable</dt><dd>{summary.reachable}</dd></div>
              <div><dt>Reported incidents</dt><dd>{summary.incidents}</dd></div>
              <div><dt>Unverified</dt><dd>{summary.unknown}</dd></div>
            </dl>
            <section className="serviceDirectory" aria-labelledby="providers-title">
              <div className="serviceDirectoryHead">
                <h2 id="providers-title">Service directory</h2>
                <div role="group" aria-label="Filter providers" className="serviceFilters">
                  {tabs.map(tab => <button key={tab.key} type="button" aria-pressed={filter === tab.key}
                    onClick={() => setFilter(tab.key)}>{tab.label} <span>{tab.value}</span></button>)}
                </div>
              </div>
              {shown.length > 0 ? <>{(['AI providers','Supporting services'] as const).map(group=>{const groupRows=shown.filter(row=>row.group===group);return groupRows.length?<div key={group} className="serviceGroup"><h3>{group} <small>({groupRows.length})</small></h3><ul className="serviceCards">{groupRows.map(row=><ProviderCard key={row.name} row={row}/>)}</ul></div>:null;})}</>
                : <p className="serviceEmpty">{filter === 'incidents' ? 'No incidents in the latest results.' : 'No unverified results were reported.'}</p>}
            </section>
          </>
        )}
        <section className="serviceDirectory serviceLocal" aria-labelledby="local-title">
          <div className="serviceDirectoryHead"><h2 id="local-title">On-device AI</h2><span className="serviceLocalHint">Device-specific</span></div>
          <p>These local runtimes cannot be measured by a public status page. Check your own device or app when connected.</p>
          <ul className="serviceCards">{localRuntimes.map(name=><li key={name}><div className="serviceProvider serviceLocalCard"><div className="serviceProviderTop"><span className="serviceGlyph">{name[0]}</span><strong>{name}</strong></div><div className="serviceProviderBody"><span className="serviceBadge" data-tone="unknown">Not checked</span><span>Local to your device</span></div></div></li>)}</ul>
        </section>
        <footer className="serviceFooter">
          <div><Shield aria-hidden="true" size={18} /><div><h2>What gets checked</h2>
            <p>{verificationNote} If an app check is missing, this page tries a credential-free browser check and can use a public GitHub report up to 90 minutes old.</p>
          </div></div>
          <div className="serviceHelp"><MessagesSquare size={18} aria-hidden="true" /><div><h2>Get help</h2>
            <a href="https://discord.gg/SpGRKHrmAe" target="_blank" rel="noreferrer">Veyra AI Discord <ArrowUpRight size={13} aria-hidden="true" /></a>
            <a href="https://discord.gg/bttVsumf8E" target="_blank" rel="noreferrer">Veyra Echo Discord <ArrowUpRight size={13} aria-hidden="true" /></a>
          </div></div>
        </footer>
      </div>
    </main>
  );
}

export function Health() {
  const { report, busy, offline } = useServiceStatus(false);
  const state = offline ? 'offline' : busy && !report ? 'checking' : summarizeStatus(report?.rows || []).tone;
  const label = descriptions[state].short;
  return (
    <a className="statusPill serviceIndicator" data-tone={state}
      title={'Provider status: ' + label + ' · Opens in a new tab'}
      href="/?page=status" target="_blank" rel="noreferrer"
      aria-label={'Provider status: ' + label + ' (opens in a new tab)'}>
      <span className="serviceIndicatorText">Status <small>{label}</small></span>
      <Info className="serviceIndicatorIcon" size={15} aria-hidden="true" />
    </a>
  );
}
