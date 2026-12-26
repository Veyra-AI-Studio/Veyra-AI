import { useEffect, useState } from "react";
import { Equities } from "./equities";
import { PortfolioResearch } from "./portfolio-research";
import { RiskStudio } from "./risk-studio";
import { Modal } from "./parts";
import { ChartNoAxesCombined, RefreshCw } from "lucide-react";
type Rate = { date: string; quote: string; rate: number };
type Hit = { title: string; pageid: number; timestamp: string };
export function Markets({
  suggestion,
  scope,
  max,
  ratesEnabled = true,
  preview,
  show,
  close,
  ask,
  embedded = false,
}: {
  suggestion: string;
  scope: string;
  max: boolean;
  ratesEnabled?: boolean;
  preview: string;
  show: boolean;
  close: () => void;
  ask: (s: string) => void;
  embedded?: boolean;
}) {
  const [rows, data] = useState<Rate[]>([]),
    [quote, pick] = useState("EUR"),
    [error, warn] = useState(""),
    [tick, refresh] = useState(0);
  const [topic, follow] = useState(() => {
      try {
        return localStorage.getItem(scope + "-topic") || "";
      } catch {
        return "";
      }
    }),
    [term, edit] = useState(topic),
    [hits, results] = useState<Hit[]>([]),
    [status, report] = useState("");
  const [view, select] = useState("Stocks & Analysis");
  const [days, range] = useState(30);
  useEffect(() => {
    if (!show || !ratesEnabled || view !== "Currencies") return;
    const c = new AbortController();
    warn("");
    data([]);
    fetch("/api/markets" + (max ? "?max=1" : ""), {
      headers: { "x-plan-preview": preview },
      signal: c.signal,
    })
      .then(async (r) => {
        const d: any = await r.json();
        if (!r.ok || !d.rows) throw Error();
        if (!c.signal.aborted) data(d.rows);
      })
      .catch(() => {
        if (!c.signal.aborted)
          warn("Rates unavailable. Please try again.");
      });
    return () => c.abort();
  }, [show, max, tick, preview, ratesEnabled, view]);
  useEffect(() => {
    results([]);
    report("");
    if (!show || !topic) return;
    const c = new AbortController();
    async function check() {
      if (document.hidden) return;
      report("Checking Wikipedia…");
      try {
        const q = new URLSearchParams({
          origin: "*",
          action: "query",
          list: "search",
          srsearch: topic,
          srlimit: "5",
          format: "json",
        });
        const r = await fetch("https://en.wikipedia.org/w/api.php?" + q, {
          signal: c.signal,
          credentials: "omit",
          referrerPolicy: "no-referrer",
        });
        const d: any = await r.json();
        if (!r.ok || !d.query) throw Error();
        results(d.query.search);
        report(
          (d.query.search.length ? "Checked " : "No matches · ") +
            new Date().toLocaleTimeString(),
        );
      } catch {
        if (!c.signal.aborted) report("Research unavailable. Retrying later.");
      }
    }
    check();
    const timer = setInterval(check, 1800000);
    return () => {
      clearInterval(timer);
      c.abort();
    };
  }, [show, topic, tick]);
  function watch(s: string) {
    follow(s);
    edit(s);
    try {
      if (s) localStorage.setItem(scope + "-topic", s);
      else localStorage.removeItem(scope + "-topic");
    } catch {}
  }
  if (!show) return null;
  const sorted = rows
    .filter(
      (r) =>
        r.date >=
          new Date(Date.now() - days * 86400000).toISOString().slice(0, 10) &&
        r.rate > 0,
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  const series = sorted.filter((r) => r.quote === quote);
  const values = series.map((v) => v.rate),
    last = series.at(-1),
    low = Math.min(...values),
    high = Math.max(...values);
  const delta = (v: number[]) =>
    ((v.at(-1)! / v[0] - 1) * 100).toFixed(2) + "%";
  const avg =
    values.slice(-7).reduce((s, n) => s + n, 0) / Math.min(7, values.length);
  const content = (
      <div className="markets">
        <div className="fxbar switchDesk" aria-label="Trading research tools" role="group">
          {["Stocks & Analysis", "Currencies", "Research", "Portfolio", "Risk & Journal"].map((v) => (
            <button aria-pressed={view === v} key={v} onClick={() => select(v)}>
              {v}
            </button>
          ))}
        </div>
        {view === "Stocks & Analysis" ? (
          <Equities max={max} ask={ask} />
        ) : view === "Risk & Journal" ? (
          <RiskStudio ask={ask} />
        ) : view === "Portfolio" ? (
          <PortfolioResearch ask={ask} />
        ) : view === "Currencies" && !ratesEnabled ? (
          <p role="status">Rates aren’t configured for this account. You can still use Analysis, CSV imports and paper scenarios.</p>
        ) : view === "Currencies" ? (
          <>
            <div className="fxbar">
              <ChartNoAxesCombined /> World FX{" "}
              <button
                onClick={() => refresh(tick + 1)}
                aria-label="Refresh research and rates"
              >
                <RefreshCw size={16} />
              </button>
            </div>
            <div className="fxbar">
              {["EUR", "GBP", "JPY", "CAD", "AUD", "CHF"].map((k) => (
                <button
                  key={k}
                  aria-pressed={k === quote}
                  onClick={() => pick(k)}
                >
                  {k}
                </button>
              ))}
            </div>
            {last && values.length > 1 ? (
              <>
                <div className="fxchart">
                  <small>
                    USD / {quote} · {last.date}
                  </small>
                  <div>
                    <strong>{last.rate.toFixed(4)}</strong> {delta(values)} ·{" "}
                    {days}D
                  </div>
                  <svg
                    role="img"
                    aria-label={
                      "USD to " +
                      quote +
                      " from " +
                      values[0] +
                      " to " +
                      last.rate
                    }
                    viewBox="0 0 400 100"
                  >
                    <polyline
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      points={values
                        .map(
                          (v, i) =>
                            (i * 400) / (values.length - 1) +
                            "," +
                            (95 - (90 * (v - low)) / (high - low || 1)),
                        )
                        .join(" ")}
                    />
                  </svg>
                  <small>
                    Low {low.toFixed(4)} · High {high.toFixed(4)}
                  </small>
                </div>
                {max && (
                  <>
                    <div className="fxbar">
                      <b>7 observations · {avg.toFixed(4)}</b>
                      {[7, 30, 90].map((n) => (
                        <button
                          key={n}
                          aria-pressed={days === n}
                          onClick={() => range(n)}
                        >
                          {n}D
                        </button>
                      ))}
                    </div>
                    <div className="fxgrid">
                      {["EUR", "GBP", "JPY", "CAD", "AUD", "CHF"].map((k) => {
                        const v = sorted
                          .filter((r) => r.quote === k)
                          .map((r) => r.rate);
                        return (
                          <button onClick={() => pick(k)} key={k}>
                            {k} {v.length > 1 ? delta(v) : "—"}
                          </button>
                        );
                      })}
                    </div>
                    <a
                      download={"USD-" + quote + ".csv"}
                      href={
                        "data:text/csv;charset=utf-8," +
                        encodeURIComponent(
                          "date,USD_" +
                            quote +
                            "\n" +
                            series.map((r) => r.date + "," + r.rate).join("\n"),
                        )
                      }
                    >
                      Export daily rates ↓
                    </a>
                  </>
                )}
                <button
                  className="solid"
                  onClick={() =>
                    ask(
                      "Explain this historical USD/" +
                        quote +
                        " movement without predicting prices. Frankfurter daily reference rates, " +
                        series[0].date +
                        " to " +
                        last.date +
                        ": " +
                        values[0] +
                        " to " +
                        last.rate +
                        " (" +
                        delta(values) +
                        "). Separate observations from possible causes.",
                    )
                  }
                >
                  Analyze in chat
                </button>
              </>
            ) : (
              <p>
                {error ||
                  (rows.length
                    ? "Insufficient observations."
                    : "Loading daily rates…")}
              </p>
            )}
            <p>
              <a
                href="https://frankfurter.dev/"
                target="_blank"
                rel="noreferrer"
              >
                Frankfurter
              </a>{" "}
              · Daily reference rates, not live quotes or trade execution.
            </p>
          </>
        ) : (
          <>
            <b>Follow a research topic</b>
            <p>
              Only the topic you enter goes to Wikipedia every 30 minutes while
              Veyra is visible. Saved in this browser until you stop following.
            </p>
            {suggestion && (
              <button className="soft" onClick={() => edit(suggestion)}>
                Use last question as draft
              </button>
            )}
            <form
              className="fxbar"
              onSubmit={(e) => {
                e.preventDefault();
                watch(term.trim());
              }}
            >
              <input
                aria-label="Research topic"
                placeholder="e.g. Bank of Japan"
                maxLength={90}
                value={term}
                onChange={(e) => edit(e.target.value)}
              />
              <button disabled={!term.trim()}>Follow</button>
            </form>
            {topic && (
              <>
                <div className="fxbar">
                  <small>
                    {topic} · {status}
                  </small>
                  <button onClick={() => watch("")}>Stop</button>
                </div>
                {hits.map((h) => (
                  <a
                    key={h.pageid}
                    target="_blank"
                    rel="noreferrer"
                    href={"https://en.wikipedia.org/?curid=" + h.pageid}
                  >
                    {h.title} ↗
                  </a>
                ))}
              </>
            )}
          </>
        )}
      </div>
  );
  return embedded ? content : <Modal title="Trading" close={close}>{content}</Modal>;
}
