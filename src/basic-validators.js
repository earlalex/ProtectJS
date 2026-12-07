/**
 * ProtectJS v3.1.0 — Lightweight Monomorphic Type Predicate Compiler
 * Shared by `protectjs/signals`, `protectjs/boundary`, and `protectjs` with zero schema-combinator bloat.
 * @license MIT
 */

import { isPlainObject, isPromiseLike } from './shared.js';

export const SCHEMA_KIND = Symbol.for('protectjs.schemaKind');

export function isCombinator(value) {
  return typeof value === 'object' && value !== null && typeof value[SCHEMA_KIND] === 'string';
}

/**
 * Splits a union string on top-level `|` characters only (ignoring `|` inside `<...>` or `(...)`).
 */
export function splitTopLevelUnion(str) {
  let angle = 0;
  let paren = 0;
  let parts = null;
  let start = 0;

  for (let i = 0, n = str.length; i < n; i++) {
    const ch = str.charCodeAt(i);
    if (ch === 60) angle++;
    else if (ch === 62) {
      if (angle > 0) angle--;
    } else if (ch === 40) paren++;
    else if (ch === 41) {
      if (paren > 0) paren--;
    } else if (ch === 124 && angle === 0 && paren === 0) {
      if (!parts) parts = [];
      parts.push(str.slice(start, i).trim());
      start = i + 1;
    }
  }

  if (!parts) return null;
  parts.push(str.slice(start).trim());
  return parts;
}

export function unwrapOuterParens(str) {
  if (str.length < 2 || str.charCodeAt(0) !== 40 || str.charCodeAt(str.length - 1) !== 41) {
    return null;
  }
  let depth = 0;
  for (let i = 0, n = str.length; i < n; i++) {
    const ch = str.charCodeAt(i);
    if (ch === 40) depth++;
    else if (ch === 41) {
      depth--;
      if (depth === 0 && i < n - 1) return null;
    }
  }
  return depth === 0 ? str.slice(1, -1).trim() : null;
}

export function parsePromiseInnerDescriptor(descriptor) {
  if (typeof descriptor === 'string') {
    const trimmed = descriptor.trim();
    if (
      trimmed.length > 9 &&
      (trimmed.startsWith('Promise<') || trimmed.startsWith('promise<')) &&
      trimmed.endsWith('>') &&
      splitTopLevelUnion(trimmed) === null
    ) {
      let depth = 0;
      for (let i = 7, n = trimmed.length; i < n; i++) {
        const ch = trimmed.charCodeAt(i);
        if (ch === 60) depth++;
        else if (ch === 62) {
          depth--;
          if (depth === 0 && i < n - 1) return null;
        }
      }
      if (depth === 0) return trimmed.slice(8, -1).trim();
    }
    return null;
  }
  if (isPlainObject(descriptor) && !isCombinator(descriptor)) {
    if ('promise' in descriptor) return descriptor.promise;
    if ('resolves' in descriptor) return descriptor.resolves;
  }
  return null;
}

export function formatDescriptor(descriptor) {
  if (typeof descriptor === 'string') return descriptor;
  if (typeof descriptor === 'function') return descriptor.name || 'Function';
  if (Array.isArray(descriptor)) return descriptor.map(formatDescriptor).join(' | ');
  if (isCombinator(descriptor)) {
    if (descriptor.label) return descriptor.label;
    const kind = descriptor[SCHEMA_KIND];
    if (kind === 'literal') return JSON.stringify(descriptor.value);
    if (kind === 'oneOf') return descriptor.values.map((v) => JSON.stringify(v)).join(' | ');
    if (kind === 'arrayOf') return `Array<${formatDescriptor(descriptor.item)}>`;
    if (kind === 'optional') return `${formatDescriptor(descriptor.inner)}?`;
    if (kind === 'nullable') return `${formatDescriptor(descriptor.inner)} | null`;
    if (kind === 'discriminatedUnion') return `DiscriminatedUnion<${descriptor.tagKey}>`;
    if (kind === 'lazy') return 'LazySchema';
    if (kind === 'refine') return descriptor.label || formatDescriptor(descriptor.base);
  }
  if (isPlainObject(descriptor)) {
    if ('promise' in descriptor) return `Promise<${formatDescriptor(descriptor.promise)}>`;
    if ('resolves' in descriptor) return `Promise<${formatDescriptor(descriptor.resolves)}>`;
    if (typeof descriptor.test === 'function') return descriptor.label || 'CustomPredicate';
    return 'object';
  }
  return String(descriptor);
}

export const BUILTIN_PREDICATES = new Map([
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

export function compileBasicValidator(descriptor) {
  if (typeof descriptor === 'string') {
    const cached = COMPILED_STRING_CACHE.get(descriptor);
    if (cached) return cached;

    const trimmed = descriptor.trim();
    let fn;

    const direct = BUILTIN_PREDICATES.get(trimmed);
    if (direct) {
      fn = direct;
    } else {
      const unionParts = splitTopLevelUnion(trimmed);
      if (unionParts !== null) {
        const checks = unionParts.map(compileBasicValidator);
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
      } else {
        const unwrapped = unwrapOuterParens(trimmed);
        if (unwrapped !== null) {
          fn = compileBasicValidator(unwrapped);
        } else if (trimmed.endsWith('?') && trimmed.length > 1) {
          const inner = compileBasicValidator(trimmed.slice(0, -1).trim());
          fn = (v) => v === undefined || inner(v);
        } else if (trimmed.endsWith('[]') && trimmed.length > 2) {
          const elem = compileBasicValidator(trimmed.slice(0, -2).trim());
          fn = (v) => {
            if (!Array.isArray(v)) return false;
            for (let i = 0, n = v.length; i < n; i++) {
              if (!elem(v[i])) return false;
            }
            return true;
          };
        } else if (parsePromiseInnerDescriptor(trimmed) !== null) {
          fn = isPromiseLike;
        } else {
          fn = () => false;
        }
      }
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
    const checks = descriptor.map(compileBasicValidator);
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

  return null;
}
