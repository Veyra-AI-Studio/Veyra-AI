// Research-only portfolio records; never accept credentials, bank details or orders.
export const brokerNames = Object.freeze(["Alpaca", "Alpaca Paper", "Interactive Brokers", "Schwab", "Other"]);
export const stockSymbol = value => typeof value === "string" && /^[A-Z][A-Z0-9.-]{0,14}$/.test(value);
const money = value => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1e9 && Math.abs(value * 100 - Math.round(value * 100)) < 1e-4;
const exact = (object, keys) => !!object && typeof object === "object" && !Array.isArray(object) && Object.keys(object).length === keys.length && keys.every(key => Object.hasOwn(object, key));
const cents = value => Math.round(value * 100);
export function parseSnapshot(text, now = Date.now()) {
  if (typeof text !== "string" || text.length > 100000) throw Error("Choose a JSON snapshot under 100 KB.");
  let data;
  try { data = JSON.parse(text); } catch { throw Error("Choose a valid JSON snapshot."); }
  if (!exact(data, ["broker", "asOf", "cashUSD", "holdings"]) || !brokerNames.includes(data.broker) || !money(data.cashUSD) ||
      typeof data.asOf !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(data.asOf) || !Number.isFinite(Date.parse(data.asOf)) ||
      new Date(data.asOf).toISOString().slice(0, 10) !== data.asOf || Date.parse(data.asOf) > now ||
      !Array.isArray(data.holdings) || data.holdings.length > 100) throw Error("Invalid snapshot fields, date or USD cash.");
  const seen = new Set();
  const holdings = data.holdings.map(row => {
    if (!exact(row, ["symbol", "quantity", "marketValueUSD"]) || !stockSymbol(row.symbol) || seen.has(row.symbol) ||
        typeof row.quantity !== "number" || !Number.isFinite(row.quantity) || row.quantity <= 0 || row.quantity > 1e8 || !money(row.marketValueUSD))
      throw Error("Invalid or duplicate holding. Use positive quantities and nonnegative USD market values.");
    seen.add(row.symbol);
    return { symbol:row.symbol, quantity:row.quantity, valueCents:cents(row.marketValueUSD) };
  });
  return { broker:data.broker, asOf:data.asOf, cashCents:cents(data.cashUSD), holdings };
}
export function totals(snapshots) {
  const cashCents = snapshots.reduce((sum, s) => sum + s.cashCents, 0);
  const holdingCents = snapshots.reduce((sum, s) => sum + s.holdings.reduce((n,h) => n+h.valueCents,0), 0);
  return { cashCents, holdingCents, totalCents:cashCents+holdingCents };
}
export function paperBalance(ledger) {
  return ledger.reduce((sum, row) => sum + row.amountCents, 0);
}
export function adjustPaper(ledger, action, amount) {
  if (!["add", "remove"].includes(action) || !money(amount) || amount <= 0) throw Error("Enter a positive dollar amount (up to two decimals).");
  if (ledger.length >= 100) throw Error("Paper ledger is full for this session.");
  const amountCents = cents(amount) * (action === "add" ? 1 : -1);
  const next = paperBalance(ledger) + amountCents;
  if (next < 0 || next > 1e11) throw Error("Virtual balance is outside the allowed range.");
  return [...ledger,{ action, amountCents }];
}
