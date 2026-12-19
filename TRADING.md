# Veyra Terminal 1.4

Open Trading → Analysis. The initial BTC series is synthetic. Set a US stock ticker, open Connect Twelve Data, choose a bar interval and load prices. The optional refresh runs approximately once a minute while visible. Check bar timestamps, market hours, coverage, entitlement and quota. A successful request does not mean a current or consolidated quote. Prices may reflect partial bars. The provider key is sent directly to Twelve Data from the browser. CSV files accept Date, Close and optional Open, High, Low, Volume. Use YYYY-MM-DD or YYYY-MM-DD HH:MM:SS in UTC.

Overlays, Momentum, Volume, Backtest, Range, Copilot, Sizing, Notes, Export and Broker all use the open chart or its paper scenario. EMA starts with a simple average. Bands use 20 closes and two population standard deviations. The long/cash backtest compares the prior close's fast and slow EMAs, enters or exits at the next open and measures drawdown on closing equity. Fees are per execution in basis points. The hold benchmark starts at the same open without fees. There is no forced liquidation. Indicators and simulated performance do not predict future returns. The AI review drafts text for your selected model. Notes and paper plans are temporary.

## Local Alpaca order client

Review public/veyra-order.mjs before running with Node 24. It has no third-party dependencies. Obtain your own keys from Alpaca and set ALPACA_PAPER_KEY and ALPACA_PAPER_SECRET in a private local environment. Keep credentials out of chat, GitHub, the browser and shell history. Test first with a paper account.

    node veyra-order.mjs SYMBOL buy QUANTITY LIMIT_PRICE

Replace placeholders with a US stock symbol, whole shares and a USD price of at least 1 with at most two decimal places. Use sell for an existing long position. Check market hours, available cash, pending orders and shares yourself. The tool does not cancel orders or guarantee a fill. Review the account suffix and type the exact requested phrase. Anything else cancels before submission.

Live mode requires an eligible funded Alpaca account, ALPACA_LIVE_KEY and ALPACA_LIVE_SECRET, plus the explicit --live argument. Live orders risk real losses. The separate tool submits only one DAY limit order per confirmed run. No attached stop, target or automatic exit. It does not use your chart settings. Never retry an uncertain submission without checking the broker dashboard first.

[Alpaca order documentation](https://docs.alpaca.markets/us/docs/orders-at-alpaca) · [Twelve Data](https://twelvedata.com/)
