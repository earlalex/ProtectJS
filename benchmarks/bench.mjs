/**
 * ProtectJS v3.0.0 — Reproducible Performance Benchmark Suite
 * Compares ProtectJS v3 (fast Zero-Proxy mode, pre-compiled validators, Zero-Proxy signals)
 * against v2-style dynamic Proxy traps, React-style immutable VDOM reconciliation, and
 * Svelte/Vue-style Proxy reactive state loops.
 *
 * Run: `npm run bench`
 */
import { performance } from 'node:perf_hooks';
import __Protect__, {
  compileSchema,
  createSignal,
  createReactiveStore,
} from '../src/protect.js';

function bench(label, iterations, fn) {
  // Warm up V8 TurboFan JIT proportionally to iteration count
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
      `  ${r.label.padEnd(46)} ${r.medianMs.toFixed(2).padStart(8)} ms | ${r.opsSec.toLocaleString().padStart(14)} ops/s | ${speedup.padStart(8)}`
    );
  }
}

// ============================================================================
// BENCHMARK 1: 1,000,000 Property Reads & Writes (Zero-Proxy vs Proxy)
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

// Naive v2-style ES6 Proxy walking prototype chain on every read/write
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
let sink = 0;
printTable(`1. Property Read + Write (${PROP_ITERS.toLocaleString()} ops)`, [
  bench('Naive v2-style ES6 Proxy (proto walk)', PROP_ITERS, (i) => { naiveProxy.count = i; sink += naiveProxy.count; }),
  bench('ProtectJS v3 (mode: "strict" optimized Proxy)', PROP_ITERS, (i) => { strictInst.count = i; sink += strictInst.count; }),
  bench('ProtectJS v3 (mode: "fast" Zero-Proxy)', PROP_ITERS, (i) => { fastInst.count = i; sink += fastInst.count; }),
  bench('ProtectJS v3 (mode: "off" stripped)', PROP_ITERS, (i) => { offInst.count = i; sink += offInst.count; }),
  bench('Raw Plain V8 Class Instance', PROP_ITERS, (i) => { rawInst.count = i; sink += rawInst.count; }),
]);

// ============================================================================
// BENCHMARK 2: 500,000 Contracted Method Calls (Pre-Compiled vs v2 Dynamic)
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
printTable(`2. Contracted Method Calls (${CALL_ITERS.toLocaleString()} ops)`, [
  bench('v2-style Dynamic String Split + Object.keys', CALL_ITERS, (i) => {
    const args = { userId: 'u_1', amount: i };
    v2DynamicValidate(v2Spec, args);
    sink += args.amount * 1.05;
  }),
  bench('ProtectJS v3 (mode: "strict" pre-compiled)', CALL_ITERS, (i) => {
    sink += strictBill.charge({ userId: 'u_1', amount: i });
  }),
  bench('ProtectJS v3 (mode: "fast" Zero-Proxy compiled)', CALL_ITERS, (i) => {
    sink += fastBill.charge({ userId: 'u_1', amount: i });
  }),
]);

// ============================================================================
// BENCHMARK 3: Reactive State + 10,000-Row List Update
// ProtectJS v3 Zero-Proxy Signals/Store vs React VDOM Diff vs Svelte/Vue Proxy State
// ============================================================================
const LIST_SIZE = 10_000;
const UPDATES = 500;

// Model A: React-style immutable array clone + Virtual DOM tree diffing
function runReactStyleCycle() {
  let state = Array.from({ length: LIST_SIZE }, (_, id) => ({ id, label: `Item ${id}`, score: id }));
  let vdom = state.map((row) => ({ type: 'li', key: row.id, props: { text: `${row.label}:${row.score}` } }));
  let domNodes = state.map((row) => ({ textContent: `${row.label}:${row.score}` }));

  for (let u = 0; u < UPDATES; u++) {
    const idx = (u * 17) % LIST_SIZE;
    // React immutable state update
    state = state.map((r, i) => (i === idx ? { ...r, score: r.score + 1 } : r));
    // React render -> rebuild virtual tree & reconcile
    const nextVdom = state.map((row) => ({ type: 'li', key: row.id, props: { text: `${row.label}:${row.score}` } }));
    for (let i = 0; i < LIST_SIZE; i++) {
      if (nextVdom[i].props.text !== vdom[i].props.text) {
        domNodes[i].textContent = nextVdom[i].props.text;
      }
    }
    vdom = nextVdom;
  }
  return domNodes[0].textContent.length;
}

// Model B: Svelte 5 / Vue 3 style Proxy-wrapped reactive array/items + effect tracker
function runProxyReactiveCycle() {
  const subs = new Map();
  let activeEffect = null;
  const domNodes = Array.from({ length: LIST_SIZE }, () => ({ textContent: '' }));
  const rows = Array.from({ length: LIST_SIZE }, (_, id) => {
    const raw = { id, label: `Item ${id}`, score: id };
    const rowSubs = new Set();
    subs.set(id, rowSubs);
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
    const effect = () => {
      domNodes[i].textContent = `${rows[i].label}:${rows[i].score}`;
    };
    activeEffect = effect;
    effect();
    activeEffect = null;
  }

  for (let u = 0; u < UPDATES; u++) {
    const idx = (u * 17) % LIST_SIZE;
    rows[idx].score += 1;
  }
  return domNodes[0].textContent.length;
}

// Model C: ProtectJS v3 Zero-Proxy Fine-Grained Typed Signals (Direct Slot Patching)
function runProtectV3SignalCycle() {
  const domNodes = Array.from({ length: LIST_SIZE }, () => ({ textContent: '' }));
  const signals = new Array(LIST_SIZE);
  for (let i = 0; i < LIST_SIZE; i++) {
    const label = `Item ${i}`;
    const sig = createSignal(i, 'number');
    domNodes[i].textContent = `${label}:${i}`;
    sig.subscribe((next) => {
      domNodes[i].textContent = `${label}:${next}`;
    });
    signals[i] = sig;
  }

  for (let u = 0; u < UPDATES; u++) {
    const idx = (u * 17) % LIST_SIZE;
    signals[idx].set(signals[idx].peek() + 1);
  }
  return domNodes[0].textContent.length;
}

printTable(`3. 10,000-Row List + ${UPDATES} Reactive Updates (Full Lifecycle)`, [
  bench('React-style Immutable State + VDOM Reconciliation', 3, () => { sink += runReactStyleCycle(); }),
  bench('Svelte/Vue-style Proxy Reactive Signals', 3, () => { sink += runProxyReactiveCycle(); }),
  bench('ProtectJS v3 Zero-Proxy Typed Signals', 3, () => { sink += runProtectV3SignalCycle(); }),
]);

// ============================================================================
// BENCHMARK 4: 200,000 API Boundary Validations
// ============================================================================
const apiSchema = {
  id: 'string|number',
  email: 'string',
  age: 'number?',
  tags: 'string[]',
  meta: { role: 'string', active: 'boolean' },
};
const validateApi = compileSchema(apiSchema, 'ApiUser');
const samplePayload = {
  id: 1042,
  email: 'dev@protectjs.dev',
  age: 32,
  tags: ['admin', 'verified'],
  meta: { role: 'owner', active: true },
};

const BOUNDARY_ITERS = 200_000;
printTable(`4. Boundary Schema Validation (${BOUNDARY_ITERS.toLocaleString()} ops)`, [
  bench('ProtectJS v3 Pre-Compiled Nested Boundary Schema', BOUNDARY_ITERS, () => {
    const res = validateApi(samplePayload);
    if (res.ok) sink += 1;
  }),
]);

// Prevent dead-code elimination
if (sink === -1) console.log(sink);
