import { useState, useEffect } from "react";
import { TradeDesk, type Bar } from "./trade-desk";
import { stockSymbol } from "./paper-portfolio.mjs";
export function normalize(input: Bar[]) {
  const rows = new Map<number, Bar>();
  for (const bar of input) {
    const { date, close, open, high, low } = bar;
    if (
      [open, high, low].some((x) => x !== undefined) &&
      (![open, high, low].every((x) => Number.isFinite(x) && x! > 0) ||
        low! > Math.min(open!, close) ||
        high! < Math.max(open!, close))
    )
      throw Error("Check the open, high and low for each date.");
    const iso = date.includes(" ") ? date.replace(" ", "T") + "Z" : date;
    // A daily date and its UTC midnight datetime may denote the same bar.
    // Key by the instant, not its original textual spelling.
    const timestamp = Date.parse(iso);
    if (bar.volume != null && (!Number.isFinite(bar.volume) || bar.volume < 0))
      throw Error("Invalid volume.");
    if (
      !/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}:\d{2})?$/.test(date) ||
      !Number.isFinite(timestamp) ||
      new Date(timestamp).toISOString().slice(0, date.length).replace("T", " ") !==
        date ||
      timestamp > Date.now() ||
      !(close > 0 && Number.isFinite(close)) ||
      rows.has(timestamp)
    )
      throw Error("Expected unique timestamps and positive closing prices.");
    rows.set(timestamp, bar);
  }
  if (rows.size < 2) throw Error("At least two closes are required.");
  return [...rows].sort(([a], [b]) => a - b).map(([, bar]) => bar);
}
export function metrics(bars: Bar[]) {
  const v = bars.map((x) => x.close),
    last = v[v.length - 1],
    first = v[0];
  let peak = first,
    dd = 0;
  for (const n of v) {
    peak = Math.max(peak, n);
    dd = Math.min(dd, n / peak - 1);
  }
  return {
    last,
    change: 100 * (last / first - 1),
    low: Math.min(...v),
    high: Math.max(...v),
    drawdown: dd * 100,
    avg: v.length >= 20 ? v.slice(-20).reduce((a, b) => a + b, 0) / 20 : null,
  };
}
type LoadedSeries = { ticker: string; rows: Bar[]; source: string; loadedAt: string };
export function Equities({
  ask,
  max,
}: {
  ask: (s: string) => void;
  max: boolean;
}) {
  const [watchlist, setWatchlist] = useState(["AAPL","MSFT","NVDA","AMZN","SPY","QQQ"]);
  const [snapshots, setSnapshots] = useState<LoadedSeries[]>([]);
  const [symbol, type] = useState("AAPL"),
    [key, password] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [data, set] = useState<LoadedSeries>();
  const [interval, I] = useState("1min"),
    [auto, A] = useState(false),
    [checked, stamp] = useState("");
  useEffect(() => {
    if (!auto || busy) return;
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 60000);
    return () => clearInterval(timer);
  }, [auto, busy, key, symbol, interval, max]);
  const ticker = symbol.toUpperCase().trim();
  async function load(file?: File) {
    warn("");
    wait(true);
    if (file) A(false);
    try {
      if (!/^[A-Z0-9./-]{1,15}$/.test(ticker))
        throw Error("Enter a ticker such as AAPL.");
      let input: Bar[];
      if (file) {
        if (file.size > 2000000) throw Error("Choose a CSV under 2 MB.");
        const [head, ...lines] = (await file.text())
          .trim()
          .replaceAll('"', "")
          .split(/\r?\n/);
        const cols = head
            .toLowerCase()
            .split(",")
            .map((c) => c.trim()),
          d = cols.indexOf("date"),
          p = cols.indexOf("close");
        if (d < 0 || p < 0) throw Error("CSV requires Date and Close columns.");
        input = lines
          .filter((s) => s.trim())
          .map((line) => {
            const fields = line.split(",");
            if (fields.length !== cols.length)
              throw Error("Use a simple comma-separated export.");
            const value = (name: string) =>
              cols.includes(name) && fields[cols.indexOf(name)].trim() !== ""
                ? Number(fields[cols.indexOf(name)])
                : undefined;
            return {
              date: fields[d].trim(),
              close: Number(fields[p]),
              open: value("open"),
              high: value("high"),
              low: value("low"),
              volume: value("volume"),
            };
          });
      } else {
        const r = await fetch(
          "https://api.twelvedata.com/time_series?timezone=UTC&interval=" +
            interval +
            "&outputsize=" +
            (max ? 250 : 60) +
            "&symbol=" +
            encodeURIComponent(ticker),
          {
            headers: { Authorization: "apikey " + key.trim() },
            credentials: "omit",
            referrerPolicy: "no-referrer",
            redirect: "error",
            signal: AbortSignal.timeout(15000),
          },
        );
        const result: any = await r.json();
        if (
          !r.ok ||
          !result.values ||
          result.meta?.symbol?.toUpperCase() !== ticker
        )
          throw Error("Check your Twelve Data access, ticker and quota.");
        input = result.values.map((x: any) => ({
          date: x.datetime,
          close: Number(x.close),
          open: Number(x.open),
          high: Number(x.high),
          low: Number(x.low),
          volume: x.volume == null ? undefined : Number(x.volume),
        }));
      }
      const loaded: LoadedSeries = {
        ticker,
        source: file
          ? "CSV · user-labeled"
          : "Twelve Data · " + interval + (interval === "1day" ? "" : " UTC"),
        rows: normalize(input).slice(max ? -250 : -60),
        loadedAt: new Date().toLocaleTimeString(),
      };
      set(loaded);
      setSnapshots(previous=>[loaded,...previous.filter(item=>item.ticker!==ticker)].slice(0,20));
      stamp(loaded.loadedAt);
    } catch (e) {
      A(false);
      warn(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Connection failed. Try a CSV export.",
      );
    } finally {
      wait(false);
    }
  }
  const rows = data?.rows || [],
    m = data && metrics(rows),
    end = rows.at(-1);
  function analyze(cmd: string) {
    if (!data || !m || !end) return;
    ask(
      cmd +
        " " +
        data.ticker +
        " · " +
        data.source +
        " close, " +
        rows[0].date +
        " through " +
        end.date +
        " (" +
        rows.length +
        " observations). First " +
        rows[0].close +
        ", last " +
        m.last +
        ", change " +
        m.change.toFixed(2) +
        "%, range " +
        m.low +
        "–" +
        m.high +
        ", 20-close mean " +
        (m.avg?.toFixed(3) || "unavailable") +
        ", worst peak-to-trough change " +
        m.drawdown.toFixed(2) +
        "%. " +
        {
          trend: "Describe the trend and evidence against it.",
          risk: "Describe historical downside and missing information.",
          brief:
            "Give a short market brief with three questions for further research.",
        }[cmd.slice(1)] +
        " Cite dates and source. Do not invent news, prices or forecasts. Historical data only.",
    );
  }
  return (
    <div className="equity">
      <div className="feedbar">
        <strong>Stock & ETF watchlist</strong>
        <p>Choose a ticker to research. Prices are loaded only when you request them through your own data provider or CSV; watchlist entries do not imply current quotes.</p>
        <div className="marketSnapshotGrid" aria-label="Historical watchlist snapshots">{watchlist.map(item=>{
          const snapshot=snapshots.find(row=>row.ticker===item);
          const summary=snapshot&&metrics(snapshot.rows);
          return <button type="button" key={item} disabled={busy} aria-pressed={ticker===item} onClick={()=>{A(false);type(item);set(snapshot);stamp(snapshot?.loadedAt||"");warn("");}}>
            <strong>{item}</strong>{snapshot&&summary?<><span>{summary.last.toLocaleString("en-US",{maximumFractionDigits:6})} <small className={summary.change>=0?"riskPositive":"riskNegative"}>{summary.change>=0?"+":""}{summary.change.toFixed(2)}%</small></span><small>{snapshot.source} · {snapshot.rows.at(-1)!.date}</small></>:<small>No prices loaded</small>}
          </button>;
        })}</div>
        <p>Historical snapshots from your current session. Changes cover each loaded series, not necessarily the same time interval. Selecting a loaded ticker restores its last snapshot without another request.</p>
        <div className="fxbar"><button disabled={busy||watchlist.length>=20||!stockSymbol(ticker)||watchlist.includes(ticker)} onClick={()=>setWatchlist(previous=>[...previous,ticker])}>Add current ticker</button><button disabled={busy||!watchlist.includes(ticker)} onClick={()=>setWatchlist(previous=>previous.filter(item=>item!==ticker))}>Remove current ticker</button></div>
        {" "}
        <div className="fxbar">
          <input
            disabled={busy}
            aria-label="Stock ticker"
            value={symbol}
            onChange={(e) => {
              A(false);
              type(e.target.value);
              set(undefined);
            }}
          />
          <label className="soft">
            Import CSV
            <input
              hidden
              disabled={busy}
              type="file"
              accept=".csv"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) load(f);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        <details>
          <summary>Connect Twelve Data</summary>
          <p>
            Read-only · Enter a personal{" "}
            <a href="https://twelvedata.com/" target="_blank" rel="noreferrer">
              Twelve Data key
            </a>
            . Sent directly to Twelve Data and cleared when this panel closes.
            Your provider’s data license and fees apply.
          </p>
          <div className="fxbar">
            <input
              type="password"
              autoComplete="off"
              placeholder="API key"
              value={key}
              disabled={busy}
              onChange={(e) => {
                A(false);
                password(e.target.value);
              }}
            />
            <select
              aria-label="Bar interval"
              value={interval}
              disabled={busy}
              onChange={(e) => {
                A(false);
                I(e.target.value);
              }}
            >
              {["1min", "5min", "15min", "30min", "1h", "1day"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <button disabled={!key.trim() || busy} onClick={() => load()}>
              Load prices
            </button>
          </div>
          <button
            aria-pressed={auto}
            disabled={busy || !key.trim()}
            onClick={() => {
              if (!auto) load();
              A(!auto);
            }}
          >
            {auto ? "Stop refresh" : "Refresh every minute"}
          </button>
          <p>
            Updates while visible. Each request uses your quota. Data may be
            delayed. Last bar time appears on the chart.
          </p>
        </details>
        <p role="status">
          {busy
            ? "Reading prices…"
            : error ||
              (data
                ? "Loaded " + checked + " · " + data.source
                : "CSV · Date (YYYY-MM-DD), Close. Optional Open, High, Low and Volume.")}
        </p>
      </div>{" "}
      <TradeDesk
        key={data ? data.ticker + data.source : "demo"}
        ask={ask}
        rows={data?.rows}
        ticker={data?.ticker}
        source={data ? data.source : undefined}
      />
      {data && m && end && (
        <>
          <div className="fxchart">
            <small>
              {data.ticker} · {data.source} · {end.date}
            </small>
            <div>
              <strong>{m.last.toFixed(2)}</strong> {m.change.toFixed(2)}% over
              period
            </div>
            <svg
              viewBox="0 0 400 100"
              role="img"
              aria-label="Historical closing prices"
            >
              <polyline
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                points={rows
                  .map(
                    (r, i) =>
                      (i * 400) / (rows.length - 1) +
                      "," +
                      (94 - (88 * (r.close - m.low)) / (m.high - m.low || 1)),
                  )
                  .join(" ")}
              />
            </svg>
            <small>
              {rows[0].date} → {end.date} · {rows.length} closes
            </small>
          </div>
          <div className="fxgrid">
            <span>
              Low
              <br />
              {m.low.toFixed(2)}
            </span>
            <span>
              High
              <br />
              {m.high.toFixed(2)}
            </span>
            <span>
              Drawdown
              <br />
              {m.drawdown.toFixed(2)}%
            </span>
          </div>
          <div className="fxbar">
            {["/brief", "/trend", "/risk"].map((k) => (
              <button key={k} onClick={() => analyze(k)}>
                {k} ↗
              </button>
            ))}
          </div>
          <a
            href={
              "https://www.tradingview.com/chart/?symbol=" +
              encodeURIComponent(data.ticker)
            }
            target="_blank"
            rel="noreferrer"
          >
            Open in TradingView ↗
          </a>
        </>
      )}
      <p>
        Historical prices may be delayed, incomplete or unadjusted for splits.
        Verify the listing and data before relying on them. No trade execution.
      </p>
    </div>
  );
}
