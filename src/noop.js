/**
 * ProtectJS v3.0.0 — Zero-Overhead Production Strip Entry (`protectjs/noop`)
 *
 * Alias `protectjs` -> `protectjs/noop` in production builds when TypeScript / JSDoc
 * already verifies internal contracts at compile time. Compiles down to < 200 bytes gzipped
 * with ZERO Proxy or wrapper overhead!
 *
 * @license MIT
 */

export const VERSION = '3.0.0-noop';

export function __Protect__(_allowExtend, BaseClass) {
  return BaseClass;
}

export function configureProtect() {
  return Object.freeze({ mode: 'off', onViolation: 'silent' });
}

export function getProtectConfig() {
  return Object.freeze({ mode: 'off', onViolation: 'silent' });
}

export function defineContract(schema) {
  return schema;
}

export function compileValidator() {
  return () => true;
}

export function compileSchema() {
  return (data) => ({ ok: true, data });
}

export function validateBoundary(_schema, data) {
  return { ok: true, data };
}

export function createBoundary(_schema, handler) {
  return handler;
}

export function toPlain(instance) {
  return instance && typeof instance === 'object' ? { ...instance } : instance;
}

export function createSignal(initialValue) {
  let v = initialValue;
  let ver = 0;
  const subs = [];
  return {
    get: () => v,
    peek: () => v,
    get version() { return ver; },
    set(next) {
      if (Object.is(v, next)) return v;
      const prev = v;
      v = next;
      ver++;
      for (let i = 0; i < subs.length; i++) subs[i](v, prev);
      return v;
    },
    update(fn) { return this.set(fn(v)); },
    subscribe(fn) {
      subs.push(fn);
      return () => {
        const i = subs.indexOf(fn);
        if (i !== -1) subs.splice(i, 1);
      };
    },
    toJSON: () => v,
  };
}

export function createReactiveStore(initialState) {
  const state = { ...initialState };
  const subs = [];
  return {
    get: (k) => state[k],
    set(k, val) {
      const prev = state[k];
      if (Object.is(prev, val)) return false;
      state[k] = val;
      for (let i = 0; i < subs.length; i++) subs[i](k, val, prev);
      return true;
    },
    batch(fn) { return fn(this); },
    subscribe(fnOrKey, maybeFn) {
      const fn = typeof fnOrKey === 'function' ? fnOrKey : (k, v, p) => { if (k === fnOrKey) maybeFn(v, p, k); };
      subs.push(fn);
      return () => {
        const i = subs.indexOf(fn);
        if (i !== -1) subs.splice(i, 1);
      };
    },
    snapshot: () => ({ ...state }),
    toJSON: () => ({ ...state }),
  };
}

__Protect__.VERSION = VERSION;
__Protect__.configure = configureProtect;
__Protect__.getConfig = getProtectConfig;
__Protect__.defineContract = defineContract;
__Protect__.validate = validateBoundary;
__Protect__.boundary = createBoundary;
__Protect__.signal = createSignal;
__Protect__.store = createReactiveStore;
__Protect__.toPlain = toPlain;

export default __Protect__;
