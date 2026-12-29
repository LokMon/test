// Builds the published site into _site/: syncs the chain, then writes the dashboard data into index.html.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { sync, newState, Rpc, liveStatus } from './engine.js';
import { collectGho } from './gho.mjs';

const LIVE = 'https://lokmon.github.io/test/data/snapshot.json';
const OUT = '_site';
const HEAD_LAG = 240;            // stay ~1 min behind the head: public nodes differ by a few blocks and may return partial logs there
const STEP = 1_000_000;          // progress is kept after every step, so a failure does not restart a long catch-up
const MAX_STALE_S = 6 * 3600;    // a failed sync only fails the run (and notifies the owner) once the data is this old

const usable = (s) => (s && s.v === newState().v && s.vault === newState().vault && s.head ? s : null);
async function published() {
  try { const r = await fetch(LIVE, { cache: 'no-store', signal: AbortSignal.timeout(20000) }); return r.ok ? usable(await r.json()) : null; }
  catch (e) { console.log(`published snapshot unavailable: ${e.message}`); return null; }
}
const committed = usable(JSON.parse(readFileSync('data/snapshot.json', 'utf8')));
const base = [await published(), committed].filter(Boolean).sort((a, b) => b.cursor - a.cursor)[0];
if (!base) throw new Error('no usable snapshot to start from');

const rpc = new Rpc();
let state = base, error = null, failures = 0, target = 0;
while (failures < 4) {
  try {
    target ||= Math.max(base.cursor, (await rpc.blockNumber()) - HEAD_LAG);
    const next = await sync(state, { rpc, maxBlock: Math.min(target, state.cursor + STEP) });
    for (const k of ['dep', 'depN', 'wd', 'wdN', 'addrs']) if (!(next.totals[k] >= state.totals[k])) throw new Error(`total ${k} went down`);
    state = next; error = null;
    if (state.cursor >= target) break;
  } catch (e) { error = e; failures++; console.log(`sync failed at block ${state.cursor}: ${e.message}`); await new Promise((r) => setTimeout(r, 5000 * failures)); }
}
const age = Math.round(Date.now() / 1000 - state.head.ts);
if (error) {
  if (age > MAX_STALE_S) throw error;
  console.log(`::warning::sync failed (${error.message}); republishing data from ${age}s ago`);
}
const [live, gho] = await Promise.all([liveStatus(rpc, state.head), collectGho()]);

// The address list is most of the snapshot and is only needed for syncing, so the page itself goes without it.
const { addr, ...view } = state;
const json = JSON.stringify({ state: view, live, gho }, (_, v) => (typeof v === 'bigint' ? String(v) : v)).replace(/</g, '\\u003c');
const engine = readFileSync('engine.js', 'utf8').replace(/^export \{.*\};?\s*$/gm, '').replace(/^export /gm, '');
let html = readFileSync('index.html', 'utf8');
const put = (from, to) => { if (html.split(from).length !== 2) throw new Error(`template marker not found once: ${from}`); html = html.replace(from, () => to); };
put('id="embedded">null<', `id="embedded">${json}<`);
put(html.match(/^import \{.*\} from '\.\/engine\.js';$/m)?.[0] ?? 'engine import', engine);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(`${OUT}/data`, { recursive: true });
writeFileSync(`${OUT}/index.html`, html);
writeFileSync(`${OUT}/data/gho.json`, JSON.stringify(gho));
writeFileSync(`${OUT}/data/snapshot.json`, JSON.stringify(state));
console.log(`block ${state.cursor}, ${age}s old, +${state.cursor - base.cursor} blocks, html ${html.length}B`, state.totals);
