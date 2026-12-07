# Changelog

All notable changes to **ProtectJS** are documented in this file.

## [3.0.0] — 2026-12-07

### Performance & Engine Overhaul
- **Pre-Compiled Monomorphic Validators (`compileValidator`):** Compiles every type descriptor once into a cached predicate function—eliminating per-call `.trim()`, `.split('|')`, regex matching, and `Object.keys()` allocations.
- **Zero-Proxy `mode: 'fast'` Engine:** Eliminates ES6 `Proxy` overhead on instances via `WeakMap` vaults + non-enumerable `__` backing + `Object.seal()`, achieving **88.2M property ops/s** (**9.4x faster** than ES6 Proxy, near raw V8) with native `structuredClone()`, `JSON.stringify()`, and framework compatibility.
- **Optimized `mode: 'strict'` Proxy Traps:** Pre-scans prototype/own getters & setters once at instantiation (`accessorMap`), making even strict Proxy mode **1.5x faster** than naive ES6 Proxy traps.
- **Zero-Closure Typed Signals & Reactive Store (`createSignal`, `createReactiveStore`):** Prototype-backed monomorphic signals with batching and optional runtime type checks—completing 10,000-row reactive updates in **6.46 ms** (**249x faster** than React-style immutable VDOM diffing and **3.4x faster** than Proxy-based reactive signals).

### Boundary-First Architecture & Production Ergonomics
- **Boundary-Only Mode (`mode: 'boundary'`) & Standalone Entry (`protectjs/boundary`):** Validates untrusted data once at API/form/storage boundaries (`compileSchema`, `validateBoundary`, `createBoundary`) without duplicating compile-time TypeScript checks.
- **Zero-Overhead Production Strip Entry (`protectjs/noop` — `0.90 KB` gzip):** Drop-in bundler alias for zero runtime cost when TypeScript verifies internal code.
- **Fail-Safe Production Violation Policies (`onViolation` + `__fallback`):** Supports `'throw'`, `'warn'`, `'silent'`, and custom telemetry callbacks so contract mismatches never force uncaught production crashes.
- **Serialization, Cloning & Framework Compatibility:** Automatic `toJSON()` (redacting `__` fields), `toPlain()` for `structuredClone()`, Vue 3 `__v_skip: true`, and safe `nodejs.util.inspect.custom`.
- **TypeScript Generic Inference (`defineContract` + `InferSchema<T>`):** Zero-duplication TypeScript inference directly from runtime contracts.
- **Positional Contract Support (`__params`, `__allowExtraArgs`):** Native compatibility with Foundation Framework contracts.
- **Reproducible Benchmark Suite (`benchmarks/bench.mjs` / `npm run bench`).**

## [2.0.0] — 2026-12-06

- Universal `globalThis.__Protect__` runtime compatibility (Browsers, Node.js, Bun, Deno, Web Workers).
- Full ESM (`dist/protect.esm.js`), CJS (`dist/protect.cjs`), and minified browser IIFE (`dist/protect.min.js`) packaging with TypeScript definitions (`types/index.d.ts`).
- Async/Promise return validation (`Promise<T>`), built-in constructors, union types, getters/setters, static members, `#private` compatibility, and 19 automated unit/integration tests.
