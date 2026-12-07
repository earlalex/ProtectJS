import __Protect__, {
  __Protect__ as namedProtect,
  VERSION,
  configureProtect,
  defineContract,
  compileSchema,
  validateBoundary,
  createBoundary,
  createSignal,
  createReactiveStore,
  toPlain,
  type ProtectInterfaceSchema,
  type ProtectableClassInstance,
  type InferSchema,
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
    __boundary: true,
    __fallback: 'fallback',
    __before: (params) => ({ ...params }),
    __after: (result: string) => result.trim(),
    __return: 'string',
  },
  fetchAsync: {
    id: 'string|number',
    __return: 'Promise<string>',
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

    async fetchAsync({ id }: { id: string | number }): Promise<string> {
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

// v3.0 Boundary Schema & Generic Type Inference
const userContract = defineContract({
  id: 'number',
  email: 'string',
  tags: 'string[]',
  note: 'string?',
  meta: {
    active: 'boolean',
  },
});

type InferredUser = InferSchema<typeof userContract>;
const checkUser = compileSchema(userContract, 'User');
const parsed = checkUser({ id: 1, email: 'a@b.com', tags: ['ok'], meta: { active: true } });
if (parsed.ok) {
  const u: InferredUser = parsed.data;
  const e: string = u.email;
  const active: boolean = u.meta.active;
  void e;
  void active;
}

const boundaryFn = createBoundary(
  userContract,
  (data) => `${data.id}:${data.email}`,
  { onViolation: 'silent', fallback: 'invalid' }
);
const boundaryOut: string = boundaryFn({});

// v3.0 Zero-Proxy Signals & Reactive Store
const count = createSignal<number>(0, 'number');
const nextCount: number = count.set(count.get() + 1);

const appStore = createReactiveStore(
  { count: 0, theme: 'obsidian' },
  { count: 'number', theme: 'string' }
);
const theme: string = appStore.get('theme');
const cfg = configureProtect({ mode: 'strict', onViolation: 'throw' });

void msg;
void ver;
void sameFn;
void plain;
void boundaryOut;
void nextCount;
void theme;
void cfg;
void validateBoundary(userContract, {});
