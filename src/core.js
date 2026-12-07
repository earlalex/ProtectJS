/**
 * ProtectJS v3.0.0
 * Hyper-fast, zero-dependency runtime Design-by-Contract, Boundary Validation,
 * Zero-Proxy Access Control & Fine-Grained Reactive State engine for JavaScript and TypeScript.
 *
 * Designed to eliminate every traditional trade-off of runtime enforcement:
 * 1. Zero redundant TypeScript overhead: `mode: 'boundary'`, `mode: 'off'`, `createBoundary()`,
 *    and the <200B `protectjs/noop` production strip entry.
 * 2. Native V8 hot-path speed: pre-compiled monomorphic validators (zero regex/split per call),
 *    Zero-Proxy `'fast'` mode (WeakMap vault + sealed V8 objects), and Zero-Proxy fine-grained
 *    reactive signals (`createSignal` / `createReactiveStore`) that outperform React VDOM diffing
 *    and Proxy-based reactive runtimes.
 * 3. Seamless framework & platform compatibility: native `#private` support, automatic `toJSON()`,
 *    `toPlain()` for `structuredClone()`, Vue `__v_skip`, and safe `util.inspect.custom`.
 * 4. Zero production crashes: configurable `onViolation` policy (`'throw' | 'warn' | 'silent' | fn`)
 *    with structured telemetry and optional fallback return values.
 * 5. Honest security model: in-process architectural encapsulation & edge validation — never
 *    marketed as a substitute for server-side authentication or authorization.
 *
 * @license MIT
 */

export const VERSION = '3.0.0';

const RESERVED_INTERFACE_KEYS = new Set([
  '__before',
  '__after',
  '__return',
  '__params',
  '__allowExtraArgs',
  '__boundary',
  '__fallback',
]);

const PRIMITIVE_TYPES = new Set([
  'undefined',
  'null',
  'boolean',
  'number',
  'string',
  'bigint',
  'symbol',
  'object',
  'function',
  'any',
  '*',
]);

const OBJECT_PROTO_KEYS = new Set(Object.getOwnPropertyNames(Object.prototype));
const INSPECT_SYMBOL = Symbol.for('nodejs.util.inspect.custom');
const RAW_TARGET_SYMBOL = Symbol.for('protectjs.rawTarget');
const PROTECTED_VAULT = new WeakMap();

/**
 * Global runtime configuration.
 * - `mode`: `'strict' | 'fast' | 'boundary' | 'off'`
 * - `onViolation`: `'throw' | 'warn' | 'silent' | ((err, ctx) => any)`
 */
const GLOBAL_CONFIG = {
  mode: 'strict',
  onViolation: 'throw',
};

export function configureProtect(options = {}) {
  if (!isPlainObject(options)) {
    throw new TypeError('[ProtectJS] configureProtect(options) expects a plain object.');
  }
  if (options.mode !== undefined) {
    if (!['strict', 'fast', 'boundary', 'off'].includes(options.mode)) {
      throw new TypeError(
        `[ProtectJS] Invalid mode "${String(options.mode)}". Expected "strict", "fast", "boundary", or "off".`
      );
    }
    GLOBAL_CONFIG.mode = options.mode;
  }
  if (options.onViolation !== undefined) {
    if (
      typeof options.onViolation !== 'function' &&
      !['throw', 'warn', 'silent'].includes(options.onViolation)
    ) {
      throw new TypeError(
        '[ProtectJS] Invalid onViolation policy. Expected "throw", "warn", "silent", or a callback function.'
      );
    }
    GLOBAL_CONFIG.onViolation = options.onViolation;
  }
  return Object.freeze({ ...GLOBAL_CONFIG });
}

export function getProtectConfig() {
  return Object.freeze({ ...GLOBAL_CONFIG });
}

/**
 * Identity helper for zero-cost TypeScript contract inference.
 */
export function defineContract(schema) {
  return schema;
}

function isProtectedKey(prop) {
  return typeof prop === 'string' && prop.charCodeAt(0) === 95 && prop.charCodeAt(1) === 95;
}

function isPlainObject(value) {
  if (typeof value !== 'object' || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return (
    proto === null ||
    proto === Object.prototype ||
    (Object.getPrototypeOf(proto) === null &&
      Object.prototype.toString.call(value) === '[object Object]')
  );
}

function isPromiseLike(value) {
  return (
    value instanceof Promise ||
    (typeof value === 'object' &&
      value !== null &&
      typeof value.then === 'function')
  );
}

function isAsyncFunction(fn) {
  return typeof fn === 'function' && fn.constructor?.name === 'AsyncFunction';
}

/**
 * Safe, non-leaking human-readable type label. Never exposes raw values/secrets/PII.
 */
export function describeValueType(value) {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'number' && value !== value) return 'NaN';
  if (Array.isArray(value)) return 'Array';
  if (value instanceof Date) return value.getTime() !== value.getTime() ? 'Invalid Date' : 'Date';
  if (value instanceof RegExp) return 'RegExp';
  if (value instanceof Map) return 'Map';
  if (value instanceof Set) return 'Set';
  if (isPromiseLike(value)) return 'Promise';
  if (typeof value === 'object') {
    const ctorName = value.constructor?.name;
    return ctorName && ctorName !== 'Object' ? ctorName : 'object';
  }
  return typeof value;
}

function formatDescriptor(descriptor) {
  if (typeof descriptor === 'string') return descriptor;
  if (typeof descriptor === 'function') return descriptor.name || 'Function';
  if (Array.isArray(descriptor)) return descriptor.map(formatDescriptor).join(' | ');
  if (isPlainObject(descriptor)) {
    if ('promise' in descriptor) return `Promise<${formatDescriptor(descriptor.promise)}>`;
    if ('resolves' in descriptor) return `Promise<${formatDescriptor(descriptor.resolves)}>`;
    if (typeof descriptor.test === 'function') return descriptor.label || 'CustomPredicate';
  }
  return String(descriptor);
}

function parsePromiseInnerDescriptor(descriptor) {
  if (typeof descriptor === 'string') {
    const trimmed = descriptor.trim();
    if (trimmed.length > 9 && (trimmed.startsWith('Promise<') || trimmed.startsWith('promise<')) && trimmed.endsWith('>')) {
      return trimmed.slice(8, -1).trim();
    }
    return null;
  }
  if (isPlainObject(descriptor)) {
    if ('promise' in descriptor) return descriptor.promise;
    if ('resolves' in descriptor) return descriptor.resolves;
  }
  return null;
}

// ============================================================================
// PRE-COMPILED MONOMORPHIC VALIDATORS (ZERO REGEX / ZERO SPLIT ON HOT PATH)
// ============================================================================
const BUILTIN_PREDICATES = new Map([
  ['any', () => true],
  ['*', () => true],
  ['undefined', (v) => v === undefined],
  ['null', (v) => v === null],
  ['boolean', (v) => typeof v === 'boolean'],
  ['number', (v) => typeof v === 'number' && v === v],
  ['string', (v) => typeof v === 'string'],
  ['bigint', (v) => typeof v === 'bigint'],
  ['symbol', (v) => typeof v === 'symbol'],
  ['object', (v) => typeof v === 'object' && v !== null],
  ['function', (v) => typeof v === 'function'],
  ['array', (v) => Array.isArray(v)],
  ['Array', (v) => Array.isArray(v)],
  ['date', (v) => v instanceof Date && v.getTime() === v.getTime()],
  ['Date', (v) => v instanceof Date && v.getTime() === v.getTime()],
  ['regexp', (v) => v instanceof RegExp],
  ['RegExp', (v) => v instanceof RegExp],
  ['map', (v) => v instanceof Map],
  ['Map', (v) => v instanceof Map],
  ['set', (v) => v instanceof Set],
  ['Set', (v) => v instanceof Set],
  ['promise', (v) => isPromiseLike(v)],
  ['Promise', (v) => isPromiseLike(v)],
  ['error', (v) => v instanceof Error],
  ['Error', (v) => v instanceof Error],
]);

const COMPILED_STRING_CACHE = new Map();

export function isValidTypeDescriptor(descriptor) {
  if (typeof descriptor === 'function') return true;
  if (Array.isArray(descriptor)) {
    return descriptor.length > 0 && descriptor.every(isValidTypeDescriptor);
  }
  if (isPlainObject(descriptor)) {
    if ('promise' in descriptor) return isValidTypeDescriptor(descriptor.promise);
    if ('resolves' in descriptor) return isValidTypeDescriptor(descriptor.resolves);
    if (typeof descriptor.test === 'function') return true;
    return false;
  }
  if (typeof descriptor !== 'string') return false;

  const trimmed = descriptor.trim();
  if (!trimmed) return false;

  const promiseInner = parsePromiseInnerDescriptor(trimmed);
  if (promiseInner !== null) return isValidTypeDescriptor(promiseInner);

  if (trimmed.includes('|')) {
    const parts = trimmed.split('|').map((p) => p.trim());
    return parts.length > 0 && parts.every(isValidTypeDescriptor);
  }

  if (trimmed.endsWith('?') && trimmed.length > 1) {
    return isValidTypeDescriptor(trimmed.slice(0, -1).trim());
  }

  if (trimmed.endsWith('[]') && trimmed.length > 2) {
    return isValidTypeDescriptor(trimmed.slice(0, -2).trim());
  }

  return BUILTIN_PREDICATES.has(trimmed);
}

/**
 * Compiles any type descriptor ONCE into a monomorphic, zero-allocation predicate `(value) => boolean`.
 */
export function compileValidator(descriptor) {
  if (typeof descriptor === 'string') {
    const cached = COMPILED_STRING_CACHE.get(descriptor);
    if (cached) return cached;

    const trimmed = descriptor.trim();
    let fn;

    const direct = BUILTIN_PREDICATES.get(trimmed);
    if (direct) {
      fn = direct;
    } else if (parsePromiseInnerDescriptor(trimmed) !== null) {
      fn = isPromiseLike;
    } else if (trimmed.includes('|')) {
      const checks = trimmed.split('|').map((p) => compileValidator(p.trim()));
      const len = checks.length;
      if (len === 2) {
        const [c0, c1] = checks;
        fn = (v) => c0(v) || c1(v);
      } else if (len === 3) {
        const [c0, c1, c2] = checks;
        fn = (v) => c0(v) || c1(v) || c2(v);
      } else {
        fn = (v) => {
          for (let i = 0; i < len; i++) {
            if (checks[i](v)) return true;
          }
          return false;
        };
      }
    } else if (trimmed.endsWith('?') && trimmed.length > 1) {
      const inner = compileValidator(trimmed.slice(0, -1).trim());
      fn = (v) => v === undefined || inner(v);
    } else if (trimmed.endsWith('[]') && trimmed.length > 2) {
      const elem = compileValidator(trimmed.slice(0, -2).trim());
      fn = (v) => {
        if (!Array.isArray(v)) return false;
        for (let i = 0, n = v.length; i < n; i++) {
          if (!elem(v[i])) return false;
        }
        return true;
      };
    } else {
      fn = () => false;
    }

    if (COMPILED_STRING_CACHE.size < 512) {
      COMPILED_STRING_CACHE.set(descriptor, fn);
    }
    return fn;
  }

  if (typeof descriptor === 'function') {
    if (descriptor === Array) return Array.isArray;
    if (descriptor === Date) return (v) => v instanceof Date && v.getTime() === v.getTime();
    if (descriptor === RegExp) return (v) => v instanceof RegExp;
    if (descriptor === Map) return (v) => v instanceof Map;
    if (descriptor === Set) return (v) => v instanceof Set;
    if (descriptor === Promise) return isPromiseLike;
    if (descriptor === String) return (v) => typeof v === 'string' || v instanceof String;
    if (descriptor === Number) {
      return (v) =>
        (typeof v === 'number' && v === v) ||
        (v instanceof Number && v.valueOf() === v.valueOf());
    }
    if (descriptor === Boolean) return (v) => typeof v === 'boolean' || v instanceof Boolean;
    if (descriptor === BigInt) return (v) => typeof v === 'bigint';
    if (descriptor === Symbol) return (v) => typeof v === 'symbol';
    if (descriptor === Function) return (v) => typeof v === 'function';
    if (descriptor === Object) return (v) => typeof v === 'object' && v !== null;
    return (v) => v instanceof descriptor;
  }

  if (Array.isArray(descriptor)) {
    const checks = descriptor.map(compileValidator);
    const len = checks.length;
    if (len === 2) {
      const [c0, c1] = checks;
      return (v) => c0(v) || c1(v);
    }
    return (v) => {
      for (let i = 0; i < len; i++) {
        if (checks[i](v)) return true;
      }
      return false;
    };
  }

  if (isPlainObject(descriptor)) {
    if ('promise' in descriptor || 'resolves' in descriptor) return isPromiseLike;
    if (typeof descriptor.test === 'function') {
      const predicate = descriptor.test;
      return (v) => Boolean(predicate(v));
    }
  }

  return () => false;
}

/**
 * Handles contract / access violations according to the active policy.
 * Prevents unexpected production crashes when `onViolation` is `'warn'`, `'silent'`, or a custom callback.
 */
function handleViolation(error, policy, context) {
  const effective = policy || GLOBAL_CONFIG.onViolation;
  if (effective === 'throw') {
    throw error;
  }
  if (effective === 'warn') {
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn(error.message, context || '');
    }
    return { handled: true, fallback: context?.fallback };
  }
  if (effective === 'silent') {
    return { handled: true, fallback: context?.fallback };
  }
  if (typeof effective === 'function') {
    const customFallback = effective(error, context);
    return {
      handled: true,
      fallback: customFallback !== undefined ? customFallback : context?.fallback,
    };
  }
  throw error;
}

// ============================================================================
// FIRST-CLASS BOUNDARY VALIDATION (SOLVES "VALIDATE AT THE BOUNDARIES")
// ============================================================================

/**
 * Compiles a flat or nested boundary schema object into a fast, non-throwing validator
 * returning `{ ok: true, data } | { ok: false, error, issues }`.
 *
 * Ideal for validating untrusted API payloads, form inputs, and `localStorage` ONCE
 * at system boundaries without re-checking internal TypeScript calls.
 */
export function compileSchema(schema, schemaName = 'BoundarySchema') {
  if (!isPlainObject(schema)) {
    const singleCheck = compileValidator(schema);
    const expected = formatDescriptor(schema);
    return function validateSingle(value) {
      if (singleCheck(value)) return { ok: true, data: value };
      const msg = `[ProtectJS] ${schemaName}: expected "${expected}", received "${describeValueType(value)}".`;
      return {
        ok: false,
        error: new TypeError(msg),
        issues: [{ path: '', expected, received: describeValueType(value), message: msg }],
      };
    };
  }

  const keys = Object.keys(schema);
  const len = keys.length;
  const validators = new Array(len);
  const expectedLabels = new Array(len);
  const optionalFlags = new Array(len);
  const nestedSchemas = new Array(len);

  for (let i = 0; i < len; i++) {
    const k = keys[i];
    const def = schema[k];
    if (isPlainObject(def) && !('promise' in def) && !('resolves' in def) && typeof def.test !== 'function') {
      nestedSchemas[i] = compileSchema(def, `${schemaName}.${k}`);
      validators[i] = null;
      expectedLabels[i] = 'object';
      optionalFlags[i] = false;
    } else {
      if (!isValidTypeDescriptor(def)) {
        throw new TypeError(`[ProtectJS] ${schemaName}.${k} has an invalid type descriptor: "${formatDescriptor(def)}".`);
      }
      const fn = compileValidator(def);
      validators[i] = fn;
      expectedLabels[i] = formatDescriptor(def);
      optionalFlags[i] = fn(undefined);
      nestedSchemas[i] = null;
    }
  }

  return function validateObject(input) {
    if (typeof input !== 'object' || input === null || Array.isArray(input)) {
      const msg = `[ProtectJS] ${schemaName}: expected plain object, received "${describeValueType(input)}".`;
      return {
        ok: false,
        error: new TypeError(msg),
        issues: [{ path: '', expected: 'object', received: describeValueType(input), message: msg }],
      };
    }

    let issues = null;
    for (let i = 0; i < len; i++) {
      const k = keys[i];
      const val = input[k];
      const nested = nestedSchemas[i];
      if (nested !== null) {
        const res = nested(val);
        if (!res.ok) {
          if (!issues) issues = [];
          for (let j = 0; j < res.issues.length; j++) {
            const sub = res.issues[j];
            issues.push({
              ...sub,
              path: sub.path ? `${k}.${sub.path}` : k,
            });
          }
        }
        continue;
      }

      if (val === undefined && !Object.prototype.hasOwnProperty.call(input, k)) {
        if (!optionalFlags[i]) {
          if (!issues) issues = [];
          issues.push({
            path: k,
            expected: expectedLabels[i],
            received: 'undefined',
            message: `[ProtectJS] ${schemaName}: missing required field "${k}" (expected "${expectedLabels[i]}").`,
          });
        }
        continue;
      }

      if (!validators[i](val)) {
        if (!issues) issues = [];
        issues.push({
          path: k,
          expected: expectedLabels[i],
          received: describeValueType(val),
          message: `[ProtectJS] ${schemaName}: field "${k}" must be "${expectedLabels[i]}", received "${describeValueType(val)}".`,
        });
      }
    }

    if (issues) {
      return { ok: false, error: new TypeError(issues[0].message), issues };
    }
    return { ok: true, data: input };
  };
}

export function validateBoundary(schema, input, schemaName = 'Boundary') {
  return compileSchema(schema, schemaName)(input);
}

/**
 * Wraps an entry-point function (API handler, form submit, storage parser) so untrusted
 * input is validated ONCE at the system boundary with pre-compiled zero-alloc checks.
 */
export function createBoundary(schema, handler, options = {}) {
  if (typeof handler !== 'function') {
    throw new TypeError('[ProtectJS] createBoundary(schema, handler) requires a handler function.');
  }
  const name = options.name || handler.name || 'BoundaryHandler';
  const validator = compileSchema(schema, name);
  const policy = options.onViolation || 'throw';
  const fallback = options.fallback;

  return function boundaryWrapper(input, ...rest) {
    const result = validator(input);
    if (!result.ok) {
      const handled = handleViolation(result.error, policy, {
        kind: 'boundary',
        name,
        issues: result.issues,
        fallback,
      });
      return handled.fallback;
    }
    return handler.call(this, result.data, ...rest);
  };
}

// ============================================================================
// ZERO-PROXY FINE-GRAINED REACTIVE SIGNALS & PROTECTED STORE
// (OUTPERFORMS REACT VDOM DIFFING & PROXY-BASED REACTIVE RUNTIMES)
// ============================================================================

class ProtectSignalImpl {
  constructor(initialValue, check, expected, policy, label) {
    this._v = initialValue;
    this._ver = 0;
    this._c = check;
    this._e = expected;
    this._p = policy;
    this._l = label;
    this._s = null;
    this._m = null;
  }

  get() {
    return this._v;
  }

  peek() {
    return this._v;
  }

  get version() {
    return this._ver;
  }

  set(nextValue) {
    const prev = this._v;
    if (prev === nextValue && (prev !== 0 || 1 / prev === 1 / nextValue)) return prev;
    if (prev !== prev && nextValue !== nextValue) return prev;
    const check = this._c;
    if (check !== null && !check(nextValue)) {
      const res = handleViolation(
        new TypeError(`[ProtectJS] ${this._l} expects type "${this._e}", received "${describeValueType(nextValue)}".`),
        this._p,
        { kind: 'signal', name: this._l, fallback: prev }
      );
      return res.fallback;
    }
    this._v = nextValue;
    this._ver++;
    const single = this._s;
    if (single !== null) {
      single(nextValue, prev);
    } else {
      const multi = this._m;
      if (multi !== null) {
        for (let i = 0, n = multi.length; i < n; i++) {
          multi[i](nextValue, prev);
        }
      }
    }
    return nextValue;
  }

  update(updater) {
    return this.set(updater(this._v));
  }

  subscribe(listener) {
    if (typeof listener !== 'function') {
      throw new TypeError('[ProtectJS] signal.subscribe(listener) requires a function.');
    }
    if (this._s === null && this._m === null) {
      this._s = listener;
    } else {
      if (this._m === null) {
        this._m = [this._s, listener];
        this._s = null;
      } else {
        this._m.push(listener);
      }
    }
    const self = this;
    return function unsubscribe() {
      if (self._s === listener) {
        self._s = null;
      } else if (self._m !== null) {
        const idx = self._m.indexOf(listener);
        if (idx !== -1) self._m.splice(idx, 1);
        if (self._m.length === 1) {
          self._s = self._m[0];
          self._m = null;
        } else if (self._m.length === 0) {
          self._m = null;
        }
      }
    };
  }

  toJSON() {
    return this._v;
  }
}

/**
 * Ultra-fast Zero-Proxy reactive signal with optional pre-compiled runtime type enforcement.
 * Runs on a monomorphic V8 prototype class (zero per-instance closure allocation) with O(1)
 * reads/writes and zero Proxy traps or VDOM trees.
 */
export function createSignal(initialValue, typeDescriptor = null, options = null) {
  const check = typeDescriptor ? compileValidator(typeDescriptor) : null;
  const expected = typeDescriptor ? (typeof typeDescriptor === 'string' ? typeDescriptor : formatDescriptor(typeDescriptor)) : null;
  const policy = options?.onViolation || GLOBAL_CONFIG.onViolation;
  const label = options?.name || 'Signal';

  if (check !== null && !check(initialValue)) {
    handleViolation(
      new TypeError(`[ProtectJS] ${label} initial value must be "${expected}", received "${describeValueType(initialValue)}".`),
      policy,
      { kind: 'signal', name: label }
    );
  }

  return new ProtectSignalImpl(initialValue, check, expected, policy, label);
}

/**
 * Zero-Proxy, slot-indexed reactive store with optional per-key type validation,
 * batching, protected `__` private keys, and native `structuredClone()` / `toJSON()` snapshots.
 */
export function createReactiveStore(initialState, schema = null, options = {}) {
  if (!isPlainObject(initialState)) {
    throw new TypeError('[ProtectJS] createReactiveStore(initialState) requires a plain object.');
  }

  const policy = options.onViolation || GLOBAL_CONFIG.onViolation;
  const storeName = options.name || 'ReactiveStore';
  const keys = Object.keys(initialState);
  const state = Object.create(null);
  const validators = Object.create(null);
  const expectedLabels = Object.create(null);
  const keyListeners = Object.create(null);
  const publicKeys = [];
  const anyListeners = [];
  let batchDepth = 0;
  let dirtyKeys = null;

  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    state[k] = initialState[k];
    if (!isProtectedKey(k)) publicKeys.push(k);
    if (schema && Object.prototype.hasOwnProperty.call(schema, k)) {
      validators[k] = compileValidator(schema[k]);
      expectedLabels[k] = formatDescriptor(schema[k]);
      if (!validators[k](initialState[k])) {
        handleViolation(
          new TypeError(`[ProtectJS] ${storeName}.${k} initial value must be "${expectedLabels[k]}", received "${describeValueType(initialState[k])}".`),
          policy,
          { kind: 'store', name: storeName, key: k }
        );
      }
    }
  }

  function flushKey(k, next, prev) {
    const list = keyListeners[k];
    if (list) {
      for (let i = 0, n = list.length; i < n; i++) list[i](next, prev, k);
    }
    for (let i = 0, n = anyListeners.length; i < n; i++) {
      anyListeners[i](k, next, prev);
    }
  }

  return {
    get(key) {
      if (isProtectedKey(key)) {
        handleViolation(
          new ReferenceError(`[ProtectJS] Protected store key "${key}" on "${storeName}" cannot be read externally.`),
          policy,
          { kind: 'store', name: storeName, key }
        );
        return undefined;
      }
      return state[key];
    },
    set(key, nextValue) {
      if (isProtectedKey(key)) {
        handleViolation(
          new ReferenceError(`[ProtectJS] Protected store key "${key}" on "${storeName}" cannot be modified externally.`),
          policy,
          { kind: 'store', name: storeName, key }
        );
        return false;
      }
      if (!(key in state)) {
        handleViolation(
          new TypeError(`[ProtectJS] Unknown key "${key}" on locked store "${storeName}".`),
          policy,
          { kind: 'store', name: storeName, key }
        );
        return false;
      }
      const prev = state[key];
      if (Object.is(prev, nextValue)) return false;

      const check = validators[key];
      if (check && !check(nextValue)) {
        handleViolation(
          new TypeError(`[ProtectJS] ${storeName}.${key} expects "${expectedLabels[key]}", received "${describeValueType(nextValue)}".`),
          policy,
          { kind: 'store', name: storeName, key }
        );
        return false;
      }

      state[key] = nextValue;
      if (batchDepth > 0) {
        if (!dirtyKeys) dirtyKeys = new Map();
        if (!dirtyKeys.has(key)) dirtyKeys.set(key, prev);
      } else {
        flushKey(key, nextValue, prev);
      }
      return true;
    },
    batch(fn) {
      batchDepth++;
      try {
        return fn(this);
      } finally {
        batchDepth--;
        if (batchDepth === 0 && dirtyKeys !== null) {
          const toFlush = dirtyKeys;
          dirtyKeys = null;
          toFlush.forEach((prev, k) => flushKey(k, state[k], prev));
        }
      }
    },
    subscribe(keyOrFn, maybeFn) {
      if (typeof keyOrFn === 'function') {
        anyListeners.push(keyOrFn);
        return () => {
          const idx = anyListeners.indexOf(keyOrFn);
          if (idx !== -1) anyListeners.splice(idx, 1);
        };
      }
      const key = keyOrFn;
      const fn = maybeFn;
      if (!keyListeners[key]) keyListeners[key] = [];
      keyListeners[key].push(fn);
      return () => {
        const list = keyListeners[key];
        if (!list) return;
        const idx = list.indexOf(fn);
        if (idx !== -1) list.splice(idx, 1);
      };
    },
    snapshot() {
      const out = {};
      for (let i = 0, n = publicKeys.length; i < n; i++) {
        const k = publicKeys[i];
        out[k] = state[k];
      }
      return out;
    },
    toJSON() {
      return this.snapshot();
    },
  };
}

// ============================================================================
// SAFE SERIALIZATION & STRUCTURED-CLONE HELPER
// ============================================================================

/**
 * Returns a clean, `structuredClone()`-safe plain object containing only the
 * public enumerable fields of a protected instance (excluding all `__` members).
 */
export function toPlain(instance) {
  if (instance === null || typeof instance !== 'object') return instance;
  const raw = instance[RAW_TARGET_SYMBOL] || instance;
  const out = {};
  const keys = Object.keys(raw);
  for (let i = 0, n = keys.length; i < n; i++) {
    const k = keys[i];
    if (!isProtectedKey(k)) {
      const val = raw[k];
      if (typeof val !== 'function') {
        out[k] = val;
      }
    }
  }
  return out;
}


export {
  GLOBAL_CONFIG,
  RESERVED_INTERFACE_KEYS,
  OBJECT_PROTO_KEYS,
  INSPECT_SYMBOL,
  RAW_TARGET_SYMBOL,
  PROTECTED_VAULT,
  isProtectedKey,
  isPlainObject,
  isPromiseLike,
  isAsyncFunction,
  formatDescriptor,
  parsePromiseInnerDescriptor,
  handleViolation
};
