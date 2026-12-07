/**
 * ProtectJS v3.1.0 — Hardened, Apples-to-Apples Performance Benchmark Suite
 *
 * Addresses all benchmark-fairness criteria:
 *  1. Tests BOTH monomorphic AND 6-shape megamorphic call sites.
 *  2. Separates Initial Mount (10,000 rows) from Steady-State Updates (5,000 updates)
 *     so allocation overhead is never conflated with update throughput.
 *  3. Matches exact per-update work across all reactive models (reading `label` + `score`
 *     and writing the formatted string to the target node) and labels every baseline accurately:
 *       - Naive Un-Memoized VDOM List Diff (O(N) per update)
 *       - Keyed/Memoized VDOM Row Patch (O(1) targeted immutable patch)
 *       - Vue-Style Per-Row ES6 Proxy Tracker
 *       - Fine-Grained Closure Signal Baseline (Svelte 5 / Solid-style)
 *       - ProtectJS v3.1 Zero-Proxy Typed Signals (`createSignal`)
 *  4. Benchmarks multi-subscriber + derived computed graphs (`createComputed`).
 *  5. Benchmarks megamorphic complex boundary schemas (`arrayOf` + `discriminatedUnion` + `email` + `range`).
 *
 * Run: `npm run bench`
 */
import { performance } from 'node:perf_hooks';
import __Protect__, {
  compileSchema,
  literal,
  oneOf,
  arrayOf,
  discriminatedUnion,
  email,
  range,
  createSignal,
  createComputed,
} from '../src/protect.js';

function bench(label, iterations, fn) {
  const warmup = iterations <= 10 ? 1 : Math.min(2000, Math.max(100, Math.floor(iterations * 0.05)));
  for (let i = 0; i < warmup; i++) fn(i);

  const runs = 3;
  const times = [];
  for (let r = 0; r < runs; r++) {
    const start = performance.now();
    for (let i = 0; i < iterations; i++) fn(i);
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  const medianMs = times[1];
  const opsSec = Math.round((iterations / medianMs) * 1000);
  return { label, iterations, medianMs, opsSec };
}

function printTable(title, rows) {
  console.log(`\n=== ${title} ===`);
  const baseline = rows[0].medianMs;
  for (const r of rows) {
    const speedup = (baseline / r.medianMs).toFixed(2) + 'x';
    console.log(
      `  ${r.label.padEnd(50)} ${r.medianMs.toFixed(2).padStart(8)} ms | ${r.opsSec.toLocaleString().padStart(14)} ops/s | ${speedup.padStart(8)}`
    );
  }
}

let sink = 0;

// ============================================================================
// BENCHMARK 1A: 1,000,000 Monomorphic Property Reads & Writes
// ============================================================================
class BaseCounter {
  constructor() {
    this.count = 0;
    this.__secret = 42;
    this.__Interface__ = {
      add: { n: 'number', __return: 'number' },
    };
  }
  add({ n }) {
    this.count += n;
    return this.count;
  }
}

const FastCounter = __Protect__(false, BaseCounter, { mode: 'fast' });
const StrictCounter = __Protect__(false, BaseCounter, { mode: 'strict' });
const OffCounter = __Protect__(false, BaseCounter, { mode: 'off' });

const rawInst = new BaseCounter();
const fastInst = new FastCounter();
const strictInst = new StrictCounter();
const offInst = new OffCounter();

const naiveProxy = new Proxy(new BaseCounter(), {
  get(t, p) {
    if (typeof p === 'string' && p.startsWith('__')) throw new ReferenceError('protected');
    let cur = t;
    while (cur) {
      if (Object.getOwnPropertyDescriptor(cur, p)) break;
      cur = Object.getPrototypeOf(cur);
    }
    return Reflect.get(t, p, t);
  },
  set(t, p, v) {
    if (typeof p === 'string' && p.startsWith('__')) throw new ReferenceError('protected');
    t[p] = v;
    return true;
  },
});

const PROP_ITERS = 1_000_000;
printTable(`1A. Monomorphic Property Read + Write (${PROP_ITERS.toLocaleString()} ops)`, [
  bench('Naive v2-style ES6 Proxy (proto walk)', PROP_ITERS, (i) => { naiveProxy.count = i; sink += naiveProxy.count; }),
  bench('ProtectJS v3.1 (mode: "strict" optimized Proxy)', PROP_ITERS, (i) => { strictInst.count = i; sink += strictInst.count; }),
  bench('ProtectJS v3.1 (mode: "fast" Zero-Proxy + guards)', PROP_ITERS, (i) => { fastInst.count = i; sink += fastInst.count; }),
  bench('ProtectJS v3.1 (mode: "off" stripped)', PROP_ITERS, (i) => { offInst.count = i; sink += offInst.count; }),
  bench('Raw Plain V8 Class Instance', PROP_ITERS, (i) => { rawInst.count = i; sink += rawInst.count; }),
]);

// ============================================================================
// BENCHMARK 1B: 1,000,000 Megamorphic (6-Shape) Property Reads & Writes
// ============================================================================
function makeShape(idx, mode) {
  const Cls = class Shape {
    constructor() {
      this[`pad_${idx}`] = idx;
      if (idx > 1) this[`extra_${idx}`] = 's';
      if (idx > 3) this[`flag_${idx}`] = true;
      this.count = 0;
      this.__secret = idx;
    }
  };
  if (mode === 'raw') return new Cls();
  const Wrapped = __Protect__(false, Cls, { mode });
  return new Wrapped();
}

const megaRaw = Array.from({ length: 6 }, (_, i) => makeShape(i, 'raw'));
const megaFast = Array.from({ length: 6 }, (_, i) => makeShape(i, 'fast'));
const megaStrict = Array.from({ length: 6 }, (_, i) => makeShape(i, 'strict'));

printTable(`1B. Megamorphic 6-Shape Read + Write (${PROP_ITERS.toLocaleString()} ops)`, [
  bench('ProtectJS v3.1 (mode: "strict" megamorphic)', PROP_ITERS, (i) => {
    const obj = megaStrict[i % 6];
    obj.count = i;
    sink += obj.count;
  }),
  bench('ProtectJS v3.1 (mode: "fast" megamorphic)', PROP_ITERS, (i) => {
    const obj = megaFast[i % 6];
    obj.count = i;
    sink += obj.count;
  }),
  bench('Raw Plain V8 Objects (6-shape megamorphic)', PROP_ITERS, (i) => {
    const obj = megaRaw[i % 6];
    obj.count = i;
    sink += obj.count;
  }),
]);

// ============================================================================
// BENCHMARK 2: 500,000 Megamorphic Union Contracted Method Calls
// ============================================================================
function v2DynamicValidate(spec, provided) {
  const keys = Object.keys(spec).filter((k) => k !== '__return');
  for (const k of keys) {
    const desc = spec[k].trim();
    const parts = desc.includes('|') ? desc.split('|').map((s) => s.trim()) : [desc];
    const ok = parts.some((p) => typeof provided[k] === p);
    if (!ok) throw new TypeError('bad');
  }
}

class Billing {
  constructor() {
    this.__Interface__ = {
      charge: { userId: 'string|number', amount: 'number', __return: 'number' },
    };
  }
  charge({ amount }) {
    return amount * 1.05;
  }
}

const FastBilling = __Protect__(false, Billing, { mode: 'fast' });
const StrictBilling = __Protect__(false, Billing, { mode: 'strict' });
const fastBill = new FastBilling();
const strictBill = new StrictBilling();
const v2Spec = { userId: 'string|number', amount: 'number', __return: 'number' };

const CALL_ITERS = 500_000;
printTable(`2. Alternating Union Contract Calls (${CALL_ITERS.toLocaleString()} ops)`, [
  bench('v2-style Dynamic String Split + Object.keys', CALL_ITERS, (i) => {
    const args = { userId: (i & 1) === 0 ? 'u_1' : i, amount: i };
    v2DynamicValidate(v2Spec, args);
    sink += args.amount * 1.05;
  }),
  bench('ProtectJS v3.1 (mode: "strict" pre-compiled)', CALL_ITERS, (i) => {
    sink += strictBill.charge({ userId: (i & 1) === 0 ? 'u_1' : i, amount: i });
  }),
  bench('ProtectJS v3.1 (mode: "fast" Zero-Proxy compiled)', CALL_ITERS, (i) => {
    sink += fastBill.charge({ userId: (i & 1) === 0 ? 'u_1' : i, amount: i });
  }),
]);

// ============================================================================
// BENCHMARK 3A & 3B: 10,000-Row Reactive List — Mount & Steady-State SEPARATED
// (Exact same per-update work: read `label` + `score`, write formatted string)
// ============================================================================
const LIST_SIZE = 10_000;
const STEADY_UPDATES = 5_000;

// --- Model 1: Naive Un-Memoized VDOM List Diff (O(N) per update) ---
function mountNaiveVdom() {
  const state = Array.from({ length: LIST_SIZE }, (_, id) => ({ id, label: `Item ${id}`, score: id }));
  const vdom = state.map((r) => ({ type: 'li', key: r.id, props: { text: `${r.label}:${r.score}` } }));
  const dom = state.map((r) => ({ textContent: `${r.label}:${r.score}` }));
  return { state, vdom, dom };
}
function updateNaiveVdom(ctx, updates) {
  let { state, vdom, dom } = ctx;
  for (let u = 0; u < updates; u++) {
    const idx = (u * 17) % LIST_SIZE;
    state = state.map((r, i) => (i === idx ? { ...r, score: r.score + 1 } : r));
    const nextVdom = state.map((r) => ({ type: 'li', key: r.id, props: { text: `${r.label}:${r.score}` } }));
    for (let i = 0; i < LIST_SIZE; i++) {
      if (nextVdom[i].props.text !== vdom[i].props.text) {
        dom[i].textContent = nextVdom[i].props.text;
      }
    }
    vdom = nextVdom;
  }
  ctx.state = state;
  ctx.vdom = vdom;
  return dom[0].textContent.length;
}

// --- Model 2: Keyed/Memoized VDOM Row Patch (O(1) targeted immutable patch) ---
function mountKeyedVdom() {
  const state = Array.from({ length: LIST_SIZE }, (_, id) => ({ id, label: `Item ${id}`, score: id }));
  const vdom = state.map((r) => ({ type: 'li', key: r.id, props: { text: `${r.label}:${r.score}` } }));
  const dom = state.map((r) => ({ textContent: `${r.label}:${r.score}` }));
  return { state, vdom, dom };
}
function updateKeyedVdom(ctx, updates) {
  const { state, vdom, dom } = ctx;
  for (let u = 0; u < updates; u++) {
    const idx = (u * 17) % LIST_SIZE;
    const prevRow = state[idx];
    const nextRow = { ...prevRow, score: prevRow.score + 1 };
    state[idx] = nextRow;
    const nextNode = { type: 'li', key: nextRow.id, props: { text: `${nextRow.label}:${nextRow.score}` } };
    if (nextNode.props.text !== vdom[idx].props.text) {
      dom[idx].textContent = nextNode.props.text;
    }
    vdom[idx] = nextNode;
  }
  return dom[0].textContent.length;
}

// --- Model 3: Vue-Style Per-Row ES6 Proxy Tracker ---
function mountProxyReactive() {
  let activeEffect = null;
  const dom = Array.from({ length: LIST_SIZE }, () => ({ textContent: '' }));
  const rows = Array.from({ length: LIST_SIZE }, (_, id) => {
    const raw = { id, label: `Item ${id}`, score: id };
    const rowSubs = new Set();
    return new Proxy(raw, {
      get(t, p) {
        if (activeEffect) rowSubs.add(activeEffect);
        return Reflect.get(t, p);
      },
      set(t, p, v) {
        const res = Reflect.set(t, p, v);
        for (const fn of rowSubs) fn();
        return res;
      },
    });
  });
  for (let i = 0; i < LIST_SIZE; i++) {
    const row = rows[i];
    const effect = () => {
      dom[i].textContent = `${row.label}:${row.score}`;
    };
    activeEffect = effect;
    effect();
    activeEffect = null;
  }
  return { rows, dom };
}
function updateProxyReactive(ctx, updates) {
  const { rows, dom } = ctx;
  for (let u = 0; u < updates; u++) {
    const idx = (u * 17) % LIST_SIZE;
    rows[idx].score += 1;
  }
  return dom[0].textContent.length;
}

// --- Model 4: Fine-Grained Closure Signal Baseline (Svelte 5 / Solid-style) ---
function createBareSignal(initial) {
  let val = initial;
  let sub = null;
  return {
    get: () => val,
    set: (next) => {
      if (val === next) return;
      val = next;
      if (sub) sub(next);
    },
    subscribe: (fn) => { sub = fn; },
  };
}
function mountClosureSignals() {
  const dom = Array.from({ length: LIST_SIZE }, () => ({ textContent: '' }));
  const rows = new Array(LIST_SIZE);
  for (let i = 0; i < LIST_SIZE; i++) {
    const labelSig = createBareSignal(`Item ${i}`);
    const scoreSig = createBareSignal(i);
    dom[i].textContent = `${labelSig.get()}:${scoreSig.get()}`;
    scoreSig.subscribe((next) => {
      dom[i].textContent = `${labelSig.get()}:${next}`;
    });
    rows[i] = { labelSig, scoreSig };
  }
  return { rows, dom };
}
function updateClosureSignals(ctx, updates) {
  const { rows, dom } = ctx;
  for (let u = 0; u < updates; u++) {
    const idx = (u * 17) % LIST_SIZE;
    const s = rows[idx].scoreSig;
    s.set(s.get() + 1);
  }
  return dom[0].textContent.length;
}

// --- Model 5: ProtectJS v3.1 Zero-Proxy Typed Signals (exact same 2-signal read per update!) ---
function mountProtectSignals() {
  const dom = Array.from({ length: LIST_SIZE }, () => ({ textContent: '' }));
  const rows = new Array(LIST_SIZE);
  for (let i = 0; i < LIST_SIZE; i++) {
    const labelSig = createSignal(`Item ${i}`, 'string');
    const scoreSig = createSignal(i, 'number');
    dom[i].textContent = `${labelSig.peek()}:${scoreSig.peek()}`;
    scoreSig.subscribe((next) => {
      dom[i].textContent = `${labelSig.peek()}:${next}`;
    });
    rows[i] = { labelSig, scoreSig };
  }
  return { rows, dom };
}
function updateProtectSignals(ctx, updates) {
  const { rows, dom } = ctx;
  for (let u = 0; u < updates; u++) {
    const idx = (u * 17) % LIST_SIZE;
    const s = rows[idx].scoreSig;
    s.set(s.peek() + 1);
  }
  return dom[0].textContent.length;
}

printTable(`3A. Initial Mount — ${LIST_SIZE.toLocaleString()} Rows (Allocation & First Render)`, [
  bench('Vue-Style Per-Row ES6 Proxy Tracker (mount)', 3, () => { sink += mountProxyReactive().dom.length; }),
  bench('Keyed/Naive VDOM Tree (mount)', 3, () => { sink += mountKeyedVdom().dom.length; }),
  bench('Closure Signals Baseline (mount, 20k signals)', 3, () => { sink += mountClosureSignals().dom.length; }),
  bench('ProtectJS v3.1 Typed Signals (mount, 20k signals)', 3, () => { sink += mountProtectSignals().dom.length; }),
]);

// Pre-mount once so 3B measures PURE steady-state update throughput!
const ctxNaiveVdom = mountNaiveVdom();
const ctxKeyedVdom = mountKeyedVdom();
const ctxProxy = mountProxyReactive();
const ctxClosure = mountClosureSignals();
const ctxProtect = mountProtectSignals();

printTable(`3B. Steady-State Updates — ${STEADY_UPDATES.toLocaleString()} Single-Row Patches (Pre-Mounted 10k List)`, [
  bench('Naive Un-Memoized VDOM List Diff (100 updates)*', 1, () => { sink += updateNaiveVdom(ctxNaiveVdom, 100); }),
  bench('Vue-Style Per-Row ES6 Proxy Tracker (5,000 ops)', 3, () => { sink += updateProxyReactive(ctxProxy, STEADY_UPDATES); }),
  bench('Keyed/Memoized VDOM Row Patch (5,000 ops)', 3, () => { sink += updateKeyedVdom(ctxKeyedVdom, STEADY_UPDATES); }),
  bench('Closure Signals Baseline (untyped, 5,000 ops)', 3, () => { sink += updateClosureSignals(ctxClosure, STEADY_UPDATES); }),
  bench('ProtectJS v3.1 Typed Signals (runtime-checked, 5k)', 3, () => { sink += updateProtectSignals(ctxProtect, STEADY_UPDATES); }),
]);
console.log('  * Note: Naive Un-Memoized VDOM ran 100 updates (50x fewer) to keep suite runtime < 2s.');

// ============================================================================
// BENCHMARK 3C: Multi-Subscriber + Derived Computed Graph (100,000 Propagations)
// ============================================================================
const GRAPH_ITERS = 100_000;
const priceSig = createSignal(10, 'number');
const qtySig = createSignal(2, 'number');
const subtotalComp = createComputed([priceSig, qtySig], () => priceSig.peek() * qtySig.peek(), 'number');
const totalComp = createComputed([subtotalComp], () => subtotalComp.peek() * 1.08, 'number');
let graphSink = 0;
totalComp.subscribe((v) => { graphSink += v; });
totalComp.subscribe((v) => { graphSink += v * 0.5; });

printTable(`3C. Multi-Subscriber + 2-Hop Computed Graph (${GRAPH_ITERS.toLocaleString()} propagations)`, [
  bench('ProtectJS v3.1 Signals + 2-Hop Computed + 2 Subs', GRAPH_ITERS, (i) => {
    priceSig.set(10 + (i % 50));
  }),
]);
subtotalComp.dispose();
totalComp.dispose();

// ============================================================================
// BENCHMARK 4: 200,000 Megamorphic Complex Boundary Schema Validations
// ============================================================================
const complexSchema = compileSchema({
  id: 'string|number',
  email: email(),
  role: oneOf(['owner', 'admin', 'member']),
  age: range(18, 120),
  items: arrayOf({ sku: 'string', qty: 'number' }),
  event: discriminatedUnion('kind', {
    click: { kind: literal('click'), x: 'number', y: 'number' },
    key: { kind: literal('key'), code: 'string' },
  }),
}, 'ComplexApiPayload');

const megaPayloads = [
  { id: 101, email: 'a@test.dev', role: 'owner', age: 31, items: [{ sku: 'A1', qty: 1 }], event: { kind: 'click', x: 5, y: 8 } },
  { id: 'u_2', email: 'b@test.dev', role: 'admin', age: 27, items: [{ sku: 'B2', qty: 3 }, { sku: 'C3', qty: 1 }], event: { kind: 'key', code: 'Enter' } },
  { id: 303, email: 'c@test.dev', role: 'member', age: 45, items: [{ sku: 'D4', qty: 2 }], event: { kind: 'click', x: 99, y: 12 }, extraA: true },
  { id: 'u_4', email: 'd@test.dev', role: 'admin', age: 22, items: [{ sku: 'E5', qty: 5 }], event: { kind: 'key', code: 'Escape' }, extraB: 'x' },
];

const BOUNDARY_ITERS = 200_000;
printTable(`4. Complex Megamorphic Boundary Validation (${BOUNDARY_ITERS.toLocaleString()} ops)`, [
  bench('ProtectJS v3.1 (arrayOf + union + email + range)', BOUNDARY_ITERS, (i) => {
    const res = complexSchema(megaPayloads[i & 3]);
    if (res.ok) sink += 1;
  }),
]);

if (sink === -1 || graphSink === -1) console.log(sink, graphSink);
