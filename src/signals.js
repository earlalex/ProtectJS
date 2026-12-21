/**
 * ProtectJS v3.1.0 — Standalone Zero-Proxy Reactive Signals Entry (`protectjs/signals`)
 *
 * Monomorphic V8 prototype signals (`createSignal`), derived computed values (`createComputed`),
 * and slot-indexed batched reactive stores (`createReactiveStore`) with optional type checking.
 * Zero class wrappers, zero Proxies, zero VDOM diffing.
 *
 * @license MIT
 */

import {
  VERSION,
  GLOBAL_CONFIG,
  configureProtect,
  getProtectConfig,
  isProtectedKey,
  isPlainObject,
  describeValueType,
  handleViolation,
} from './shared.js';

import {
  compileBasicValidator,
  formatDescriptor,
} from './basic-validators.js';

export { VERSION, configureProtect, getProtectConfig };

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
 */
export function createSignal(initialValue, typeDescriptor = null, options = null) {
  const check = typeDescriptor ? (compileBasicValidator(typeDescriptor) || (() => false)) : null;
  const expected = typeDescriptor
    ? typeof typeDescriptor === 'string'
      ? typeDescriptor
      : formatDescriptor(typeDescriptor)
    : null;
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
 * Zero-Proxy derived signal that recomputes eagerly when any dependency signal changes
 * and notifies downstream subscribers only when the computed result actually changes (`Object.is`).
 */
export function createComputed(deps, computeFn, typeDescriptor = null, options = null) {
  if (!Array.isArray(deps) || typeof computeFn !== 'function') {
    throw new TypeError('[ProtectJS] createComputed(deps, computeFn) requires an array of signals and a compute function.');
  }

  const derived = createSignal(computeFn(), typeDescriptor, {
    name: options?.name || 'Computed',
    onViolation: options?.onViolation,
  });

  const unsubs = new Array(deps.length);
  const recompute = () => {
    derived.set(computeFn());
  };
  for (let i = 0; i < deps.length; i++) {
    unsubs[i] = deps[i].subscribe(recompute);
  }

  return {
    get: () => derived.get(),
    peek: () => derived.peek(),
    get version() {
      return derived.version;
    },
    subscribe: (listener) => derived.subscribe(listener),
    dispose() {
      for (let i = 0; i < unsubs.length; i++) unsubs[i]();
    },
    toJSON: () => derived.peek(),
  };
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
      validators[k] = compileBasicValidator(schema[k]) || (() => false);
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

/**
 * ProtectJS v3.2 Typed Persisted Signal (`createPersistedSignal`).
 * Automatically hydrates from `localStorage` or `sessionStorage`, validates the hydrated value
 * against `typeDescriptor` (self-healing corrupt storage back to `initialValue`), persists
 * updates safely, and synchronizes across browser tabs via `storage` events.
 */
export function createPersistedSignal(storageKey, initialValue, typeDescriptor = null, options = {}) {
  if (typeof storageKey !== 'string' || !storageKey.trim()) {
    throw new TypeError('[ProtectJS] createPersistedSignal(storageKey, initialValue) requires a non-empty storageKey.');
  }

  const check = typeDescriptor != null ? compileBasicValidator(typeDescriptor) : null;
  const storageObj = options.storage === 'session'
    ? (typeof sessionStorage !== 'undefined' ? sessionStorage : null)
    : (options.storage && typeof options.storage.getItem === 'function'
        ? options.storage
        : (typeof localStorage !== 'undefined' ? localStorage : null));

  let startValue = initialValue;
  if (storageObj) {
    try {
      const raw = storageObj.getItem(storageKey);
      if (raw !== null && raw !== undefined) {
        const parsed = JSON.parse(raw);
        if (check === null || check(parsed)) {
          startValue = parsed;
        } else {
          // Corrupt / wrong-type value in browser storage -> self-heal storage back to initialValue
          try { storageObj.setItem(storageKey, JSON.stringify(initialValue)); } catch {}
        }
      }
    } catch {
      // Malformed JSON -> self-heal back to initialValue
    }
  }

  const sig = createSignal(startValue, typeDescriptor, {
    name: options.name || `PersistedSignal(${storageKey})`,
    onViolation: options.onViolation,
  });

  const persist = (val) => {
    if (!storageObj) return;
    try {
      storageObj.setItem(storageKey, JSON.stringify(val));
    } catch {
      // Storage quota exceeded or private mode — non-fatal
    }
  };

  let onStorageEvent = null;
  if (options.syncTabs !== false && typeof window !== 'undefined' && typeof window.addEventListener === 'function' && options.storage !== 'session') {
    onStorageEvent = (ev) => {
      if (!ev || ev.key !== storageKey || ev.newValue == null) return;
      try {
        const next = JSON.parse(ev.newValue);
        if (check === null || check(next)) {
          sig.set(next);
        }
      } catch {
        // ignore corrupt external tab payloads
      }
    };
    window.addEventListener('storage', onStorageEvent);
  }

  return {
    get: () => sig.get(),
    peek: () => sig.peek(),
    get version() { return sig.version; },
    set(nextValue) {
      const prevVer = sig.version;
      const out = sig.set(nextValue);
      if (sig.version !== prevVer) {
        persist(out);
      }
      return out;
    },
    update(updater) {
      return this.set(updater(sig.peek()));
    },
    subscribe: (listener) => sig.subscribe(listener),
    reset() {
      const out = sig.set(initialValue);
      persist(out);
      return out;
    },
    dispose() {
      if (onStorageEvent && typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('storage', onStorageEvent);
        onStorageEvent = null;
      }
    },
    toJSON: () => sig.peek(),
  };
}
