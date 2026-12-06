/**
 * ProtectJS v2.0.0 TypeScript Definitions
 * @license MIT
 */

export declare const VERSION: string;

export type ProtectPrimitiveType =
  | 'undefined'
  | 'null'
  | 'boolean'
  | 'number'
  | 'string'
  | 'bigint'
  | 'symbol'
  | 'object'
  | 'function'
  | 'any'
  | '*';

export type ProtectBuiltinTypeName =
  | 'array'
  | 'Array'
  | 'date'
  | 'Date'
  | 'regexp'
  | 'RegExp'
  | 'map'
  | 'Map'
  | 'set'
  | 'Set'
  | 'promise'
  | 'Promise'
  | 'error'
  | 'Error';

export type ProtectConstructor<T = any> =
  | (abstract new (...args: any[]) => T)
  | (new (...args: any[]) => T)
  | ArrayConstructor
  | DateConstructor
  | RegExpConstructor
  | MapConstructor
  | SetConstructor
  | PromiseConstructor
  | StringConstructor
  | NumberConstructor
  | BooleanConstructor
  | BigIntConstructor
  | SymbolConstructor
  | FunctionConstructor
  | ObjectConstructor;

export type ProtectPromiseDescriptor =
  | `Promise<${string}>`
  | `promise<${string}>`
  | { readonly promise: ProtectTypeDescriptor }
  | { readonly resolves: ProtectTypeDescriptor };

export type ProtectSingleTypeDescriptor =
  | ProtectPrimitiveType
  | ProtectBuiltinTypeName
  | ProtectConstructor
  | ProtectPromiseDescriptor
  | `${ProtectPrimitiveType | ProtectBuiltinTypeName}?`
  | `${string}|${string}`;

export type ProtectTypeDescriptor =
  | ProtectSingleTypeDescriptor
  | readonly ProtectSingleTypeDescriptor[];

export type ProtectBeforeHook<TParams = Record<string, any>, TResult = any> = (
  params: TParams,
  ...extraArgs: any[]
) => TResult;

export type ProtectAfterHook<TResult = any, TTransformed = any, TParams = Record<string, any>> = (
  result: TResult,
  params?: TParams
) => TTransformed;

export interface ProtectMethodContract {
  /** Middleware executed after parameter validation and before the method body. */
  __before?: ProtectBeforeHook;
  /** Middleware executed after the method returns (or resolves) and after `__return` validation. */
  __after?: ProtectAfterHook;
  /** Expected return type (supports primitives, constructors, unions, and `Promise<T>`). */
  __return?: ProtectTypeDescriptor;
  /** Named parameter type contracts. */
  [parameterName: string]:
    | ProtectTypeDescriptor
    | ProtectBeforeHook
    | ProtectAfterHook
    | undefined;
}

export interface ProtectInterfaceSchema {
  /** Method contract object or shorthand type descriptor for getters/setters. */
  [memberName: string]: ProtectMethodContract | ProtectTypeDescriptor;
}

export interface ProtectDebugMetadata {
  readonly Class: string;
  readonly Properties: readonly string[];
  readonly Methods: readonly string[];
  readonly Interface: readonly string[];
}

export interface ProtectableClassInstance {
  /** Optional debug mode toggle; logs protected member summary on instantiation. */
  __Debug__?: boolean;
  /** Optional runtime Design-by-Contract and AOP middleware schema. */
  __Interface__?: ProtectInterfaceSchema;
}

export type ClassConstructor<T = any, TArgs extends any[] = any[]> = new (...args: TArgs) => T;

/**
 * Wraps an ES6 class with ProtectJS runtime contracts, `__` access protection,
 * `new` keyword enforcement, inheritance locking, and `__before`/`__after` AOP hooks.
 *
 * @param allowExtend When `false`, subclassing via `extends` and adding new instance properties are blocked.
 * @param BaseClass The ES6 class constructor to wrap.
 */
export declare function __Protect__<T extends ClassConstructor>(
  allowExtend: boolean,
  BaseClass: T
): T;

export default __Protect__;

declare global {
  var __Protect__: typeof import('./index.d.ts').__Protect__;

  interface Window {
    __Protect__: typeof import('./index.d.ts').__Protect__;
  }
}
