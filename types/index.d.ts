/**
 * ProtectJS v3.0.0 TypeScript Definitions
 * Full generic inference for contracts, boundary schemas, zero-Proxy signals, and runtime modes.
 * @license MIT
 */

export declare const VERSION: string;

export type ProtectMode = 'strict' | 'fast' | 'boundary' | 'off';

export interface ProtectViolationContext {
  readonly kind: 'params' | 'return' | 'access' | 'mutation' | 'readonly' | 'setter' | 'getter' | 'overwrite' | 'extend' | 'delete' | 'define' | 'prototype' | 'boundary' | 'signal' | 'store';
  readonly className?: string;
  readonly methodName?: string;
  readonly prop?: string;
  readonly name?: string;
  readonly key?: string;
  readonly issues?: readonly BoundaryIssue[];
  readonly fallback?: unknown;
}

export type ProtectViolationHandler = (error: Error, context?: ProtectViolationContext) => unknown;

export type ProtectViolationPolicy = 'throw' | 'warn' | 'silent' | ProtectViolationHandler;

export interface ProtectGlobalConfig {
  readonly mode: ProtectMode;
  readonly onViolation: ProtectViolationPolicy;
}

export interface ProtectOptions {
  /** Execution engine mode: 'strict' (full Proxy), 'fast' (zero-Proxy native V8), 'boundary' (boundary methods only), or 'off'. */
  mode?: ProtectMode;
  /** Violation handling policy: 'throw' (dev default), 'warn', 'silent', or a custom telemetry/fallback handler. */
  onViolation?: ProtectViolationPolicy;
}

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

export interface ProtectPredicateDescriptor<T = unknown> {
  readonly test: (value: unknown) => value is T;
  readonly label?: string;
}

export type ProtectPromiseDescriptor =
  | `Promise<${string}>`
  | `promise<${string}>`
  | { readonly promise: ProtectTypeDescriptor }
  | { readonly resolves: ProtectTypeDescriptor };

export type ProtectSingleTypeDescriptor =
  | ProtectPrimitiveType
  | ProtectBuiltinTypeName
  | ProtectConstructor
  | ProtectPredicateDescriptor
  | ProtectPromiseDescriptor
  | `${ProtectPrimitiveType | ProtectBuiltinTypeName}?`
  | `${ProtectPrimitiveType | ProtectBuiltinTypeName}[]`
  | `${string}|${string}`;

export type ProtectTypeDescriptor =
  | ProtectSingleTypeDescriptor
  | readonly ProtectSingleTypeDescriptor[];

/**
 * Maps a ProtectJS type descriptor to its inferred TypeScript type (eliminates duplicate .d.ts boilerplate).
 */
export type InferTypeDescriptor<D> =
  D extends 'string' ? string :
  D extends 'number' ? number :
  D extends 'boolean' ? boolean :
  D extends 'bigint' ? bigint :
  D extends 'symbol' ? symbol :
  D extends 'null' ? null :
  D extends 'undefined' ? undefined :
  D extends 'object' ? Record<string, unknown> :
  D extends 'function' ? (...args: any[]) => any :
  D extends 'array' | 'Array' ? unknown[] :
  D extends 'string[]' ? string[] :
  D extends 'number[]' ? number[] :
  D extends 'boolean[]' ? boolean[] :
  D extends 'date' | 'Date' ? Date :
  D extends 'regexp' | 'RegExp' ? RegExp :
  D extends 'map' | 'Map' ? Map<unknown, unknown> :
  D extends 'set' | 'Set' ? Set<unknown> :
  D extends 'error' | 'Error' ? Error :
  D extends 'any' | '*' ? any :
  D extends `${infer Base}?` ? InferTypeDescriptor<Base> | undefined :
  D extends new (...args: any[]) => infer Instance ? Instance :
  D extends ProtectPredicateDescriptor<infer T> ? T :
  any;

export type BoundarySchema = {
  readonly [field: string]: ProtectTypeDescriptor | BoundarySchema;
};

export type InferSchema<S> =
  S extends BoundarySchema
    ? { [K in keyof S]: S[K] extends BoundarySchema ? InferSchema<S[K]> : InferTypeDescriptor<S[K]> }
    : InferTypeDescriptor<S>;

export interface BoundaryIssue {
  readonly path: string;
  readonly expected: string;
  readonly received: string;
  readonly message: string;
}

export type BoundaryResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: TypeError; readonly issues: readonly BoundaryIssue[] };

export interface BoundaryOptions<TFallback = undefined> {
  name?: string;
  onViolation?: ProtectViolationPolicy;
  fallback?: TFallback;
}

export type ProtectBeforeHook<TParams = Record<string, any>, TResult = any> = (
  params: TParams,
  ...extraArgs: any[]
) => TResult;

export type ProtectAfterHook<TResult = any, TTransformed = any, TParams = Record<string, any>> = (
  result: TResult,
  params?: TParams
) => TTransformed;

export interface ProtectMethodContract {
  __before?: ProtectBeforeHook;
  __after?: ProtectAfterHook;
  __return?: ProtectTypeDescriptor;
  __params?: readonly ProtectTypeDescriptor[];
  __allowExtraArgs?: boolean;
  /** Marks a method for validation when class runs in `mode: 'boundary'`. */
  __boundary?: boolean;
  /** Safe fallback value returned when `onViolation` is `'warn'` or `'silent'`. */
  __fallback?: unknown;
  [parameterName: string]:
    | ProtectTypeDescriptor
    | ProtectBeforeHook
    | ProtectAfterHook
    | readonly ProtectTypeDescriptor[]
    | boolean
    | unknown
    | undefined;
}

export interface ProtectInterfaceSchema {
  [memberName: string]: ProtectMethodContract | ProtectTypeDescriptor;
}

export interface ProtectDebugMetadata {
  readonly Class: string;
  readonly Properties: readonly string[];
  readonly Methods: readonly string[];
  readonly Interface: readonly string[];
}

export interface ProtectableClassInstance {
  __Debug__?: boolean;
  __Interface__?: ProtectInterfaceSchema;
}

export interface ProtectSignal<T> {
  get(): T;
  peek(): T;
  readonly version: number;
  set(nextValue: T): T;
  update(updater: (current: T) => T): T;
  subscribe(listener: (next: T, prev: T) => void): () => void;
  toJSON(): T;
}

export interface ProtectReactiveStore<T extends Record<string, any>> {
  get<K extends keyof T>(key: K): T[K];
  set<K extends keyof T>(key: K, nextValue: T[K]): boolean;
  batch<R>(fn: (store: ProtectReactiveStore<T>) => R): R;
  subscribe(listener: (key: keyof T, next: any, prev: any) => void): () => void;
  subscribe<K extends keyof T>(key: K, listener: (next: T[K], prev: T[K], key: K) => void): () => void;
  snapshot(): Partial<T>;
  toJSON(): Partial<T>;
}

export type ClassConstructor<T = any, TArgs extends any[] = any[]> = new (...args: TArgs) => T;

export declare function configureProtect(options: ProtectOptions): ProtectGlobalConfig;
export declare function getProtectConfig(): ProtectGlobalConfig;
export declare function defineContract<const T extends ProtectInterfaceSchema | BoundarySchema>(schema: T): T;
export declare function describeValueType(value: unknown): string;
export declare function isValidTypeDescriptor(descriptor: unknown): boolean;
export declare function compileValidator(descriptor: ProtectTypeDescriptor): (value: unknown) => boolean;
export declare function compileSchema<const S extends BoundarySchema | ProtectTypeDescriptor>(
  schema: S,
  schemaName?: string
): (input: unknown) => BoundaryResult<InferSchema<S>>;
export declare function validateBoundary<const S extends BoundarySchema | ProtectTypeDescriptor>(
  schema: S,
  input: unknown,
  schemaName?: string
): BoundaryResult<InferSchema<S>>;
export declare function createBoundary<const S extends BoundarySchema | ProtectTypeDescriptor, TResult, TFallback = undefined>(
  schema: S,
  handler: (data: InferSchema<S>, ...rest: any[]) => TResult,
  options?: BoundaryOptions<TFallback>
): (input: unknown, ...rest: any[]) => TResult | TFallback;
export declare function createSignal<T>(
  initialValue: T,
  typeDescriptor?: ProtectTypeDescriptor | null,
  options?: { name?: string; onViolation?: ProtectViolationPolicy }
): ProtectSignal<T>;
export declare function createReactiveStore<T extends Record<string, any>>(
  initialState: T,
  schema?: Partial<Record<keyof T, ProtectTypeDescriptor>> | null,
  options?: { name?: string; onViolation?: ProtectViolationPolicy }
): ProtectReactiveStore<T>;
export declare function toPlain<T extends object>(instance: T): Record<string, unknown>;

export interface ProtectNamespace {
  <T extends ClassConstructor>(allowExtend: boolean, BaseClass: T, options?: ProtectOptions): T;
  readonly VERSION: string;
  configure: typeof configureProtect;
  getConfig: typeof getProtectConfig;
  defineContract: typeof defineContract;
  compileValidator: typeof compileValidator;
  compileSchema: typeof compileSchema;
  validate: typeof validateBoundary;
  boundary: typeof createBoundary;
  signal: typeof createSignal;
  store: typeof createReactiveStore;
  toPlain: typeof toPlain;
}

export declare const __Protect__: ProtectNamespace;
export default __Protect__;

declare global {
  var __Protect__: ProtectNamespace;

  interface Window {
    __Protect__: ProtectNamespace;
  }
}
