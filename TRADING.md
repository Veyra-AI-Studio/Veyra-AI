# Veyra Terminal 1.4

Open Trading → Analysis. The initial BTC series is synthetic. Set a US stock ticker, open Connect Twelve Data, choose a bar interval and load prices. The optional refresh runs approximately once a minute while visible. Check bar timestamps, market hours, coverage, entitlement and quota. A successful request does not mean a current or consolidated quote. Prices may reflect partial bars. The provider key is sent directly to Twelve Data from the browser. CSV files accept Date, Close and optional Open, High, Low, Volume. Use YYYY-MM-DD or YYYY-MM-DD HH:MM:SS in UTC.

Overlays, Momentum, Volume, Backtest, Range, Copilot, Sizing, Notes, Export and Broker all use the open chart or its paper scenario. EMA starts with a simple average. Bands use 20 closes and two population standard deviations. The long/cash backtest compares the prior close's fast and slow EMAs, enters or exits at the next open and measures drawdown on closing equity. Fees are per execution in basis points. The hold benchmark starts at the same open without fees. There is no forced liquidation. Indicators and simulated performance do not predict future returns. The AI review drafts text for your selected model. Notes and paper plans are temporary.

## Local Alpaca order client

Review public/veyra-order.mjs before running with Node 24. It has no third-party dependencies. Obtain your own keys from Alpaca and set ALPACA_PAPER_KEY and ALPACA_PAPER_SECRET in a private local environment. Keep credentials out of chat, GitHub, the browser and shell history. Test first with a paper account.

    node veyra-order.mjs SYMBOL buy QUANTITY LIMIT_PRICE

Replace placeholders with a US stock symbol, whole shares and a USD price of at least 1 with at most two decimal places. Use sell for an existing long position. Check market hours, available cash, pending orders and shares yourself. The tool does not cancel orders or guarantee a fill. Review the account suffix and type the exact requested phrase. Anything else cancels before submission.

Live mode requires an eligible funded Alpaca account, ALPACA_LIVE_KEY and ALPACA_LIVE_SECRET, plus the explicit --live argument. Live orders risk real losses. The separate tool submits only one DAY limit order per confirmed run. No attached stop, target or automatic exit. It does not use your chart settings. Never retry an uncertain submission without checking the broker dashboard first.

[Alpaca order documentation](https://docs.alpaca.markets/us/docs/orders-at-alpaca) · [Twelve Data](https://twelvedata.com/)

## Stock watchlist, paper strategy research and portfolio dashboard

Trading → Stocks & Analysis offers a session watchlist for stocks/ETFs. Choosing or adding a ticker does not make a price request. Successfully loaded series populate the watchlist’s session-only snapshot cards with their own source, final timestamp and full-period change. Reopening a cached ticker restores that historical series without a fresh request; no live quotes are implied. Load prices from your own Twelve Data account explicitly or import historical CSV bars. Copilot can draft a strategy research prompt for your selected model; it uses chart data and simulated EMA results, never predicts profitability or submits trades. Test costs, drawdown, benchmark and out-of-sample performance before relying on any research.

Trading → Portfolio is a read-only manual USD snapshot dashboard, not a bank or live broker connection. Download the example JSON format, then prepare your own export with only broker label, UTC date, USD cash and long holdings (symbol, quantity, USD marked value). No credentials or account identifiers are accepted; one snapshot per broker label replaces the previous snapshot. Data stays in the open portfolio panel until it is closed. Totals are reported values, not live balances or reconciled account statements; duplicate accounts across exports cannot be detected. The AI concentration review drafts only explicitly selected holding summaries and dates for review in your configured model. Virtual paper cash adjustments are entirely separate from loaded broker balances and do not move funds. No bank custody, deposit API, withdrawal API or actual securities order is part of the dashboard.


### Optional Alpaca Paper snapshot (read-only)

For the initial API-backed connector, use the repository script on your own computer with Node.js 24 and your private paper-account keys. Set `ALPACA_PAPER_KEY` and `ALPACA_PAPER_SECRET` securely in your local environment, then run:

```sh
node scripts/snapshot-alpaca-paper.mjs > alpaca-paper.json
```

Import the resulting JSON in Trading → Portfolio. This is an on-demand, simulated-account snapshot, not a continuous connection. The script sends only GET requests to Alpaca's official paper endpoints for account cash and positions. It accepts USD long US equities only and strips account IDs. Never use real-account keys, share API keys with Veyra or paste them into AI chat. The output is classified as Alpaca Paper, separate from reported real balances and Veyra's virtual wallet. No orders or cash transfers are supported.

Live read-only sync for Alpaca and other brokerages would require each broker's approved app registration, scoped OAuth grants, encrypted storage, revocation, and a security review. See [Alpaca's OAuth documentation](https://docs.alpaca.markets/us/docs/using-oauth2-and-trading-api).

### Risk & Journal and advanced backtest statistics

Open Trading → Risk & Journal to evaluate a hypothetical USD long/cash position. Inputs are manually entered, not live prices or balances. The model uses adverse entry/exit slippage and fees on both sides, rejects unfunded or invalid plans, and shows cash committed, downside at the assumed stop, target outcome, a gap below the stop, and nine possible price shocks. Stops are not guaranteed fills. Save up to 20 paper scenarios in the open panel; leaving/reloading clears them. Review with AI creates an editable draft, excluding journal names/notes, before using the model you select. No real orders or automatic inference.

Analysis → Backtest also displays observed-bar volatility, unannualized mean/sample-standard-deviation ratio (zero risk-free rate), worst observed bar, chronological half-window returns, and return with doubled fee/slippage assumptions capped at 500 bps each per side. These are descriptive statistics, not forecasts, independent validation sets, or evidence of future profitability. Uneven bar spacing is not annualized.
