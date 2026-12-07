# ProtectJS v3.0.0

**Hyper-fast, zero-dependency runtime Design-by-Contract, Boundary Validation, Zero-Proxy Access Control, and Fine-Grained Reactive State for JavaScript & TypeScript.**

ProtectJS v3.0.0 re-engineers runtime contract enforcement from the ground up to solve every classic critique of runtime type/access libraries—delivering **Zero-Proxy V8 native speed (`88M+ ops/s`)**, **Zero-Closure reactive signals that outperform React VDOM diffing (`249x`) and Proxy-based signals (`3.4x`)**, **boundary-only validation for TypeScript teams**, **fail-safe production error policies**, and a **`0.9 KB` gzipped `protectjs/noop` production strip entry**.

---

## Benchmarks (`npm run bench`, Node 22 V8)

| Workload | Baseline / Comparison | ProtectJS v3.0.0 | Speedup |
| :--- | :--- | :--- | :--- |
| **1,000,000 Property Read+Writes** | Naive ES6 Proxy: `106.7 ms` (`9.4M ops/s`) | `mode: 'fast'` Zero-Proxy: **`11.3 ms`** (`88.2M ops/s`) | **9.4x faster** (~raw V8) |
| **1,000,000 Property Read+Writes** | Naive ES6 Proxy: `106.7 ms` | `mode: 'strict'` Optimized Proxy: **`70.4 ms`** (`14.2M ops/s`) | **1.5x faster** |
| **500,000 Contracted Method Calls** | Dynamic `.split()` + `Object.keys()`: `109.5 ms` | Pre-Compiled `mode: 'fast'`: **`51.3 ms`** (`9.7M ops/s`) | **2.1x faster** |
| **10,000-Row List + 500 Reactive Updates** | React-style Immutable VDOM Diff: `1,610.4 ms` | Zero-Proxy Typed Signals: **`6.46 ms`** | **249x faster than React VDOM** |
| **10,000-Row List + 500 Reactive Updates** | Svelte/Vue-style Proxy Signals: `22.3 ms` | Zero-Proxy Typed Signals: **`6.46 ms`** | **3.4x faster than Proxy Signals** |
| **200,000 Nested API Boundary Checks** | — | `compileSchema()`: **`23.5 ms`** (`8.5M ops/s`) | Zero regex/split per call |

Run the benchmark suite yourself:
```bash
npm run bench
```

---

## How ProtectJS v3.0.0 Eliminates All 5 Classic Criticisms

| Critique | ProtectJS v3.0.0 Solution |
| :--- | :--- |
| **1. Redundant Overhead with TypeScript** | Use `mode: 'boundary'` (validates *only* `__boundary: true` entry methods), standalone `protectjs/boundary` (`4.7 KB` gzip), or alias `protectjs` → `protectjs/noop` (`0.9 KB` gzip) in production builds. |
| **2. Proxy & Wrapper Penalties** | Pre-compiled monomorphic validator functions (zero regex/split per call), **Zero-Proxy `mode: 'fast'`** (`Object.seal` + `WeakMap` vault at `88M ops/s`), and **Zero-Closure V8 prototype `createSignal()`** (`6.46 ms` for 10k rows). |
| **3. Friction with `#private`, Frameworks & Cloning** | Full native `#private` support; automatic `toJSON()` (redacting `__` fields); `toPlain(instance)` for `structuredClone()`; Vue 3 `__v_skip: true`; safe `nodejs.util.inspect.custom`; Zero-Proxy `fast` mode works natively with `structuredClone()`, Vue, Solid, and DevTools. |
| **4. Production Crashes & Custom DSL** | Configurable `onViolation`: `'throw'` (dev/test), `'warn'`, `'silent'`, or custom telemetry handler `(err, ctx) => fallback` + per-method `__fallback`. `defineContract()` + `InferSchema<T>` provides automatic TypeScript inference with zero duplicate `.d.ts` files. |
| **5. False Sense of Security** | Explicit, honest positioning (see **Security Model** below): ProtectJS provides **in-process architectural encapsulation, boundary validation, and secret redaction**—it is **not** browser DRM or a substitute for server-side authentication/authorization. |

---

## Install & Bundle Footprint

```bash
npm install protectjs
```

| Entrypoint | Use Case | Minified (Gzip) |
| :--- | :--- | :--- |
| `protectjs` | Full engine (`strict`, `fast`, `boundary`, `off`, AOP, signals, store, boundary validation) | `8.45 KB` |
| `protectjs/boundary` | Boundary validation (`compileSchema`, `createBoundary`) + Zero-Proxy Signals/Store (no class Proxy) | `4.70 KB` |
| `protectjs/noop` | Zero-overhead production strip alias when TypeScript verifies internal code | `0.90 KB` |

---

## Quick Start

### 1. Zero-Proxy Fast Mode & Fail-Safe Production Policy
```js
import __Protect__, { toPlain } from 'protectjs';

const BillingService = __Protect__(false, class BillingService {
  constructor() {
    this.currency = 'USD';
    this.__apiKey = 'sk_live_hidden';
    this.__Interface__ = {
      charge: {
        __boundary: true,
        amount: 'number',
        userId: 'string|number',
        __return: 'number',
        __fallback: 0,
      },
    };
  }

  charge({ amount }) {
    return amount * 1.05;
  }
}, {
  mode: 'fast', // Zero ES6 Proxy — native V8 property speed + structuredClone safe!
  onViolation: (err, ctx) => {
    // Report to Sentry/telemetry in production instead of crashing the user!
    console.warn('[Contract Violation]', ctx.kind, err.message);
  },
});

const billing = new BillingService();
billing.charge({ amount: 100, userId: 'u_42' }); // 105
JSON.stringify(billing);                          // {"currency":"USD"} (__apiKey redacted!)
structuredClone(toPlain(billing));                // { currency: "USD" }
```

### 2. Validate Once at System Boundaries (TypeScript-First)
```ts
import { defineContract, createBoundary, type InferSchema } from 'protectjs/boundary';

const SignupSchema = defineContract({
  id: 'string|number',
  email: 'string',
  tags: 'string[]',
  note: 'string?',
  profile: { age: 'number', verified: 'boolean' },
});

type SignupPayload = InferSchema<typeof SignupSchema>;

export const handleSignup = createBoundary(
  SignupSchema,
  (data: SignupPayload) => ({ ok: true, email: data.email.toLowerCase() }),
  { onViolation: 'warn', fallback: { ok: false, email: '' } }
);
```

### 3. Zero-Proxy Typed Signals & Batched Reactive Store
```js
import { createSignal, createReactiveStore } from 'protectjs/boundary';

const score = createSignal(0, 'number');
const unsub = score.subscribe((next, prev) => console.log(`${prev} -> ${next}`));
score.set(10); // O(1) monomorphic slot write — 0 Proxy traps, 0 VDOM diffing!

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
