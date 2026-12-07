import {
  VERSION,
  configureProtect,
  getProtectConfig,
  defineContract,
  describeValueType,
  isValidTypeDescriptor,
  compileValidator,
  compileSchema,
  validateBoundary,
  createBoundary,
  createSignal,
  createReactiveStore,
  toPlain,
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
} from './core.js';

export {
  VERSION,
  configureProtect,
  getProtectConfig,
  defineContract,
  describeValueType,
  isValidTypeDescriptor,
  compileValidator,
  compileSchema,
  validateBoundary,
  createBoundary,
  createSignal,
  createReactiveStore,
  toPlain
};

// ============================================================================
// CLASS PROTECTION ENGINE (PRE-COMPILED CONTRACTS + STRICT / FAST / BOUNDARY / OFF)
// ============================================================================

function getPropertyDescriptor(obj, prop) {
  let current = obj;
  while (current !== null && current !== undefined) {
    const desc = Object.getOwnPropertyDescriptor(current, prop);
    if (desc) return desc;
    current = Object.getPrototypeOf(current);
  }
  return undefined;
}

function freezeInterfaceSchema(rawInterface, className) {
  if (rawInterface === undefined) return null;
  if (!isPlainObject(rawInterface)) {
    throw new TypeError(`[ProtectJS] ${className}.__Interface__ must be a plain object.`);
  }

  const frozen = Object.create(null);

  for (const [memberName, memberSpec] of Object.entries(rawInterface)) {
    if (isPlainObject(memberSpec)) {
      const clonedSpec = Object.create(null);
      for (const [key, val] of Object.entries(memberSpec)) {
        if (key === '__before' || key === '__after') {
          if (typeof val !== 'function') {
            throw new TypeError(
              `[ProtectJS] ${className}.${memberName}.${key} must be a function, received "${describeValueType(val)}".`
            );
          }
          clonedSpec[key] = val;
        } else if (key === '__boundary' || key === '__allowExtraArgs') {
          clonedSpec[key] = Boolean(val);
        } else if (key === '__fallback') {
          clonedSpec[key] = val;
        } else if (key === '__params') {
          if (!Array.isArray(val) || !val.every(isValidTypeDescriptor)) {
            throw new TypeError(
              `[ProtectJS] ${className}.${memberName}.__params must be an array of valid type descriptors.`
            );
          }
          clonedSpec[key] = Object.freeze([...val]);
        } else if (key === '__return') {
          if (!isValidTypeDescriptor(val)) {
            throw new TypeError(
              `[ProtectJS] ${className}.${memberName}.__return has an invalid type descriptor: "${formatDescriptor(val)}".`
            );
          }
          clonedSpec[key] = Array.isArray(val)
            ? Object.freeze([...val])
            : isPlainObject(val)
              ? Object.freeze({ ...val })
              : val;
        } else {
          if (!isValidTypeDescriptor(val)) {
            throw new TypeError(
              `[ProtectJS] ${className}.${memberName} parameter "${key}" has an invalid type descriptor: "${formatDescriptor(val)}".`
            );
          }
          clonedSpec[key] = Array.isArray(val)
            ? Object.freeze([...val])
            : isPlainObject(val)
              ? Object.freeze({ ...val })
              : val;
        }
      }
      frozen[memberName] = Object.freeze(clonedSpec);
    } else if (isValidTypeDescriptor(memberSpec)) {
      frozen[memberName] = Array.isArray(memberSpec)
        ? Object.freeze([...memberSpec])
        : memberSpec;
    } else {
      throw new TypeError(
        `[ProtectJS] ${className}.__Interface__.${memberName} must be an interface definition object or valid type descriptor.`
      );
    }
  }

  return Object.freeze(frozen);
}

function collectProtectedMetadata(instance, BaseClass) {
  const properties = [];
  const methods = [];

  for (const key of Object.getOwnPropertyNames(instance)) {
    if (isProtectedKey(key)) properties.push(key);
  }

  let proto = Object.getPrototypeOf(instance);
  while (proto && proto !== Object.prototype) {
    for (const key of Object.getOwnPropertyNames(proto)) {
      if (key !== 'constructor' && isProtectedKey(key) && !methods.includes(key)) {
        methods.push(key);
      }
    }
    proto = Object.getPrototypeOf(proto);
  }

  return Object.freeze({
    Class: BaseClass.name || 'AnonymousClass',
    Methods: Object.freeze(methods),
    Properties: Object.freeze(properties),
  });
}

/**
 * Pre-compiles a method contract ONCE into a flat, zero-alloc validation & dispatch plan.
 */
function compileMethodContract(className, methodName, spec, method, violationPolicy) {
  const isPositional = Array.isArray(spec.__params);
  const allowExtraArgs = spec.__allowExtraArgs === true;
  const beforeHook = spec.__before || null;
  const afterHook = spec.__after || null;
  const fallback = spec.__fallback;
  const hasReturnContract = Object.prototype.hasOwnProperty.call(spec, '__return');
  const returnDescriptor = hasReturnContract ? spec.__return : undefined;
  const returnCheck = hasReturnContract ? compileValidator(returnDescriptor) : null;
  const returnLabel = hasReturnContract ? formatDescriptor(returnDescriptor) : null;
  const promiseInner = hasReturnContract ? parsePromiseInnerDescriptor(returnDescriptor) : null;
  const promiseInnerCheck = promiseInner !== null ? compileValidator(promiseInner) : null;
  const promiseInnerLabel = promiseInner !== null ? formatDescriptor(promiseInner) : null;
  const expectsPromiseDirectly =
    hasReturnContract &&
    (returnDescriptor === Promise ||
      (typeof returnDescriptor === 'string' && returnDescriptor.trim().toLowerCase() === 'promise'));
  const expectsWildcard = returnDescriptor === '*' || returnDescriptor === 'any';
  const methodIsAsync = isAsyncFunction(method);

  // Compile parameter plan
  let paramNames = null;
  let paramChecks = null;
  let paramLabels = null;
  let paramOptional = null;
  let paramAllowedSet = null;
  let paramCount = 0;

  if (isPositional) {
    paramCount = spec.__params.length;
    paramChecks = new Array(paramCount);
    paramLabels = new Array(paramCount);
    paramOptional = new Array(paramCount);
    for (let i = 0; i < paramCount; i++) {
      const d = spec.__params[i];
      const check = compileValidator(d);
      paramChecks[i] = check;
      paramLabels[i] = formatDescriptor(d);
      paramOptional[i] = check(undefined);
    }
  } else {
    paramNames = [];
    for (const k of Object.keys(spec)) {
      if (!RESERVED_INTERFACE_KEYS.has(k)) paramNames.push(k);
    }
    paramCount = paramNames.length;
    paramChecks = new Array(paramCount);
    paramLabels = new Array(paramCount);
    paramOptional = new Array(paramCount);
    paramAllowedSet = new Set(paramNames);
    for (let i = 0; i < paramCount; i++) {
      const d = spec[paramNames[i]];
      const check = compileValidator(d);
      paramChecks[i] = check;
      paramLabels[i] = formatDescriptor(d);
      paramOptional[i] = check(undefined);
    }
  }

  function validateArgsFast(args) {
    if (isPositional) {
      if (!allowExtraArgs && args.length > paramCount) {
        return new TypeError(
          `[ProtectJS] ${className}.${methodName} expects at most ${paramCount} argument(s), received ${args.length}.`
        );
      }
      for (let i = 0; i < paramCount; i++) {
        const val = args[i];
        if (i >= args.length && !paramOptional[i]) {
          return new TypeError(
            `[ProtectJS] ${className}.${methodName}: missing required argument at index ${i} (expected "${paramLabels[i]}").`
          );
        }
        if (!paramChecks[i](val)) {
          return new TypeError(
            `[ProtectJS] ${className}.${methodName}: argument at index ${i} must be of type "${paramLabels[i]}", received "${describeValueType(val)}".`
          );
        }
      }
      return null;
    }

    if (paramCount === 0) {
      if (args.length === 0) return null;
      const firstArg = args[0];
      if (firstArg !== undefined && !isPlainObject(firstArg)) {
        return new ReferenceError(
          `[ProtectJS] ${className}.${methodName} expects a named-arguments object or no arguments, received "${describeValueType(firstArg)}".`
        );
      }
      if (firstArg !== undefined) {
        for (const providedKey in firstArg) {
          if (Object.prototype.hasOwnProperty.call(firstArg, providedKey)) {
            return new TypeError(
              `[ProtectJS] ${className}.${methodName}: "${providedKey}" is not declared in the class interface.`
            );
          }
        }
      }
      return null;
    }

    if (args.length === 0) {
      return new ReferenceError(
        `[ProtectJS] ${className}.${methodName} requires a named-arguments object (${paramNames.join(', ')}).`
      );
    }
    const provided = args[0];
    if (!isPlainObject(provided)) {
      return new ReferenceError(
        `[ProtectJS] ${className}.${methodName} requires a named-arguments object (${paramNames.join(', ')}).`
      );
    }

    for (const providedKey in provided) {
      if (Object.prototype.hasOwnProperty.call(provided, providedKey) && !paramAllowedSet.has(providedKey)) {
        return new TypeError(
          `[ProtectJS] ${className}.${methodName}: "${providedKey}" is not a specified named argument in the class interface.`
        );
      }
    }

    for (let i = 0; i < paramCount; i++) {
      const pName = paramNames[i];
      const val = provided[pName];
      if (val === undefined && !Object.prototype.hasOwnProperty.call(provided, pName)) {
        if (!paramOptional[i]) {
          return new TypeError(
            `[ProtectJS] ${className}.${methodName}: missing required argument "${pName}" (expected "${paramLabels[i]}").`
          );
        }
        continue;
      }
      if (!paramChecks[i](val)) {
        return new TypeError(
          `[ProtectJS] ${className}.${methodName}: argument "${pName}" must be of type "${paramLabels[i]}", received "${describeValueType(val)}".`
        );
      }
    }
    return null;
  }

  function finalizeReturnFast(rawTarget, result, callParam0) {
    if ((methodIsAsync || isPromiseLike(result)) && isPromiseLike(result)) {
      if (hasReturnContract) {
        if (promiseInnerCheck !== null) {
          return result.then((resolved) => {
            if (!promiseInnerCheck(resolved)) {
              const err = new TypeError(
                `[ProtectJS] ${className}.${methodName} must resolve to type "${promiseInnerLabel}", received "${describeValueType(resolved)}".`
              );
              return handleViolation(err, violationPolicy, {
                kind: 'return',
                className,
                methodName,
                fallback,
              }).fallback;
            }
            return afterHook ? afterHook.call(rawTarget, resolved, callParam0) : resolved;
          });
        }
        if (expectsPromiseDirectly || expectsWildcard) {
          return afterHook ? result.then((r) => afterHook.call(rawTarget, r, callParam0)) : result;
        }
        if (methodIsAsync) {
          return result.then((resolved) => {
            if (!returnCheck(resolved)) {
              const err = new TypeError(
                `[ProtectJS] ${className}.${methodName} must resolve to type "${returnLabel}", received "${describeValueType(resolved)}".`
              );
              return handleViolation(err, violationPolicy, {
                kind: 'return',
                className,
                methodName,
                fallback,
              }).fallback;
            }
            return afterHook ? afterHook.call(rawTarget, resolved, callParam0) : resolved;
          });
        }
        if (!returnCheck(result)) {
          const err = new TypeError(
            `[ProtectJS] ${className}.${methodName} must return type "${returnLabel}", received "${describeValueType(result)}".`
          );
          return handleViolation(err, violationPolicy, {
            kind: 'return',
            className,
            methodName,
            fallback,
          }).fallback;
        }
      }
      return afterHook ? result.then((r) => afterHook.call(rawTarget, r, callParam0)) : result;
    }

    if (hasReturnContract && !returnCheck(result)) {
      const err = new TypeError(
        `[ProtectJS] ${className}.${methodName} must return type "${returnLabel}", received "${describeValueType(result)}".`
      );
      return handleViolation(err, violationPolicy, {
        kind: 'return',
        className,
        methodName,
        fallback,
      }).fallback;
    }

    return afterHook ? afterHook.call(rawTarget, result, callParam0) : result;
  }

  // ULTRA-FAST HOT PATH: synchronous method, no __before/__after hooks
  if (!beforeHook && !afterHook && !methodIsAsync) {
    return function fastContractWrapper(rawTarget, args) {
      const argErr = validateArgsFast(args);
      if (argErr !== null) {
        return handleViolation(argErr, violationPolicy, {
          kind: 'params',
          className,
          methodName,
          fallback,
        }).fallback;
      }
      const result = method.apply(rawTarget, args);
      if (hasReturnContract) {
        if (isPromiseLike(result)) {
          return finalizeReturnFast(rawTarget, result, args[0]);
        }
        if (!returnCheck(result)) {
          const err = new TypeError(
            `[ProtectJS] ${className}.${methodName} must return type "${returnLabel}", received "${describeValueType(result)}".`
          );
          return handleViolation(err, violationPolicy, {
            kind: 'return',
            className,
            methodName,
            fallback,
          }).fallback;
        }
      }
      return result;
    };
  }

  // FULL AOP / ASYNC PATH
  return function fullContractWrapper(rawTarget, args) {
    const argErr = validateArgsFast(args);
    if (argErr !== null) {
      return handleViolation(argErr, violationPolicy, {
        kind: 'params',
        className,
        methodName,
        fallback,
      }).fallback;
    }

    if (beforeHook) {
      const beforeResult = beforeHook.apply(rawTarget, args);

      const finalizeCall = (resolvedBefore) => {
        let effectiveArgs = args;

        if (resolvedBefore !== undefined) {
          if (isPlainObject(resolvedBefore) && args.length > 0 && isPlainObject(args[0])) {
            const origKeys = Object.keys(args[0]);
            const transformsParams =
              origKeys.length === 0
                ? Object.keys(resolvedBefore).some((k) => k in spec && !RESERVED_INTERFACE_KEYS.has(k))
                : origKeys.every((k) => k in resolvedBefore);

            if (transformsParams) {
              effectiveArgs = [resolvedBefore, ...args.slice(1)];
              if (method.length > effectiveArgs.length) {
                effectiveArgs.push(resolvedBefore);
              }
            } else {
              effectiveArgs = [...args, resolvedBefore];
            }
          } else {
            effectiveArgs = [...args, resolvedBefore];
          }
        }

        const result = method.apply(rawTarget, effectiveArgs);
        return finalizeReturnFast(rawTarget, result, effectiveArgs[0]);
      };

      if (isPromiseLike(beforeResult)) {
        return beforeResult.then(finalizeCall);
      }
      return finalizeCall(beforeResult);
    }

    const result = method.apply(rawTarget, args);
    return finalizeReturnFast(rawTarget, result, args[0]);
  };
}

/**
 * Wraps an ES6 class with ProtectJS runtime contracts, access control, and AOP hooks.
 *
 * @template {new (...args: any[]) => any} T
 * @param {boolean} allowExtend - Whether the wrapped class may be subclassed via `extends`.
 * @param {T} BaseClass - The ES6 class constructor to protect.
 * @param {Object} [options] - Optional v3.0 performance & error policy config (`mode`, `onViolation`).
 * @returns {T} The protected class constructor.
 */
export function __Protect__(allowExtend = false, BaseClass, options = {}) {
  if (typeof allowExtend !== 'boolean') {
    throw new TypeError(
      `[ProtectJS] First argument (allowExtend) must be a boolean, received "${describeValueType(allowExtend)}".`
    );
  }

  if (typeof BaseClass !== 'function' || !BaseClass.prototype) {
    throw new TypeError(
      `[ProtectJS] Second argument must be a valid class constructor, received "${describeValueType(BaseClass)}".`
    );
  }

  const className = BaseClass.name || 'ProtectedClass';
  const mode = options?.mode || GLOBAL_CONFIG.mode;
  const violationPolicy = options?.onViolation || GLOBAL_CONFIG.onViolation;

  // MODE 'off': Zero-overhead production strip path (native ES6 class, `new` + optional lock only)
  if (mode === 'off') {
    if (allowExtend) return BaseClass;
    class LockedFastClass extends BaseClass {
      constructor(...args) {
        if (new.target !== LockedFastClass) {
          throw new TypeError(`[ProtectJS] Class "${className}" is locked and cannot be extended.`);
        }
        super(...args);
      }
    }
    Object.defineProperty(LockedFastClass, 'name', { value: className, configurable: true });
    return LockedFastClass;
  }

  // MODE 'fast' or 'boundary': ZERO-PROXY ENGINE (100% Native V8 Property Speed, structuredClone & Vue/Solid safe!)
  if (mode === 'fast' || mode === 'boundary') {
    class FastProtectedClass extends BaseClass {
      constructor(...args) {
        if (!allowExtend && new.target !== FastProtectedClass) {
          throw new TypeError(`[ProtectJS] Class "${className}" is locked and cannot be extended.`);
        }
        super(...args);

        const rawTarget = this;
        const interfaceSpec = freezeInterfaceSchema(rawTarget.__Interface__, className);
        const debugEnabled = rawTarget.__Debug__ === true;

        // Move `__`-prefixed own properties into non-enumerable hidden backing + WeakMap vault
        // so Object.keys(), JSON.stringify(), structuredClone(), and Vue/Solid ignore them at 0 Proxy cost!
        const vault = Object.create(null);
        const ownNames = Object.getOwnPropertyNames(rawTarget);
        for (let i = 0; i < ownNames.length; i++) {
          const k = ownNames[i];
          if (isProtectedKey(k)) {
            vault[k] = rawTarget[k];
            Object.defineProperty(rawTarget, k, {
              value: k === '__Interface__' && interfaceSpec !== null ? interfaceSpec : rawTarget[k],
              writable: k !== '__Interface__',
              enumerable: false,
              configurable: true,
            });
          }
        }
        PROTECTED_VAULT.set(rawTarget, vault);

        if (debugEnabled && typeof console !== 'undefined' && typeof console.info === 'function') {
          const meta = collectProtectedMetadata(rawTarget, BaseClass);
          console.info('__Protected__', {
            Mode: mode,
            Class: meta.Class,
            Properties: meta.Properties,
            Methods: meta.Methods,
            Interface: interfaceSpec ? Object.freeze(Object.keys(interfaceSpec)) : Object.freeze([]),
          });
        }

        // Attach pre-compiled method contracts directly onto the instance (NO Proxy!)
        if (interfaceSpec !== null) {
          for (const prop of Object.keys(interfaceSpec)) {
            const spec = interfaceSpec[prop];
            if (!isPlainObject(spec)) continue;
            // In 'boundary' mode, skip internal methods not explicitly tagged `__boundary: true`
            if (mode === 'boundary' && spec.__boundary !== true) continue;

            const desc = getPropertyDescriptor(rawTarget, prop);
            if (desc && typeof desc.value === 'function') {
              const compiled = compileMethodContract(className, prop, spec, desc.value, violationPolicy);
              Object.defineProperty(rawTarget, prop, {
                value: function (...callArgs) {
                  return compiled(rawTarget, callArgs);
                },
                writable: false,
                enumerable: false,
                configurable: false,
              });
            }
          }
        }

        // Ensure clean toJSON() serialization if class didn't define one
        if (typeof rawTarget.toJSON !== 'function') {
          Object.defineProperty(rawTarget, 'toJSON', {
            value() {
              return toPlain(rawTarget);
            },
            writable: false,
            enumerable: false,
            configurable: true,
          });
        }

        // Seal locked instances so no rogue properties can be added/deleted at native V8 speed
        if (!allowExtend) {
          Object.seal(rawTarget);
        }
      }
    }

    Object.defineProperty(FastProtectedClass, 'name', { value: className, configurable: true });
    return FastProtectedClass;
  }

  // MODE 'strict' (Default — 100% v2.0.0 backward-compatible + Pre-Compiled Validators + Framework/Serialization Safe)
  class ProtectedClass extends BaseClass {
    constructor(...args) {
      super(...args);

      const rawTarget = this;
      const interfaceSpec = freezeInterfaceSchema(rawTarget.__Interface__, className);
      const debugEnabled = rawTarget.__Debug__ === true;
      const protectedMeta = collectProtectedMetadata(rawTarget, BaseClass);

      if (interfaceSpec !== null) {
        Object.defineProperty(rawTarget, '__Interface__', {
          value: interfaceSpec,
          writable: false,
          enumerable: false,
          configurable: true,
        });
      }

      if (debugEnabled && typeof console !== 'undefined' && typeof console.info === 'function') {
        console.info('__Protected__', {
          Class: protectedMeta.Class,
          Properties: protectedMeta.Properties,
          Methods: protectedMeta.Methods,
          Interface: interfaceSpec ? Object.freeze(Object.keys(interfaceSpec)) : Object.freeze([]),
        });
      }

      // Pre-compile all getter/setter validators & cache descriptors for fast O(1) lookup
      const getterChecks = interfaceSpec ? new Map() : null;
      const setterChecks = interfaceSpec ? new Map() : null;
      if (interfaceSpec) {
        for (const [k, memberSpec] of Object.entries(interfaceSpec)) {
          const getExpected = isPlainObject(memberSpec) ? memberSpec.__return : memberSpec;
          if (getExpected !== undefined) {
            getterChecks.set(k, {
              check: compileValidator(getExpected),
              label: formatDescriptor(getExpected),
            });
          }
          const setExpected = isPlainObject(memberSpec)
            ? memberSpec.value ?? memberSpec.__return
            : memberSpec;
          if (setExpected !== undefined) {
            setterChecks.set(k, {
              check: compileValidator(setExpected),
              label: formatDescriptor(setExpected),
            });
          }
        }
      }

      const methodWrapperCache = new Map();

      // Pre-scan prototype + own accessors (getters/setters) ONCE at instantiation so normal
      // data property reads/writes never call Object.getOwnPropertyDescriptor on the hot path!
      let accessorMap = null;
      const collectAccessors = (obj) => {
        let cur = obj;
        while (cur && cur !== Object.prototype) {
          const names = Object.getOwnPropertyNames(cur);
          for (let i = 0, n = names.length; i < n; i++) {
            const k = names[i];
            if (k === 'constructor' || isProtectedKey(k)) continue;
            if (accessorMap && accessorMap.has(k)) continue;
            const d = Object.getOwnPropertyDescriptor(cur, k);
            if (d && (typeof d.get === 'function' || typeof d.set === 'function')) {
              if (!accessorMap) accessorMap = new Map();
              accessorMap.set(k, d);
            }
          }
          cur = Object.getPrototypeOf(cur);
        }
      };
      collectAccessors(rawTarget);

      const createMethodWrapper = (prop, method) => {
        const existing = methodWrapperCache.get(prop);
        if (existing) return existing;

        const spec = interfaceSpec && isPlainObject(interfaceSpec[prop])
          ? interfaceSpec[prop]
          : null;

        let wrapped;
        if (!spec) {
          wrapped = function (...callArgs) {
            return method.apply(rawTarget, callArgs);
          };
        } else {
          const compiled = compileMethodContract(className, prop, spec, method, violationPolicy);
          wrapped = function (...callArgs) {
            return compiled(rawTarget, callArgs);
          };
        }

        methodWrapperCache.set(prop, wrapped);
        return wrapped;
      };

      const defaultToJSON = () => toPlain(rawTarget);

      const instanceHandler = {
        get(target, prop) {
          if (typeof prop === 'symbol') {
            if (prop === RAW_TARGET_SYMBOL) return target;
            if (prop === INSPECT_SYMBOL) {
              return () => ({
                ...toPlain(target),
                '[ProtectJS]': `${className} (${protectedMeta.Properties.length} protected props)`,
              });
            }
            const value = Reflect.get(target, prop, target);
            return typeof value === 'function' ? value.bind(target) : value;
          }

          if (prop.charCodeAt(0) === 95 && prop.charCodeAt(1) === 95) {
            // Vue 3 reactivity opt-out so Vue never double-proxies a ProtectJS instance
            if (prop === '__v_skip') return true;
            const err = new ReferenceError(
              `[ProtectJS] Protected property or method "${prop}" on "${className}" cannot be accessed from outside its class execution context.`
            );
            return handleViolation(err, violationPolicy, { kind: 'access', className, prop }).fallback;
          }

          if (accessorMap !== null) {
            const descriptor = accessorMap.get(prop);
            if (descriptor && typeof descriptor.get === 'function') {
              const val = descriptor.get.call(target);
              if (getterChecks) {
                const gc = getterChecks.get(prop);
                if (gc && !gc.check(val)) {
                  const err = new TypeError(
                    `[ProtectJS] ${className} getter "${prop}" must return type "${gc.label}", received "${describeValueType(val)}".`
                  );
                  return handleViolation(err, violationPolicy, { kind: 'getter', className, prop }).fallback;
                }
              }
              return val;
            }
          }

          if (prop === 'toJSON' && typeof target.toJSON !== 'function') {
            return defaultToJSON;
          }

          const value = target[prop];
          if (typeof value === 'function') {
            if (OBJECT_PROTO_KEYS.has(prop) && !(interfaceSpec && prop in interfaceSpec)) {
              return value.bind(target);
            }
            return createMethodWrapper(prop, value);
          }

          return value;
        },

        set(target, prop, value) {
          if (typeof prop === 'symbol') {
            return Reflect.set(target, prop, value, target);
          }

          if (prop.charCodeAt(0) === 95 && prop.charCodeAt(1) === 95) {
            const err = new ReferenceError(
              `[ProtectJS] Protected property or method "${prop}" on "${className}" cannot be modified from outside its class execution context.`
            );
            handleViolation(err, violationPolicy, { kind: 'mutation', className, prop });
            return true;
          }

          if (accessorMap !== null) {
            const descriptor = accessorMap.get(prop);
            if (descriptor) {
              if (typeof descriptor.set !== 'function') {
                const err = new TypeError(
                  `[ProtectJS] Cannot assign to read-only property "${prop}" on "${className}".`
                );
                handleViolation(err, violationPolicy, { kind: 'readonly', className, prop });
                return true;
              }
              if (setterChecks) {
                const sc = setterChecks.get(prop);
                if (sc && !sc.check(value)) {
                  const err = new TypeError(
                    `[ProtectJS] ${className} setter "${prop}" expects type "${sc.label}", received "${describeValueType(value)}".`
                  );
                  handleViolation(err, violationPolicy, { kind: 'setter', className, prop });
                  return true;
                }
              }
              descriptor.set.call(target, value);
              return true;
            }
          }

          const existing = target[prop];
          if (typeof existing === 'function') {
            const err = new ReferenceError(
              `[ProtectJS] Method "${prop}" on "${className}" cannot be overwritten from outside its class execution context.`
            );
            handleViolation(err, violationPolicy, { kind: 'overwrite', className, prop });
            return true;
          }

          if (!allowExtend && existing === undefined && !(prop in target)) {
            const err = new TypeError(
              `[ProtectJS] Cannot add new property "${prop}" to locked instance of "${className}".`
            );
            handleViolation(err, violationPolicy, { kind: 'extend', className, prop });
            return true;
          }

          target[prop] = value;
          return true;
        },

        has(target, prop) {
          if (isProtectedKey(prop)) return false;
          return Reflect.has(target, prop);
        },

        deleteProperty(target, prop) {
          if (isProtectedKey(prop)) {
            const err = new ReferenceError(
              `[ProtectJS] Protected property or method "${prop}" on "${className}" cannot be deleted from outside its class execution context.`
            );
            handleViolation(err, violationPolicy, { kind: 'delete', className, prop });
            return false;
          }
          if (typeof target[prop] === 'function') {
            const err = new ReferenceError(
              `[ProtectJS] Method "${prop}" on "${className}" cannot be deleted.`
            );
            handleViolation(err, violationPolicy, { kind: 'delete', className, prop });
            return false;
          }
          if (!allowExtend) {
            const err = new TypeError(
              `[ProtectJS] Cannot delete property "${prop}" on locked instance of "${className}".`
            );
            handleViolation(err, violationPolicy, { kind: 'delete', className, prop });
            return false;
          }
          return Reflect.deleteProperty(target, prop);
        },

        ownKeys(target) {
          return Reflect.ownKeys(target).filter((key) => !isProtectedKey(key));
        },

        getOwnPropertyDescriptor(target, prop) {
          if (isProtectedKey(prop)) return undefined;
          return Reflect.getOwnPropertyDescriptor(target, prop);
        },

        defineProperty(target, prop, descriptor) {
          if (isProtectedKey(prop)) {
            const err = new ReferenceError(
              `[ProtectJS] Cannot define protected property "${prop}" on "${className}" from outside its class execution context.`
            );
            handleViolation(err, violationPolicy, { kind: 'define', className, prop });
            return false;
          }
          if (typeof target[prop] === 'function') {
            const err = new ReferenceError(
              `[ProtectJS] Cannot redefine method "${prop}" on "${className}".`
            );
            handleViolation(err, violationPolicy, { kind: 'define', className, prop });
            return false;
          }
          if (!allowExtend && !Object.prototype.hasOwnProperty.call(target, prop)) {
            const err = new TypeError(
              `[ProtectJS] Cannot define new property "${prop}" on locked instance of "${className}".`
            );
            handleViolation(err, violationPolicy, { kind: 'define', className, prop });
            return false;
          }
          const ok = Reflect.defineProperty(target, prop, descriptor);
          if (ok && descriptor && (typeof descriptor.get === 'function' || typeof descriptor.set === 'function')) {
            if (!accessorMap) accessorMap = new Map();
            accessorMap.set(prop, descriptor);
          }
          return ok;
        },

        setPrototypeOf() {
          const err = new TypeError(
            `[ProtectJS] Cannot modify the prototype chain of a protected "${className}" instance.`
          );
          handleViolation(err, violationPolicy, { kind: 'prototype', className });
          return false;
        },
      };

      return new Proxy(rawTarget, instanceHandler);
    }
  }

  Object.defineProperty(ProtectedClass, 'name', {
    value: className,
    configurable: true,
  });

  const ProxiedClass = new Proxy(ProtectedClass, {
    apply() {
      throw new TypeError(`[ProtectJS] Class "${className}" cannot be invoked without "new".`);
    },

    construct(target, args, newTarget) {
      if (!allowExtend && newTarget !== ProxiedClass) {
        throw new TypeError(`[ProtectJS] Class "${className}" is locked and cannot be extended.`);
      }
      return Reflect.construct(target, args, newTarget);
    },

    get(target, prop) {
      if (typeof prop === 'symbol') {
        const value = Reflect.get(target, prop, target);
        return typeof value === 'function' ? value.bind(target) : value;
      }

      if (isProtectedKey(prop)) {
        throw new ReferenceError(
          `[ProtectJS] Protected static member "${prop}" on "${className}" cannot be accessed from outside its class.`
        );
      }

      if (prop === 'prototype') {
        return Reflect.get(target, prop, target);
      }

      const descriptor = getPropertyDescriptor(target, prop);
      if (descriptor && typeof descriptor.get === 'function') {
        return descriptor.get.call(BaseClass);
      }

      const value = Reflect.get(target, prop, BaseClass);
      if (typeof value === 'function') {
        return value.bind(BaseClass);
      }
      return value;
    },

    set(target, prop, value) {
      if (isProtectedKey(prop)) {
        throw new ReferenceError(
          `[ProtectJS] Protected static member "${prop}" on "${className}" cannot be modified from outside its class.`
        );
      }
      if (prop === 'prototype') {
        throw new TypeError(`[ProtectJS] Cannot reassign prototype of protected class "${className}".`);
      }
      const descriptor = getPropertyDescriptor(target, prop);
      if (descriptor && typeof descriptor.set === 'function') {
        descriptor.set.call(BaseClass, value);
        return true;
      }
      if (!allowExtend && !(prop in target)) {
        throw new TypeError(`[ProtectJS] Cannot add static property "${prop}" to locked class "${className}".`);
      }
      return Reflect.set(target, prop, value, BaseClass);
    },

    has(target, prop) {
      if (isProtectedKey(prop)) return false;
      return Reflect.has(target, prop);
    },

    deleteProperty(target, prop) {
      if (isProtectedKey(prop)) {
        throw new ReferenceError(
          `[ProtectJS] Protected static member "${prop}" on "${className}" cannot be deleted.`
        );
      }
      return Reflect.deleteProperty(target, prop);
    },

    ownKeys(target) {
      return Reflect.ownKeys(target).filter((key) => !isProtectedKey(key));
    },

    getOwnPropertyDescriptor(target, prop) {
      if (isProtectedKey(prop)) return undefined;
      return Reflect.getOwnPropertyDescriptor(target, prop);
    },

    setPrototypeOf() {
      throw new TypeError(`[ProtectJS] Cannot modify the prototype chain of protected class "${className}".`);
    },
  });

  return ProxiedClass;
}

// Attach v3 convenience utilities directly on __Protect__ for script-tag & namespace ergonomics
__Protect__.VERSION = VERSION;
__Protect__.configure = configureProtect;
__Protect__.getConfig = getProtectConfig;
__Protect__.defineContract = defineContract;
__Protect__.compileValidator = compileValidator;
__Protect__.compileSchema = compileSchema;
__Protect__.validate = validateBoundary;
__Protect__.boundary = createBoundary;
__Protect__.signal = createSignal;
__Protect__.store = createReactiveStore;
__Protect__.toPlain = toPlain;

// Universal global attachment for browser `<script>` tags, Node.js, Bun, Deno, and Web Workers
if (typeof globalThis !== 'undefined') {
  try {
    if (globalThis.__Protect__ !== __Protect__) {
      globalThis.__Protect__ = __Protect__;
    }
  } catch {
    // Ignore in frozen/restricted global environments
  }
}

export default __Protect__;
