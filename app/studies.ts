import type { Bar } from "./trade-desk";
export function ema(v: number[], n: number) {
  let a = 0;
  return v.map((p, i) => {
    a = i < n ? a + p / n : a + ((p - a) * 2) / (n + 1);
    return i < n - 1 ? NaN : a;
  });
}
export function study(rows: Bar[]) {
  const v = rows.map((b) => b.close);
  const fast = ema(v, 12),
    slow = ema(v, 26),
    macd = fast.map((f, i) => f - slow[i]);
  const signal = Array(25)
    .fill(NaN)
    .concat(ema(macd.slice(25), 9));
  let up = 0,
    down = 0,
    atr = 0;
  const ranges = rows.map((b, i) => {
    const prev = v[i - 1] ?? b.close;
    const tr = Math.max(b.high ?? NaN, prev) - Math.min(b.low ?? NaN, prev);
    atr = i < 14 ? atr + tr / 14 : (13 * atr + tr) / 14;
    return i < 13 ? NaN : atr;
  });
  const rsi = v.map((p, i) => {
    if (!i) return NaN;
    const d = p - v[i - 1];
    up = (i <= 14 ? up : (up * 13) / 14) + Math.max(0, d) / 14;
    down = (i <= 14 ? down : (down * 13) / 14) + Math.max(0, -d) / 14;
    return i < 14 ? NaN : up + down === 0 ? 50 : (100 * up) / (up + down);
  });
  const band = v.map((_, i) => {
    if (i < 19) return [NaN, NaN];
    const a = v.slice(i - 19, i + 1),
      m = a.reduce((s, p) => s + p, 0) / 20;
    const w = 2 * Math.sqrt(a.reduce((s, p) => s + (p - m) ** 2, 0) / 20);
    return [m - w, m + w];
  });
  return {
    macd,
    signal,
    rsi,
    ranges,
    lines: [
      ema(v, 9),
      ema(v, 20),
      ema(v, 50),
      ema(v, 200),
      band.map((x) => x[0]),
      band.map((x) => x[1]),
    ],
  };
}
// A decision uses only the prior close. Revalue at each bar's closing price.
export function backtest(rows: Bar[], fast: number, slow: number, bps: number) {
  const v = rows.map((r) => r.close),
    a = ema(v, fast),
    b = ema(v, slow);
  let cash = 1,
    shares = 0,
    peak = 1,
    dd = 0,
    wins = 0,
    trades = 0,
    cost = 0;
  const fee = bps / 10000,
    curve: number[] = [];
  for (let i = slow; i < v.length; i++) {
    const fill = rows[i].open!;
    if (!fill) throw Error("Open required");
    if (a[i - 1] > b[i - 1] && !shares) {
      cost = cash;
      shares = cash / (fill * (1 + fee));
      cash = 0;
    } else if (a[i - 1] <= b[i - 1] && shares) {
      cash = shares * fill * (1 - fee);
      shares = 0;
      trades++;
      if (cash > cost) wins++;
    }
    const equity = cash + shares * v[i];
    peak = Math.max(peak, equity);
    dd = Math.min(dd, equity / peak - 1);
    curve.push(equity);
  }
  return {
    curve,
    dd,
    trades,
    wins,
    open: shares > 0,
    hold: v.at(-1)! / rows[slow].open! - 1,
  };
}
