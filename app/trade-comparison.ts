import { ema } from './studies';
import type { Bar } from './trade-desk';

export type EmaPair = readonly [number, number];

function performance(curve: number[], invested: number, closed: number, winning: number, open: boolean) {
  let peak = 1;
  let drawdown = 0;
  for (const value of curve) {
    peak = Math.max(peak, value);
    drawdown = Math.min(drawdown, value / peak - 1);
  }
  return {
    curve,
    return: curve.at(-1)! - 1,
    drawdown,
    exposure: invested / (curve.length - 1),
    closed,
    winning,
    open,
  };
}

export function compareEma(
  rows: Bar[],
  pairs: readonly [EmaPair, EmaPair],
  feesBps: number,
  slippageBps: number,
) {
  if (pairs.some(([fast, slow]) => !Number.isInteger(fast) || !Number.isInteger(slow) || fast < 1 || fast >= slow))
    return { error: 'Each fast EMA must be shorter than its slow EMA.' } as const;
  if ([feesBps, slippageBps].some(value => !Number.isFinite(value) || value < 0 || value > 500))
    return { error: 'Enter both costs from 0 to 500 basis points.' } as const;
  const start = Math.max(...pairs.map(([, slow]) => slow));
  if (rows.length < start + 2)
    return { error: `Load at least ${start + 2} bars to compare these scenarios.` } as const;
  const closes = rows.map(bar => bar.close);
  if (closes.some(value => !Number.isFinite(value) || value <= 0) ||
      rows.slice(start).some(bar => !Number.isFinite(bar.open) || bar.open! <= 0))
    return { error: 'Positive closing prices and a positive open on every evaluation bar are required.' } as const;

  // Same warm-up and evaluation dates. A signal at the prior close fills at
  // the next open. Values use close marks, not a forced end-of-window trade.
  const evaluation = rows.slice(start);
  const fee = feesBps / 10000;
  const impact = slippageBps / 10000;
  const buy = (price: number) => price * (1 + impact) * (1 + fee);
  const sell = (price: number) => price * (1 - impact) * (1 - fee);
  const strategies = pairs.map(([fast, slow]) => {
    const quick = ema(closes, fast);
    const smooth = ema(closes, slow);
    let cash = 1;
    let units = 0;
    let cost = 0;
    let invested = 0;
    let closed = 0;
    let winning = 0;
    const curve = [1];
    evaluation.forEach((bar, offset) => {
      const signal = start + offset - 1;
      const long = quick[signal] > smooth[signal];
      if (long && units === 0) {
        cost = cash;
        units = cash / buy(bar.open!);
        cash = 0;
      } else if (!long && units > 0) {
        cash = units * sell(bar.open!);
        units = 0;
        closed++;
        if (cash > cost) winning++;
      }
      if (units > 0) invested++;
      curve.push(cash + units * bar.close);
    });
    return performance(curve, invested, closed, winning, units > 0);
  });
  const units = 1 / buy(evaluation[0].open!);
  const hold = performance([1, ...evaluation.map(bar => units * bar.close)], evaluation.length, 0, 0, true);
  return {
    start: evaluation[0].date,
    end: evaluation.at(-1)!.date,
    bars: evaluation.length,
    strategies,
    hold,
  } as const;
}
