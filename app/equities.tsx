import { useState } from "react";
import { TradeDesk, type Bar } from "./trade-desk";
export function normalize(input: Bar[]) {
  const rows = new Map<string, Bar>();
  for (const bar of input) {
    const { date, close, open, high, low } = bar;
    if (
      [open, high, low].some((x) => x !== undefined) &&
      (![open, high, low].every((x) => Number.isFinite(x) && x! > 0) ||
        low! > Math.min(open!, close) ||
        high! < Math.max(open!, close))
    )
      throw Error("Check the open, high and low for each date.");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      date > new Date().toISOString().slice(0, 10) ||
      !(close > 0 && Number.isFinite(close)) ||
      rows.has(date)
    )
      throw Error("Expected unique daily dates and positive closing prices.");
    rows.set(date, bar);
  }
  if (rows.size < 2) throw Error("At least two daily closes are required.");
  return [...rows].sort(([a], [b]) => a.localeCompare(b)).map(([, bar]) => bar);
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
export function Equities({
  ask,
  max,
}: {
  ask: (s: string) => void;
  max: boolean;
}) {
  const [symbol, type] = useState("AAPL"),
    [key, password] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [data, set] = useState<{ ticker: string; rows: Bar[]; source: string }>();
  const ticker = symbol.toUpperCase().trim();
  async function load(file?: File) {
    warn("");
    wait(true);
    set(undefined);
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
              cols.includes(name)
                ? Number(fields[cols.indexOf(name)])
                : undefined;
            return {
              date: fields[d].trim(),
              close: Number(fields[p]),
              open: value("open"),
              high: value("high"),
              low: value("low"),
            };
          });
      } else {
        const r = await fetch(
          "https://api.twelvedata.com/time_series?interval=1day&outputsize=" +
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
        }));
      }
      set({
        ticker,
        source: file ? "CSV · user-labeled" : "Twelve Data",
        rows: normalize(input).slice(max ? -250 : -60),
      });
    } catch (e) {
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
        " daily close, " +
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
      <TradeDesk
        key={data?.ticker || "demo"}
        ask={ask}
        rows={data?.rows}
        ticker={data?.ticker}
        source={data ? data.source + " · Daily" : undefined}
      />
      <b>Load your market</b>
      <p>
        Set the ticker before importing daily prices. Only summary figures go
        into a draft. Review it before sending to your AI.
      </p>
      <div className="fxbar">
        <input
          disabled={busy}
          aria-label="Stock ticker"
          value={symbol}
          onChange={(e) => {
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
            onChange={(e) => password(e.target.value)}
          />
          <button disabled={!key.trim() || busy} onClick={() => load()}>
            Load prices
          </button>
        </div>
      </details>
      <p role="status">
        {busy
          ? "Reading prices…"
          : error ||
            "CSV · Date (YYYY-MM-DD), Close. Add Open, High and Low for candles."}
      </p>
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
