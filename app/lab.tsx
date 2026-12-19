import { useState } from "react";
import { backtest, study } from "./studies";
import type { Bar } from "./trade-desk";
import {
  Activity,
  ChartSpline,
  ChartColumn,
  FlaskConical,
  Layers,
  BrainCircuit,
  Scale,
  NotebookPen,
  Download,
  Landmark,
} from "lucide-react";
const tools = [
  "Overlays",
  "Momentum",
  "Volume",
  "Backtest",
  "Range",
  "Copilot",
  "Sizing",
  "Notes",
  "Export",
  "Broker",
];
const icons = [
  Layers,
  Activity,
  ChartColumn,
  FlaskConical,
  ChartSpline,
  BrainCircuit,
  Scale,
  NotebookPen,
  Download,
  Landmark,
];
export const colors = [
  "#71e6c0",
  "#ffb353",
  "#869bff",
  "#f482c6",
  "#76caff",
  "#76caff",
];
const num = (x: number) =>
  Number.isFinite(x)
    ? x.toLocaleString("en-US", { maximumFractionDigits: 5 })
    : "—";
function Plot({
  series,
  columns = false,
}: {
  series: number[][];
  columns?: boolean;
}) {
  const a = series.flat().filter(Number.isFinite);
  if (!a.length) return <p>More bars needed.</p>;
  const min = Math.min(...a, columns ? 0 : Infinity),
    max = Math.max(...a);
  const y = (v: number) => 80 - (72 * (v - min)) / (max - min || 1);
  return (
    <svg
      viewBox="0 0 630 93"
      className="plot"
      role="img"
      aria-label="Historical indicator series"
    >
      {[10, 45, 80].map((z) => (
        <path key={z} stroke="#24344a" d={"M0 " + z + "H550"} />
      ))}
      {series.map((s, k) => {
        const dx = 550 / s.length;
        return columns ? (
          s.map((v, i) => (
            <rect
              key={i}
              x={i * dx}
              y={y(v)}
              width={dx * 0.76}
              height={80 - y(v)}
              fill="#52c9bc"
            />
          ))
        ) : (
          <polyline
            key={k}
            fill="none"
            stroke={colors[k]}
            strokeWidth="2"
            points={s
              .map((v, i) =>
                Number.isFinite(v) ? (i + 0.5) * dx + "," + y(v) : "",
              )
              .join(" ")}
          />
        );
      })}
      <text fill="#adbed6" x="557" y="15">
        {num(max)}
      </text>
      <text fill="#adbed6" x="557" y="81">
        {num(min)}
      </text>
    </svg>
  );
}
export function Lab({
  rows,
  source,
  ticker,
  active,
  toggle,
  ask,
  unitRisk,
}: {
  rows: Bar[];
  source: string;
  ticker: string;
  active: number[];
  toggle: (l: number[]) => void;
  ask: (s: string) => void;
  unitRisk: number;
}) {
  const [tab, set] = useState(0),
    [periods, pair] = useState("9/20"),
    [fee, F] = useState(5),
    [budget, B] = useState(100),
    [note, N] = useState(""),
    [q, Q] = useState("");
  const s = study(rows),
    v = rows.map((b) => b.close),
    p = v.at(-1)!,
    recent = v.slice(-20);
  const [f, l] = periods.split("/").map(Number);
  const result =
    rows.length > l && rows.every((x) => x.open) && fee >= 0 && fee <= 500
      ? backtest(rows, f, l, fee)
      : null;
  const summary = [
    ticker,
    source,
    rows.at(-1)!.date,
    "Close " + num(p),
    "EMA20 " + num(s.lines[1].at(-1)!),
    "RSI14 " + num(s.rsi.at(-1)!),
    "ATR14 " + num(s.ranges.at(-1)!),
    "MACD " + num(s.macd.at(-1)!),
  ].join(" · ");
  const volume = rows.map((r) => r.volume ?? NaN);
  const csv = [
    "Date,Open,High,Low,Close,Volume",
    ...rows.map((r) =>
      [r.date, r.open, r.high, r.low, r.close, r.volume].join(","),
    ),
  ].join("\n");
  return (
    <div className="lab">
      <div className="labnav">
        {tools.map((t, i) => {
          const Icon = icons[i];
          return (
            <button key={t} aria-pressed={tab === i} onClick={() => set(i)}>
              <Icon size={15} />
              {t}
            </button>
          );
        })}
      </div>
      <div className="labbody" key={tab}>
        {tab === 0 && (
          <>
            {["EMA 9", "EMA 20", "EMA 50", "EMA 200", "Bands 20 ±2σ"].map(
              (label, i) => (
                <button
                  key={label}
                  style={{ color: colors[i] }}
                  disabled={rows.length < [9, 20, 50, 200, 20][i]}
                  aria-pressed={active.includes(i)}
                  onClick={() =>
                    toggle(
                      active.includes(i)
                        ? active.filter((x) => x !== i)
                        : [...active, i],
                    )
                  }
                >
                  {label}
                </button>
              ),
            )}
            <button onClick={() => toggle([])}>Clear</button>
          </>
        )}
        {tab === 1 && (
          <>
            <span>RSI 14 · {num(s.rsi.at(-1)!)}</span>
            <span>ATR 14 · {num(s.ranges.at(-1)!)}</span>
            <Plot series={[s.rsi]} />
            <span>MACD 12/26 · {num(s.macd.at(-1)!)}</span>
            <span style={{ color: colors[1] }}>
              Signal 9 · {num(s.signal.at(-1)!)}
            </span>
            <Plot series={[s.macd, s.signal]} />
          </>
        )}
        {tab === 2 &&
          (volume.every(Number.isFinite) ? (
            <>
              <span>Last volume · {num(volume.at(-1)!)}</span>
              <Plot series={[volume]} columns />
            </>
          ) : (
            <span>Load a feed or CSV with Volume for every bar.</span>
          ))}
        {tab === 3 && (
          <>
            <label>
              EMA pair{" "}
              <select value={periods} onChange={(e) => pair(e.target.value)}>
                {["5/12", "9/20", "20/50", "50/200"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Fee per side (bps){" "}
              <input
                type="number"
                min="0"
                max="500"
                value={fee}
                onChange={(e) => F(+e.target.value)}
              />
            </label>
            {result ? (
              <>
                <Plot series={[result.curve]} />
                <b>Return {num((result.curve.at(-1)! - 1) * 100)}%</b>
                <span>Hold before fees {num(result.hold * 100)}%</span>
                <span>Drawdown {num(result.dd * 100)}%</span>
                <span>
                  {result.wins}/{result.trades} closed trades won ·{" "}
                  {result.open ? "Position open" : "Flat"}
                </span>
              </>
            ) : (
              <span>
                Use OHLC data with more than {l} bars and fees from 0–500.
              </span>
            )}
            <small>
              Long when fast EMA exceeds slow, otherwise cash. Next open fills,
              fractional units, marked at close. No slippage or dividends.
              Historical simulation only.
            </small>
          </>
        )}
        {tab === 4 && (
          <>
            <span>Last {recent.length} closes</span>
            <b>Low {num(Math.min(...recent))}</b>
            <b>High {num(Math.max(...recent))}</b>
            <span>
              Distance from high {num(100 * (p / Math.max(...recent) - 1))}%
            </span>
            <Plot series={[recent]} />
          </>
        )}
        {tab === 5 && (
          <>
            <span>{summary}</span>
            <input
              aria-label="Chart question"
              placeholder="What changed in this chart?"
              value={q}
              onChange={(e) => Q(e.target.value)}
            />
            <button
              onClick={() =>
                ask(
                  summary +
                    " · Missing values are unavailable. Explain indicator conflicts and limitations, no forecasts. " +
                    q,
                )
              }
            >
              Draft AI review ↗
            </button>
          </>
        )}
        {tab === 6 && (
          <>
            <label>
              Risk budget in quote currency{" "}
              <input
                type="number"
                value={budget}
                onChange={(e) => B(+e.target.value)}
              />
            </label>
            <b>
              {budget > 0 && unitRisk > 0
                ? num(Math.floor(budget / unitRisk))
                : "—"}{" "}
              whole units
            </b>
            <small>
              Based on the paper entry and stop below. Excludes fees and gaps.
            </small>
          </>
        )}
        {tab === 7 && (
          <>
            <textarea
              aria-label="Trading notes"
              placeholder="Trading notes · temporary until you leave this chart"
              value={note}
              onChange={(e) => N(e.target.value)}
            />
            <a
              download="research.txt"
              href={
                "data:text/plain;charset=utf-8," +
                encodeURIComponent(summary + "\n" + note)
              }
            >
              Save note
            </a>
          </>
        )}
        {tab === 8 && (
          <a
            download={
              ticker.replace("/", "-") +
              "-" +
              (source.startsWith("Simulated") ? "sample" : "prices") +
              ".csv"
            }
            href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv)}
          >
            Download {rows.length} bars · CSV
          </a>
        )}
        {tab === 9 && (
          <>
            <b>Alpaca · US stocks</b>
            <span>
              Separate local order tool. Nothing on this page submits orders.
              Enter a symbol, quantity and limit independently. No attached
              stops or targets.
            </span>
            <a href="/veyra-order.mjs" download>
              Download Node order tool
            </a>
            <a
              href="https://github.com/lowtidecoder/Veyra-AI/blob/main/TRADING.md"
              target="_blank"
              rel="noreferrer"
            >
              Setup and live mode ↗
            </a>
          </>
        )}
      </div>
    </div>
  );
}
