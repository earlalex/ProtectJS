/**
 * ProtectJS v3.1.0 TypeScript Definitions
 * Full recursive generic inference for string unions, typed arrays, Promises,
 * composable schema combinators, optional keys, Zero-Proxy signals, and runtime modes.
 * @license MIT
 */

export declare const VERSION: string;

export type ProtectMode = 'strict' | 'fast' | 'boundary' | 'off';

export interface ProtectViolationContext {
  readonly kind:
    | 'params'
    | 'return'
    | 'access'
    | 'mutation'
    | 'readonly'
    | 'setter'
    | 'getter'
    | 'overwrite'
    | 'extend'
    | 'delete'
    | 'define'
    | 'prototype'
    | 'boundary'
    | 'signal'
    | 'store';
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
  /** Execution engine mode: 'strict' (full Proxy), 'fast' (Zero-Proxy public slots + guarded WeakMap __ vault), 'boundary' (boundary methods only), or 'off'. */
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

/** Accepts either a TypeScript type-guard predicate OR a standard boolean refinement predicate. */
export interface ProtectPredicateDescriptor<T = unknown> {
  readonly test: ((value: unknown) => value is T) | ((value: unknown) => boolean);
  readonly label?: string;
}

export type ProtectPromiseDescriptor =
  | `Promise<${string}>`
  | `promise<${string}>`
  | { readonly promise: ProtectTypeDescriptor }
  | { readonly resolves: ProtectTypeDescriptor };

// ============================================================================
// SCHEMA COMBINATOR DESCRIPTORS
// ============================================================================

export declare const SCHEMA_KIND: unique symbol;

export interface LiteralDescriptor<V extends string | number | boolean | null | undefined | bigint = any> {
  readonly [SCHEMA_KIND]: 'literal';
  readonly value: V;
  readonly label: string;
}

export interface OneOfDescriptor<T = any> {
  readonly [SCHEMA_KIND]: 'oneOf';
  readonly values: readonly T[];
  readonly label: string;
}

export interface ArrayOfDescriptor<S = any> {
  readonly [SCHEMA_KIND]: 'arrayOf';
  readonly item: S;
  readonly label: string;
}

export interface OptionalDescriptor<S = any> {
  readonly [SCHEMA_KIND]: 'optional';
  readonly inner: S;
  readonly label: string;
}

export interface NullableDescriptor<S = any> {
  readonly [SCHEMA_KIND]: 'nullable';
  readonly inner: S;
  readonly label: string;
}

export interface DiscriminatedUnionDescriptor<
  TagKey extends string = string,
  Variants extends Record<string, BoundarySchemaNode> = Record<string, BoundarySchemaNode>
> {
  readonly [SCHEMA_KIND]: 'discriminatedUnion';
  readonly tagKey: TagKey;
  readonly variants: Variants;
  readonly label: string;
}

export interface LazyDescriptor<S = any> {
  readonly [SCHEMA_KIND]: 'lazy';
  readonly factory: () => S;
  readonly label: string;
}

export interface RefinedDescriptor<Base = any> {
  readonly [SCHEMA_KIND]: 'refine';
  readonly base: Base;
  readonly predicate: (value: any) => boolean;
  readonly label: string;
}

export type ProtectCombinatorDescriptor =
  | LiteralDescriptor
  | OneOfDescriptor
  | ArrayOfDescriptor
  | OptionalDescriptor
  | NullableDescriptor
  | DiscriminatedUnionDescriptor
  | LazyDescriptor
  | RefinedDescriptor;

export type ProtectSingleTypeDescriptor =
  | ProtectPrimitiveType
  | ProtectBuiltinTypeName
  | ProtectConstructor
  | ProtectPredicateDescriptor
  | ProtectPromiseDescriptor
  | ProtectCombinatorDescriptor
  | `${ProtectPrimitiveType | ProtectBuiltinTypeName}?`
  | `${ProtectPrimitiveType | ProtectBuiltinTypeName}[]`
  | `${ProtectPrimitiveType | ProtectBuiltinTypeName}[]?`
  | `(${string})[]`
  | `(${string})[]?`
  | `${string}|${string}`;

export type ProtectTypeDescriptor =
  | ProtectSingleTypeDescriptor
  | readonly ProtectSingleTypeDescriptor[];

export type BoundarySchema = {
  readonly [field: string]: BoundarySchemaNode;
};

export type BoundarySchemaNode = ProtectTypeDescriptor | BoundarySchema;

// ============================================================================
// RECURSIVE TYPE INFERENCE (UNIONS, ARRAYS, PROMISES, COMBINATORS, OPTIONAL KEYS)
// ============================================================================

type Trim<S extends string> =
  S extends ` ${infer Rest}` ? Trim<Rest> :
  S extends `${infer Rest} ` ? Trim<Rest> :
  S;

type InferPrimitiveName<S extends string> =
  S extends 'string' ? string :
  S extends 'number' ? number :
  S extends 'boolean' ? boolean :
  S extends 'bigint' ? bigint :
  S extends 'symbol' ? symbol :
  S extends 'null' ? null :
  S extends 'undefined' ? undefined :
  S extends 'object' ? Record<string, unknown> :
  S extends 'function' ? (...args: any[]) => any :
  S extends 'array' | 'Array' ? unknown[] :
  S extends 'date' | 'Date' ? Date :
  S extends 'regexp' | 'RegExp' ? RegExp :
  S extends 'map' | 'Map' ? Map<unknown, unknown> :
  S extends 'set' | 'Set' ? Set<unknown> :
  S extends 'promise' | 'Promise' ? Promise<unknown> :
  S extends 'error' | 'Error' ? Error :
  S extends 'any' | '*' ? any :
  never;

type InferStringDescriptor<S extends string> =
  Trim<S> extends `Promise<${infer Inner}>` ? Promise<InferStringDescriptor<Inner>> :
  Trim<S> extends `promise<${infer Inner}>` ? Promise<InferStringDescriptor<Inner>> :
  Trim<S> extends `(${infer Grouped})[]?` ? InferStringDescriptor<Grouped>[] | undefined :
  Trim<S> extends `(${infer Grouped})[]` ? InferStringDescriptor<Grouped>[] :
  Trim<S> extends `${infer Left}|${infer Right}`
    ? InferStringDescriptor<Left> | InferStringDescriptor<Right>
    : Trim<S> extends `(${infer Grouped})`
      ? InferStringDescriptor<Grouped>
      : Trim<S> extends `${infer Base}?`
        ? InferStringDescriptor<Base> | undefined
        : Trim<S> extends `${infer Elem}[]`
          ? InferStringDescriptor<Elem>[]
          : InferPrimitiveName<Trim<S>> extends never
            ? unknown
            : InferPrimitiveName<Trim<S>>;

export type InferTypeDescriptor<D> =
  D extends string ? InferStringDescriptor<D> :
  D extends LiteralDescriptor<infer V> ? V :
  D extends OneOfDescriptor<infer T> ? T :
  D extends ArrayOfDescriptor<infer S> ? InferSchema<S>[] :
  D extends OptionalDescriptor<infer S> ? InferSchema<S> | undefined :
  D extends NullableDescriptor<infer S> ? InferSchema<S> | null :
  D extends DiscriminatedUnionDescriptor<infer _TagKey, infer Variants>
    ? { [K in keyof Variants]: InferSchema<Variants[K]> }[keyof Variants] :
  D extends LazyDescriptor<infer S> ? InferSchema<S> :
  D extends RefinedDescriptor<infer Base> ? InferSchema<Base> :
  D extends readonly (infer Elem)[] ? InferTypeDescriptor<Elem> :
  D extends { readonly promise: infer Inner } ? Promise<InferTypeDescriptor<Inner>> :
  D extends { readonly resolves: infer Inner } ? Promise<InferTypeDescriptor<Inner>> :
  D extends new (...args: any[]) => infer Instance ? Instance :
  D extends { readonly test: (value: unknown) => value is infer T } ? T :
  D extends ProtectPredicateDescriptor ? unknown :
  unknown;

type IsOptionalNode<N> =
  N extends OptionalDescriptor<any> ? true :
  N extends `${string}?` ? true :
  false;

type OptionalKeys<S extends BoundarySchema> = {
  [K in keyof S]: IsOptionalNode<S[K]> extends true ? K : never;
}[keyof S];

type RequiredKeys<S extends BoundarySchema> = Exclude<keyof S, OptionalKeys<S>>;

type Prettify<T> = { [K in keyof T]: T[K] } & {};

export type InferSchema<S> =
  S extends ProtectCombinatorDescriptor ? InferTypeDescriptor<S> :
  S extends ProtectPredicateDescriptor ? InferTypeDescriptor<S> :
  S extends { readonly promise: any } | { readonly resolves: any } ? InferTypeDescriptor<S> :
  S extends BoundarySchema
    ? Prettify<
        { [K in RequiredKeys<S>]: InferSchema<S[K]> } &
        { [K in OptionalKeys<S>]?: InferSchema<S[K]> }
      >
    : InferTypeDescriptor<S>;

// ============================================================================
// BOUNDARY RESULTS & METHOD CONTRACTS
// ============================================================================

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
  /** Safe fallback value or factory `(err, ctx) => val` returned when `onViolation` is `'warn'` or `'silent'`. */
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

// ============================================================================
// ZERO-PROXY SIGNALS, COMPUTED & REACTIVE STORE
// ============================================================================

export interface ProtectSignal<T> {
  get(): T;
  peek(): T;
  readonly version: number;
  set(nextValue: T): T;
  update(updater: (current: T) => T): T;
  subscribe(listener: (next: T, prev: T) => void): () => void;
  toJSON(): T;
}

export interface ProtectComputed<T> {
  get(): T;
  peek(): T;
  readonly version: number;
  subscribe(listener: (next: T, prev: T) => void): () => void;
  dispose(): void;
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

// ============================================================================
// EXPORTED FUNCTIONS
// ============================================================================

export declare function configureProtect(options: ProtectOptions): ProtectGlobalConfig;
export interface ProtectDiagnosticEvent {
  kind: string;
  name: string;
  message: string;
  healed: boolean;
  issues: readonly BoundaryIssue[];
  timestamp: string;
}

export interface ProtectDiagnosticsSnapshot {
  readonly version: string;
  readonly totalChecks: number;
  readonly healedCount: number;
  readonly violationCount: number;
  readonly recentEvents: readonly ProtectDiagnosticEvent[];
}

export interface SelfHealingBoundaryOptions {
  name?: string;
  stripProtected?: boolean;
  warn?: boolean;
  onHeal?: (error: TypeError, context: { kind: string; name: string; issues: readonly BoundaryIssue[]; rawInput: unknown }) => void;
}

export interface PersistedSignalOptions {
  name?: string;
  onViolation?: ProtectViolationPolicy;
  storage?: 'local' | 'session' | { getItem(k: string): string | null; setItem(k: string, v: string): void };
  syncTabs?: boolean;
}

export interface ProtectPersistedSignal<T> extends ProtectSignal<T> {
  reset(): T;
  dispose(): void;
}

export declare function getProtectConfig(): ProtectGlobalConfig;
export declare function getProtectDiagnostics(): ProtectDiagnosticsSnapshot;
export declare function clearProtectDiagnostics(): void;
export declare function defineContract<const T extends ProtectInterfaceSchema | BoundarySchema>(schema: T): T;
export declare function describeValueType(value: unknown): string;
export declare function isValidTypeDescriptor(descriptor: unknown): boolean;
export declare function compileValidator(descriptor: ProtectTypeDescriptor): (value: unknown) => boolean;

export declare function literal<const V extends string | number | boolean | null | undefined | bigint>(
  value: V
): LiteralDescriptor<V>;
export declare function oneOf<const T extends readonly (string | number | boolean | null)[]>(
  values: T
): OneOfDescriptor<T[number]>;
export declare function arrayOf<const S extends BoundarySchemaNode>(itemSchema: S): ArrayOfDescriptor<S>;
export declare function optional<const S extends BoundarySchemaNode>(innerSchema: S): OptionalDescriptor<S>;
export declare function nullable<const S extends BoundarySchemaNode>(innerSchema: S): NullableDescriptor<S>;
export declare function plainObject(label?: string): RefinedDescriptor<'object'>;
export declare function discriminatedUnion<
  const TagKey extends string,
  const Variants extends Record<string, BoundarySchemaNode>
>(tagKey: TagKey, variants: Variants): DiscriminatedUnionDescriptor<TagKey, Variants>;
export declare function lazy<S extends BoundarySchemaNode>(factory: () => S): LazyDescriptor<S>;
export declare function refine<const Base extends BoundarySchemaNode>(
  baseSchema: Base,
  predicate: (value: InferSchema<Base>) => boolean,
  label?: string
): RefinedDescriptor<Base>;
export declare function pattern(regex: RegExp, label?: string): RefinedDescriptor<'string'>;
export declare function range(min?: number, max?: number, label?: string): RefinedDescriptor<'number'>;
export declare function minLength(min: number, label?: string): RefinedDescriptor<'string|array'>;
export declare function maxLength(max: number, label?: string): RefinedDescriptor<'string|array'>;
export declare function email(label?: string): RefinedDescriptor<'string'>;

export declare function compileSchema<const S extends BoundarySchemaNode>(
  schema: S,
  schemaName?: string
): (input: unknown) => BoundaryResult<InferSchema<S>>;
export declare function validateBoundary<const S extends BoundarySchemaNode>(
  schema: S,
  input: unknown,
  schemaName?: string
): BoundaryResult<InferSchema<S>>;
export declare function createBoundary<const S extends BoundarySchemaNode, TResult, TFallback = undefined>(
  schema: S,
  handler: (data: InferSchema<S>, ...rest: any[]) => TResult,
  options?: BoundaryOptions<TFallback>
): (input: unknown, ...rest: any[]) => TResult | TFallback;
export declare function createSelfHealingBoundary<const S extends BoundarySchemaNode, THealed = InferSchema<S>>(
  schema: S,
  healFn: (rawInput: unknown, issues: readonly BoundaryIssue[], error: TypeError | null, ...rest: any[]) => THealed,
  options?: SelfHealingBoundaryOptions
): (input: unknown, ...rest: any[]) => InferSchema<S> | THealed;

export declare function createSignal<T>(
  initialValue: T,
  typeDescriptor?: ProtectTypeDescriptor | null,
  options?: { name?: string; onViolation?: ProtectViolationPolicy }
): ProtectSignal<T>;
export declare function createPersistedSignal<T>(
  storageKey: string,
  initialValue: T,
  typeDescriptor?: ProtectTypeDescriptor | null,
  options?: PersistedSignalOptions
): ProtectPersistedSignal<T>;
export declare function createComputed<T>(
  deps: readonly { subscribe(fn: (...args: any[]) => void): () => void }[],
  computeFn: () => T,
  typeDescriptor?: ProtectTypeDescriptor | null,
  options?: { name?: string; onViolation?: ProtectViolationPolicy }
): ProtectComputed<T>;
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
  getDiagnostics: typeof getProtectDiagnostics;
  clearDiagnostics: typeof clearProtectDiagnostics;
  defineContract: typeof defineContract;
  compileValidator: typeof compileValidator;
  compileSchema: typeof compileSchema;
  validate: typeof validateBoundary;
  boundary: typeof createBoundary;
  selfHealingBoundary: typeof createSelfHealingBoundary;
  literal: typeof literal;
  oneOf: typeof oneOf;
  arrayOf: typeof arrayOf;
  optional: typeof optional;
  nullable: typeof nullable;
  plainObject: typeof plainObject;
  discriminatedUnion: typeof discriminatedUnion;
  lazy: typeof lazy;
  refine: typeof refine;
  pattern: typeof pattern;
  range: typeof range;
  minLength: typeof minLength;
  maxLength: typeof maxLength;
  email: typeof email;
  signal: typeof createSignal;
  persistedSignal: typeof createPersistedSignal;
  computed: typeof createComputed;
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
