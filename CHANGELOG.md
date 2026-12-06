# Changelog

All notable changes to **ProtectJS** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0] - 2026-12-06

### Added
- **Universal Runtime Support:** Replaced hardcoded `window.__Protect__` with `globalThis.__Protect__` and clean ES Module exports (`export function __Protect__`, `export default __Protect__`, `export const VERSION`) for Browsers, Node.js, Bun, Deno, and Web Workers.
- **Commercial Packaging & Build Pipeline:** Added `package.json` with ESM (`dist/protect.esm.js`), CommonJS (`dist/protect.cjs`), and minified browser IIFE (`dist/protect.min.js`, synced to `js/protect.min.js`) builds with source maps via `esbuild`.
- **TypeScript Definitions:** Added complete, strict TypeScript declarations (`types/index.d.ts`) including `ProtectInterfaceSchema`, `ProtectMethodContract`, `ProtectTypeDescriptor`, and `globalThis`/`Window` augmentations.
- **Rich Runtime Type System:** Added support for built-in constructors (`Array`, `Date`, `RegExp`, `Map`, `Set`, `Promise`, `Error`), custom classes via `instanceof`, union types (`'string|number'`, `['string', 'null']`), optional shorthand (`'string?'`), strict `null` vs `object` vs `undefined` distinction, and `NaN` / `Invalid Date` rejection.
- **Async & Promise Contracts:** Full support for `async` methods, `Promise` / `'Promise<T>'` / `{ resolves: Class }` return validation, `async __before` hooks, and post-`await` access to `this.__` protected members.
- **Modern Class Features:** Proper `this` binding for getters, setters, static methods/properties, static `__` protection, Symbol keys (`Symbol.iterator`, etc.), built-in `Object.prototype` methods, and native `#private` class fields.
- **Security & Immutability Hardening:**
  - True inheritance locking (`__Protect__(false, Class)` blocks `extends` via `construct` trap + `newTarget` enforcement).
  - Deep snapshotting and freezing of `this.__Interface__` at instantiation time with fail-fast schema validation.
  - Complete hiding of `__` keys from `Object.keys()`, `Object.getOwnPropertyNames()`, `Reflect.ownKeys()`, `in`, and `Object.getOwnPropertyDescriptor()` without Proxy invariant violations.
  - Prototype chain lock (`Object.setPrototypeOf` blocked on instances and wrapped classes).
  - Safe, non-leaking error messages (report types only; never interpolate raw input values).
- **Zero-Dependency Test Suite:** Added comprehensive `node:test` + `node:assert`, CommonJS, `node:vm` cross-realm, and TypeScript verification suites.
- **Interactive Landing Page & Playground:** Upgraded `index.html`, `css/style.css`, and `js/script.js` with self-contained syntax highlighting, zero broken assets, fixed copy/HTML markup, and a live "Try ProtectJS Live" interactive sandbox.

### Fixed
- Fixed `__after` hook never being wired up or invoked in v1.0.0.
- Fixed constructor arguments being silently dropped (`super()` -> `super(...args)`).
- Fixed empty strings (`""`) and empty arrays (`[]`) being falsely rejected by `.length === 0` checks.
- Fixed `null` throwing raw `TypeError` when checking `.length`.
- Fixed `instanceof` checks failing because constructor `typeof` is `'function'`, not `'object'`.
- Fixed missing required named arguments not being caught during parameter validation.
- Fixed non-browser environments crashing on `window`, `document.title`, and `btoa`.
- Fixed cross-realm plain object detection (e.g., `node:vm` and `<iframe>` contexts).
- Fixed invalid HTML nesting (`<code><pre>`), broken `enlighterjs` references, missing closing brace in hero code sample, and documentation typos.

## [1.0.0] - 2021-05-01

### Added
- Initial prototype release of `window.__Protect__` class wrapper with basic `__` property protection, primitive type checking, `__before` hook, and `__Debug__` console logging.
