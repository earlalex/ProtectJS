# ProtectJS v3.1.0

**Hyper-fast, zero-dependency runtime Design-by-Contract, Composable Boundary Validation, Zero-Proxy Access Control, and Fine-Grained Reactive Signals for JavaScript & TypeScript.**

ProtectJS v3.1.0 is modular, cleanly tree-shakeable (`protectjs/boundary`, `protectjs/signals`, `protectjs/noop`), and hardened for real-world production architectures: **Zero-Proxy public slots with real `WeakMap`-backed `__` access guards (`44M+ ops/s`, monomorphic & megamorphic)**, **multi-level protected inheritance (`GrandChild extends Child extends Base`)**, **composable boundary schemas (`arrayOf`, `discriminatedUnion`, `lazy`, `refine`, `email`, `range`)**, **full recursive TypeScript inference**, and **Zero-Proxy typed signals + derived `createComputed`**.

---

## Benchmarks (`npm run bench`, Node 22 V8)

All reactive list benchmarks separate **Initial Mount** from **Steady-State Updates** and execute **identical per-update work** (reading `label` + `score` and updating the target node), alongside 6-shape megamorphic tests:

| Workload | Baseline / Comparison | ProtectJS v3.1.0 | Speedup |
| :--- | :--- | :--- | :--- |
| **1A. Monomorphic Property Read+Write (1M)** | Naive ES6 Proxy: `105.3 ms` (`9.5M ops/s`) | `mode: 'fast'` (Zero-Proxy + real `__` guards): **`22.5 ms`** (`44.5M ops/s`) | **4.68x faster** |
| **1B. Megamorphic 6-Shape Read+Write (1M)** | `mode: 'strict'` Proxy: `100.1 ms` (`10.0M ops/s`) | `mode: 'fast'` megamorphic: **`22.1 ms`** (`45.3M ops/s`) vs Raw V8 `19.0 ms` | **4.54x faster** (~raw V8) |
| **2. Alternating Union Method Calls (500k)** | Dynamic `.split()` + `Object.keys()`: `117.2 ms` | Pre-Compiled `mode: 'fast'`: **`56.8 ms`** (`8.8M ops/s`) | **2.06x faster** |
| **3A. Initial Mount — 10k Rows (20k signals)** | Vue-style Proxy: `16.57 ms` / Closure Signals: `14.29 ms` | ProtectJS v3.1 Typed Signals: **`6.14 ms`** | **2.70x** vs Proxy / **2.33x** vs Closures |
| **3B. Steady-State — 5k Row Patches (10k list)** | Vue-style Proxy: `7.62 ms`<br>Keyed/Memoized VDOM: `3.72 ms`<br>Untyped Closure Signals: `1.60 ms` | ProtectJS v3.1 Typed Signals (runtime-checked): **`1.17 ms`** | **6.51x** vs Proxy<br>**3.18x** vs Keyed VDOM<br>**1.37x** vs Untyped Closures |
| **3C. 2-Hop Computed Graph + 2 Subs (100k)** | — | `createSignal` + `createComputed`: **`9.05 ms`** (`11.0M ops/s`) | Zero Proxy / zero VDOM |
| **4. Complex Megamorphic Boundary (200k)** | — | `arrayOf` + `discriminatedUnion` + `email` + `range`: **`58.6 ms`** (`3.41M ops/s`) | Pre-compiled combinators |

> **Methodology note:** Benchmark 3B also includes a Naive Un-Memoized VDOM diff baseline (`114.3 ms` for 100 updates, ~`5,713 ms` extrapolated for 5,000 updates). Real browser DOM layout/paint work is outside JS runtime overhead.

Run the benchmark suite yourself:
```bash
npm run bench
```

---

## Install & Modular Subpaths (True Tree-Shaking)

```bash
npm install protectjs
```

| Entrypoint | Contents | Minified (Gzip) |
| :--- | :--- | :--- |
| `protectjs` | Full engine (`strict`, `fast`, `boundary`, `off`, AOP, combinators, signals, computed, store) | `11.26 KB` |
| `protectjs/boundary` | **Schema & boundary validation only** (`compileSchema`, `createBoundary`, combinators) — zero signals, zero class wrappers | `4.93 KB` |
| `protectjs/signals` | **Zero-Proxy reactivity only** (`createSignal`, `createComputed`, `createReactiveStore`) — zero class wrappers, zero schema compiler | `3.88 KB` |
| `protectjs/noop` | Zero-overhead production strip alias when TypeScript verifies internal code | `1.18 KB` |

---

## Quick Start

### 1. Zero-Proxy Fast Mode (Real `__` Guards) & Multi-Level Inheritance
```js
import __Protect__, { toPlain } from 'protectjs';

const BaseAccount = __Protect__(true, class BaseAccount {
  constructor(currency) {
    this.currency = currency;
    this.__apiKey = 'sk_live_hidden';
    this.__Interface__ = {
      charge: {
        __boundary: true,
        amount: 'number',
        userId: 'string|number',
        __return: 'number',
        __fallback: (_err, ctx) => (ctx.kind === 'params' ? 0 : -1),
      },
    };
  }
  charge({ amount }) { return amount * 1.05; }
}, { mode: 'fast', onViolation: 'warn' });

const VipAccount = __Protect__(false, class VipAccount extends BaseAccount {
  constructor(currency) {
    super(currency);
    this.__vipSecret = 'tier-1';
  }
  charge({ amount }) { return super.charge({ amount }) * 0.9; }
}, { mode: 'fast' });

const acct = new VipAccount('USD');
acct.charge({ amount: 100, userId: 'u_42' }); // 94.5
// External access to acct.__apiKey or acct.__vipSecret throws ReferenceError (even in fast mode!)
JSON.stringify(acct);                         // {"currency":"USD"}
structuredClone(toPlain(acct));               // { currency: "USD" }
```

> **`mode: 'fast'` encapsulation note:** Public data fields (`acct.currency`) remain raw V8 slots (zero Proxy). `__`-prefixed fields and methods are stored in a `WeakMap` vault behind an execution-context depth guard (`ReferenceError` externally, works inside sync & `async` methods). For strict isolation even during concurrent `await`s or against external callbacks passed into methods, use `mode: 'strict'` or native `#private` fields.

### 2. Composable Boundary Validation with Full TypeScript Inference (`protectjs/boundary`)
```ts
import {
  defineContract, createBoundary, literal, oneOf, arrayOf,
  optional, discriminatedUnion, email, range, type InferSchema,
} from 'protectjs/boundary';

const OrderSchema = defineContract({
  id: 'string|number',
  email: email(),
  status: oneOf(['pending', 'paid', 'refunded']),
  age: range(18, 120),
  items: arrayOf({ sku: 'string', qty: 'number' }),
  note: optional('string'),
  event: discriminatedUnion('kind', {
    click: { kind: literal('click'), x: 'number', y: 'number' },
    key: { kind: literal('key'), code: 'string' },
  }),
});

type OrderPayload = InferSchema<typeof OrderSchema>;
// Inferred with exact union types, optional `note?`, nested `items: { sku: string; qty: number }[]`,
// and narrowed discriminated union on `event.kind`!

export const handleOrder = createBoundary(
  OrderSchema,
  (data: OrderPayload) => ({ ok: true, id: data.id }),
  { onViolation: 'warn', fallback: { ok: false, id: 0 } }
);
```

### 3. Standalone Zero-Proxy Signals, Computed & Store (`protectjs/signals`)
```js
import { createSignal, createComputed, createReactiveStore } from 'protectjs/signals';

const price = createSignal(10, 'number');
const qty = createSignal(2, 'number');
const total = createComputed([price, qty], () => price.get() * qty.get(), 'number');
const unsub = total.subscribe((next, prev) => console.log(`${prev} -> ${next}`));
price.set(15); // 20 -> 30 (Zero Proxy traps, Zero VDOM diffing)
unsub();
total.dispose();

const appStore = createReactiveStore(
  { count: 0, theme: 'obsidian', __sessionToken: 'secret' },
  { count: 'number', theme: 'string' }
);

appStore.batch((s) => {
  s.set('count', 1);
  s.set('count', 2); // Subscribers notified once with final value
});
```

---

## Security Model (Read Before Shipping)

ProtectJS is an **in-process software architecture, Design-by-Contract, and runtime boundary validation tool**—not a browser DRM or client-side security boundary.

- **What ProtectJS guarantees:** Prevents accidental external mutation/reading of `__`-prefixed members across modules, enforces method/boundary contracts, prevents prototype tampering, and automatically redacts `__` fields from `JSON.stringify()`, `toPlain()`, and error messages.
- **What ProtectJS does NOT replace:** Anyone with browser DevTools can set breakpoints or inspect client memory. **Always enforce authentication, authorization, and business-critical validation on your server/edge functions.**

---

## Development & Contributing

```bash
npm install
npm run verify   # Builds ESM/CJS/IIFE/noop/boundary bundles, runs tsc --noEmit, and runs 30+ tests
npm run bench    # Runs the V8 performance benchmark suite
```

See [CONTRIBUTING.md](./CONTRIBUTING.md), [CHANGELOG.md](./CHANGELOG.md), and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md). Licensed under **MIT**.
