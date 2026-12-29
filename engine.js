// Aave StableVault (Arbitrum One) sync engine — shared by the browser page and the Node snapshot builder.
// All amounts are stablecoins converted 1:1 to USD using each token's own decimals.

export const CHAIN = { id: 42161, explorer: 'https://arbiscan.io' };

export const RPCS = [
  'https://arb1.arbitrum.io/rpc',
  'https://arbitrum.gateway.tenderly.co',
  'https://arbitrum-one-rpc.publicnode.com',
  'https://arbitrum.drpc.org',
  'https://arbitrum-one.public.blastapi.io',
];

export const START_BLOCK = 472184500;   // AccessManager / vault system deployment
const SETUP_END = 472200000;            // governance events before this block are deployment configuration
const WINDOW = 100_000;                 // blocks per getLogs window (arb1 rejects anything above 100k)
const OVERLAP = 64;                     // re-scan this many blocks on every incremental sync; deduped by tx:logIndex
const MIN_SPLIT = 2_000;
const ADDRESS_THRESHOLD_USD = 10;
const RISK_THRESHOLD_USD = 100;
const RAY = 10n ** 27n;

export const A = {
  vault: '0x893cd19936e606b6beab03580af4518ec2bd0599',
  custody: '0x12cecfc7ca3be747553590b12b0315ea3b4e8b92',
  transferHelper: '0x7c569a3533c0a71ccaa0ed58d27d28ead2a68b42',
  fundsHandler: '0x6fba394510293ccafde9fec014469eb32abcec7e',
  assetRegistry: '0x023bda72445376ad5f7a8bcc613a5e1e0376441e',
  iouTokenManager: '0xd966e10b28e923ef2e96c35043691f390c375f06',
  priceOracle: '0x57807f2626a75c64b000250ba4a9651126fea271',
  policyRegistry: '0x7d138e25d4e5798184b3b2a33d00fee4e27ec000',
  accessManager: '0xc011104ebc0b784a6da60ce70ce3875aacc2ec8d',
  withdrawalPolicy: '0x5a77d1d6290e7375617e3e2e59f2d5ea652a2d46',
  depositPolicy: '0x7a837ae4aaf025d4ecacfcc5ee91f67b8d4cfe36',
  swapper: '0x097dc08f9db46c4b693ca7fd292b3ddedda92993',
  atvUSDC: '0x68f30a3f6b95c0e7c526d7c480590d86952c7fd9',
  atvUSDT0: '0x03ee88c9769f2c61a93f1cbaffe89549a9405df1',
  atvGHO: '0xffa8a407f067f44fb06de7fae075c8857346a94e',
  aUSDC: '0x724dc807b04555b71ed48a6896b6f41593b8c637',
  aUSDT: '0x6ab707aca953edaefbc4fd23ba73294241490620',
  aGHO: '0xebe517846d0f36eced99c735cbf6131e1feb775d',
  aavePool: '0x794a61358d6845594f94dc1db02a252b5b4814ad',
  bridgeAdapter: '0xdb8b15b9e0a46c4a7f04f08d7d6da5e60d48d072',
  gateway: '0xe8170c6819978511131bfca0482c83615bfff69f',
  crossChain: '0x96e968bcac60e16be57f4eb2d19f85299ff2a9ab',
  chainOracle: '0x3ef4c44265ecafb04ecc80e1d7555802e10545f7',
  slippageVault: '0xd9a3d38faef0ac716e1a7e50a2c3af6b0337c209',
};

export const LABELS = {
  [A.vault]: 'StableVault', [A.custody]: '资金托管合约', [A.transferHelper]: 'TransferHelper',
  [A.fundsHandler]: 'FundsHandler', [A.assetRegistry]: 'AssetRegistry', [A.iouTokenManager]: 'IouTokenManager',
  [A.priceOracle]: 'PriceOracle', [A.policyRegistry]: 'PolicyRegistry', [A.accessManager]: 'AccessManager',
  [A.withdrawalPolicy]: 'WithdrawalExecutionPolicy', [A.depositPolicy]: 'DepositPolicy', [A.swapper]: 'Swap 执行器',
  [A.bridgeAdapter]: '跨链桥接适配器', [A.gateway]: 'AccountingChainGateway', [A.crossChain]: 'CrossChainController',
  [A.chainOracle]: 'ChainBalanceOracle', [A.slippageVault]: 'SlippageCoverageVault',
  [A.atvUSDC]: 'aToken Vault (USDC)', [A.atvUSDT0]: 'aToken Vault (USD₮0)', [A.atvGHO]: 'aToken Vault (GHO)',
  '0x593009e72d3732eee05926f0fba9c9cba3a84229': 'ProxyAdmin (Vault)',
  '0xc984ddc4c0d066034ed04f50d6abf5f3da62c4e4': 'ProxyAdmin (AssetRegistry)',
  '0xe13f96950d73523725929f9566e131ae00df8add': 'ProxyAdmin (IouTokenManager)',
  '0x17564d1237ea1a46fdf6e6e57bc932fa5daf8ab8': 'ProxyAdmin (FundsHandler)',
  '0x6b69743e450b76e6b46a8d7ae677dcf1643366ae': 'ProxyAdmin (PriceOracle)',
  '0x6fd5df2a1c715bef9ed273657274f98ec5b19c19': 'ProxyAdmin (资金托管合约)',
  '0xbf177cc8396ff58931e89256be92f5fb4f5f2843': 'ProxyAdmin (ATV USDC)',
  '0x11f6e5f48c9b71c23a25b121ae9f845c25631a78': 'ProxyAdmin (ATV USD₮0)',
  '0x90e3008cc18257e518914d425bf361f50a8037d3': 'ProxyAdmin (ATV GHO)',
};

const PROXIES = [A.vault, A.custody, A.fundsHandler, A.assetRegistry, A.iouTokenManager, A.priceOracle, A.atvUSDC, A.atvUSDT0, A.atvGHO];
const PROXY_ADMINS = Object.keys(LABELS).filter((a) => LABELS[a].startsWith('ProxyAdmin'));
const ATV_UNDERLYING = {
  [A.atvUSDC]: '0xaf88d065e77c8cc2239327c5edb3a432268e5831',
  [A.atvUSDT0]: '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9',
  [A.atvGHO]: '0x7dff72693f6a4149b17e7c6314655f6a9f7c8b33',
};
// Funds-holding contracts whose stablecoin outflows are monitored.
// Aave's official wrapped aTokens (aave-address-book: USDCn_STATA_TOKEN, USDT_STATA_TOKEN) and the stablecoin each one takes.
const WRAPPER_UNDERLYING = {
  '0x7f6501d3b98ee91f9b9535e4b0ac710fb0f9e0bc': '0xaf88d065e77c8cc2239327c5edb3a432268e5831',
  '0xa6d12574efb239fc1d2099732bd8b5dc6306897f': '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9',
};
const WRAPPERS = Object.keys(WRAPPER_UNDERLYING);
const WRAPPER_SYM = { [WRAPPERS[0]]: 'waArbUSDCn', [WRAPPERS[1]]: 'waArbUSDT' };
const ZERO = '0x' + '0'.repeat(40);
const HOLDERS = [A.custody, A.transferHelper, A.fundsHandler];
// Destinations that count as known internal movements (allocation, swaps, Aave supply/withdraw, system hops).
const INTERNAL = new Set([A.vault, A.custody, A.transferHelper, A.fundsHandler, A.swapper, A.atvUSDC, A.atvUSDT0, A.atvGHO,
  A.aUSDC, A.aUSDT, A.aGHO, A.aavePool, A.iouTokenManager, A.bridgeAdapter, A.gateway, A.crossChain, A.slippageVault]);
// Any contract configured as a target of the vault's AccessManager is a system contract (learned from role setup logs).
const isInternal = (state, a) => INTERNAL.has(a) || !!state.amTargets[a];
const SYSTEM_ACCOUNTS = new Set([...INTERNAL, A.withdrawalPolicy, A.depositPolicy, A.policyRegistry, A.assetRegistry, A.priceOracle]);

const WITHDRAWAL_POLICY_IDS = {
  '0x0b31c7380981f7a065b16980994765a46c7c2446175bc97b41109919817f1ca2': '提款执行策略',
  '0x9c238a3c8b0489eb6352e8961b4f7a11406d8d4dea0b75e9f2b5cab473d164d8': '提款申请策略',
};

const T = {
  Deposit: '0x5548c837ab068cf56a2c2479df0882a4922fd203edb7517321831d95078c5f62',
  WithdrawalExecuted: '0x121eb3d5e027dba2c931e672efb7d244364546af71aef554f4c26e802c143c9b',
  SurplusInterestClaimed: '0xcf110584141fc181f016f6998d45c468c0730ffb03c4a37cad44786bedb46ed3',
  TreasurySet: '0x3c864541ef71378c6229510ed90f376565ee42d9c5e0904a984a9e863e6db44f',
  Upgraded: '0xbc7cd75a20ee27fd9adebab32041f755214dbc6bffa90cc0225b39da2e5c2d3b',
  AdminChanged: '0x7e644d79422f17c01e4894b5f4f588d331ebfa28653d42ae832dc59e38c9798f',
  OwnershipTransferred: '0x8be0079c531659141344cd1fd0a4f28419497f9722a3daafe3b4186f6b6457e0',
  TargetClosed: '0x90d4e7bb7e5d933792b3562e1741306f8be94837e1348dacef9b6f1df56eb138',
  TargetFunctionRoleUpdated: '0x9ea6790c7dadfd01c9f8b9762b3682607af2c7e79e05a9f9fdf5580dde949151',
  RoleRevoked: '0xf229baa593af28c41b1d16b748cd7688f0c83aaf92d4be41c44005defe84c166',
  PolicySet: '0x5d14f8bf6f75758495bb0b0768b81cdebc7869d1f19edacc2f483ca0c89a1715',
  RedemptionCapacityLowered: '0x0c51bcfdaa2dc2473ff03449cd0df2137aad067dbfb1a8b119d680ca1b87e3ec',
  RedemptionRefillRateLowered: '0xb21632fbe3707d89e2b3e9c8baf52b7463b51e135acd1119c01b13e556ad2e0f',
  OperationScheduled: '0x82a2da5dee54ea8021c6545b4444620291e07ee83be6dd57edb175062715f3b4',
  Deposit4626: '0xdcbc1c05240f31ff3ad067ef1ee35ce4997762752e3a095284754544f4c709d7',
  Withdraw4626: '0xfbde797d201c681b91056529119e0b02407c7bb96a4a2c75c01fc9667232c8db',
  Transfer: '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
};
const RISKY_SELECTORS = {
  '0xd4f06ad2': '下调赎回容量', '0x089c7b8b': '下调赎回补充速率', '0x9623609d': '代理合约升级',
  '0x167bd395': '开关目标合约权限', '0x8791bf82': '替换策略合约', '0xb7d2b162': '撤销角色',
  '0x08d6122d': '修改函数权限', '0xf2fde38b': '转移所有权',
};

export const DEFAULT_ASSETS = {
  '0xaf88d065e77c8cc2239327c5edb3a432268e5831': { sym: 'USDC', dec: 6 },
  '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9': { sym: 'USD₮0', dec: 6 },
  '0x7dff72693f6a4149b17e7c6314655f6a9f7c8b33': { sym: 'GHO', dec: 18 },
};

// ---------- helpers ----------
const lc = (s) => String(s).toLowerCase();
const topicAddr = (t) => '0x' + t.slice(26).toLowerCase();
const pad = (a) => '0x' + '0'.repeat(24) + a.slice(2).toLowerCase();
const word = (data, i) => data.slice(2 + i * 64, 2 + (i + 1) * 64);
const wordAddr = (data, i) => '0x' + word(data, i).slice(24);
const wordBig = (data, i) => BigInt('0x' + (word(data, i) || '0'));
const hexToNum = (h) => Number.parseInt(h, 16);
export const utcDay = (ts) => new Date(ts * 1000).toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function toUsd(raw, dec) {
  const b = BigInt(raw); const d = 10n ** BigInt(dec);
  return Number(b / d) + Number(b % d) / Number(d);
}
const rayToUsd = (r) => toUsd(r, 27);

export function newState() {
  return {
    v: 5, chain: CHAIN.id, vault: A.vault, startBlock: START_BLOCK,
    cursor: START_BLOCK - 1, head: null,
    assets: structuredClone(DEFAULT_ASSETS),
    treasury: null,
    amTargets: {}, days: {}, addr: {}, totals: { dep: 0, depN: 0, wd: 0, wdN: 0, addrs: 0 },
    seen: {}, risks: [],
  };
}

// ---------- RPC with failover ----------
export class Rpc {
  constructor(urls = RPCS, { timeoutMs = 25000 } = {}) {
    this.urls = urls; this.i = 0; this.timeoutMs = timeoutMs; this.lastUrl = urls[0];
  }
  get current() { return this.urls[this.i]; }
  async raw(url, method, params) {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), this.timeoutMs);
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: ctl.signal });
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { kind: res.status === 413 ? 'size' : res.status === 429 ? 'rate' : 'node' });
      const j = await res.json();
      if (j.error) {
        const msg = String(j.error.message || j.error.code);
        const size = /range|limit|too many|exceed|10000|response size|block range|query returned more/i.test(msg);
        throw Object.assign(new Error(msg), { kind: size ? 'size' : 'node' });
      }
      return j.result;
    } catch (e) {
      if (e.name === 'AbortError') throw Object.assign(new Error('timeout'), { kind: 'node' });
      if (!e.kind) e.kind = 'node';
      throw e;
    } finally { clearTimeout(tm); }
  }
  // Two rounds over all nodes; rate-limited (429) answers back off before moving on. Log queries always start at the
  // first node: it is the one that serves wide ranges, so only its "size" errors bubble up for the caller to split
  // (the others allow 10-100 blocks, where splitting would never finish).
  async call(method, params) {
    let lastErr;
    const tries = this.urls.length * 2; const wide = method === 'eth_getLogs'; const start = wide ? 0 : this.i;
    for (let k = 0; k < tries; k++) {
      const idx = (start + k) % this.urls.length; const url = this.urls[idx];
      try {
        const r = await this.raw(url, method, params);
        if (method === 'eth_getLogs' && !Array.isArray(r)) throw Object.assign(new Error('bad logs'), { kind: 'node' });
        if (!wide) this.i = idx;
        this.lastUrl = url; return r;
      } catch (e) {
        if (e.kind === 'size') { if (idx === 0) throw e; if (lastErr) continue; e.kind = 'node'; }
        lastErr = e;
        await sleep(e.kind === 'rate' ? 1200 * (1 + Math.floor(k / this.urls.length)) : 200);
      }
    }
    throw lastErr;
  }
  async blockNumber() { return hexToNum(await this.call('eth_blockNumber', [])); }
  async block(n) {
    const b = await this.call('eth_getBlockByNumber', ['0x' + n.toString(16), false]);
    if (!b) throw Object.assign(new Error('block not found'), { kind: 'node' });
    return { number: hexToNum(b.number), ts: hexToNum(b.timestamp) };
  }
  async ethCall(to, data, tag = 'latest') { return this.call('eth_call', [{ to, data }, tag]); }
  async logs(filter, from, to) {
    try {
      const r = await this.call('eth_getLogs', [{ ...filter, fromBlock: '0x' + from.toString(16), toBlock: '0x' + to.toString(16) }]);
      return r;
    } catch (e) {
      if (e.kind === 'size' && to - from > MIN_SPLIT) {
        const mid = Math.floor((from + to) / 2);
        const a = await this.logs(filter, from, mid);
        const b = await this.logs(filter, mid + 1, to);
        return a.concat(b);
      }
      throw e;
    }
  }
  // Batched eth_getBlockByNumber; falls back to single calls if a node rejects batches.
  async blocksTs(nums) {
    const out = new Map();
    for (let tries = 0; tries < this.urls.length * 2 && nums.some((n) => !out.has(n)); tries++) {
      if (tries) await sleep(800 * tries);
      const url = this.urls[(this.i + tries) % this.urls.length];
      try {
        const todo = nums.filter((n) => !out.has(n));
        for (let k = 0; k < todo.length; k += 50) {
          const part = todo.slice(k, k + 50);
          const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), this.timeoutMs);
          const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: ctl.signal,
            body: JSON.stringify(part.map((n, j) => ({ jsonrpc: '2.0', id: j, method: 'eth_getBlockByNumber', params: ['0x' + n.toString(16), false] }))) });
          clearTimeout(tm);
          if (!res.ok) throw new Error('HTTP ' + res.status);
          const j = await res.json(); if (!Array.isArray(j)) throw new Error('no batch');
          for (const x of j) if (x.result) out.set(hexToNum(x.result.number), hexToNum(x.result.timestamp));
          await sleep(60);
        }
      } catch { /* try next node */ }
    }
    for (const n of nums) if (!out.has(n)) { const b = await this.block(n); out.set(n, b.ts); }
    return out;
  }
  // arb1 leaves blockTimestamp empty in logs. Only the UTC day of a log matters (risks get their exact time in sync),
  // so instead of looking up every block, find where the day changes and interpolate in between.
  async fillTimestamps(logs) {
    const bad = logs.filter((l) => !l.blockTimestamp || hexToNum(l.blockTimestamp) === 0);
    const nums = [...new Set(bad.map((l) => hexToNum(l.blockNumber)))].sort((a, b) => a - b);
    if (!nums.length) return logs;
    const ts = await this.blocksTs(nums.length > 1 ? [nums[0], nums.at(-1)] : nums);
    const fill = async (lo, hi) => {
      const inner = nums.filter((n) => n > lo && n < hi); if (!inner.length) return;
      const a = ts.get(lo), b = ts.get(hi), at = (n) => a + Math.floor((b - a) * (n - lo) / (hi - lo));
      if (utcDay(a) === utcDay(b)) { for (const n of inner) ts.set(n, at(n)); return; }
      const midnight = (Math.floor(a / 86400) + 1) * 86400;
      const guess = lo + Math.round((hi - lo) * (midnight - a) / (b - a));
      const probes = [...new Set([-3000, -300, -30, -3, 0, 3, 30, 300, 3000].map((d) => guess + d).concat(Math.floor((lo + hi) / 2)))]
        .filter((n) => n > lo && n < hi).sort((x, y) => x - y);
      for (const [n, t] of await this.blocksTs(probes)) ts.set(n, t);
      const edges = [lo, ...probes, hi];
      for (let k = 1; k < edges.length; k++) await fill(edges[k - 1], edges[k]);
    };
    if (nums.length > 1) await fill(nums[0], nums.at(-1));
    for (const l of bad) l.blockTimestamp = '0x' + ts.get(hexToNum(l.blockNumber)).toString(16);
    return logs;
  }
}

// ---------- filters ----------
function eventFilter() {
  return {
    address: [...new Set([A.vault, ...PROXIES, ...PROXY_ADMINS, A.accessManager, A.withdrawalPolicy, A.policyRegistry])],
    topics: [[T.Deposit, T.WithdrawalExecuted, T.SurplusInterestClaimed, T.TreasurySet, T.Upgraded, T.AdminChanged,
      T.OwnershipTransferred, T.TargetClosed, T.TargetFunctionRoleUpdated, T.RoleRevoked, T.PolicySet,
      T.RedemptionCapacityLowered, T.RedemptionRefillRateLowered, T.OperationScheduled, T.Withdraw4626]],
  };
}
function outflowFilter(assets) {
  return { address: assets, topics: [T.Transfer, HOLDERS.map(pad)] };
}

// Wrapper deposits whose shares went to the custody contract.
function wrapFilter() {
  return { address: WRAPPERS, topics: [T.Deposit4626, null, pad(A.custody)] };
}
// Wrapper redemptions of shares owned by the vault system.
function unwrapFilter() {
  return { address: WRAPPERS, topics: [T.Withdraw4626, null, null, HOLDERS.map(pad)] };
}

// Burning shares (a redemption, judged by its own event) or moving them inside the system is not an outflow.
const leavesQuietly = (state, to) => to === ZERO || isInternal(state, to);

async function fetchWindow(rpc, state, from, to) {
  const assets = Object.keys(state.assets);
  const [ev, out, wraps, unwraps] = await Promise.all([eventFilter(), outflowFilter([...assets, ...WRAPPERS]), wrapFilter(), unwrapFilter()].map((f) => rpc.logs(f, from, to)));
  // Shares are worth more than 1 USD each: attach the stablecoin value of every share transfer that leaves the system.
  for (const l of out) {
    if (!WRAPPER_UNDERLYING[lc(l.address)] || leavesQuietly(state, topicAddr(l.topics[2]))) continue;
    l.assets = await rpc.ethCall(lc(l.address), '0x07a2d13a' + l.data.slice(2, 66));
  }
  // Newly seen deposit/withdraw assets: also fetch their outflows for this window.
  const fresh = new Set();
  for (const l of ev) {
    if (lc(l.address) !== A.vault) continue;
    const t = l.topics[0];
    const asset = t === T.Deposit ? topicAddr(l.topics[2]) : t === T.WithdrawalExecuted ? wordAddr(l.data, 0) : null;
    if (asset && !state.assets[asset]) fresh.add(asset);
  }
  let extra = [];
  if (fresh.size) {
    for (const a of fresh) state.assets[a] = await readAssetMeta(rpc, a);
    extra = await rpc.logs(outflowFilter([...fresh]), from, to);
  }
  const all = ev.concat(out, extra, wraps, unwraps);
  await rpc.fillTimestamps(all);
  return all;
}

async function readAssetMeta(rpc, a) {
  let dec = 18, sym = a.slice(0, 8);
  try { dec = hexToNum(await rpc.ethCall(a, '0x313ce567')); } catch {}
  try {
    const r = await rpc.ethCall(a, '0x95d89b41'); const n = Number(BigInt('0x' + r.slice(66, 130)));
    const hex = r.slice(130, 130 + n * 2); sym = new TextDecoder().decode(new Uint8Array(hex.match(/../g).map((h) => parseInt(h, 16))));
  } catch {}
  return { sym, dec };
}

// ---------- processing ----------
function dayRow(state, day) {
  return (state.days[day] ||= { dep: 0, depN: 0, wd: 0, wdN: 0, na: 0, a: {} });
}
function assetRow(row, sym) { return (row.a[sym] ||= { d: 0, w: 0 }); }
const label = (a) => LABELS[a] || a;

function addRisk(state, r) {
  if (state.risks.some((x) => x.id === r.id)) return;
  state.risks.push(r);
}

function processWindow(state, logs) {
  // dedupe: within the response and against recently processed keys
  const uniq = new Map();
  for (const l of logs) {
    if (l.removed) continue;
    const key = lc(l.transactionHash) + ':' + hexToNum(l.logIndex);
    if (state.seen[key] !== undefined || uniq.has(key)) continue;
    uniq.set(key, l);
  }
  const list = [...uniq.entries()].sort((x, y) => (hexToNum(x[1].blockNumber) - hexToNum(y[1].blockNumber)) || (hexToNum(x[1].logIndex) - hexToNum(y[1].logIndex)));
  const byTx = new Map();
  const txOf = (l) => { const h = lc(l.transactionHash); let g = byTx.get(h); if (!g) byTx.set(h, (g = { wd: [], claims: [], wraps: [], out: [], gov: [], block: hexToNum(l.blockNumber), ts: hexToNum(l.blockTimestamp) })); return g; };

  for (const [key, l] of list) {
    const block = hexToNum(l.blockNumber); const ts = hexToNum(l.blockTimestamp);
    state.seen[key] = block;
    const addr = lc(l.address); const t = l.topics[0];
    if (addr === A.vault && t === T.Deposit) {
      const user = topicAddr(l.topics[1]); const asset = topicAddr(l.topics[2]); const meta = state.assets[asset];
      const usd = toUsd(wordBig(l.data, 0), meta.dec); const row = dayRow(state, utcDay(ts));
      row.dep += usd; row.depN++; assetRow(row, meta.sym).d += usd;
      state.totals.dep += usd; state.totals.depN++;
      const prev = state.addr[user] || 0; const next = prev + usd; state.addr[user] = next;
      if (prev < ADDRESS_THRESHOLD_USD && next >= ADDRESS_THRESHOLD_USD) { row.na++; state.totals.addrs++; }
    } else if (addr === A.vault && t === T.WithdrawalExecuted) {
      const user = topicAddr(l.topics[1]); const asset = wordAddr(l.data, 0); const meta = state.assets[asset];
      const raw = wordBig(l.data, 1); const usd = toUsd(raw, meta.dec); const row = dayRow(state, utcDay(ts));
      row.wd += usd; row.wdN++; assetRow(row, meta.sym).w += usd;
      state.totals.wd += usd; state.totals.wdN++;
      txOf(l).wd.push({ user, asset, raw, used: false });
    } else if (addr === A.vault && t === T.SurplusInterestClaimed) {
      const g = txOf(l); const d = l.data; const oa = Number(wordBig(d, 0)) / 32; const ob = Number(wordBig(d, 1)) / 32;
      const n = Number(wordBig(d, oa));
      for (let k = 0; k < n; k++) g.claims.push({ asset: wordAddr(d, oa + 1 + k), raw: wordBig(d, ob + 1 + k), used: false });
    } else if (addr === A.vault && t === T.TreasurySet) {
      state.treasury = topicAddr(l.topics[1]);
    } else if (t === T.Transfer && WRAPPER_UNDERLYING[addr]) {
      const from = topicAddr(l.topics[1]); const to = topicAddr(l.topics[2]);
      if (!HOLDERS.includes(from) || leavesQuietly(state, to)) continue;
      txOf(l).out.push({ from, to, asset: WRAPPER_UNDERLYING[addr], raw: wordBig(l.assets, 0), key, via: addr, shares: wordBig(l.data, 0) });
    } else if (t === T.Transfer) {
      const asset = addr; const meta = state.assets[asset]; if (!meta) continue;
      const from = topicAddr(l.topics[1]); const to = topicAddr(l.topics[2]);
      if (!HOLDERS.includes(from) || isInternal(state, to)) continue;
      txOf(l).out.push({ from, to, asset, raw: wordBig(l.data, 0), key });
    } else if (t === T.Deposit4626 && WRAPPER_UNDERLYING[addr]) {
      if (topicAddr(l.topics[2]) === A.custody && wordBig(l.data, 1) > 0n) txOf(l).wraps.push({ to: addr, asset: WRAPPER_UNDERLYING[addr], raw: wordBig(l.data, 0), used: false });
    } else if (t === T.Withdraw4626 && WRAPPER_UNDERLYING[addr]) {
      const to = topicAddr(l.topics[2]); const from = topicAddr(l.topics[3]);
      if (!HOLDERS.includes(from) || isInternal(state, to)) continue;
      txOf(l).out.push({ from, to, asset: WRAPPER_UNDERLYING[addr], raw: wordBig(l.data, 0), key, via: addr });
    } else if (t === T.Withdraw4626 && ATV_UNDERLYING[addr]) {
      const receiver = topicAddr(l.topics[2]);
      if (isInternal(state, receiver)) continue;
      const asset = ATV_UNDERLYING[addr];
      if (!state.assets[asset]) continue;
      txOf(l).out.push({ from: addr, to: receiver, asset, raw: wordBig(l.data, 0), key });
    } else {
      if (t === T.TargetFunctionRoleUpdated && addr === A.accessManager) state.amTargets[topicAddr(l.topics[1])] = block;
      txOf(l).gov.push({ l, key, block, ts, addr, t });
    }
  }

  for (const [tx, g] of byTx) {
    // ---- stablecoin outflows that are not normal withdrawals or known internal transfers ----
    const unmatched = [];
    for (const o of g.out) {
      if (o.from === A.transferHelper && !o.via) {
        const w = g.wd.find((x) => !x.used && x.user === o.to && x.asset === o.asset && x.raw === o.raw);
        if (w) { w.used = true; continue; }
        const c = g.claims.find((x) => !x.used && x.asset === o.asset && x.raw === o.raw && (!state.treasury || state.treasury === o.to));
        if (c) { c.used = true; continue; }
      }
      // moved into an Aave wrapper that credited the custody contract with shares for exactly this amount
      const v = !o.via && g.wraps.find((x) => !x.used && x.to === o.to && x.asset === o.asset && x.raw === o.raw);
      if (v) { v.used = true; continue; }
      unmatched.push(o);
    }
    if (unmatched.length) {
      const usd = unmatched.reduce((s, o) => s + toUsd(o.raw, state.assets[o.asset].dec), 0);
      if (usd >= RISK_THRESHOLD_USD) {
        addRisk(state, {
          id: 'out:' + tx, type: 'outflow', sev: 'high', tx, block: g.block, ts: g.ts, usd,
          title: unmatched.some((o) => o.shares !== undefined) ? '包装代币份额被转走' : unmatched.some((o) => o.via) ? '包装代币赎回到外部地址' : '未匹配的稳定币转出',
          detail: unmatched.map((o) => {
            const m = state.assets[o.asset]; const amt = `${fmtNum(toUsd(o.raw, m.dec))} ${m.sym}`;
            const what = o.shares !== undefined ? `${fmtNum(toUsd(o.shares, m.dec))} ${WRAPPER_SYM[o.via]} 份额（约 ${amt}）` : o.via ? `从 ${WRAPPER_SYM[o.via]} 赎回 ${amt}` : amt;
            return `${label(o.from)} → ${o.to}：${what}`;
          }).join('；'),
        });
      }
    }
    // ---- governance / permission / limit events ----
    const initialProxyTx = g.gov.some((e) => e.t === T.AdminChanged && /^0+$/.test(word(e.l.data, 0)));
    for (const e of g.gov) {
      const { l, block, ts, addr, t } = e; const base = { tx, block, ts, id: 'gov:' + e.key };
      if (t === T.Upgraded) {
        if (initialProxyTx || block < SETUP_END) continue;
        addRisk(state, { ...base, type: 'upgrade', sev: 'high', title: '代理合约升级', detail: `${label(addr)} 实现合约变更为 ${topicAddr(l.topics[1])}` });
      } else if (t === T.AdminChanged) {
        if (initialProxyTx || block < SETUP_END) continue;
        addRisk(state, { ...base, type: 'upgrade', sev: 'high', title: '代理管理员变更', detail: `${label(addr)}：${wordAddr(l.data, 0)} → ${wordAddr(l.data, 1)}` });
      } else if (t === T.OwnershipTransferred) {
        const prev = topicAddr(l.topics[1]);
        if (block < SETUP_END || /^0x0+$/.test(prev)) continue;
        addRisk(state, { ...base, type: 'upgrade', sev: 'high', title: '升级权限所有者变更', detail: `${label(addr)}：${prev} → ${topicAddr(l.topics[2])}` });
      } else if (t === T.TargetClosed) {
        const target = topicAddr(l.topics[1]); const closed = wordBig(l.data, 0) !== 0n;
        if (!closed || block < SETUP_END) continue;
        addRisk(state, { ...base, type: 'perm', sev: 'high', title: '提款权限关闭（目标合约被关闭）', detail: `AccessManager 关闭了 ${label(target)} 的受限函数调用` });
      } else if (t === T.TargetFunctionRoleUpdated) {
        const target = topicAddr(l.topics[1]); const role = BigInt(l.topics[2] || '0x' + word(l.data, 1));
        if (block < SETUP_END || role !== 0n) continue;
        addRisk(state, { ...base, type: 'perm', sev: 'mid', title: '函数权限收归管理员', detail: `${label(target)} 的函数 0x${word(l.data, 0).slice(0, 8)} 改为仅 ADMIN 可调用` });
      } else if (t === T.RoleRevoked) {
        const account = topicAddr(l.topics[2]);
        if (block < SETUP_END || !(SYSTEM_ACCOUNTS.has(account) || state.amTargets[account])) continue;
        addRisk(state, { ...base, type: 'perm', sev: 'high', title: '系统合约权限被撤销', detail: `${label(account)} 被撤销角色 #${BigInt(l.topics[1]).toString()}，可能导致提款流程中断` });
      } else if (t === T.PolicySet) {
        const id = lc(l.topics[1]); const name = WITHDRAWAL_POLICY_IDS[id];
        if (block < SETUP_END || !name) continue;
        addRisk(state, { ...base, type: 'perm', sev: 'high', title: `${name}被替换`, detail: `${topicAddr(l.topics[2])} → ${topicAddr(l.topics[3])}` });
      } else if (t === T.RedemptionCapacityLowered || t === T.RedemptionRefillRateLowered) {
        const oldV = wordBig(l.data, 0); const newV = wordBig(l.data, 1); const cap = t === T.RedemptionCapacityLowered;
        const zero = newV === 0n;
        addRisk(state, { ...base, type: 'limit', sev: zero ? 'high' : 'mid',
          title: (cap ? '赎回容量' : '赎回补充速率') + (zero ? '归零' : '下调'),
          detail: cap ? `${fmtRay(oldV)} → ${fmtRay(newV)} 美元` : `${fmtRay(oldV)} → ${fmtRay(newV)} 美元/秒` });
      } else if (t === T.OperationScheduled) {
        if (block < SETUP_END) continue;
        const d = l.data; const when = Number(wordBig(d, 0)); const target = wordAddr(d, 2);
        const off = Number(wordBig(d, 3)) / 32; const len = Number(wordBig(d, off)); const call = '0x' + d.slice(2 + (off + 1) * 64, 2 + (off + 1) * 64 + Math.min(len, 4) * 2);
        const what = RISKY_SELECTORS[call]; if (!what) continue;
        addRisk(state, { ...base, type: 'sched', sev: 'mid', title: `已排期：${what}`, detail: `目标 ${label(target)}，最早可执行时间 ${new Date(when * 1000).toISOString().replace('T', ' ').slice(0, 16)} UTC`, when });
      }
    }
  }
}

function fmtNum(x) { return x.toLocaleString('en-US', { maximumFractionDigits: 2 }); }
function fmtRay(v) { return v >= (1n << 127n) ? '无上限' : fmtNum(rayToUsd(v)); }

function pruneSeen(state) {
  const floor = state.cursor - OVERLAP * 4;
  for (const k in state.seen) if (state.seen[k] < floor) delete state.seen[k];
}

// ---------- sync ----------
// Returns a NEW state; the input state is left untouched so callers can keep the last good copy on failure.
export async function sync(prevState, { rpc = new Rpc(), onProgress = () => {}, maxBlock } = {}) {
  const state = structuredClone(prevState);
  const head = Math.min(await rpc.blockNumber(), maxBlock ?? Infinity);
  const startFrom = state.cursor >= state.startBlock ? Math.max(state.startBlock, state.cursor + 1 - OVERLAP) : state.startBlock;
  const begin = state.cursor + 1;
  const windows = [];
  for (let w = startFrom; w <= head; w += WINDOW) windows.push([w, Math.min(w + WINDOW - 1, head)]);
  const total = Math.max(1, head - begin + 1);
  // prefetch up to 3 windows ahead, apply strictly in block order
  const PAR = 3; const pending = [];
  let next = 0;
  const launch = () => { while (pending.length < PAR && next < windows.length) { const [f, t] = windows[next++]; pending.push(fetchWindow(rpc, state, f, t).then((logs) => ({ f, t, logs }))); } };
  launch();
  while (pending.length) {
    const { t, logs } = await pending.shift();
    const known = new Set(state.risks.map((r) => r.id));
    processWindow(state, logs);
    const risky = state.risks.filter((r) => !known.has(r.id));
    if (risky.length) { const ts = await rpc.blocksTs([...new Set(risky.map((r) => r.block))]); for (const r of risky) r.ts = ts.get(r.block); }
    state.cursor = Math.max(state.cursor, t);
    onProgress({ done: Math.min(total, state.cursor - begin + 1), total, cursor: state.cursor, head, node: rpc.lastUrl });
    launch();
  }
  if (state.cursor < head) state.cursor = head;
  const hb = await rpc.block(state.cursor);
  state.head = { block: hb.number, ts: hb.ts, node: rpc.lastUrl, syncedAt: Math.floor(Date.now() / 1000) };
  pruneSeen(state);
  state.risks.sort((a, b) => b.block - a.block);
  return state;
}

// ---------- live on-chain status (best effort) ----------
export async function liveStatus(rpc = new Rpc(), head) {
  const out = { block: head?.block };
  const read = async (to, data, size = 1) => {
    const hex = await rpc.ethCall(to, data, head ? '0x' + head.block.toString(16) : 'latest');
    if (!/^0x[0-9a-f]+$/i.test(hex) || hex.length !== size * 64 + 2) throw Error('invalid eth_call response');
    return hex;
  };
  try {
    const r = await read(A.withdrawalPolicy, '0xa5665ecc', 4);
    const cap = wordBig(r, 0), rate = wordBig(r, 1), consumed = wordBig(r, 2), last = Number(wordBig(r, 3));
    const now = BigInt(head?.ts ?? Math.floor(Date.now() / 1000));
    if (last > now || consumed > cap) throw Error('invalid bucket');
    let used = consumed; const refill = rate * (now - BigInt(last)); used = used > refill ? used - refill : 0n;
    out.bucket = { capacity: cap, refillRate: rate, available: cap > used ? cap - used : 0n, unlimited: cap >= (1n << 127n) };
  } catch {}
  try {
    const targets = [A.vault, A.withdrawalPolicy, A.fundsHandler, A.custody, A.iouTokenManager, A.transferHelper];
    const res = await Promise.allSettled(targets.map(t => read(A.accessManager, '0xa166aa89' + pad(t).slice(2))));
    const closed = targets.filter((_, i) => res[i].status === 'fulfilled' && BigInt(res[i].value) === 1n);
    const complete = res.every(r => r.status === 'fulfilled' && BigInt(r.value) <= 1n);
    if (complete || closed.length) out.closed = closed.map(label);
    if (!complete && closed.length) out.partialClosed = true;
  } catch {}
  try {
    const r = await read(A.policyRegistry, '0xa3f685f9' + '0b31c7380981f7a065b16980994765a46c7c2446175bc97b41109919817f1ca2');
    out.policyOk = wordAddr(r, 0) === A.withdrawalPolicy;
  } catch {}
  try {
    const gho = '0x7dff72693f6a4149b17e7c6314655f6a9f7c8b33';
    const [assets, obligations, deposited, supply, units] = await Promise.all([
      read(A.vault, '0x022f3159'), read(A.vault, '0x1c420aaa'), read(A.vault, '0xd49cfaa3'),
      read(A.vault, '0x18160ddd'), read(A.custody, '0xfdab0f00' + pad(gho).slice(2)),
    ]);
    // Obligations include circulating IOUs, which no longer count as original deposits.
    if (BigInt(supply) <= BigInt(obligations) && BigInt(deposited) <= BigInt(supply)) {
      out.vault = { assets: rayToUsd(assets), obligations: rayToUsd(obligations),
        principal: rayToUsd(BigInt(deposited) + BigInt(obligations) - BigInt(supply)), gho: toUsd(units, 18) };
    }
  } catch { /* mark unavailable in riskIndex */ }
  return out;
}

// Derived view only. Never written into newState, seen, risks or the historical snapshot.
export const INDEX_TTL = 30 * 60;
export const INDEX_LEVELS = ['平稳', '关注', '偏高', '高危'];
const indexBands = {
  peg: [[0.98, 95], [0.99, 75], [0.995, 50], [0.997, 25], [1, 0]],
  coverage: [[0.995, 85], [1, 50], [1.001, 25], [1.005, 0]],
  exposure: [[0, 0], [0.75, 20], [1, 35]],
  liquidity: [[0, 95], [50e6, 75], [80e6, 25], [120e6, 0]],
  exits: [[0, 95], [0.25, 75], [0.4, 50], [0.5, 25], [0.75, 0]],
  hf: [[1, 75], [1.01, 60], [1.03, 35], [1.05, 25], [1.15, 0]],
  available: [[0, 70], [0.1, 50], [0.25, 25], [0.6, 0]],
  outflow: [[0, 0], [0.02, 25], [0.05, 50], [0.10, 75], [0.20, 95]],
};
function band(name, value) {
  const points = indexBands[name];
  if (value <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i], [x0, y0] = points[i - 1];
    if (value <= x) return Math.round(y0 + (value - x0) * (y - y0) / (x - x0));
  }
  return points.at(-1)[1];
}

export function riskIndex(state, live = {}, gho = {}, now = Math.floor(Date.now() / 1000)) {
  const factors = [], missing = [];
  const valid = x => Number.isFinite(x) && x >= 0;
  const fresh = ts => Number.isSafeInteger(ts) && ts > 0 && ts <= now + 120 && now - ts <= INDEX_TTL;
  const add = (name, score, value) => factors.push({ name, score, value });
  const pct = x => (100 * x).toFixed(2) + '%';
  const money = x => x >= 1e8 ? '$' + (x / 1e8).toFixed(2) + ' 亿' : '$' + (x / 1e4).toFixed(1) + ' 万';
  const head = state?.head;
  const arbOk = fresh(head?.ts) && Number.isSafeInteger(head.block) && live.block === head.block;
  const v = arbOk ? live.vault : null;
  const eth = fresh(gho.eth?.ts) ? gho.eth : null;
  const market = fresh(gho.market?.ts) ? gho.market.usd : null;
  const pegOk = valid(market) && market > 0;
  if (pegOk) add('GHO 市价', band('peg', market), '$' + market.toFixed(5));
  else missing.push('GHO 报价');

  if (!arbOk) missing.push('Arbitrum 区块');
  if (v && [v.assets, v.obligations, v.principal].every(valid) && v.obligations > 0 && v.principal <= v.obligations) {
    const ratio = v.assets / v.obligations;
    const deficit = v.assets < v.principal;
    add('本息覆盖率', deficit ? 100 : band('coverage', ratio),
      pct(ratio) + (deficit ? ' · 本金及 IOU 有缺口' : ''));
    if (eth && valid(eth.gho) && valid(v.gho) && v.assets > 0) {
      const units = eth.gho + v.gho;
      const share = units / v.assets; // face value concentration, not a synchronized NAV
      add('GHO 名义敞口', band('exposure', share), pct(share));
    } else missing.push('GHO 敞口');
    if (state.days && Object.keys(state.days).length) {
      let net = 0;
      for (let i = 0; i < 3; i++) {
        const row = state.days[utcDay(head.ts - i * 86400)];
        if (row) net += row.wd - row.dep;
      }
      if (Number.isFinite(net)) add('近三日净流出 / 本息', band('outflow', net / v.obligations), pct(Math.max(0, net) / v.obligations));
      else missing.push('资金流');
    } else missing.push('资金流');
  } else missing.push('金库资产负债');

  let liquidity = 0, complete = true, frozen = 0;
  for (const [net, count] of [['eth', 2], ['arb', 1], ['monad', 1], ['plasma', 1]]) {
    const block = gho[net];
    if (!fresh(block?.ts) || !Array.isArray(block.gsms) || block.gsms.length !== count ||
        !block.gsms.every(g => g && valid(g.used) && valid(g.cash) && typeof g.open === 'boolean')) {
      complete = false;
      missing.push('GSM · ' + net);
      continue;
    }
    for (const g of block.gsms) {
      if (g.open) liquidity += Math.min(g.used, g.cash);
      else frozen++;
    }
  }
  if (complete) {
    add('公开 GSM 可兑上限', band('liquidity', liquidity), money(liquidity));
    if (valid(eth?.savings) && eth.savings > 0) {
      const ratio = liquidity / eth.savings;
      add('可兑上限 / sGHO', band('exits', ratio), pct(ratio));
    } else missing.push('sGHO 规模');
  }
  if (frozen) add('兑换暂停', frozen > 1 ? 85 : 55, frozen + ' 个 GSM');
  if (eth && valid(eth.hf) && valid(eth.debt)) {
    // A repaid or tiny position should not dominate a system-wide index.
    const score = Math.round(band('hf', eth.hf) * Math.min(1, eth.debt / 1e6));
    add('Horizon 样本 HF', score, eth.debt ? eth.hf.toFixed(4) + ' · ' + money(eth.debt) : '已无 GHO 债务');
  } else missing.push('Horizon 样本');

  if (arbOk) {
    const b = live.bucket;
    if (b && [b.capacity, b.available, b.refillRate].every(n => typeof n === 'bigint' && n >= 0n) && b.available <= b.capacity) {
      const left = b.capacity ? Number(b.available) / Number(b.capacity) : 0;
      if (b.unlimited) add('即时赎回额度', 0, '不限额');
      else if (!b.capacity || !b.refillRate) add('即时赎回额度', 95, !b.capacity ? '容量归零' : '补充速率归零');
      else add('即时赎回额度', band('available', left), '剩余 ' + pct(left));
    } else missing.push('赎回额度');
    if (live.partialClosed || !Array.isArray(live.closed) || typeof live.policyOk !== 'boolean') missing.push('权限或策略');
    if (live.closed?.length) add('提款相关合约', 100, '存在关闭项');
    if (live.policyOk === false) add('提款执行策略', 85, '地址变化');
    if (live.policyOk && live.closed?.length === 0) add('提款权限与策略', 0, '未见变化');
  }
  if (fresh(head?.ts) && Array.isArray(state.risks)) {
    let severity = 0, count = 0;
    for (const r of state.risks) {
      if (!Number.isSafeInteger(r?.ts) || !['mid', 'high'].includes(r.sev)) {
        if (!missing.includes('事件字段')) missing.push('事件字段');
        continue;
      }
      if (r.ts < now - 86400 && !(r.type === 'sched' && r.when >= now)) continue;
      severity = Math.max(severity, r.sev === 'high' ? 80 : 40);
      count++;
    }
    add('近期风险事件', severity, count + ' 条');
  } else missing.push('事件扫描');
  factors.sort((a, b) => b.score - a.score);
  const peak = factors[0]?.score ?? 0;
  // Never convert missing inputs to a zero. Preserve independently verified alerts.
  const score = missing.length && peak < 25 ? null : peak;
  return { score, level: score === null ? null : Math.min(3, Math.floor(score / 25)), factors, missing };
}

// ---------- derived series for the UI ----------
export function series(state, todayTs = Date.now() / 1000) {
  const keys = Object.keys(state.days).sort();
  if (!keys.length) return [];
  const out = []; const end = utcDay(Math.max(state.head?.ts || todayTs, 0));
  let cum = { dep: 0, wd: 0, addrs: 0 };
  for (let d = new Date(keys[0] + 'T00:00:00Z'); ; d = new Date(d.getTime() + 86400000)) {
    const day = d.toISOString().slice(0, 10);
    const r = state.days[day] || { dep: 0, depN: 0, wd: 0, wdN: 0, na: 0, a: {} };
    cum = { dep: cum.dep + r.dep, wd: cum.wd + r.wd, addrs: cum.addrs + r.na };
    out.push({ day, dep: r.dep, depN: r.depN, wd: r.wd, wdN: r.wdN, net: r.dep - r.wd, na: r.na, a: r.a,
      cumDep: cum.dep, cumWd: cum.wd, cumNet: cum.dep - cum.wd, cumAddrs: cum.addrs });
    if (day >= end) break;
  }
  return out;
}

export const explorer = {
  tx: (h) => `${CHAIN.explorer}/tx/${h}`,
  block: (b) => `${CHAIN.explorer}/block/${b}`,
  addr: (a) => `${CHAIN.explorer}/address/${a}`,
};
export { processWindow as _processWindow };
