/**
 * ProtectJS v3.1.0 — Pre-Compiled Validators, Schema Combinators & Boundary Engine
 *
 * Zero-dependency, depth-aware DSL parser + composable combinators:
 * `literal`, `oneOf`, `arrayOf`, `optional`, `nullable`, `discriminatedUnion`,
 * `lazy` (recursive schemas), `refine`, `pattern`, `range`, `minLength`, `maxLength`, `email`.
 *
 * @license MIT
 */

import {
  isPlainObject,
  describeValueType,
  handleViolation,
  toPlain,
  recordProtectCheck,
  recordProtectDiagnostic,
} from './shared.js';

import {
  SCHEMA_KIND,
  isCombinator,
  splitTopLevelUnion,
  unwrapOuterParens,
  parsePromiseInnerDescriptor,
  formatDescriptor,
  BUILTIN_PREDICATES,
  compileBasicValidator,
} from './basic-validators.js';

export {
  SCHEMA_KIND,
  isCombinator,
  parsePromiseInnerDescriptor,
  formatDescriptor,
};

export function defineContract(schema) {
  return schema;
}

// ============================================================================
// COMPOSABLE SCHEMA COMBINATORS
// ============================================================================

export function literal(value) {
  return Object.freeze({
    [SCHEMA_KIND]: 'literal',
    value,
    label: JSON.stringify(value),
  });
}

export function oneOf(values) {
  if (!Array.isArray(values) || values.length === 0) {
    throw new TypeError('[ProtectJS] oneOf(values) requires a non-empty array of allowed values.');
  }
  const frozenValues = Object.freeze([...values]);
  return Object.freeze({
    [SCHEMA_KIND]: 'oneOf',
    values: frozenValues,
    valueSet: new Set(frozenValues),
    label: frozenValues.map((v) => JSON.stringify(v)).join(' | '),
  });
}

export function arrayOf(itemSchema) {
  return Object.freeze({
    [SCHEMA_KIND]: 'arrayOf',
    item: itemSchema,
    label: `Array<${formatDescriptor(itemSchema)}>`,
  });
}

export function optional(innerSchema) {
  return Object.freeze({
    [SCHEMA_KIND]: 'optional',
    inner: innerSchema,
    label: `${formatDescriptor(innerSchema)}?`,
  });
}

export function nullable(innerSchema) {
  return Object.freeze({
    [SCHEMA_KIND]: 'nullable',
    inner: innerSchema,
    label: `${formatDescriptor(innerSchema)} | null`,
  });
}

export function discriminatedUnion(tagKey, variants) {
  if (typeof tagKey !== 'string' || !tagKey) {
    throw new TypeError('[ProtectJS] discriminatedUnion(tagKey, variants) requires a non-empty tagKey string.');
  }
  if (!isPlainObject(variants) || Object.keys(variants).length === 0) {
    throw new TypeError('[ProtectJS] discriminatedUnion(tagKey, variants) requires a non-empty variants map.');
  }
  const variantKeys = Object.keys(variants);
  return Object.freeze({
    [SCHEMA_KIND]: 'discriminatedUnion',
    tagKey,
    variants: Object.freeze({ ...variants }),
    label: `DiscriminatedUnion<${tagKey}: ${variantKeys.join(' | ')}>`,
  });
}

export function lazy(factory) {
  if (typeof factory !== 'function') {
    throw new TypeError('[ProtectJS] lazy(factory) requires a schema factory function.');
  }
  return Object.freeze({
    [SCHEMA_KIND]: 'lazy',
    factory,
    label: 'LazySchema',
  });
}

export function refine(baseSchema, predicate, label) {
  if (typeof predicate !== 'function') {
    throw new TypeError('[ProtectJS] refine(baseSchema, predicate, label) requires a predicate function.');
  }
  return Object.freeze({
    [SCHEMA_KIND]: 'refine',
    base: baseSchema,
    predicate,
    label: label || `${formatDescriptor(baseSchema)} (refined)`,
  });
}

export function pattern(regex, label) {
  if (!(regex instanceof RegExp)) {
    throw new TypeError('[ProtectJS] pattern(regex) requires a RegExp instance.');
  }
  return refine('string', (v) => regex.test(v), label || `string matching ${regex}`);
}

export function range(min, max, label) {
  return refine(
    'number',
    (v) => (min === undefined || v >= min) && (max === undefined || v <= max),
    label || `number[${min ?? '-Inf'}..${max ?? '+Inf'}]`
  );
}

export function minLength(min, label) {
  return refine(
    'string|array',
    (v) => v.length >= min,
    label || `length >= ${min}`
  );
}

export function maxLength(max, label) {
  return refine(
    'string|array',
    (v) => v.length <= max,
    label || `length <= ${max}`
  );
}

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function email(label = 'email') {
  return refine('string', (v) => SIMPLE_EMAIL_RE.test(v), label);
}

// ============================================================================
// DESCRIPTOR VALIDATION & COMPILATION
// ============================================================================

export function isValidTypeDescriptor(descriptor) {
  if (typeof descriptor === 'function') return true;
  if (Array.isArray(descriptor)) {
    return descriptor.length > 0 && descriptor.every(isValidTypeDescriptor);
  }
  if (isCombinator(descriptor)) {
    const kind = descriptor[SCHEMA_KIND];
    if (kind === 'literal' || kind === 'oneOf' || kind === 'lazy') return true;
    if (kind === 'arrayOf') return isValidSchemaNode(descriptor.item);
    if (kind === 'optional' || kind === 'nullable') return isValidSchemaNode(descriptor.inner);
    if (kind === 'refine') return isValidSchemaNode(descriptor.base);
    if (kind === 'discriminatedUnion') {
      return Object.values(descriptor.variants).every(isValidSchemaNode);
    }
    return false;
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

  // 1. Top-level union (`|` outside `<...>` and `(...)`)
  const unionParts = splitTopLevelUnion(trimmed);
  if (unionParts !== null) {
    return unionParts.length > 0 && unionParts.every(isValidTypeDescriptor);
  }

  // 2. Outer parentheses `(string|number)`
  const unwrapped = unwrapOuterParens(trimmed);
  if (unwrapped !== null) {
    return isValidTypeDescriptor(unwrapped);
  }

  // 3. Optional shorthand `T?`
  if (trimmed.endsWith('?') && trimmed.length > 1) {
    return isValidTypeDescriptor(trimmed.slice(0, -1).trim());
  }

  // 4. Typed array shorthand `T[]` or `(A|B)[]`
  if (trimmed.endsWith('[]') && trimmed.length > 2) {
    return isValidTypeDescriptor(trimmed.slice(0, -2).trim());
  }

  // 5. Promise<T>
  const promiseInner = parsePromiseInnerDescriptor(trimmed);
  if (promiseInner !== null) return isValidTypeDescriptor(promiseInner);

  return BUILTIN_PREDICATES.has(trimmed);
}

function isValidSchemaNode(node) {
  if (isValidTypeDescriptor(node)) return true;
  if (isPlainObject(node)) {
    return Object.values(node).every(isValidSchemaNode);
  }
  return false;
}

/**
 * Compiles any type descriptor or combinator ONCE into a fast boolean predicate `(value) => boolean`.
 */
export function compileValidator(descriptor) {
  if (isCombinator(descriptor)) {
    const compiled = compileSchema(descriptor);
    return (v) => compiled(v).ok;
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

  const basic = compileBasicValidator(descriptor);
  if (basic !== null) return basic;

  if (isPlainObject(descriptor)) {
    const compiled = compileSchema(descriptor);
    return (v) => compiled(v).ok;
  }

  return () => false;
}

// ============================================================================
// FIRST-CLASS BOUNDARY SCHEMA COMPILER (STRUCTURED ISSUES + COMBINATORS)
// ============================================================================

function failIssue(schemaName, path, expected, value, customMessage) {
  const received = describeValueType(value);
  const message =
    customMessage ||
    (path
      ? `[ProtectJS] ${schemaName}: field "${path}" must be "${expected}", received "${received}".`
      : `[ProtectJS] ${schemaName}: expected "${expected}", received "${received}".`);
  return {
    ok: false,
    error: new TypeError(message),
    issues: [{ path, expected, received, message }],
  };
}

/**
 * Compiles any flat, nested, combinator, discriminated-union, or recursive (`lazy`) schema
 * into a fast, non-throwing validator returning `{ ok: true, data } | { ok: false, error, issues }`.
 */
export function compileSchema(schema, schemaName = 'BoundarySchema') {
  if (isCombinator(schema)) {
    const kind = schema[SCHEMA_KIND];

    if (kind === 'literal') {
      const expectedVal = schema.value;
      const expectedLabel = schema.label;
      return function validateLiteral(value) {
        if (Object.is(value, expectedVal)) return { ok: true, data: value };
        return failIssue(schemaName, '', expectedLabel, value);
      };
    }

    if (kind === 'oneOf') {
      const set = schema.valueSet;
      const expectedLabel = schema.label;
      return function validateOneOf(value) {
        if (set.has(value)) return { ok: true, data: value };
        return failIssue(schemaName, '', expectedLabel, value);
      };
    }

    if (kind === 'optional') {
      const inner = compileSchema(schema.inner, schemaName);
      return function validateOptional(value) {
        if (value === undefined) return { ok: true, data: undefined };
        return inner(value);
      };
    }

    if (kind === 'nullable') {
      const inner = compileSchema(schema.inner, schemaName);
      return function validateNullable(value) {
        if (value === null) return { ok: true, data: null };
        return inner(value);
      };
    }

    if (kind === 'arrayOf') {
      const itemValidator = compileSchema(schema.item, `${schemaName}[]`);
      const expectedLabel = schema.label;
      return function validateArrayOf(value) {
        if (!Array.isArray(value)) {
          return failIssue(schemaName, '', expectedLabel, value);
        }
        let issues = null;
        for (let i = 0, n = value.length; i < n; i++) {
          const res = itemValidator(value[i]);
          if (!res.ok) {
            if (!issues) issues = [];
            for (let j = 0; j < res.issues.length; j++) {
              const sub = res.issues[j];
              issues.push({
                ...sub,
                path: sub.path ? `[${i}].${sub.path}` : `[${i}]`,
              });
            }
          }
        }
        if (issues) {
          return { ok: false, error: new TypeError(issues[0].message), issues };
        }
        return { ok: true, data: value };
      };
    }

    if (kind === 'discriminatedUnion') {
      const tagKey = schema.tagKey;
      const variantMap = new Map();
      const variantNames = Object.keys(schema.variants);
      for (let i = 0; i < variantNames.length; i++) {
        const tag = variantNames[i];
        variantMap.set(tag, compileSchema(schema.variants[tag], `${schemaName}<${tag}>`));
      }
      const allowedStr = variantNames.map((v) => JSON.stringify(v)).join(' | ');
      return function validateDiscriminatedUnion(input) {
        if (typeof input !== 'object' || input === null || Array.isArray(input)) {
          return failIssue(schemaName, '', schema.label, input);
        }
        const tag = input[tagKey];
        const branch = variantMap.get(tag);
        if (!branch) {
          return failIssue(
            schemaName,
            tagKey,
            allowedStr,
            tag,
            `[ProtectJS] ${schemaName}: invalid discriminator "${tagKey}" (expected ${allowedStr}, received "${describeValueType(tag)}").`
          );
        }
        return branch(input);
      };
    }

    if (kind === 'lazy') {
      let resolved = null;
      return function validateLazy(value) {
        if (resolved === null) {
          resolved = compileSchema(schema.factory(), schemaName);
        }
        return resolved(value);
      };
    }

    if (kind === 'refine') {
      const baseValidator = compileSchema(schema.base, schemaName);
      const pred = schema.predicate;
      const label = schema.label;
      return function validateRefine(value) {
        const res = baseValidator(value);
        if (!res.ok) return res;
        if (!pred(value)) {
          return failIssue(
            schemaName,
            '',
            label,
            value,
            `[ProtectJS] ${schemaName}: value failed refinement "${label}".`
          );
        }
        return res;
      };
    }
  }

  if (!isPlainObject(schema) || 'promise' in schema || 'resolves' in schema || typeof schema.test === 'function') {
    if (!isValidTypeDescriptor(schema)) {
      throw new TypeError(`[ProtectJS] ${schemaName} has an invalid type descriptor: "${formatDescriptor(schema)}".`);
    }
    const singleCheck = compileValidator(schema);
    const expected = formatDescriptor(schema);
    return function validateSingle(value) {
      if (singleCheck(value)) return { ok: true, data: value };
      return failIssue(schemaName, '', expected, value);
    };
  }

  // Plain object schema: compile field validators once
  const keys = Object.keys(schema);
  const len = keys.length;
  const validators = new Array(len);
  const expectedLabels = new Array(len);
  const optionalFlags = new Array(len);
  const nestedSchemas = new Array(len);

  for (let i = 0; i < len; i++) {
    const k = keys[i];
    const def = schema[k];
    const isComplex =
      isCombinator(def) ||
      (isPlainObject(def) && !('promise' in def) && !('resolves' in def) && typeof def.test !== 'function');

    if (isComplex) {
      nestedSchemas[i] = compileSchema(def, `${schemaName}.${k}`);
      validators[i] = null;
      expectedLabels[i] = formatDescriptor(def);
      optionalFlags[i] = isCombinator(def) && def[SCHEMA_KIND] === 'optional';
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
      return failIssue(schemaName, '', 'object', input);
    }

    let issues = null;
    for (let i = 0; i < len; i++) {
      const k = keys[i];
      const val = input[k];
      const nested = nestedSchemas[i];

      if (nested !== null) {
        if (val === undefined && optionalFlags[i]) continue;
        const res = nested(val);
        if (!res.ok) {
          if (!issues) issues = [];
          for (let j = 0; j < res.issues.length; j++) {
            const sub = res.issues[j];
            const subPath = sub.path
              ? sub.path.charCodeAt(0) === 91 // '['
                ? `${k}${sub.path}`
                : `${k}.${sub.path}`
              : k;
            issues.push({ ...sub, path: subPath });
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

export function plainObject(label) {
  return refine('object', (v) => isPlainObject(v), label || 'plain object');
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
    recordProtectCheck();
    const result = validator(input);
    if (!result.ok) {
      recordProtectDiagnostic({
        kind: 'boundary',
        name,
        message: result.error?.message || 'Contract violation',
        healed: policy !== 'throw',
        issues: result.issues,
      });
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

/**
 * ProtectJS v3.2 Self-Healing Data-Edge Boundary.
 * Fast-paths valid payloads, automatically strips `__`-prefixed internal keys (`stripProtected: true`),
 * records structured telemetry into `getProtectDiagnostics()`, and invokes `healFn(rawInput, issues, error)`
 * whenever an external payload violates the contract — ensuring zero runtime crashes or leaks.
 */
export function createSelfHealingBoundary(schema, healFn, options = {}) {
  if (typeof healFn !== 'function') {
    throw new TypeError('[ProtectJS] createSelfHealingBoundary(schema, healFn) requires a healFn function.');
  }
  const name = options.name || healFn.name || 'SelfHealingBoundary';
  const validator = compileSchema(schema, name);
  const stripProtected = options.stripProtected !== false;
  const onHeal = options.onHeal || null;
  const warn = options.warn === true;

  return function selfHealingBoundaryWrapper(rawInput, ...rest) {
    recordProtectCheck();
    const candidate = stripProtected && isPlainObject(rawInput) ? toPlain(rawInput) : rawInput;
    const result = validator(candidate);
    if (result.ok) {
      return isPlainObject(result.data) ? { ...result.data } : result.data;
    }

    recordProtectDiagnostic({
      kind: 'self_healing_boundary',
      name,
      message: result.error?.message || 'Contract violation',
      healed: true,
      issues: result.issues,
    });

    if (warn && typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn(`[ProtectJS:${name}] Self-healed invalid payload -> ${result.error?.message}`);
    }

    if (typeof onHeal === 'function') {
      try {
        onHeal(result.error, { kind: 'self_healing_boundary', name, issues: result.issues, rawInput: candidate });
      } catch {
        // Telemetry hooks must never break self-healing
      }
    }

    return healFn.call(this, candidate, result.issues, result.error, ...rest);
  };
}
