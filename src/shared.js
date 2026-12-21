/**
 * ProtectJS v3.2.0 — Internal Shared Primitives
 * @license MIT
 */

export const VERSION = '3.2.0';

const MAX_DIAGNOSTIC_EVENTS = 100;
const DIAGNOSTICS_STATE = {
  totalChecks: 0,
  healedCount: 0,
  violationCount: 0,
  events: [],
};

export function recordProtectCheck() {
  DIAGNOSTICS_STATE.totalChecks += 1;
}

export function recordProtectDiagnostic(entry = {}) {
  DIAGNOSTICS_STATE.violationCount += 1;
  if (entry.healed) DIAGNOSTICS_STATE.healedCount += 1;
  DIAGNOSTICS_STATE.events.push({
    kind: String(entry.kind || 'boundary'),
    name: String(entry.name || 'ProtectJS'),
    message: String(entry.message || 'Contract violation'),
    healed: Boolean(entry.healed),
    issues: Array.isArray(entry.issues) ? entry.issues.slice(0, 8) : [],
    timestamp: new Date().toISOString(),
  });
  if (DIAGNOSTICS_STATE.events.length > MAX_DIAGNOSTIC_EVENTS) {
    DIAGNOSTICS_STATE.events.shift();
  }
}

export function getProtectDiagnostics() {
  return Object.freeze({
    version: VERSION,
    totalChecks: DIAGNOSTICS_STATE.totalChecks,
    healedCount: DIAGNOSTICS_STATE.healedCount,
    violationCount: DIAGNOSTICS_STATE.violationCount,
    recentEvents: DIAGNOSTICS_STATE.events.map((e) => ({ ...e, issues: [...e.issues] })),
  });
}

export function clearProtectDiagnostics() {
  DIAGNOSTICS_STATE.totalChecks = 0;
  DIAGNOSTICS_STATE.healedCount = 0;
  DIAGNOSTICS_STATE.violationCount = 0;
  DIAGNOSTICS_STATE.events.length = 0;
}

export const RESERVED_INTERFACE_KEYS = new Set([
  '__before',
  '__after',
  '__return',
  '__params',
  '__allowExtraArgs',
  '__boundary',
  '__fallback',
]);

export const OBJECT_PROTO_KEYS = new Set(Object.getOwnPropertyNames(Object.prototype));
export const INSPECT_SYMBOL = Symbol.for('nodejs.util.inspect.custom');
export const RAW_TARGET_SYMBOL = Symbol.for('protectjs.rawTarget');
export const PROTECT_WRAPPER_SYMBOL = Symbol.for('protectjs.wrapperClass');
export const PROTECTED_VAULT = new WeakMap();

export const GLOBAL_CONFIG = {
  mode: 'strict',
  onViolation: 'throw',
};

export function isProtectedKey(prop) {
  return typeof prop === 'string' && prop.charCodeAt(0) === 95 && prop.charCodeAt(1) === 95;
}

export function isPlainObject(value) {
  if (typeof value !== 'object' || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return (
    proto === null ||
    proto === Object.prototype ||
    (Object.getPrototypeOf(proto) === null &&
      Object.prototype.toString.call(value) === '[object Object]')
  );
}

export function isPromiseLike(value) {
  return (
    value instanceof Promise ||
    (typeof value === 'object' &&
      value !== null &&
      typeof value.then === 'function')
  );
}

export function isAsyncFunction(fn) {
  return typeof fn === 'function' && fn.constructor?.name === 'AsyncFunction';
}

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

/**
 * Resolves a static fallback value or invokes a fallback factory function `(error, ctx) => value`.
 */
function resolveFallback(fallback, error, context) {
  return typeof fallback === 'function' ? fallback(error, context) : fallback;
}

/**
 * Handles contract / access violations according to the active policy.
 * Supports `'throw'`, `'warn'`, `'silent'`, or `(error, context) => fallback`.
 */
export function handleViolation(error, policy, context) {
  const effective = policy || GLOBAL_CONFIG.onViolation;
  if (effective === 'throw') {
    throw error;
  }
  if (effective === 'warn') {
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn(error.message, context || '');
    }
    return { handled: true, fallback: resolveFallback(context?.fallback, error, context) };
  }
  if (effective === 'silent') {
    return { handled: true, fallback: resolveFallback(context?.fallback, error, context) };
  }
  if (typeof effective === 'function') {
    const customFallback = effective(error, context);
    return {
      handled: true,
      fallback:
        customFallback !== undefined
          ? customFallback
          : resolveFallback(context?.fallback, error, context),
    };
  }
  throw error;
}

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
