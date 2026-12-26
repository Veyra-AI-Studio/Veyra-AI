import { useState } from "react";
import { study } from "./studies";
import { compareEma, type EmaPair } from "./trade-comparison";
import { curveRisk } from "./risk-studio.mjs";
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
  label = "Historical indicator series",
}: {
  series: number[][];
  columns?: boolean;
  label?: string;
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
      aria-label={label}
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
    [second, setSecond] = useState("20/50"),
    [fee, F] = useState("5"),
    [slippage, setSlippage] = useState("2"),
    [budget, B] = useState(100),
    [note, N] = useState(""),
    [q, Q] = useState("");
  const s = study(rows),
    v = rows.map((b) => b.close),
    p = v.at(-1)!,
    recent = v.slice(-20);
  const toPair = (value: string): EmaPair => {
    const [fast, slow] = value.split("/").map(Number);
    return [fast, slow];
  };
  const result = tab === 3 || tab === 5 ? compareEma(
    rows, [toPair(periods), toPair(second)], fee === "" ? NaN : Number(fee),
    slippage === "" ? NaN : Number(slippage),
  ) : null;
  const stress = tab === 3 && result && !("error" in result)
    ? compareEma(rows, [toPair(periods), toPair(second)], Math.min(500, Number(fee)*2), Math.min(500, Number(slippage)*2))
    : null;
  const pct = (value: number) => `${Math.abs(value) < .00005 ? "0.00" : (value * 100).toFixed(2)}%`;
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
        {tab === 3 && result && (
          <>
            <div style={{ flexBasis: "100%" }}>
              <strong>Historical scenario comparison</strong>
              <small>{ticker} · {source} · same evaluation window and costs</small>
            </div>
            {([
              ["Scenario A · EMA", periods, pair],
              ["Scenario B · EMA", second, setSecond],
            ] as const).map(([name, value, update]) => (
              <label key={name}>
                {name}
                <select value={value} onChange={(event) => update(event.target.value)}>
                  {["5/12", "9/20", "20/50", "50/200"].map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </select>
              </label>
            ))}
            {([
              ["Fees per side (bps)", fee, F],
              ["Slippage per side (bps)", slippage, setSlippage],
            ] as const).map(([name, value, update]) => (
              <label key={name}>
                {name}
                <input type="number" min="0" max="500" step="any" value={value}
                  onChange={(event) => update(event.target.value)} />
              </label>
            ))}
            {"error" in result ? (
              <p role="status" style={{ flexBasis: "100%" }}>{result.error}</p>
            ) : (
              <>
                <span style={{ flexBasis: "100%" }}>{result.start} to {result.end} · {result.bars} evaluation bars</span>
                <Plot series={[...result.strategies.map((item) => item.curve), result.hold.curve]}
                  label="Normalized equity for scenario A, scenario B and buy and hold" />
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", flexBasis: "100%" }}>
                  {[...result.strategies, result.hold].map((item, i) => (
                    <div key={i} style={{ flex: "1 1 180px", padding: "10px 12px", border: "1px solid #2d4056", borderRadius: 10 }}>
                      <strong style={{ color: colors[i] }}>{["A · " + periods, "B · " + second, "Buy and hold"][i]}</strong>
                      <div>Return {pct(item.return)}</div>
                      <div>Maximum drawdown {pct(item.drawdown)}</div>
                      <div>Bars invested {pct(item.exposure)}</div>
                      {(() => {
                        const risk = curveRisk(item.curve);
                        const split = Math.floor(result.bars/2);
                        return risk && <><div>Observed-bar volatility {risk.volatility===null?'—':pct(risk.volatility)}</div><div>Return/volatility (0 risk-free) {risk.ratio===null?'—':risk.ratio.toFixed(3)}</div><div>Worst bar {pct(risk.worst)}</div><div>First half {pct(item.curve[split]/item.curve[0]-1)} · second {pct(item.curve.at(-1)!/item.curve[split]-1)}</div>{stress && !("error" in stress) && <div>Higher-cost return {pct([...stress.strategies,stress.hold][i].return)}</div>}</>;
                      })()}
                      {i < 2 && <small>{item.winning}/{item.closed} profitable exits · {item.open ? "Open at end" : "Flat at end"}</small>}
                    </div>
                  ))}
                </div>
              </>
            )}
            <small style={{ flexBasis: "100%" }}>
              Prior-close EMA signals fill at the next open. Buy and hold enters on the first evaluation bar.
              Both use fractional units and the same entered costs. Open holdings are marked at the last close,
              without a final sale. Ratio is unannualized, based on observed bar returns with zero risk-free return; undefined when volatility is zero or unavailable. Half-window returns are chronological portions of the same simulation, not independent out-of-sample tests. Higher-cost return doubles entered costs up to 500 bps per side each. No dividends or taxes. Historical simulation only; not a forecast.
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
              Draft AI chart review ↗
            </button>
            <button onClick={()=>ask(summary+" · Develop two educational, testable rules-based strategy hypotheses for paper simulation only. Specify entry/exit rules, assumptions, estimated fees/slippage, risk controls, failure modes, and how to evaluate out-of-sample versus a benchmark. Do not predict profits, recommend orders, or use real accounts. "+ (result && !("error" in result) ? "Current EMA simulation "+result.start+" to "+result.end+": "+JSON.stringify(result.strategies.map(item=>({return:item.return,drawdown:item.drawdown,exposure:item.exposure}))) : "Historical simulation unavailable; do not invent results."))}>Draft AI strategy research ↗</button>
            <small>Uses your selected model only on review; no trade execution or return promises.</small>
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
            <b>Broker research</b>
            <span>Open Trading → Portfolio to import read-only account snapshots. Live broker sync is not connected. Paper wallet and strategies never submit orders or move funds.</span>
            <a href="https://github.com/Veyra-AI-Studio/Veyra-AI/blob/main/TRADING.md" target="_blank" rel="noreferrer">Trading guide ↗</a>
          </>
        )}
      </div>
    </div>
  );
}
