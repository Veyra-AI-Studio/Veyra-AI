// Local, read-only paper account snapshot. Never send real account credentials,
// place orders, transfer money or expose API response metadata in the output.
import { pathToFileURL } from 'node:url';
import { parseSnapshot } from '../app/paper-portfolio.mjs';

const base = 'https://paper-api.alpaca.markets';
const LIMIT = 256 * 1024;
function number(value, money = false) {
  if (typeof value !== 'string' || !/^\d+(?:\.\d{1,12})?$/.test(value)) throw Error('Unsupported negative or invalid paper-account value.');
  const n = Number(value);
  if (!Number.isFinite(n) || n > (money ? 1e9 : 1e8)) throw Error('Paper-account value is out of range.');
  return money ? Math.round(n * 100) / 100 : n;
}
async function json(url, headers, request) {
  const response = await request(url, {method:'GET', headers, redirect:'error', signal:AbortSignal.timeout(10000), cache:'no-store'});
  if (!response.ok) throw Error('Alpaca paper account request failed (HTTP ' + response.status + ').');
  if (!response.body) throw Error('Missing paper-account response.');
  const chunks=[];let bytes=0;
  const reader=response.body.getReader();
  try {
    while(true) {
      const {done,value}=await reader.read();if(done)break;
      bytes+=value.byteLength;
      if(bytes>LIMIT){await reader.cancel();throw Error('Paper-account response exceeds the size limit.');}
      chunks.push(Buffer.from(value));
    }
  } finally {reader.releaseLock();}
  try {return JSON.parse(Buffer.concat(chunks).toString('utf8'));} catch {throw Error('Invalid paper-account response.');}
}
export async function snapshotAlpacaPaper({key,secret,now=Date.now(),request=fetch}={}) {
  if (typeof key!=='string'||typeof secret!=='string'|| !/^[A-Za-z0-9_-]{10,150}$/.test(key)|| !/^[A-Za-z0-9_-]{10,150}$/.test(secret))
    throw Error('Set ALPACA_PAPER_KEY and ALPACA_PAPER_SECRET in your private environment.');
  const headers={Accept:'application/json','APCA-API-KEY-ID':key,'APCA-API-SECRET-KEY':secret};
  const [account,positions]=await Promise.all([json(base+'/v2/account',headers,request),json(base+'/v2/positions',headers,request)]);
  if(account?.currency!=='USD'||!Array.isArray(positions)||positions.length>100)
    throw Error('Only USD paper cash and up to 100 long stock positions are supported.');
  const snapshot={broker:'Alpaca Paper',asOf:new Date(now).toISOString().slice(0,10),cashUSD:number(account.cash,true),holdings:positions.map(p=>{
    if(p?.side!=='long'||p.asset_class!=='us_equity') throw Error('Unsupported position: only long US equities; no short, option or crypto positions.');
    return {symbol:p.symbol,quantity:number(p.qty),marketValueUSD:number(p.market_value,true)};
  })};
  parseSnapshot(JSON.stringify(snapshot),now);
  return snapshot;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    if(process.argv.length!==2) throw Error('This command takes no arguments; use paper keys via environment variables only.');
    const snapshot=await snapshotAlpacaPaper({key:process.env.ALPACA_PAPER_KEY,secret:process.env.ALPACA_PAPER_SECRET});
    process.stdout.write(JSON.stringify(snapshot,null,2)+'\n');
  } catch(e) {console.error(e instanceof Error && /^(Set ALPACA|Alpaca paper account request failed|Only USD|Unsupported|Paper-account|Missing paper-account|Invalid paper-account|This command)/.test(e.message)?e.message:'Could not read the paper account. Check your paper credentials and try again.');process.exitCode=1;}
}
