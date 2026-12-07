# Changelog

All notable changes to **ProtectJS** are documented in this file.

## [3.1.0] — 2026-12-07

### Code-Review Hardening & Architectural Upgrades
- **Clean Modular Tree-Shaking (`protectjs/boundary` & `protectjs/signals`):** Split the core into `src/shared.js`, `src/basic-validators.js`, `src/validators.js`, `src/signals.js`, and `src/protect.js`. `protectjs/boundary` (`4.93 KB` gzip) now ships zero signal or class-wrapper code; added standalone `protectjs/signals` (`3.88 KB` gzip) with `createSignal`, `createComputed`, and `createReactiveStore`.
- **Real `mode: 'fast'` Encapsulation Guarantees:** Replaced the unused write-only `WeakMap` snapshot with real `WeakMap`-backed non-enumerable accessors and an execution-context guard on `__` properties & prototype `__` methods, plus getter/setter contract enforcement in `fast` mode—blocking external `__` reads, overwrites, and calls (`ReferenceError`) while keeping public data slots 100% Zero-Proxy raw V8 (`44.5M ops/s` monomorphic, `45.3M ops/s` megamorphic).
- **Multi-Level Protected Inheritance (`GrandChild extends Child extends Base`):** Fixed premature Proxy wrapping / sealing during `super()` via `PROTECT_WRAPPERS` (`WeakSet`) deferred single-pass finalization, automatic parent-to-child `__Interface__` merging, zero double-Proxy overhead, and `__fallback` factory invocation (`(err, ctx) => fallback`).
- **Depth-Aware DSL Parser & Composable Schema Combinators:** Fixed `Promise<string|number>|null` and `(string|number)[]` parsing; added `literal`, `oneOf`, `arrayOf` (including arrays of nested object schemas), `optional`, `nullable`, `discriminatedUnion`, `lazy` (recursive schemas), `refine`, `pattern`, `range`, `minLength`, `maxLength`, and `email`.
- **Full Recursive TypeScript Inference (`types/index.d.ts`):** Upgraded `InferTypeDescriptor` and `InferSchema` to infer string unions, arbitrary typed arrays (`Date[]`, `(string|number)[]`), `Promise<T>`, optional `?` keys, all combinators, and standard `(v: unknown) => boolean` predicates with compile-time `AssertEqual` tests.
- **Hardened Apples-to-Apples Benchmark Suite (`benchmarks/bench.mjs`):** Added 6-shape megamorphic tests, separated Initial Mount vs. Steady-State Update timings with identical per-update work, added Keyed/Memoized VDOM & Untyped Closure Signal baselines, 2-hop `createComputed` graph benchmarks (`11.0M ops/s`), and complex megamorphic boundary validation (`3.41M ops/s`).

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
