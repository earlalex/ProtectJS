# ProtectJS

**Pledged to protect and serve JavaScript classes.**

[![Version](https://img.shields.io/badge/version-2.0.0-blue.svg)](#)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](./LICENSE)

**ProtectJS** is a lightweight, zero-dependency runtime **Design-by-Contract (DbC)** and **Aspect-Oriented Programming (AOP)** class wrapper (`__Protect__`) for JavaScript and TypeScript. It works identically across **Browsers, Node.js, Bun, Deno, and Web Workers** via ESM, CommonJS, and `globalThis.__Protect__`.

---

## Core Capabilities

1. **Instantiation & Inheritance Locks:** Enforces `new` keyword instantiation and locks class inheritance via `__Protect__(allowExtend, BaseClass)`.
2. **Protected (`__`) Encapsulation:** Blocks external read, write, deletion, and definition of `__`-prefixed properties and methods (including static `__` members) and hides them from `Object.keys()`, `Object.getOwnPropertyNames()`, `Reflect.ownKeys()`, `in`, and `for...in`.
3. **Runtime Type Contracts (`this.__Interface__`):** Validates named arguments, missing required parameters, extra undeclared parameters, return types, built-in constructors (`Array`, `Date`, `RegExp`, `Map`, `Set`, `Promise`, `Error`), custom classes via `instanceof`, union types (`'string|number'`, `['string', 'null']`), optional shorthand (`'string?'`), and wildcards (`'any'`, `'*'`).
4. **First-Class Async & Promise Contracts:** Validates `async` methods and `Promise<T>` resolved values (`'Promise'`, `'Promise<string>'`, `{ resolves: CustomClass }`) while preserving internal `this.__` access across `await` boundaries.
5. **Lifecycle Middleware Hooks (`__before` & `__after`):** Transform arguments before method execution (sync or async) and post-process validated return values afterward.
6. **Hardened Security & Modern JS Support:** Deeply freezes `this.__Interface__` on instantiation, blocks prototype chain tampering (`Object.setPrototypeOf`), supports getters, setters, static members, Symbols, and native `#private` class fields, and produces safe error messages that never leak raw secret values.
7. **Diagnostics (`this.__Debug__`):** Logs a clean, non-leaking structural summary of protected properties, methods, and interface contracts.

---

## Installation

### npm / pnpm / yarn / Bun

```bash
npm install protectjs
```

### ES Modules (Node.js, Bun, Deno, Bundlers)

```js
import __Protect__ from 'protectjs';
// or named import:
import { __Protect__, VERSION } from 'protectjs';
```

### CommonJS (Node.js)

```js
const { __Protect__ } = require('protectjs');
```

### Browser `<script>` Tag (CDN or Local)

```html
<script src="dist/protect.min.js"></script>
<script>
  // Available globally as `globalThis.__Protect__` / `__Protect__`
  const Vault = __Protect__(false, class Vault { /* ... */ });
</script>
```

---

## Quick Start

```js
import { __Protect__ } from 'protectjs';

const SecureVault = __Protect__(false, class SecureVault {
  #dispatchCount = 0;

  constructor() {
    this.__Debug__ = true;
    this.__secretKey = 'sk_live_protected_9f3c8a';

    this.__Interface__ = {
      dispatch: {
        message: 'string',
        priority: 'number',
        __before: (params) => ({ ...params, message: params.message.trim() }),
        __return: 'string',
        __after: (result) => `[SIGNED] ${result.toUpperCase()}`,
      },
      signPayload: {
        payload: 'string',
        __return: 'Promise<string>',
      },
    };
  }

  dispatch({ message, priority }) {
    this.#dispatchCount += 1;
    this.__audit(message);
    return `P${priority}: ${message} (#${this.#dispatchCount})`;
  }

  async signPayload({ payload }) {
    await Promise.resolve();
    return `${this.__secretKey.slice(0, 7)}***::${payload}`;
  }

  __audit(entry) {
    // Accessible internally via `this`, blocked from external callers
    return entry;
  }
});

const vault = new SecureVault();

vault.dispatch({ message: '  deploy v2  ', priority: 1 });
// => "[SIGNED] P1: DEPLOY V2 (#1)"

await vault.signPayload({ payload: 'release' });
// => "sk_live***::release"

vault.dispatch({ message: 123, priority: 1 });
// => throws TypeError: [ProtectJS] SecureVault.dispatch: argument "message" must be of type "string", received "number".

vault.__secretKey;
// => throws ReferenceError: [ProtectJS] Protected property or method "__secretKey" on "SecureVault" cannot be accessed...

class Rogue extends SecureVault {}
new Rogue();
// => throws TypeError: [ProtectJS] Class "SecureVault" is locked and cannot be extended.
```

---

## API Reference

### `__Protect__(allowExtend, BaseClass)`

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `allowExtend` | `boolean` | `false` | When `false`, blocks subclassing (`extends`) and prevents adding/deleting instance properties. When `true`, allows `extends` while preserving parent `__` protections and `__Interface__` contracts. |
| `BaseClass` | `ClassConstructor` | *(required)* | Any ES6 `class` or constructible function. |

Returns a wrapped class constructor enforcing `new`, inheritance policy, static `__` protection, and instance Proxy traps.

---

### `this.__Interface__` Schema

Define `this.__Interface__` inside your class `constructor()`. ProtectJS validates and deeply freezes a private snapshot of the schema at instantiation time (fail-fast on invalid schemas or hook types).

#### Supported Type Descriptors

| Descriptor | Example | Behavior |
| :--- | :--- | :--- |
| Primitives | `'string'`, `'number'`, `'boolean'`, `'bigint'`, `'symbol'`, `'function'`, `'object'`, `'null'`, `'undefined'` | Strict distinction: `null` does **not** match `'object'`; `NaN` does **not** match `'number'`; empty strings `""` and `0` pass. |
| Wildcards | `'any'`, `'*'` | Matches any value, including `null` and `undefined`. |
| Built-in Constructors | `Array`, `Date`, `RegExp`, `Map`, `Set`, `Promise`, `Error` (or string names `'Array'`, `'Date'`, etc.) | Uses `Array.isArray`, `instanceof`, and rejects `Invalid Date`. |
| Custom Classes | `UserModel`, `Order` | Enforces `value instanceof CustomClass`. |
| Union Types | `'string|number'`, `'string \| null'`, `['string', 'number']`, `[UserModel, 'null']` | Passes if any union member matches. |
| Optional Shorthand | `'string?'`, `'number?'` | Equivalent to `'string|undefined'`. |
| Promise Contracts | `'Promise'`, `Promise`, `'Promise<string>'`, `'Promise<number|null>'`, `{ resolves: UserModel }` | Verifies a Promise/thenable is returned and validates the resolved value before invoking `__after`. |

#### Method Contract Keys

- **Named parameters** (`key: TypeDescriptor`): Enforces presence and type on the named-arguments object (`instance.method({ key: value })`). Missing required parameters and undeclared extra keys throw descriptive `TypeError`s. Zero-parameter methods may be called as `method()` or `method({})`.
- **`__before(params, ...extraArgs)`**: Executed after parameter validation.
  - Returning a plain object containing the parameter keys replaces `args[0]` (parameter transformation).
  - Returning an unrelated object or primitive appends it as an extra argument to the method.
  - Supports `async` `__before` hooks returning a `Promise`.
- **`__return`**: Enforces the method's return type (or resolved value for `async` / `Promise<T>` methods).
- **`__after(result, params)`**: Executed after `__return` validation (or after Promise resolution) to transform or post-process the final result.

#### Getter & Setter Contracts

Declare a shorthand type descriptor (e.g., `count: 'number'`) or `{ __return: 'number', value: 'number' }` in `this.__Interface__` to validate getter return values and setter inputs.

---

### `this.__Debug__`

Set `this.__Debug__ = true` inside your `constructor()` to log a safe structural summary via `console.info('__Protected__', ...)`:

```js
{
  Class: 'SecureVault',
  Properties: ['__Debug__', '__secretKey', '__Interface__'],
  Methods: ['__audit'],
  Interface: ['dispatch', 'signPayload']
}
```

Protected property **values** are never printed or interpolated into error messages.

---

## TypeScript Usage

ProtectJS ships full TypeScript declarations in `types/index.d.ts` (including `globalThis.__Protect__` and `Window.__Protect__` global augmentations):

```ts
import __Protect__, {
  type ProtectInterfaceSchema,
  type ProtectableClassInstance,
} from 'protectjs';

class Account {
  constructor(public id: string) {}
}

const AccountService = __Protect__(
  true,
  class AccountService implements ProtectableClassInstance {
    __Debug__ = false;
    __Interface__: ProtectInterfaceSchema = {
      lookup: {
        account: Account,
        label: 'string?',
        __return: 'Promise<string>',
      },
    };

    async lookup({ account, label }: { account: Account; label?: string }): Promise<string> {
      return `${label ?? 'acct'}:${account.id}`;
    }
  }
);
```

---

## Bundle Size & Build Artifacts

Measured with Node.js v22 and `esbuild`:

| Artifact | Format | Uncompressed | Gzipped |
| :--- | :--- | ---: | ---: |
| `dist/protect.min.js` | Browser IIFE (minified + sourcemap) | 13.67 KB | **4.16 KB** |
| `dist/protect.esm.js` | ES Module | 27.53 KB | 5.44 KB |
| `dist/protect.cjs` | CommonJS | 28.55 KB | 5.78 KB |
| `js/protect.min.js` | Legacy browser path (synced with `dist/protect.min.js`) | 13.67 KB | **4.16 KB** |

- **Runtime dependencies:** `0`
- **Test suite:** Native `node:test` + `node:assert` + CommonJS + `tsc --noEmit`

---

## Development & Testing

```bash
git clone https://github.com/earlalex/ProtectJS.git
cd ProtectJS
npm install
npm run build      # Build ESM, CJS, and minified browser bundles
npm run typecheck  # Verify TypeScript definitions (tsc --noEmit)
npm test           # Run full unit, integration, VM, and CJS test suites
npm run verify     # Run build + typecheck + test end-to-end
```

### Project Structure

```text
ProtectJS/
├── src/protect.js          # Single source of truth (ES Module core engine)
├── types/index.d.ts        # Strict TypeScript definitions & globalThis augmentation
├── scripts/build.mjs       # Deterministic esbuild pipeline (ESM, CJS, IIFE + sourcemaps)
├── dist/                   # Generated distribution bundles
├── tests/
│   ├── protect.test.mjs    # Native node:test unit, integration & cross-realm VM tests
│   ├── cjs.test.cjs        # CommonJS smoke verification
│   └── types.test.ts       # TypeScript declaration compile checks
├── index.html              # Documentation site & "Try ProtectJS Live" playground
├── css/style.css           # Self-contained landing page styling
└── js/script.js            # Interactive browser playground controller
```

---

## Contributing

Contributions are warmly welcomed! ProtectJS is built to stay **zero-dependency, fast, and universally compatible**.

### Quick Contributor Workflow

1. **Fork & Branch:** Fork the repo and create a feature or fix branch (`git checkout -b feat/your-feature` or `fix/your-bug`).
2. **Make Your Changes:** Edit `src/protect.js`, `types/index.d.ts`, or the interactive docs (`index.html`, `js/script.js`).
3. **Add Tests:** Add covering test cases in `tests/protect.test.mjs` (and `tests/types.test.ts` for type changes).
4. **Verify Locally:** Run `npm run verify` — builds, TypeScript checks, and all tests must pass with zero warnings.
5. **Open a Pull Request:** Fill out the PR template explaining the motivation, behavior changes, and test coverage.

### Good First Contributions

- Additional runtime type validators (e.g., `TypedArray` helpers or custom schema documentation examples).
- Framework integration guides (React, Vue, Svelte, Node.js/Fastify, Cloudflare Workers, Deno, Bun).
- Interactive examples in the browser playground (`index.html` / `js/script.js`).
- Performance benchmarks comparing wrapped vs. unwrapped hot paths.

Please read [CONTRIBUTING.md](./CONTRIBUTING.md) and our [Code of Conduct](./CODE_OF_CONDUCT.md) before opening your first PR.

---

## License

Released under the [MIT License](./LICENSE). Free for open-source and commercial projects.
