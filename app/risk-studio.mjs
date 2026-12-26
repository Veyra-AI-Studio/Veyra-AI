// Pure hypothetical long/cash scenario math. No network or broker credentials.
export function paperRisk(input) {
  const { capital, entry, stop, target, units, feeBps, slippageBps, gapPercent } = input;
  if (![capital, entry, stop, target, units].every(v => Number.isFinite(v) && v >= 0.000001 && v <= 1e9) ||
      ![feeBps, slippageBps].every(v => Number.isFinite(v) && v >= 0 && v <= 500) ||
      !Number.isFinite(gapPercent) || gapPercent < 0 || gapPercent > 100 ||
      !(stop < entry && entry < target)) return { error: 'Enter positive bounded amounts, stop below entry, target above entry, costs of 0–500 bps each, and a gap of 0–100%.' };
  const buy = entry * (1 + slippageBps / 10000) * (1 + feeBps / 10000);
  const sell = p => p * (1 - slippageBps / 10000) * (1 - feeBps / 10000);
  const invested = buy * units;
  if (!Number.isFinite(invested) || invested > capital) return { error: 'The hypothetical position exceeds your paper cash, including entry costs. No borrowing is modeled.' };
  const loss = (buy - sell(stop)) * units;
  const reward = (sell(target) - buy) * units;
  if (!(loss > 0) || !Number.isFinite(reward / loss)) return {error:"Stop distance is too small for a reliable numerical estimate."};
  const gapPrice = stop * (1 - gapPercent / 100);
  return {
    invested, cash: capital - invested, loss, reward, rewardRisk: reward / loss,
    fraction: invested / capital, riskFraction: loss / capital,
    gapLoss: (buy - sell(gapPrice)) * units,
    gapPrice,
    stresses: [-30, -20, -10, -5, 0, 5, 10, 20, 30].map(move => {
      const exitPrice = entry * (1 + move / 100);
      const pnl = (sell(exitPrice) - buy) * units;
      return { move, exitPrice, pnl, equity: capital + pnl, impact: pnl / capital };
    }),
  };
}

// Unannualized observed-bar summaries; no assumptions about sampling frequency.
export function curveRisk(curve) {
  if (!Array.isArray(curve) || curve.length < 2 ||
      curve.some(v => !Number.isFinite(v) || v <= 0)) return null;
  const returns = curve.slice(1).map((value, i) => value / curve[i] - 1);
  if (returns.some(v => !Number.isFinite(v))) return null;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const volatility = returns.length > 1 ? Math.sqrt(returns.reduce((a, b) => a + (b - mean) ** 2, 0) / (returns.length - 1)) : null;
  if (volatility !== null && !Number.isFinite(volatility)) return null;
  const ratio = volatility && volatility > 1e-12 ? mean / volatility : null;
  return { observations: returns.length, mean, volatility, ratio,
    worst: Math.min(...returns), best: Math.max(...returns),
    positive: returns.filter(v => v > 0).length / returns.length };
}
