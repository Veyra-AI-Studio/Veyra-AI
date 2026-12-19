// Local, single-order Alpaca client. No web server, remote input or automated signals.
import { createInterface } from "node:readline/promises";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
export async function order(
  args,
  question,
  request = fetch,
  env = process.env,
) {
  const [symbol, side, qty, limit, flag] = args;
  if (
    args.length < 4 ||
    args.length > 5 ||
    (args.length === 5 && flag !== "--live") ||
    !/^[A-Z]{1,5}$/.test(symbol) ||
    !["buy", "sell"].includes(side) ||
    !/^([1-9]\d{0,5})$/.test(qty) ||
    !/^([1-9]\d{0,5})(\.\d\d?)?$/.test(limit)
  )
    throw Error(
      "Usage: node veyra-order.mjs SYMBOL buy|sell WHOLE_SHARES LIMIT_USD [--live]",
    );
  const live = flag === "--live",
    mode = live ? "LIVE" : "PAPER";
  const host = live
    ? "https://api.alpaca.markets"
    : "https://paper-api.alpaca.markets";
  const id = env["ALPACA_" + mode + "_KEY"],
    secret = env["ALPACA_" + mode + "_SECRET"];
  if (!id || !secret)
    throw Error(
      "Set ALPACA_" + mode + "_KEY and ALPACA_" + mode + "_SECRET locally.",
    );
  async function api(path, body) {
    const r = await request(host + "/v2/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        "APCA-API-KEY-ID": id,
        "APCA-API-SECRET-KEY": secret,
        "Content-Type": "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!r.ok) throw Error("Alpaca HTTP " + r.status + " on " + path);
    return r.json();
  }
  const account = await api("account"),
    asset = await api("assets/" + symbol);
  if (
    account.status !== "ACTIVE" ||
    account.trading_blocked ||
    account.account_blocked ||
    !account.account_number ||
    asset.class !== "us_equity" ||
    asset.symbol !== symbol ||
    !asset.tradable ||
    asset.status !== "active"
  )
    throw Error("Account or stock unavailable.");
  const total = (Math.round(Number(limit) * 100) * Number(qty)) / 100;
  async function check() {
    const positions = await api("positions"),
      p = positions.find((x) => x.symbol === symbol);
    if (
      side === "sell" &&
      !(p?.side === "long" && Number(p.qty_available) >= +qty)
    )
      throw Error("Insufficient available long shares.");
    if (
      side === "buy" &&
      (!(Number((await api("account")).cash) >= total) || p?.side === "short")
    )
      throw Error("Check available cash and existing positions.");
  }
  await check();
  const phrase = [mode, side.toUpperCase(), qty, symbol, "LIMIT", limit].join(
    " ",
  );
  const answer = await question(
    "Account ending " +
      String(account.account_number).slice(-4) +
      " · DAY limit · USD " +
      total.toFixed(2) +
      " at limit. No stop or target. " +
      (live ? "REAL MONEY. " : "") +
      "Type exactly " +
      phrase +
      " to submit: ",
  );
  if (answer !== phrase) return "Cancelled";
  await check();
  const client_order_id = "veyra-" + randomUUID();
  try {
    const r = await api("orders", {
      symbol,
      side,
      qty,
      type: "limit",
      limit_price: limit,
      time_in_force: "day",
      client_order_id,
    });
    return (
      mode +
      " order " +
      r.id +
      " · " +
      r.status +
      " · Check execution in Alpaca."
    );
  } catch {
    throw Error(
      "Order status unconfirmed. Check Alpaca before any retry. Reference " +
        client_order_id,
    );
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (!process.stdin.isTTY) throw Error("Interactive terminal required.");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log(await order(process.argv.slice(2), (q) => rl.question(q)));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  } finally {
    rl.close();
  }
}
