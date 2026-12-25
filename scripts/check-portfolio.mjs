import assert from "node:assert/strict";
import { stockSymbol, parseSnapshot, totals, paperBalance, adjustPaper } from "../app/paper-portfolio.mjs";
const date="2025-01-02", snapshot={broker:"Alpaca",asOf:date,cashUSD:12.34,holdings:[{symbol:"AAPL",quantity:2,marketValueUSD:456.78}]};
const parse=x=>parseSnapshot(JSON.stringify(x),Date.parse("2025-02-01"));
const valid=parse(snapshot);
assert.deepEqual(totals([valid]),{cashCents:1234,holdingCents:45678,totalCents:46912});
assert.equal(totals([valid,parse({...snapshot,broker:"Schwab"})]).totalCents,93824);
assert.equal(stockSymbol("BRK.B"),true);
assert.equal(stockSymbol("bad/symbol"),false);
for(const change of [{apiKey:"secret"},{broker:"Unknown"},{asOf:"2025-02-30"},{asOf:"2030-01-01"},{cashUSD:-1},{cashUSD:1.001},{holdings:[{...snapshot.holdings[0],quantity:-1}]},{holdings:[{...snapshot.holdings[0],accountId:"secret"}]},{holdings:[snapshot.holdings[0],snapshot.holdings[0]]}])
 assert.throws(()=>parse({...snapshot,...change}));
assert.throws(()=>parseSnapshot("x".repeat(100001)));
let ledger=adjustPaper([],"add",20.01);
ledger=adjustPaper(ledger,"remove",9.99);
assert.equal(paperBalance(ledger),1002);
for(const [action,amount] of [["remove",10.03],["add",0],["credit",1],["add",NaN],["add",.001]]) assert.throws(()=>adjustPaper(ledger,action,amount));
assert.equal(paperBalance(ledger),1002);
console.log("Portfolio snapshot validation, aggregate balances, privacy fields and virtual ledger checks passed.");
