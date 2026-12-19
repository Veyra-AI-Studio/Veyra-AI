import { useState } from "react";
import { ChartCandlestick, Bookmark, Sparkles, Activity } from "lucide-react";
import { Lab, colors } from "./lab";
import { study } from "./studies";
export type Bar = {
  volume?: number;
  date: string;
  close: number;
  open?: number;
  high?: number;
  low?: number;
};
const price = (v: number) =>
  v.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: Math.abs(v) >= 1 ? 2 : 8,
  });
function sample() {
  let seed = 373,
    close = 86800;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 76 }, (_, i) => {
    const open = close;
    close += (rand() - 0.47) * 380 + (i === 22 ? 680 : i === 54 ? -550 : 0);
    return {
      open,
      close,
      high: Math.max(open, close) + rand() * 175,
      low: Math.min(open, close) - rand() * 175,
      date: new Date(Date.UTC(2025, 11, 26, 0, i * 30))
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
    };
  });
}
const demo = sample();
export function TradeDesk({
  rows = demo,
  ticker = "BTC/USD",
  source = "Simulated · 30 min UTC",
  ask,
}: {
  rows?: Bar[];
  ticker?: string;
  source?: string;
  ask: (s: string) => void;
}) {
  const last = rows.at(-1)!,
    p = last.close,
    change = (p / rows[0].close - 1) * 100;
  const [side, choose] = useState(1),
    [entry, E] = useState(+p.toPrecision(7)),
    [stop, S] = useState(+(p * 0.99).toPrecision(7)),
    [target, T] = useState(+(p * 1.02).toPrecision(7)),
    [units, U] = useState(rows === demo ? 0.01 : 1);
  const [hover, H] = useState<number>(),
    [count, C] = useState(80),
    [journal, J] = useState<string[]>([]),
    [saved, V] = useState(false);
  const risk = (entry - stop) * side * units,
    gain = (target - entry) * side * units;
  const ok = [entry, stop, target, units, risk, gain, gain / risk].every(
    (v) => v > 0 && Number.isFinite(v),
  );
  const bars = rows.slice(-count),
    candles = bars.every(
      (b) => b.open != null && b.high != null && b.low != null,
    );
  const levels: [string, number, string][] = ok
    ? [
        ["TP", target, "#42dfb4"],
        ["EP", entry, "#bad0ff"],
        ["SL", stop, "#ff7287"],
      ]
    : [];
  const [active, toggle] = useState([0, 1]);
  const plots = study(rows).lines.map((v) => v.slice(-count));
  const visible = plots.map((_, i) => active.includes(i === 5 ? 4 : i));
  const all = bars
    .flatMap((b) => [b.high ?? b.close, b.low ?? b.close])
    .concat(
      levels.map((l) => l[1]),
      plots
        .filter((_, i) => visible[i])
        .flat()
        .filter(Number.isFinite),
    );
  const lo = Math.min(...all),
    hi = Math.max(...all),
    span = hi - lo || p * 0.01;
  const y = (v: number) => 260 - ((v - lo) / span) * 230,
    dx = 576 / bars.length,
    x = (i: number) => 10 + (i + 0.5) * dx;
  const b = bars[hover ?? -1] || last;
  const summary = [
    ticker,
    source,
    last.date,
    side === 1 ? "Long" : "Short",
    "Entry " + price(entry),
    "Stop " + price(stop),
    "Target " + price(target),
    "Units " + units,
    "Risk " + price(risk),
    "Reward " + price(gain),
  ].join(" · ");
  return (
    <section className="td">
      <div className="tdhead">
        <strong>
          <ChartCandlestick size={21} /> Veyra <em>Terminal</em>
        </strong>
        <button onClick={() => V(!saved)}>
          <Bookmark size={14} />
          {saved ? "Analysis" : "Plans (" + journal.length + ")"}
        </button>
      </div>
      {saved ? (
        <div className="tdlog">
          <b>Paper plans · this session</b>
          {journal.length === 0 && <p>No saved scenarios yet.</p>}
          {journal.map((j, i) => (
            <p key={i}>{j}</p>
          ))}
        </div>
      ) : (
        <>
          <div className="tdmeta">
            <div>
              <b>{ticker}</b> <span>{source}</span>
            </div>
            <strong>
              {price(p)}{" "}
              <small style={{ color: change >= 0 ? "#42dfb4" : "#ff7287" }}>
                {change >= 0 ? "+" : ""}
                {change.toFixed(2)}% · full period
              </small>
            </strong>
          </div>
          <Lab
            rows={rows}
            source={source}
            ticker={ticker}
            active={active}
            toggle={toggle}
            ask={ask}
            unitRisk={ok ? risk / units : 0}
          />
          <div className="tdlayout">
            <div className="tdchart">
              <div className="tdline">
                <span>{b.date}</span>
                {candles && (
                  <>
                    {" "}
                    O {price(b.open!)} H {price(b.high!)} L {price(b.low!)}
                  </>
                )}{" "}
                C {price(b.close)}
              </div>
              <svg
                viewBox="0 0 710 295"
                role="img"
                aria-label={
                  ticker + (candles ? " candlesticks" : " closing prices")
                }
                onPointerLeave={() => H(undefined)}
                onPointerMove={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  H(
                    Math.floor(
                      (((e.clientX - r.left) * 710) / r.width - 10) / dx,
                    ),
                  );
                }}
              >
                {[0, 1, 2, 3, 4].map((i) => (
                  <g key={i}>
                    <path
                      d={"M0 " + (30 + i * 57.5) + "h590"}
                      stroke="#293144"
                    />
                    <text x="605" y={34 + i * 57.5}>
                      {price(hi - (span * i) / 4)}
                    </text>
                  </g>
                ))}
                {ok &&
                  [
                    [stop, "#ff627d"],
                    [target, "#21daaa"],
                  ].map(([v, color]) => (
                    <rect
                      key={color}
                      x="370"
                      width="220"
                      y={Math.min(y(+v), y(entry))}
                      height={Math.abs(y(+v) - y(entry))}
                      fill={String(color)}
                      opacity=".12"
                    />
                  ))}
                {candles ? (
                  bars.map((v, i) => {
                    const color = v.close >= v.open! ? "#36d5ac" : "#fd6577";
                    return (
                      <g key={i}>
                        <line
                          x1={x(i)}
                          x2={x(i)}
                          y1={y(v.low!)}
                          y2={y(v.high!)}
                          stroke={color}
                        />
                        <rect
                          x={x(i) - Math.min(6, dx * 0.33)}
                          width={Math.min(12, dx * 0.66)}
                          y={Math.min(y(v.open!), y(v.close))}
                          height={Math.max(
                            1,
                            Math.abs(y(v.open!) - y(v.close)),
                          )}
                          fill={color}
                        />
                      </g>
                    );
                  })
                ) : (
                  <polyline
                    points={bars
                      .map((v, i) => x(i) + "," + y(v.close))
                      .join(" ")}
                    stroke="#75cefc"
                    fill="none"
                    strokeWidth="2"
                  />
                )}
                {plots.map(
                  (line, k) =>
                    visible[k] && (
                      <polyline
                        key={k}
                        stroke={colors[k]}
                        fill="none"
                        strokeWidth="1.6"
                        points={line
                          .map((p, i) =>
                            Number.isFinite(p) ? x(i) + "," + y(p) : "",
                          )
                          .join(" ")}
                      />
                    ),
                )}
                {levels.map(([k, v, color]) => (
                  <g key={k}>
                    <path
                      d={"M0 " + y(v) + "h590"}
                      stroke={color}
                      strokeDasharray="5 5"
                    />
                    <rect
                      x="553"
                      y={y(v) - 10}
                      width="36"
                      height="20"
                      rx="4"
                      fill={color}
                    />
                    <text x="563" y={y(v) + 4} style={{ fill: "#071124" }}>
                      {k}
                    </text>
                  </g>
                ))}
                {hover != null && bars[hover] && (
                  <path
                    d={"M" + x(hover) + " 15v255"}
                    stroke="#a1b1cf"
                    strokeDasharray="3 4"
                  />
                )}
                <text x="8" y="289">
                  {bars[0].date}
                </text>
                <text x="590" textAnchor="end" y="289">
                  {last.date}
                </text>
              </svg>
              <div className="tdhead">
                <span>
                  {candles ? "Candles" : "Close only"} · {bars.length} bars
                </span>
                {[20, 40, 80, 250]
                  .filter(
                    (n) =>
                      n === 20 ||
                      (rows.length > n / 2 && n !== 250) ||
                      (n === 250 && rows.length > 80),
                  )
                  .map((n) => (
                    <button
                      key={n}
                      aria-pressed={bars.length === Math.min(n, rows.length)}
                      onClick={() => C(n)}
                    >
                      {n >= rows.length ? "All" : n}
                    </button>
                  ))}
              </div>
            </div>
            <div className="tdplan">
              <strong>
                <Activity size={16} /> Paper scenario
              </strong>
              <div className="tdpair">
                {[1, -1].map((d) => (
                  <button
                    key={d}
                    aria-pressed={side === d}
                    onClick={() => {
                      choose(d);
                      S(+(entry * (1 - d * 0.01)).toPrecision(7));
                      T(+(entry * (1 + d * 0.02)).toPrecision(7));
                    }}
                  >
                    {d === 1 ? "Long" : "Short"}
                  </button>
                ))}
              </div>
              <div className="tdpair">
                {(
                  [
                    ["Entry", entry, E],
                    ["Units", units, U],
                    ["Stop loss", stop, S],
                    ["Take profit", target, T],
                  ] as const
                ).map(([k, v, f]) => (
                  <label key={k}>
                    {k}
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={v || ""}
                      onChange={(e) => f(+e.target.value)}
                    />
                  </label>
                ))}
              </div>
              {ok ? (
                <>
                  <div className="tdhead">
                    Risk / reward <b>1 : {(gain / risk).toFixed(2)}</b>
                  </div>
                  <div className="tdhead">
                    <span style={{ color: "#ff8394" }}>−{price(risk)}</span>
                    <span style={{ color: "#42dfb4" }}>+{price(gain)}</span>
                  </div>
                </>
              ) : (
                <small>
                  Use positive units and place the stop and target on opposite
                  sides of entry for this direction.
                </small>
              )}
              <button
                disabled={!ok}
                onClick={() => {
                  J([summary, ...journal]);
                  V(true);
                }}
              >
                Save paper plan
              </button>
            </div>
          </div>
          <div className="tdhead">
            <span>
              Illustrative levels · Quote currency, before fees and slippage. No
              orders.
            </span>
            <button
              disabled={!ok}
              onClick={() =>
                ask(
                  "Review this hypothetical scenario and its risks. Explain assumptions and limitations without forecasting returns. " +
                    summary,
                )
              }
            >
              <Sparkles size={15} /> Review with AI
            </button>
          </div>
        </>
      )}
    </section>
  );
}
