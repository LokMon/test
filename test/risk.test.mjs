import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { riskIndex, newState, sync, liveStatus, INDEX_TTL, series } from '../engine.js';
import { collectGho } from '../gho.mjs';

const now = Date.parse('2026-12-29T01:00:00Z') / 1000;
function fixture() {
  const state = { head: { ts: now, block: 42 }, risks: [], days: { '2026-12-29': { dep: 100, wd: 100 } } };
  const live = { block: 42, closed: [], policyOk: true, bucket: { capacity: 100n, available: 100n, refillRate: 1n, unlimited: false },
    vault: { assets: 101e6, obligations: 100e6, principal: 99e6, gho: 0 } };
  const chain = n => ({ ts: now, gsms: Array.from({ length: n }, () => ({ used: 30e6, cash: 30e6, open: true })) });
  const gho = { market: { ts: now, usd: 1 }, eth: { ...chain(2), gho: 0, hf: 1.5, debt: 12e6, savings: 195e6 },
    arb: chain(1), monad: chain(1), plasma: chain(1) };
  return { state, live, gho };
}
const evaluate = ({ state, live, gho }, ts = now) => riskIndex(state, live, gho, ts);
const change = fn => { const f = fixture(); fn(f); return evaluate(f); };

test('thresholds and levels, with real-world magnitudes', () => {
  for (const [usd, score, level] of [[1,0,0],[.997,25,1],[.995,50,2],[.99,75,3],[.98,95,3]]) {
    const x = change(f => f.gho.market.usd = usd);
    assert.deepEqual([x.score, x.level], [score, level]);
  }
  for (const [assets, score] of [[101e6,0],[100.1e6,25],[100e6,50],[99.5e6,85],[98.9e6,100]])
    assert.equal(change(f => f.live.vault.assets = assets).score, score);
  for (const [hf, score] of [[1.2,0],[1.05,25],[1.0335,33],[1.01,60],[1,75],[.9,75]])
    assert.equal(change(f => f.gho.eth.hf = hf).score, score);
  assert.equal(change(f => Object.assign(f.gho.eth, { debt: 0, hf: 0 })).score, 0);
  assert.equal(change(f => f.gho.eth.gho = 101e6).score, 35);
});

test('one severe signal cannot be averaged away', () => {
  assert.equal(change(f => f.live.closed.push('vault')).score, 100);
  assert.equal(change(f => f.live.policyOk = false).score, 85);
  assert.equal(change(f => f.live.bucket.refillRate = 0n).score, 95);
  assert.equal(change(f => f.live.bucket.available = 0n).score, 70);
  assert.equal(change(f => Object.assign(f.live.bucket, { capacity: 0n, available: 0n })).score, 95);
  assert.equal(change(f => Object.assign(f.live.bucket, { unlimited: true, refillRate: 0n })).score, 0);
  assert.equal(change(f => { f.gho.market.usd = .97; f.live.closed.push('target'); }).score, 100);
});

test('cash limited by shares, market liquidity and freeze flags; sGHO run scenario', () => {
  const result = change(f => {
    f.gho.eth.gsms[0].cash = 0;
    f.gho.eth.gsms[1].used = 0;
    f.gho.arb.gsms[0].cash = 20e6;
    f.gho.eth.savings = 100e6;
  });
  assert.equal(result.score, 25);
  assert.equal(change(f => f.gho.eth.gsms[0].open = false).score, 55);
  assert.equal(change(f => f.gho.eth.gsms.forEach(g => g.open = false)).score, 85);
  assert.equal(change(f => f.gho.eth.savings = 600e6).score, 75);
});

test('UTC windows and event expiry do not mutate old event rules', () => {
  const f = fixture();
  f.state.days['2026-12-26'] = { dep: 0, wd: 50e6 };
  assert.equal(evaluate(f).score, 0);
  f.state.days['2026-12-27'] = { dep: 2e6, wd: 7e6 };
  assert.equal(evaluate(f).score, 50);
  assert.equal(change(x => x.state.risks.push({ ts: now - 86401, sev: 'high' })).score, 0);
  assert.equal(change(x => x.state.risks.push({ ts: now - 86400, sev: 'high' })).score, 80);
  assert.equal(change(x => x.state.risks.push({ ts: now - 9e5, type: 'sched', when: now + 1, sev: 'mid' })).score, 40);
});

test('stale, missing, malformed or mixed-block inputs never imply a low current score', () => {
  for (const edit of [f => delete f.gho.market, f => f.gho.market.ts += 121, f => f.gho.market.usd = NaN,
    f => delete f.gho.eth, f => f.gho.monad.gsms.length = 0, f => f.gho.plasma.gsms[0].cash = -1,
    f => f.live.block++, f => delete f.live.closed, f => delete f.live.bucket, f => f.live.bucket.available = 101n,
    f => delete f.live.policyOk, f => f.live.vault.assets = Infinity, f => f.state.days = {}, f => f.state.risks.push({})]) {
    const x = change(edit);
    assert.equal(x.score, null, String(edit)); assert.ok(x.missing.length);
  }
  assert.equal(evaluate(fixture(), now + INDEX_TTL).score, 0);
  assert.equal(evaluate(fixture(), now + INDEX_TTL + 1).score, null);
  const x = change(f => { delete f.gho.market; f.live.closed.push('vault'); });
  assert.equal(x.score, 100); assert.ok(x.missing.length);
});

test('immutable inputs, embedded parity, no dependence on addr or chart range', () => {
  const state = JSON.parse(readFileSync('data/snapshot.json'));
  const saved = structuredClone(state), { addr, ...view } = state;
  assert.equal(state.v, 5); assert.equal(newState().v, 5);
  const { live, gho } = fixture();
  const byRange = [7, 30, 90, Infinity].map(n => {
    assert.ok(series(view).slice(-n).length);
    return riskIndex(view, live, gho, state.head.ts);
  });
  assert.ok(addr);
  for (const x of byRange) assert.deepEqual(x, riskIndex(state, live, gho, state.head.ts));
  assert.deepEqual(state, saved);
});

test('bounded sync windows, exact pinned calls and invalid word rejection', async () => {
  const state = newState(), end = state.cursor + 300001;
  let logs = 0, blocks = 0;
  await sync(state, {rpc: {
    blockNumber: async () => end, block: async n => { blocks++; return {number:n, ts:now}; },
    logs: async (_, a, b) => { logs++; assert.ok(b - a + 1 <= 100000); return []; },
    fillTimestamps: async () => {},
  }});
  assert.equal(logs, 16); assert.equal(blocks, 1);
  const tags = [];
  const bad = await liveStatus({ethCall: async (a, d, tag) => { tags.push(tag); return '0x'; }}, fixture().state.head);
  assert.ok(tags.length >= 10 && tags.every(t => t === '0x2a'));
  assert.deepEqual(bad, {block:42});
});

test('public RPC failures are bounded and isolated from the site build', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () => { throw Error('offline'); });
  assert.deepEqual(await collectGho(), {});
  assert.ok(mock.mock.callCount() <= 10);
});

test('monotonic sweeps across 6 independent deterioration paths', () => {
  const paths = [
    (f, x) => f.gho.market.usd = 1 - x * .1,
    (f, x) => f.live.vault.assets = 101e6 - x * 3e6,
    (f, x) => f.gho.eth.hf = 1.25 - x * .3,
    (f, x) => f.live.bucket.available = BigInt(Math.floor(100 * (1 - x))),
    (f, x) => f.state.days['2026-12-29'].wd = 100 + x * 3e7,
    (f, x) => { for (const chain of ['eth','arb','monad','plasma']) f.gho[chain].gsms.forEach(g => g.cash = 30e6 * (1-x)); },
  ];
  for (const path of paths) {
    const f = fixture(); let prev = -1;
    for (let i = 0; i <= 1000; i++) {
      path(f, i/1000);
      const { score } = evaluate(f);
      assert.ok(Number.isInteger(score) && score >= prev && score <= 100);
      prev = score;
    }
    assert.ok(prev >= 70);
  }
});

test('stress: 100k deterministic mixed scenarios and 100k events (local only)', () => {
  const f = fixture();
  let seed = 42;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2**32;
  for (let i = 0; i < 100000; i++) {
    f.live.vault.assets = (98 + rand() * 5) * 1e6;
    f.gho.market.usd = .97 + rand() * .04;
    f.gho.eth.hf = .98 + rand() * .3;
    f.live.closed = rand() < .05 ? ['target'] : [];
    f.live.bucket.available = BigInt(Math.floor(rand() * 101));
    const x = evaluate(f);
    assert.ok(Number.isInteger(x.score) && x.score >= 0 && x.score <= 100);
    if (f.live.closed.length || f.live.vault.assets < 99e6) assert.equal(x.score, 100);
    if (f.gho.market.usd <= .99 || f.gho.eth.hf <= 1) assert.ok(x.score >= 75);
    if (f.live.vault.assets <= 100e6) assert.ok(x.score >= 50);
  }
  const many = fixture();
  many.state.risks = Array.from({length: 100000}, (_, i) => ({ts: now - i, sev: i === 86400 ? 'high' : 'mid'}));
  assert.equal(evaluate(many).score, 80);
});

test('ABI replay: partial closure still raises alarm, IOU is counted once, bucket refills at block time', async () => {
  const f = fixture(), ray = 10n ** 27n;
  const encode = (...values) => '0x' + values.map(x => BigInt(x).toString(16).padStart(64, '0')).join('');
  let checks = 0;
  const rpc = { ethCall: async (to, data) => {
    switch (data.slice(0, 10)) {
      case '0xa5665ecc': return encode(100n*ray, 2n*ray, 50n*ray, now - 5);
      case '0xa166aa89':
        if (++checks === 1) throw Error('one target offline');
        return encode(checks === 2 ? 1 : 0);
      case '0xa3f685f9': return encode('0x5a77d1d6290e7375617e3e2e59f2d5ea652a2d46');
      case '0x022f3159': return encode(101n*ray);
      case '0x1c420aaa': return encode(100n*ray);
      case '0xd49cfaa3': return encode(94n*ray);
      case '0x18160ddd': return encode(98n*ray);
      case '0xfdab0f00': return encode(10n**18n);
      default: throw Error('unexpected call');
    }
  }};
  f.live = await liveStatus(rpc, f.state.head);
  assert.deepEqual(f.live.vault, {assets:101, obligations:100, principal:96, gho:1});
  assert.equal(f.live.bucket.available, 60n*ray);
  assert.equal(f.live.closed.length, 1);
  assert.equal(evaluate(f).score, 100);
  assert.ok(evaluate(f).missing.length);
});

test('build-time replay: out-of-order RPC batch replies, quote failover and scaling', async t => {
  const sampleTs = Math.floor(Date.now()/1000);
  const word = x => BigInt(x).toString(16).padStart(64, '0');
  t.mock.method(globalThis, 'fetch', async (url, { body }) => {
    if (url.includes('api.coingecko')) return Response.json({gho:{usd:1,last_updated_at:sampleTs-7200}});
    if (url.includes('coins.llama')) return Response.json({coins:{'coingecko:gho':{price:.99,timestamp:sampleTs}}});
    const chain = url.includes('monad') ? 143 : url.includes('plasma') ? 9745 : url.includes('arb') ? 42161 : 1;
    return Response.json(JSON.parse(body).reverse().map(({id, method, params}) => {
      if (method === 'eth_chainId') return { id, result: '0x'+chain.toString(16) };
      if (method === 'eth_getBlockByNumber') return { id, result: { number:'0x32', timestamp:'0x'+sampleTs.toString(16) } };
      assert.equal(params[1], '0x32');
      const selector = params[0].data.slice(0,10);
      const encoded = selector === '0xbf92857c' ? word(0).repeat(5)+word(12n*10n**17n) :
        selector === '0x10ce0516' ? word(1) : selector === '0xce96cb77' ? word(25e12) : word(30n*10n**24n);
      return { id, result:'0x'+encoded };
    }));
  });
  const g = await collectGho();
  assert.equal(g.market.usd, .99);
  assert.equal(g.eth.hf, 1.2);
  assert.deepEqual(g.eth.gsms[0], {asset:'USDC', open:true, used:30e6, cash:25e6});
  assert.equal(Object.keys(g).length, 5);
});
