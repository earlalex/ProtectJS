/*! ProtectJS v2.0.0 | (c) Earl Alexander | MIT License */
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/protect.js
var protect_exports = {};
__export(protect_exports, {
  VERSION: () => VERSION,
  __Protect__: () => __Protect__,
  default: () => protect_default
});
module.exports = __toCommonJS(protect_exports);
var VERSION = "2.0.0";
var RESERVED_INTERFACE_KEYS = /* @__PURE__ */ new Set(["__before", "__after", "__return"]);
var PRIMITIVE_TYPES = /* @__PURE__ */ new Set([
  "undefined",
  "null",
  "boolean",
  "number",
  "string",
  "bigint",
  "symbol",
  "object",
  "function",
  "any",
  "*"
]);
var BUILTIN_TYPE_NAMES = /* @__PURE__ */ new Map([
  ["array", (v) => Array.isArray(v)],
  ["Array", (v) => Array.isArray(v)],
  ["date", (v) => v instanceof Date && !Number.isNaN(v.getTime())],
  ["Date", (v) => v instanceof Date && !Number.isNaN(v.getTime())],
  ["regexp", (v) => v instanceof RegExp],
  ["RegExp", (v) => v instanceof RegExp],
  ["map", (v) => v instanceof Map],
  ["Map", (v) => v instanceof Map],
  ["set", (v) => v instanceof Set],
  ["Set", (v) => v instanceof Set],
  ["promise", (v) => isPromiseLike(v)],
  ["Promise", (v) => isPromiseLike(v)],
  ["error", (v) => v instanceof Error],
  ["Error", (v) => v instanceof Error]
]);
var OBJECT_PROTO_KEYS = new Set(Object.getOwnPropertyNames(Object.prototype));
function isProtectedKey(prop) {
  return typeof prop === "string" && prop.startsWith("__");
}
function isPlainObject(value) {
  if (typeof value !== "object" || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === null || proto === Object.prototype || Object.getPrototypeOf(proto) === null && Object.prototype.toString.call(value) === "[object Object]";
}
function isPromiseLike(value) {
  return value instanceof Promise || typeof value === "object" && value !== null && typeof value.then === "function";
}
function isAsyncFunction(fn) {
  return typeof fn === "function" && fn.constructor?.name === "AsyncFunction";
}
function describeValueType(value) {
  if (value === null) return "null";
  if (value === void 0) return "undefined";
  if (typeof value === "number" && Number.isNaN(value)) return "NaN";
  if (Array.isArray(value)) return "Array";
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "Invalid Date" : "Date";
  if (value instanceof RegExp) return "RegExp";
  if (value instanceof Map) return "Map";
  if (value instanceof Set) return "Set";
  if (isPromiseLike(value)) return "Promise";
  if (typeof value === "object") {
    const ctorName = value.constructor?.name;
    return ctorName && ctorName !== "Object" ? ctorName : "object";
  }
  return typeof value;
}
function formatDescriptor(descriptor) {
  if (typeof descriptor === "string") return descriptor;
  if (typeof descriptor === "function") return descriptor.name || "Function";
  if (Array.isArray(descriptor)) return descriptor.map(formatDescriptor).join(" | ");
  if (isPlainObject(descriptor) && ("promise" in descriptor || "resolves" in descriptor)) {
    const inner = "promise" in descriptor ? descriptor.promise : descriptor.resolves;
    return `Promise<${formatDescriptor(inner)}>`;
  }
  return String(descriptor);
}
function parsePromiseInnerDescriptor(descriptor) {
  if (typeof descriptor === "string") {
    const trimmed = descriptor.trim();
    const match = /^Promise<(.+)>$/i.exec(trimmed);
    if (match) return match[1].trim();
    return null;
  }
  if (isPlainObject(descriptor)) {
    if ("promise" in descriptor) return descriptor.promise;
    if ("resolves" in descriptor) return descriptor.resolves;
  }
  return null;
}
function isValidTypeDescriptor(descriptor) {
  if (typeof descriptor === "function") return true;
  if (Array.isArray(descriptor)) {
    return descriptor.length > 0 && descriptor.every(isValidTypeDescriptor);
  }
  if (isPlainObject(descriptor)) {
    if ("promise" in descriptor) return isValidTypeDescriptor(descriptor.promise);
    if ("resolves" in descriptor) return isValidTypeDescriptor(descriptor.resolves);
    return false;
  }
  if (typeof descriptor !== "string") return false;
  const trimmed = descriptor.trim();
  if (!trimmed) return false;
  const promiseInner = parsePromiseInnerDescriptor(trimmed);
  if (promiseInner !== null) {
    return isValidTypeDescriptor(promiseInner);
  }
  if (trimmed.includes("|")) {
    const parts = trimmed.split("|").map((p) => p.trim());
    return parts.length > 0 && parts.every(isValidTypeDescriptor);
  }
  if (trimmed.endsWith("?") && trimmed.length > 1) {
    return isValidTypeDescriptor(trimmed.slice(0, -1).trim());
  }
  return PRIMITIVE_TYPES.has(trimmed) || BUILTIN_TYPE_NAMES.has(trimmed);
}
function matchesType(value, descriptor) {
  if (Array.isArray(descriptor)) {
    return descriptor.some((member) => matchesType(value, member));
  }
  if (typeof descriptor === "function") {
    if (descriptor === Array) return Array.isArray(value);
    if (descriptor === Date) return value instanceof Date && !Number.isNaN(value.getTime());
    if (descriptor === RegExp) return value instanceof RegExp;
    if (descriptor === Map) return value instanceof Map;
    if (descriptor === Set) return value instanceof Set;
    if (descriptor === Promise) return isPromiseLike(value);
    if (descriptor === String) return typeof value === "string" || value instanceof String;
    if (descriptor === Number) {
      return typeof value === "number" && !Number.isNaN(value) || value instanceof Number && !Number.isNaN(value.valueOf());
    }
    if (descriptor === Boolean) return typeof value === "boolean" || value instanceof Boolean;
    if (descriptor === BigInt) return typeof value === "bigint";
    if (descriptor === Symbol) return typeof value === "symbol";
    if (descriptor === Function) return typeof value === "function";
    if (descriptor === Object) return typeof value === "object" && value !== null;
    return value instanceof descriptor;
  }
  const promiseInner = parsePromiseInnerDescriptor(descriptor);
  if (promiseInner !== null) {
    return isPromiseLike(value);
  }
  if (typeof descriptor !== "string") return false;
  const trimmed = descriptor.trim();
  if (trimmed.includes("|")) {
    return trimmed.split("|").map((part) => part.trim()).some((part) => matchesType(value, part));
  }
  if (trimmed.endsWith("?") && trimmed.length > 1) {
    if (value === void 0) return true;
    return matchesType(value, trimmed.slice(0, -1).trim());
  }
  if (trimmed === "*" || trimmed === "any") return true;
  if (trimmed === "undefined") return value === void 0;
  if (trimmed === "null") return value === null;
  if (trimmed === "number") return typeof value === "number" && !Number.isNaN(value);
  if (trimmed === "object") return typeof value === "object" && value !== null;
  if (PRIMITIVE_TYPES.has(trimmed)) {
    return typeof value === trimmed;
  }
  const builtinCheck = BUILTIN_TYPE_NAMES.get(trimmed);
  if (builtinCheck) {
    return builtinCheck(value);
  }
  return false;
}
function getPropertyDescriptor(obj, prop) {
  let current = obj;
  while (current !== null && current !== void 0) {
    const desc = Object.getOwnPropertyDescriptor(current, prop);
    if (desc) return desc;
    current = Object.getPrototypeOf(current);
  }
  return void 0;
}
function freezeInterfaceSchema(rawInterface, className) {
  if (rawInterface === void 0) return null;
  if (!isPlainObject(rawInterface)) {
    throw new TypeError(
      `[ProtectJS] ${className}.__Interface__ must be a plain object.`
    );
  }
  const frozen = /* @__PURE__ */ Object.create(null);
  for (const [memberName, memberSpec] of Object.entries(rawInterface)) {
    if (isPlainObject(memberSpec)) {
      const clonedSpec = /* @__PURE__ */ Object.create(null);
      for (const [key, val] of Object.entries(memberSpec)) {
        if (key === "__before" || key === "__after") {
          if (typeof val !== "function") {
            throw new TypeError(
              `[ProtectJS] ${className}.${memberName}.${key} must be a function, received "${describeValueType(val)}".`
            );
          }
          clonedSpec[key] = val;
        } else if (key === "__return") {
          if (!isValidTypeDescriptor(val)) {
            throw new TypeError(
              `[ProtectJS] ${className}.${memberName}.__return has an invalid type descriptor: "${formatDescriptor(val)}".`
            );
          }
          clonedSpec[key] = Array.isArray(val) ? Object.freeze([...val]) : isPlainObject(val) ? Object.freeze({ ...val }) : val;
        } else {
          if (!isValidTypeDescriptor(val)) {
            throw new TypeError(
              `[ProtectJS] ${className}.${memberName} parameter "${key}" has an invalid type descriptor: "${formatDescriptor(val)}".`
            );
          }
          clonedSpec[key] = Array.isArray(val) ? Object.freeze([...val]) : isPlainObject(val) ? Object.freeze({ ...val }) : val;
        }
      }
      frozen[memberName] = Object.freeze(clonedSpec);
    } else if (isValidTypeDescriptor(memberSpec)) {
      frozen[memberName] = Array.isArray(memberSpec) ? Object.freeze([...memberSpec]) : memberSpec;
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
      if (key !== "constructor" && isProtectedKey(key) && !methods.includes(key)) {
        methods.push(key);
      }
    }
    proto = Object.getPrototypeOf(proto);
  }
  return Object.freeze({
    Class: BaseClass.name || "AnonymousClass",
    Methods: Object.freeze(methods),
    Properties: Object.freeze(properties)
  });
}
function validateParameters(className, methodName, spec, args) {
  const paramKeys = Object.keys(spec).filter((k) => !RESERVED_INTERFACE_KEYS.has(k));
  if (paramKeys.length === 0) {
    if (args.length === 0) return;
    const firstArg = args[0];
    if (firstArg !== void 0 && !isPlainObject(firstArg)) {
      throw new ReferenceError(
        `[ProtectJS] ${className}.${methodName} expects a named-arguments object or no arguments, received "${describeValueType(firstArg)}".`
      );
    }
    if (isPlainObject(firstArg)) {
      for (const providedKey of Object.keys(firstArg)) {
        throw new TypeError(
          `[ProtectJS] ${className}.${methodName}: "${providedKey}" is not declared in the class interface.`
        );
      }
    }
    return;
  }
  if (args.length === 0 || !isPlainObject(args[0])) {
    throw new ReferenceError(
      `[ProtectJS] ${className}.${methodName} requires a named-arguments object (${paramKeys.join(", ")}).`
    );
  }
  const provided = args[0];
  for (const providedKey of Object.keys(provided)) {
    if (!(providedKey in spec) || RESERVED_INTERFACE_KEYS.has(providedKey)) {
      throw new TypeError(
        `[ProtectJS] ${className}.${methodName}: "${providedKey}" is not a specified named argument in the class interface.`
      );
    }
  }
  for (const paramName of paramKeys) {
    const expectedType = spec[paramName];
    const hasKey = Object.prototype.hasOwnProperty.call(provided, paramName);
    const value = hasKey ? provided[paramName] : void 0;
    if (!hasKey && !matchesType(void 0, expectedType)) {
      throw new TypeError(
        `[ProtectJS] ${className}.${methodName}: missing required argument "${paramName}" (expected "${formatDescriptor(expectedType)}").`
      );
    }
    if (!matchesType(value, expectedType)) {
      throw new TypeError(
        `[ProtectJS] ${className}.${methodName}: argument "${paramName}" must be of type "${formatDescriptor(expectedType)}", received "${describeValueType(value)}".`
      );
    }
  }
}
function validateAndFinalizeReturn(className, methodName, spec, method, rawTarget, result, callParams) {
  const hasReturnContract = Object.prototype.hasOwnProperty.call(spec, "__return");
  const returnDescriptor = hasReturnContract ? spec.__return : void 0;
  const afterHook = spec.__after;
  const promiseInner = hasReturnContract ? parsePromiseInnerDescriptor(returnDescriptor) : null;
  const asyncMode = isAsyncFunction(method) || isPromiseLike(result);
  if (asyncMode && isPromiseLike(result)) {
    if (hasReturnContract) {
      const expectsPromiseDirectly = returnDescriptor === Promise || typeof returnDescriptor === "string" && returnDescriptor.trim().toLowerCase() === "promise";
      const expectsWildcard = returnDescriptor === "*" || returnDescriptor === "any";
      if (promiseInner !== null) {
        return result.then((resolved) => {
          if (!matchesType(resolved, promiseInner)) {
            throw new TypeError(
              `[ProtectJS] ${className}.${methodName} must resolve to type "${formatDescriptor(promiseInner)}", received "${describeValueType(resolved)}".`
            );
          }
          return afterHook ? afterHook.call(rawTarget, resolved, callParams) : resolved;
        });
      }
      if (expectsPromiseDirectly || expectsWildcard) {
        if (!afterHook) return result;
        return result.then((resolved) => afterHook.call(rawTarget, resolved, callParams));
      }
      if (isAsyncFunction(method)) {
        return result.then((resolved) => {
          if (!matchesType(resolved, returnDescriptor)) {
            throw new TypeError(
              `[ProtectJS] ${className}.${methodName} must resolve to type "${formatDescriptor(returnDescriptor)}", received "${describeValueType(resolved)}".`
            );
          }
          return afterHook ? afterHook.call(rawTarget, resolved, callParams) : resolved;
        });
      }
      if (!matchesType(result, returnDescriptor)) {
        throw new TypeError(
          `[ProtectJS] ${className}.${methodName} must return type "${formatDescriptor(returnDescriptor)}", received "${describeValueType(result)}".`
        );
      }
    }
    return afterHook ? result.then((resolved) => afterHook.call(rawTarget, resolved, callParams)) : result;
  }
  if (hasReturnContract && !matchesType(result, returnDescriptor)) {
    throw new TypeError(
      `[ProtectJS] ${className}.${methodName} must return type "${formatDescriptor(returnDescriptor)}", received "${describeValueType(result)}".`
    );
  }
  if (afterHook) {
    return afterHook.call(rawTarget, result, callParams);
  }
  return result;
}
function __Protect__(allowExtend = false, BaseClass) {
  if (typeof allowExtend !== "boolean") {
    throw new TypeError(
      `[ProtectJS] First argument (allowExtend) must be a boolean, received "${describeValueType(allowExtend)}".`
    );
  }
  if (typeof BaseClass !== "function" || !BaseClass.prototype) {
    throw new TypeError(
      `[ProtectJS] Second argument must be a valid class constructor, received "${describeValueType(BaseClass)}".`
    );
  }
  const className = BaseClass.name || "ProtectedClass";
  class ProtectedClass extends BaseClass {
    constructor(...args) {
      super(...args);
      const rawTarget = this;
      const interfaceSpec = freezeInterfaceSchema(rawTarget.__Interface__, className);
      const debugEnabled = rawTarget.__Debug__ === true;
      const protectedMeta = collectProtectedMetadata(rawTarget, BaseClass);
      if (interfaceSpec !== null) {
        Object.defineProperty(rawTarget, "__Interface__", {
          value: interfaceSpec,
          writable: false,
          enumerable: false,
          configurable: true
        });
      }
      if (debugEnabled && typeof console !== "undefined" && typeof console.info === "function") {
        console.info("__Protected__", {
          Class: protectedMeta.Class,
          Properties: protectedMeta.Properties,
          Methods: protectedMeta.Methods,
          Interface: interfaceSpec ? Object.freeze(Object.keys(interfaceSpec)) : Object.freeze([])
        });
      }
      const methodWrapperCache = /* @__PURE__ */ new Map();
      const createMethodWrapper = (prop, method) => {
        if (methodWrapperCache.has(prop)) return methodWrapperCache.get(prop);
        const spec = interfaceSpec && isPlainObject(interfaceSpec[prop]) ? interfaceSpec[prop] : null;
        const wrapped = function(...args2) {
          if (!spec) {
            return Reflect.apply(method, rawTarget, args2);
          }
          validateParameters(className, prop, spec, args2);
          let callArgs = [...args2];
          const beforeHook = spec.__before;
          if (beforeHook) {
            const beforeResult = beforeHook.call(rawTarget, ...args2);
            const finalizeCall = (resolvedBefore) => {
              let effectiveArgs = [...args2];
              if (resolvedBefore !== void 0) {
                if (isPlainObject(resolvedBefore) && args2.length > 0 && isPlainObject(args2[0])) {
                  const origKeys = Object.keys(args2[0]);
                  const transformsParams = origKeys.length === 0 ? Object.keys(resolvedBefore).some((k) => k in spec && !RESERVED_INTERFACE_KEYS.has(k)) : origKeys.every((k) => k in resolvedBefore);
                  if (transformsParams) {
                    effectiveArgs = [resolvedBefore, ...args2.slice(1)];
                    if (method.length > effectiveArgs.length) {
                      effectiveArgs.push(resolvedBefore);
                    }
                  } else {
                    effectiveArgs = [...args2, resolvedBefore];
                  }
                } else {
                  effectiveArgs = [...args2, resolvedBefore];
                }
              }
              const result2 = Reflect.apply(method, rawTarget, effectiveArgs);
              return validateAndFinalizeReturn(
                className,
                prop,
                spec,
                method,
                rawTarget,
                result2,
                effectiveArgs[0]
              );
            };
            if (isPromiseLike(beforeResult)) {
              return beforeResult.then(finalizeCall);
            }
            return finalizeCall(beforeResult);
          }
          const result = Reflect.apply(method, rawTarget, callArgs);
          return validateAndFinalizeReturn(
            className,
            prop,
            spec,
            method,
            rawTarget,
            result,
            callArgs[0]
          );
        };
        methodWrapperCache.set(prop, wrapped);
        return wrapped;
      };
      const instanceHandler = {
        get(target, prop) {
          if (typeof prop === "symbol") {
            const value2 = Reflect.get(target, prop, target);
            return typeof value2 === "function" ? value2.bind(target) : value2;
          }
          if (isProtectedKey(prop)) {
            throw new ReferenceError(
              `[ProtectJS] Protected property or method "${prop}" on "${className}" cannot be accessed from outside its class execution context.`
            );
          }
          const descriptor = getPropertyDescriptor(target, prop);
          if (descriptor && typeof descriptor.get === "function") {
            const val = descriptor.get.call(target);
            if (interfaceSpec && prop in interfaceSpec) {
              const memberSpec = interfaceSpec[prop];
              const expected = isPlainObject(memberSpec) ? memberSpec.__return : memberSpec;
              if (expected !== void 0 && !matchesType(val, expected)) {
                throw new TypeError(
                  `[ProtectJS] ${className} getter "${prop}" must return type "${formatDescriptor(expected)}", received "${describeValueType(val)}".`
                );
              }
            }
            return val;
          }
          const value = Reflect.get(target, prop, target);
          if (typeof value === "function") {
            if (OBJECT_PROTO_KEYS.has(prop) && !(interfaceSpec && prop in interfaceSpec)) {
              return value.bind(target);
            }
            return createMethodWrapper(prop, value);
          }
          return value;
        },
        set(target, prop, value) {
          if (typeof prop === "symbol") {
            return Reflect.set(target, prop, value, target);
          }
          if (isProtectedKey(prop)) {
            throw new ReferenceError(
              `[ProtectJS] Protected property or method "${prop}" on "${className}" cannot be modified from outside its class execution context.`
            );
          }
          const descriptor = getPropertyDescriptor(target, prop);
          if (descriptor && (typeof descriptor.get === "function" || typeof descriptor.set === "function")) {
            if (typeof descriptor.set !== "function") {
              throw new TypeError(
                `[ProtectJS] Cannot assign to read-only property "${prop}" on "${className}".`
              );
            }
            if (interfaceSpec && prop in interfaceSpec) {
              const memberSpec = interfaceSpec[prop];
              const expected = isPlainObject(memberSpec) ? memberSpec.value ?? memberSpec.__return : memberSpec;
              if (expected !== void 0 && !matchesType(value, expected)) {
                throw new TypeError(
                  `[ProtectJS] ${className} setter "${prop}" expects type "${formatDescriptor(expected)}", received "${describeValueType(value)}".`
                );
              }
            }
            descriptor.set.call(target, value);
            return true;
          }
          if (typeof target[prop] === "function") {
            throw new ReferenceError(
              `[ProtectJS] Method "${prop}" on "${className}" cannot be overwritten from outside its class execution context.`
            );
          }
          if (!allowExtend && !(prop in target)) {
            throw new TypeError(
              `[ProtectJS] Cannot add new property "${prop}" to locked instance of "${className}".`
            );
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
            throw new ReferenceError(
              `[ProtectJS] Protected property "${prop}" on "${className}" cannot be deleted from outside its class execution context.`
            );
          }
          if (typeof target[prop] === "function") {
            throw new ReferenceError(
              `[ProtectJS] Method "${prop}" on "${className}" cannot be deleted.`
            );
          }
          if (!allowExtend) {
            throw new TypeError(
              `[ProtectJS] Cannot delete property "${prop}" on locked instance of "${className}".`
            );
          }
          return Reflect.deleteProperty(target, prop);
        },
        ownKeys(target) {
          return Reflect.ownKeys(target).filter((key) => !isProtectedKey(key));
        },
        getOwnPropertyDescriptor(target, prop) {
          if (isProtectedKey(prop)) return void 0;
          return Reflect.getOwnPropertyDescriptor(target, prop);
        },
        defineProperty(target, prop, descriptor) {
          if (isProtectedKey(prop)) {
            throw new ReferenceError(
              `[ProtectJS] Cannot define protected property "${prop}" on "${className}" from outside its class execution context.`
            );
          }
          if (typeof target[prop] === "function") {
            throw new ReferenceError(
              `[ProtectJS] Cannot redefine method "${prop}" on "${className}".`
            );
          }
          if (!allowExtend && !Object.prototype.hasOwnProperty.call(target, prop)) {
            throw new TypeError(
              `[ProtectJS] Cannot define new property "${prop}" on locked instance of "${className}".`
            );
          }
          return Reflect.defineProperty(target, prop, descriptor);
        },
        setPrototypeOf() {
          throw new TypeError(
            `[ProtectJS] Cannot modify the prototype chain of a protected "${className}" instance.`
          );
        }
      };
      return new Proxy(rawTarget, instanceHandler);
    }
  }
  Object.defineProperty(ProtectedClass, "name", {
    value: className,
    configurable: true
  });
  const ProxiedClass = new Proxy(ProtectedClass, {
    apply() {
      throw new TypeError(
        `[ProtectJS] Class "${className}" cannot be invoked without "new".`
      );
    },
    construct(target, args, newTarget) {
      if (!allowExtend && newTarget !== ProxiedClass) {
        throw new TypeError(
          `[ProtectJS] Class "${className}" is locked and cannot be extended.`
        );
      }
      return Reflect.construct(target, args, newTarget);
    },
    get(target, prop) {
      if (typeof prop === "symbol") {
        const value2 = Reflect.get(target, prop, target);
        return typeof value2 === "function" ? value2.bind(target) : value2;
      }
      if (isProtectedKey(prop)) {
        throw new ReferenceError(
          `[ProtectJS] Protected static member "${prop}" on "${className}" cannot be accessed from outside its class.`
        );
      }
      if (prop === "prototype") {
        return Reflect.get(target, prop, target);
      }
      const descriptor = getPropertyDescriptor(target, prop);
      if (descriptor && typeof descriptor.get === "function") {
        return descriptor.get.call(BaseClass);
      }
      const value = Reflect.get(target, prop, BaseClass);
      if (typeof value === "function") {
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
      if (prop === "prototype") {
        throw new TypeError(
          `[ProtectJS] Cannot reassign prototype of protected class "${className}".`
        );
      }
      const descriptor = getPropertyDescriptor(target, prop);
      if (descriptor && typeof descriptor.set === "function") {
        descriptor.set.call(BaseClass, value);
        return true;
      }
      if (!allowExtend && !(prop in target)) {
        throw new TypeError(
          `[ProtectJS] Cannot add static property "${prop}" to locked class "${className}".`
        );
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
      if (isProtectedKey(prop)) return void 0;
      return Reflect.getOwnPropertyDescriptor(target, prop);
    },
    setPrototypeOf() {
      throw new TypeError(
        `[ProtectJS] Cannot modify the prototype chain of protected class "${className}".`
      );
    }
  });
  return ProxiedClass;
}
if (typeof globalThis !== "undefined") {
  try {
    if (globalThis.__Protect__ !== __Protect__) {
      globalThis.__Protect__ = __Protect__;
    }
  } catch {
  }
}
var protect_default = __Protect__;
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  VERSION,
  __Protect__
});
/**
 * ProtectJS v2.0.0
 * Lightweight, zero-dependency runtime Design-by-Contract & AOP class wrapper.
 *
 * Enforces:
 * 1. `new` keyword instantiation and class inheritance locks (`__Protect__(allowExtend, BaseClass)`)
 * 2. Protected (`__`-prefixed) properties and methods hidden from external access & enumeration
 * 3. Runtime named-argument & return type checking via `this.__Interface__`
 * 4. Method lifecycle middleware hooks (`__before` and `__after`)
 * 5. Safe console diagnostics via `this.__Debug__`
 *
 * @license MIT
 */
//# sourceMappingURL=protect.cjs.map
