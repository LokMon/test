// Build-time only. No wallet, borrower list or third-party API credentials in the page.
// Addresses: aave-dao/aave-address-book, Gho{Ethereum,Arbitrum,Monad,Plasma}.sol.
// Only public GSMs. The permissioned Avalanche module isn't a retail exit.
import { A, RPCS, toUsd } from './engine.js';

const modules = {
  eth: [1, ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org'], [
    ['USDC', '0x3a3868898305f04bec7fea77becff04c13444112', '0xd4fa2d31b7968e448877f69a96de69f5de8cd23e'],
    ['USDT', '0x882285e62656b9623af136ce3078c6bdcc33f5e3', '0x7bc3485026ac48b6cf9baf0a377477fff5703af8'],
  ]],
  arb: [42161, RPCS.slice(0, 2), [
    ['USDC', '0x1aee7a618b0cc687cced9ab796e464062f1508ca', '0x7f6501d3b98ee91f9b9535e4b0ac710fb0f9e0bc'],
  ]],
  monad: [143, ['https://rpc.monad.xyz', 'https://monad-rpc.publicnode.com'], [
    ['USDC', '0x3cf3779eef770931543acd2c7f6ecd1b37e35cab', '0xc554affe2f581f5e0811e0d42d484ecac5c6b8e2'],
  ]],
  plasma: [9745, ['https://rpc.plasma.to', 'https://plasma-rpc.publicnode.com'], [
    ['USDT0', '0xd06114f714becd6f373e5ce94e07278ef46ebf37', '0xe0126f0c4451b2b917064a93040fd4770d6774b5'],
  ]],
};
const sentinel = '0xcf25fedb1a51edc27dba47c87c28be1c983168fb'; // Horizon sample from 2026-12-29, not a live ranking
const arg = a => a.slice(2).padStart(64, '0');

async function request(url, options = {}) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(5500) });
  if (!res.ok) throw Error('HTTP ' + res.status);
  return res.json();
}
async function batch(url, queries) {
  const body = queries.map(([method, params], id) => ({ method, params, id, jsonrpc: '2.0' }));
  const response = await request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const map = new Map(response.map(r => [r.id, r.result]));
  return body.map(({ id }) => {
    if (map.get(id) == null) throw Error('incomplete RPC batch');
    return map.get(id);
  });
}
async function readChain(net, url) {
  const [id, , pairs] = modules[net];
  const [chain, block] = await batch(url, [['eth_chainId', []], ['eth_getBlockByNumber', ['latest', false]]]);
  if (Number(chain) !== id || !Number.isSafeInteger(Number(block.number)) || !Number.isSafeInteger(Number(block.timestamp))) throw Error('invalid head');
  const queries = [];
  const add = (to, data) => queries.push(['eth_call', [{ to, data }, block.number]]);
  for (const [, gsm, vault] of pairs) {
    add(gsm, '0x10ce0516');                         // canSwap()
    add(gsm, '0x9abeb940');                         // getUsed() in GHO
    add(vault, '0xce96cb77' + arg(gsm));            // maxWithdraw(gsm) in underlying units
  }
  if (net === 'eth') {
    add(A.custody, '0xfdab0f00' + arg('0x40d16fc0246ad3160ccc09b8d0d3a2cd28ae6c2f'));
    add('0xe1753f2e00940cc31213dd92013cf019dfe4ca1d', '0x01e1d114'); // sGHO.totalAssets()
    add('0xdec2401c9b0b2e480e627e2a712c11addbf46e3e', '0x70a08231' + arg(sentinel));
    add('0xae05cd22df81871bc7cc2a04becfb516bfe332c8', '0xbf92857c' + arg(sentinel));
  }
  const results = await batch(url, queries);
  function take(count = 1) {
    const hex = results.shift();
    if (!/^0x[0-9a-f]+$/i.test(hex) || hex.length !== 2 + count * 64) throw Error('invalid word');
    return BigInt('0x' + hex.slice(-64));
  }
  const gsms = pairs.map(([asset]) => {
    const open = take(), used = toUsd(take(), 18), cash = toUsd(take(), 6);
    if (open > 1n) throw Error('invalid GSM flag');
    return { asset, open: !!open, used, cash };
  });
  const sample = { block: Number(block.number), ts: Number(block.timestamp), gsms };
  if (net === 'eth') {
    sample.gho = toUsd(take(), 18);
    sample.savings = toUsd(take(), 18);
    sample.debt = toUsd(take(), 18);
    sample.hf = toUsd(take(6), 18);
  }
  return sample;
}
async function market() {
  const sources = [
    ['CoinGecko', async () => {
      const { gho } = await request('https://api.coingecko.com/api/v3/simple/price?ids=gho&vs_currencies=usd&include_last_updated_at=true');
      return [gho.usd, gho.last_updated_at];
    }],
    ['DefiLlama', async () => {
      const r = (await request('https://coins.llama.fi/prices/current/coingecko:gho')).coins['coingecko:gho'];
      return [r.price, r.timestamp];
    }],
  ];
  let best;
  for (const [source, get] of sources) {
    try {
      const [usd, ts] = await get();
      if (!Number.isFinite(usd) || usd <= 0 || !Number.isSafeInteger(ts) || ts > Date.now()/1000 + 120) continue;
      if (!best || ts > best.ts) best = { source, usd, ts };
      if (Date.now()/1000 - ts < 900) break;
    } catch { /* try next feed */ }
  }
  return best;
}
export async function collectGho() {
  const gho = {};
  await Promise.all([market().then(p => { if (p) gho.market = p; }),
    ...Object.entries(modules).map(async ([net, [, urls]]) => {
      for (const url of urls) {
        try { gho[net] = await readChain(net, url); return; }
        catch (e) { console.warn('GHO', net, e.message); }
      }
    })]);
  return gho;
}
