import __Protect__, {
  __Protect__ as namedProtect,
  VERSION,
  configureProtect,
  defineContract,
  compileSchema,
  validateBoundary,
  createBoundary,
  createSignal,
  createComputed,
  createReactiveStore,
  literal,
  oneOf,
  arrayOf,
  optional,
  nullable,
  discriminatedUnion,
  lazy,
  refine,
  pattern,
  range,
  minLength,
  maxLength,
  email,
  toPlain,
  type ProtectInterfaceSchema,
  type ProtectableClassInstance,
  type InferSchema,
  type InferTypeDescriptor,
} from '../types/index.js';

class AccountModel {
  constructor(public id: string) {}
}

const schema: ProtectInterfaceSchema = {
  greet: {
    name: 'string',
    count: 'number?',
    tag: ['string', 'null'],
    account: AccountModel,
    custom: { test: (v: unknown) => typeof v === 'string' && v.length > 0, label: 'NonEmpty' },
    __boundary: true,
    __fallback: () => 'fallback',
    __before: (params) => ({ ...params }),
    __after: (result: string) => result.trim(),
    __return: 'string',
  },
  fetchAsync: {
    id: 'string|number',
    __return: 'Promise<string|null>',
  },
  balance: 'number',
};

const ProtectedService = __Protect__(
  true,
  class Service implements ProtectableClassInstance {
    __Debug__ = false;
    __Interface__ = schema;
    public title: string;

    constructor(title: string) {
      this.title = title;
    }

    greet({ name }: { name: string }): string {
      return `${this.title}: ${name}`;
    }

    async fetchAsync({ id }: { id: string | number }): Promise<string | null> {
      return String(id);
    }
  },
  { mode: 'fast', onViolation: 'warn' }
);

const svc = new ProtectedService('Demo');
const msg: string = svc.greet({ name: 'World' });
const ver: string = VERSION;
const sameFn = namedProtect === globalThis.__Protect__;
const plain = toPlain(svc);

// v3.1 Exact Recursive Inference Checks (Unions, Arrays, Promises, Optional Keys, Combinators)
type AssertEqual<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;

const _unionCheck: AssertEqual<InferTypeDescriptor<'string|number'>, string | number> = true;
const _dateArrayCheck: AssertEqual<InferTypeDescriptor<'Date[]'>, Date[]> = true;
const _groupedArrayCheck: AssertEqual<InferTypeDescriptor<'(string|number)[]'>, (string | number)[]> = true;
const _promiseCheck: AssertEqual<InferTypeDescriptor<'Promise<string|null>'>, Promise<string | null>> = true;
const _tupleUnionCheck: AssertEqual<InferTypeDescriptor<readonly ['string', 'number']>, string | number> = true;

const complexContract = defineContract({
  id: 'string|number',
  email: email(),
  role: oneOf(['admin', 'editor', 'viewer']),
  age: range(18, 120),
  code: pattern(/^[A-Z]{3}-\d+$/),
  bio: minLength(3),
  cap: maxLength(100),
  note: 'string?',
  nickname: nullable('string'),
  items: arrayOf({
    sku: 'string',
    qty: 'number',
  }),
  meta: optional({
    active: 'boolean',
  }),
  event: discriminatedUnion('kind', {
    click: { kind: literal('click'), x: 'number', y: 'number' },
    key: { kind: literal('key'), code: 'string' },
  }),
});

type ComplexPayload = InferSchema<typeof complexContract>;

// Verify optional keys really are optional in TypeScript
const validComplex: ComplexPayload = {
  id: 'u_1',
  email: 'dev@protectjs.dev',
  role: 'admin',
  age: 30,
  code: 'ABC-123',
  bio: 'hello',
  cap: 'short',
  nickname: null,
  items: [{ sku: 'A1', qty: 2 }],
  event: { kind: 'click', x: 10, y: 20 },
};

const checkComplex = compileSchema(complexContract, 'Complex');
const parsed = checkComplex(validComplex);
if (parsed.ok) {
  const id: string | number = parsed.data.id;
  const firstSku: string = parsed.data.items[0].sku;
  const role: 'admin' | 'editor' | 'viewer' = parsed.data.role;
  const active: boolean | undefined = parsed.data.meta?.active;
  if (parsed.data.event.kind === 'click') {
    const x: number = parsed.data.event.x;
    void x;
  } else {
    const k: string = parsed.data.event.code;
    void k;
  }
  void id;
  void firstSku;
  void role;
  void active;
}

// Recursive lazy schema typing
interface TreeNode {
  name: string;
  children?: TreeNode[];
}
const treeSchema: Record<string, any> = defineContract({
  name: 'string',
  children: optional(arrayOf(lazy((): any => treeSchema))),
});
void treeSchema;
void refine('number', (n) => n > 0, 'positive');

const boundaryFn = createBoundary(
  complexContract,
  (data) => `${data.id}:${data.email}`,
  { onViolation: 'silent', fallback: 'invalid' }
);
const boundaryOut: string = boundaryFn({});

// v3.1 Zero-Proxy Signals, Computed & Reactive Store
const count = createSignal<number>(0, 'number');
const doubled = createComputed([count], () => count.get() * 2, 'number');
const nextCount: number = count.set(count.get() + 1);
const dblVal: number = doubled.get();
doubled.dispose();

const appStore = createReactiveStore(
  { count: 0, theme: 'obsidian' },
  { count: 'number', theme: 'string' }
);
const theme: string = appStore.get('theme');
const cfg = configureProtect({ mode: 'strict', onViolation: 'throw' });

void _unionCheck;
void _dateArrayCheck;
void _groupedArrayCheck;
void _promiseCheck;
void _tupleUnionCheck;
void msg;
void ver;
void sameFn;
void plain;
void boundaryOut;
void nextCount;
void dblVal;
void theme;
void cfg;
void validateBoundary(complexContract, {});
