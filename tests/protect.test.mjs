import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import __Protect__, { __Protect__ as namedProtect, VERSION } from '../src/protect.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

describe('ProtectJS v3.1.0 — Exports & Universal Runtime', () => {
  it('exposes matching named, default, and globalThis.__Protect__ exports', () => {
    assert.equal(typeof __Protect__, 'function');
    assert.strictEqual(__Protect__, namedProtect);
    assert.strictEqual(globalThis.__Protect__, __Protect__);
    assert.equal(VERSION, '3.1.0');
  });

  it('throws TypeError for invalid __Protect__ arguments', () => {
    assert.throws(() => __Protect__('yes', class A {}), TypeError);
    assert.throws(() => __Protect__(false, null), TypeError);
    assert.throws(() => __Protect__(false, () => {}), TypeError);
    assert.throws(() => __Protect__(false, 42), TypeError);
  });
});

describe('ProtectJS — Instantiation (`new`) & Inheritance Locking', () => {
  it('enforces `new` keyword instantiation and forwards constructor arguments', () => {
    const User = __Protect__(false, class User {
      constructor(name, role) {
        this.name = name;
        this.role = role;
      }
    });

    assert.throws(() => User('Alice', 'Admin'), {
      name: 'TypeError',
      message: /without "new"/,
    });

    const user = new User('Alice', 'Admin');
    assert.equal(user.name, 'Alice');
    assert.equal(user.role, 'Admin');
    assert.ok(user instanceof User);
  });

  it('blocks `extends` and adding/deleting properties when allowExtend is false', () => {
    const Vault = __Protect__(false, class Vault {
      constructor() {
        this.label = 'Primary';
        this.__pin = '9999';
      }
    });

    class RogueVault extends Vault {}

    assert.throws(() => new RogueVault(), {
      name: 'TypeError',
      message: /locked and cannot be extended/,
    });

    const vault = new Vault();
    vault.label = 'Updated';
    assert.equal(vault.label, 'Updated');

    assert.throws(() => {
      vault.extraProp = 'nope';
    }, TypeError);

    assert.throws(() => {
      Object.defineProperty(vault, 'injected', { value: 1 });
    }, TypeError);

    assert.throws(() => {
      delete vault.label;
    }, TypeError);
  });

  it('allows `extends` when allowExtend is true while preserving parent protections and contracts', () => {
    const BaseService = __Protect__(true, class BaseService {
      constructor(env) {
        this.env = env;
        this.__apiKey = 'sk-secret-key';
        this.__Interface__ = {
          greet: {
            name: 'string',
            __return: 'string',
          },
        };
      }

      greet({ name }) {
        return `[${this.env}] Hello, ${name}`;
      }

      __readKey() {
        return this.__apiKey;
      }

      getMaskedKey() {
        return `${this.__readKey().slice(0, 3)}***`;
      }
    });

    class ChildService extends BaseService {
      constructor(env, region) {
        super(env);
        this.region = region;
      }

      describe() {
        return `${this.env}:${this.region}`;
      }
    }

    const svc = new ChildService('prod', 'us-west');
    assert.ok(svc instanceof ChildService);
    assert.ok(svc instanceof BaseService);
    assert.equal(svc.region, 'us-west');
    assert.equal(svc.describe(), 'prod:us-west');
    assert.equal(svc.greet({ name: 'Ada' }), '[prod] Hello, Ada');
    assert.equal(svc.getMaskedKey(), 'sk-***');

    // Parent protections remain enforced on subclass instance
    assert.throws(() => svc.__apiKey, ReferenceError);
    assert.throws(() => {
      svc.__apiKey = 'hacked';
    }, ReferenceError);
    assert.throws(() => svc.__readKey, ReferenceError);
    assert.throws(() => svc.greet({ name: 12345 }), TypeError);
  });
});

describe('ProtectJS — Protected `__` Properties, Methods & Enumeration', () => {
  const createAccountClass = (allowExtend) =>
    __Protect__(allowExtend, class BankAccount {
      constructor(owner, balance) {
        this.owner = owner;
        this.__balance = balance;
        this.__Interface__ = {
          deposit: { amount: 'number', __return: 'number' },
          getBalance: { __return: 'number' },
        };
      }

      deposit({ amount }) {
        this.__assertPositive(amount);
        this.__balance += amount;
        return this.__balance;
      }

      getBalance() {
        return this.__balance;
      }

      __assertPositive(n) {
        if (n <= 0) throw new RangeError('Amount must be positive');
      }
    });

  for (const allowExtend of [false, true]) {
    it(`blocks external read/write/delete/define and hides __ keys from enumeration (allowExtend=${allowExtend})`, () => {
      const BankAccount = createAccountClass(allowExtend);
      const acct = new BankAccount('Grace', 100);

      // Internal access works
      assert.equal(acct.getBalance(), 100);
      assert.equal(acct.deposit({ amount: 50 }), 150);

      // External access blocked
      assert.throws(() => acct.__balance, ReferenceError);
      assert.throws(() => {
        acct.__balance = 999999;
      }, ReferenceError);
      assert.throws(() => {
        delete acct.__balance;
      }, ReferenceError);
      assert.throws(() => {
        Object.defineProperty(acct, '__balance', { value: 0 });
      }, ReferenceError);
      assert.throws(() => acct.__assertPositive, ReferenceError);
      assert.throws(() => {
        acct.deposit = () => 999;
      }, ReferenceError);

      // Hidden from all enumeration / reflection APIs without Proxy invariant errors
      assert.deepEqual(Object.keys(acct), ['owner']);
      assert.deepEqual(Object.getOwnPropertyNames(acct), ['owner']);
      assert.deepEqual(Reflect.ownKeys(acct), ['owner']);
      assert.equal('__balance' in acct, false);
      assert.equal('owner' in acct, true);
      assert.equal(Object.getOwnPropertyDescriptor(acct, '__balance'), undefined);

      const forInKeys = [];
      for (const key in acct) forInKeys.push(key);
      assert.deepEqual(forInKeys, ['owner']);
    });
  }
});

describe('ProtectJS — Runtime Type Checking (Primitives, Built-ins, Unions, Custom Classes)', () => {
  class Order {
    constructor(id) {
      this.id = id;
    }
  }

  const Processor = __Protect__(false, class Processor {
    constructor() {
      this.__Interface__ = {
        primitives: {
          str: 'string',
          num: 'number',
          flag: 'boolean',
          big: 'bigint',
          sym: 'symbol',
          obj: 'object',
          fn: 'function',
          nil: 'null',
          undef: 'undefined',
          wild: 'any',
          star: '*',
          __return: 'boolean',
        },
        builtins: {
          list: Array,
          when: Date,
          pattern: RegExp,
          lookup: Map,
          unique: Set,
          order: Order,
          __return: Order,
        },
        unions: {
          id: 'string|number',
          tag: ['string', 'null'],
          note: 'string?',
          __return: 'string|null',
        },
        noArgs: {
          __return: 'string',
        },
        badReturn: {
          __return: 'number',
        },
      };
    }

    primitives() {
      return true;
    }

    builtins({ order }) {
      return order;
    }

    unions({ id, tag, note }) {
      if (tag === null) return null;
      return `${id}:${tag}:${note ?? 'none'}`;
    }

    noArgs() {
      return 'ok';
    }

    badReturn() {
      return 'not-a-number';
    }
  });

  it('validates all primitive types including falsy values (empty string, 0, false) and null/undefined distinction', () => {
    const p = new Processor();

    assert.equal(
      p.primitives({
        str: '',
        num: 0,
        flag: false,
        big: 10n,
        sym: Symbol('k'),
        obj: {},
        fn: () => {},
        nil: null,
        undef: undefined,
        wild: null,
        star: undefined,
      }),
      true
    );

    // null must NOT satisfy 'object'
    assert.throws(
      () =>
        p.primitives({
          str: '',
          num: 0,
          flag: false,
          big: 10n,
          sym: Symbol('k'),
          obj: null,
          fn: () => {},
          nil: null,
          undef: undefined,
          wild: 1,
          star: 2,
        }),
      { name: 'TypeError', message: /argument "obj" must be of type "object", received "null"/ }
    );

    // NaN must NOT satisfy 'number'
    assert.throws(
      () =>
        p.primitives({
          str: 'ok',
          num: Number.NaN,
          flag: true,
          big: 1n,
          sym: Symbol('k'),
          obj: {},
          fn: () => {},
          nil: null,
          undef: undefined,
          wild: 1,
          star: 2,
        }),
      { name: 'TypeError', message: /received "NaN"/ }
    );
  });

  it('validates built-in constructors (Array, Date, RegExp, Map, Set) and custom class instanceof', () => {
    const p = new Processor();
    const order = new Order('ORD-42');

    const res = p.builtins({
      list: [],
      when: new Date(),
      pattern: /^abc$/,
      lookup: new Map(),
      unique: new Set(),
      order,
    });
    assert.strictEqual(res, order);

    // Wrong custom class instance
    assert.throws(
      () =>
        p.builtins({
          list: [],
          when: new Date(),
          pattern: /^abc$/,
          lookup: new Map(),
          unique: new Set(),
          order: { id: 'fake' },
        }),
      { name: 'TypeError', message: /argument "order" must be of type "Order"/ }
    );

    // Invalid Date rejected
    assert.throws(
      () =>
        p.builtins({
          list: [],
          when: new Date('invalid'),
          pattern: /^abc$/,
          lookup: new Map(),
          unique: new Set(),
          order,
        }),
      { name: 'TypeError', message: /received "Invalid Date"/ }
    );
  });

  it('validates union types, optional shorthand, missing required args, extra args, and return types', () => {
    const p = new Processor();

    assert.equal(p.unions({ id: 'A1', tag: 'vip' }), 'A1:vip:none');
    assert.equal(p.unions({ id: 99, tag: 'std', note: 'rush' }), '99:std:rush');
    assert.equal(p.unions({ id: 99, tag: null }), null);

    // Missing required argument
    assert.throws(() => p.unions({ id: 1 }), {
      name: 'TypeError',
      message: /missing required argument "tag"/,
    });

    // Undeclared extra argument
    assert.throws(() => p.unions({ id: 1, tag: 'a', rogue: true }), {
      name: 'TypeError',
      message: /"rogue" is not a specified named argument/,
    });

    // Missing arguments object completely when params are required
    assert.throws(() => p.unions(), ReferenceError);

    // Zero-parameter method accepts both () and ({})
    assert.equal(p.noArgs(), 'ok');
    assert.equal(p.noArgs({}), 'ok');

    // Return type mismatch
    assert.throws(() => p.badReturn(), {
      name: 'TypeError',
      message: /must return type "number", received "string"/,
    });
  });

  it('fails fast at instantiation when __Interface__ has invalid schema definitions', () => {
    const BadType = __Protect__(false, class BadType {
      constructor() {
        this.__Interface__ = {
          run: { x: 'strng', __return: 'string' },
        };
      }
      run({ x }) { return x; }
    });
    assert.throws(() => new BadType(), TypeError);

    const BadHook = __Protect__(false, class BadHook {
      constructor() {
        this.__Interface__ = {
          run: { __before: 'not-a-fn', __return: 'string' },
        };
      }
      run() { return 'ok'; }
    });
    assert.throws(() => new BadHook(), TypeError);
  });
});

describe('ProtectJS — Lifecycle Hooks (`__before` and `__after`)', () => {
  it('supports __before parameter transformation and __after result transformation', () => {
    const events = [];

    const Formatter = __Protect__(false, class Formatter {
      constructor() {
        this.__prefix = 'MSG';
        this.__Interface__ = {
          format: {
            text: 'string',
            __before: (params) => {
              events.push('before');
              return { ...params, text: params.text.trim().toLowerCase() };
            },
            __return: 'string',
            __after: (result) => {
              events.push('after');
              return `[${result.toUpperCase()}]`;
            },
          },
          withContext: {
            text: 'string',
            __before: () => ({ traceId: 'TRC-01' }),
            __return: 'string',
          },
        };
      }

      format({ text }) {
        events.push('method');
        return `${this.__prefix}:${text}`;
      }

      withContext({ text }, ctx) {
        return `${ctx.traceId}:${text}`;
      }
    });

    const f = new Formatter();
    assert.equal(f.format({ text: '   Hello World   ' }), '[MSG:HELLO WORLD]');
    assert.deepEqual(events, ['before', 'method', 'after']);

    // Auxiliary context object returned from __before is passed as extra argument
    assert.equal(f.withContext({ text: 'ping' }), 'TRC-01:ping');
  });
});

describe('ProtectJS — Async Methods & Promises', () => {
  class UserRecord {
    constructor(name) {
      this.name = name;
    }
  }

  const AsyncApi = __Protect__(false, class AsyncApi {
    constructor() {
      this.__token = 'bearer-xyz';
      this.__Interface__ = {
        fetchRawPromise: {
          id: 'number',
          __return: 'Promise',
        },
        fetchUsername: {
          id: 'number',
          __return: 'Promise<string>',
          __after: (name) => name.toUpperCase(),
        },
        fetchUserRecord: {
          name: 'string',
          __return: { resolves: UserRecord },
        },
        fetchInvalidResolved: {
          __return: 'Promise<number>',
        },
        syncPromisedMismatch: {
          __return: Promise,
        },
        asyncDirectType: {
          __return: 'string',
        },
      };
    }

    async fetchRawPromise({ id }) {
      await Promise.resolve();
      return `${this.__token}:${id}`;
    }

    async fetchUsername({ id }) {
      await Promise.resolve();
      return `user_${id}`;
    }

    async fetchUserRecord({ name }) {
      await Promise.resolve();
      return new UserRecord(name);
    }

    async fetchInvalidResolved() {
      await Promise.resolve();
      return 'wrong-type';
    }

    syncPromisedMismatch() {
      return 'not-a-promise';
    }

    async asyncDirectType() {
      await Promise.resolve();
      return this.__token;
    }
  });

  it('validates async methods, Promise<T>, custom resolved classes, __after hooks, and post-await __ access', async () => {
    const api = new AsyncApi();

    assert.equal(await api.fetchRawPromise({ id: 7 }), 'bearer-xyz:7');
    assert.equal(await api.fetchUsername({ id: 42 }), 'USER_42');

    const record = await api.fetchUserRecord({ name: 'Lin' });
    assert.ok(record instanceof UserRecord);
    assert.equal(record.name, 'Lin');

    assert.equal(await api.asyncDirectType(), 'bearer-xyz');

    await assert.rejects(() => api.fetchInvalidResolved(), {
      name: 'TypeError',
      message: /must resolve to type "number", received "string"/,
    });

    assert.throws(() => api.syncPromisedMismatch(), {
      name: 'TypeError',
      message: /must return type "Promise", received "string"/,
    });
  });
});

describe('ProtectJS — Getters, Setters, Static Members, Symbols & Native #private Fields', () => {
  const SecureCounter = __Protect__(false, class SecureCounter {
    #count = 0;
    static #instanceCount = 0;
    static __internalTag = 'SECURE-COUNTER';
    static label = 'CounterV2';

    constructor(initial = 0) {
      this.#count = initial;
      this.__step = 1;
      SecureCounter.#instanceCount++;
      this.__Interface__ = {
        count: 'number',
        increment: { __return: 'number' },
      };
    }

    get count() {
      return this.#count;
    }

    set count(value) {
      this.#count = value;
    }

    get readOnlyLabel() {
      return `${SecureCounter.label}:${this.#count}`;
    }

    increment() {
      this.#count += this.__step;
      return this.#count;
    }

    *[Symbol.iterator]() {
      yield this.#count;
      yield this.__step;
    }

    static getInstanceCount() {
      return this.#instanceCount;
    }

    static getTag() {
      return this.__internalTag;
    }
  });

  it('supports getters, setters, native #private fields, static members, and symbols', () => {
    const c = new SecureCounter(10);

    assert.equal(c.count, 10);
    assert.equal(c.increment(), 11);

    c.count = 25;
    assert.equal(c.count, 25);
    assert.equal(c.readOnlyLabel, 'CounterV2:25');

    // Setter enforces interface type
    assert.throws(() => {
      c.count = 'not-a-number';
    }, TypeError);

    // Read-only getter throws on set
    assert.throws(() => {
      c.readOnlyLabel = 'override';
    }, TypeError);

    // Symbol.iterator and Object.prototype.toString work cleanly
    assert.deepEqual([...c], [25, 1]);
    assert.equal(typeof c.toString(), 'string');

    // Static members & static #private fields work; static __ members are protected
    assert.equal(SecureCounter.label, 'CounterV2');
    assert.equal(SecureCounter.getInstanceCount() >= 1, true);
    assert.equal(SecureCounter.getTag(), 'SECURE-COUNTER');
    assert.throws(() => SecureCounter.__internalTag, ReferenceError);
    assert.throws(() => {
      SecureCounter.__internalTag = 'hack';
    }, ReferenceError);
  });
});

describe('ProtectJS — Security, Immutability, Safe Errors & __Debug__', () => {
  it('prevents tampering with __Interface__, __Debug__, and prototype chains', () => {
    const externalSchema = {
      login: {
        secret: 'string',
        __return: 'boolean',
      },
      exposeInterface: {
        __return: 'object',
      },
    };

    const Auth = __Protect__(false, class Auth {
      constructor() {
        this.__Debug__ = false;
        this.__Interface__ = externalSchema;
      }

      login({ secret }) {
        return secret.length > 0;
      }

      exposeInterface() {
        return this.__Interface__;
      }
    });

    const auth = new Auth();

    // Mutating the original schema object after instantiation has zero effect
    externalSchema.login.secret = 'any';
    assert.throws(() => auth.login({ secret: 12345 }), TypeError);

    // External access/mutation of __Interface__ and __Debug__ blocked
    assert.throws(() => auth.__Interface__, ReferenceError);
    assert.throws(() => {
      auth.__Interface__ = {};
    }, ReferenceError);
    assert.throws(() => auth.__Debug__, ReferenceError);
    assert.throws(() => {
      auth.__Debug__ = true;
    }, ReferenceError);

    // Intentionally exposed __Interface__ is deeply frozen
    const exposed = auth.exposeInterface();
    assert.equal(Object.isFrozen(exposed), true);
    assert.equal(Object.isFrozen(exposed.login), true);

    // Prototype chain tampering blocked
    assert.throws(() => Object.setPrototypeOf(auth, {}), TypeError);
    assert.throws(() => Object.setPrototypeOf(Auth, {}), TypeError);
  });

  it('never leaks raw sensitive values in error messages', () => {
    const SecretBox = __Protect__(false, class SecretBox {
      constructor() {
        this.__Interface__ = {
          verifyPin: {
            pin: 'number',
            __return: 'boolean',
          },
        };
      }

      verifyPin({ pin }) {
        return pin === 1234;
      }
    });

    const box = new SecretBox();
    const sensitiveValue = 'TOP_SECRET_PASSWORD_98765';

    try {
      box.verifyPin({ pin: sensitiveValue });
      assert.fail('Expected TypeError');
    } catch (err) {
      assert.equal(err.name, 'TypeError');
      assert.equal(err.message.includes(sensitiveValue), false);
      assert.match(err.message, /expected|must be of type "number", received "string"/i);
    }
  });

  it('logs safe structural metadata when __Debug__ = true without leaking secret values', () => {
    const logged = [];
    const origInfo = console.info;
    console.info = (...args) => logged.push(args);

    try {
      const DebugClass = __Protect__(false, class DebugClass {
        constructor() {
          this.__Debug__ = true;
          this.__secretToken = 'DO_NOT_LOG_THIS';
          this.__Interface__ = { ping: { __return: 'string' } };
        }
        ping() { return 'pong'; }
        __internalHelper() {}
      });

      new DebugClass();
    } finally {
      console.info = origInfo;
    }

    assert.equal(logged.length, 1);
    assert.equal(logged[0][0], '__Protected__');
    const serialized = JSON.stringify(logged[0][1]);
    assert.equal(serialized.includes('DO_NOT_LOG_THIS'), false);
    assert.deepEqual(logged[0][1].Properties, ['__Debug__', '__secretToken', '__Interface__']);
    assert.deepEqual(logged[0][1].Methods, ['__internalHelper']);
    assert.deepEqual(logged[0][1].Interface, ['ping']);
  });
});

describe('ProtectJS — Additional Edge Cases & Browser IIFE Bundle', () => {
  it('supports async __before hooks, built-in string type names, and rejects sync method returning Promise for non-Promise contract', async () => {
    const Worker = __Protect__(false, class Worker {
      constructor() {
        this.__Interface__ = {
          process: {
            items: 'Array',
            createdAt: 'Date',
            regex: 'RegExp',
            meta: 'Map',
            tags: 'Set',
            __before: async (params) => {
              await Promise.resolve();
              return { ...params, items: [...params.items, 'injected'] };
            },
            __return: 'Promise<Array>',
          },
          badSyncPromise: {
            __return: 'string',
          },
        };
      }

      async process({ items }) {
        return items;
      }

      badSyncPromise() {
        return Promise.resolve('sneaky');
      }
    });

    const w = new Worker();
    const out = await w.process({
      items: ['a'],
      createdAt: new Date(),
      regex: /test/,
      meta: new Map([['k', 1]]),
      tags: new Set(['x']),
    });
    assert.deepEqual(out, ['a', 'injected']);

    assert.throws(() => w.badSyncPromise(), {
      name: 'TypeError',
      message: /must return type "string", received "Promise"/,
    });
  });

  it('attaches globalThis.__Protect__ cleanly when dist/protect.min.js is evaluated as a browser/worker script', () => {
    const bundlePath = resolve(__dirname, '../dist/protect.min.js');
    const code = readFileSync(bundlePath, 'utf8');
    const sandbox = { console };
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox);

    assert.equal(typeof sandbox.__Protect__, 'function');

    const Demo = sandbox.__Protect__(false, class Demo {
      constructor() {
        this.__pin = 42;
        this.__Interface__ = {
          echo: { msg: 'string', __return: 'string' },
        };
      }
      echo({ msg }) {
        return `${msg}#${this.__pin}`;
      }
    });

    const d = new Demo();
    assert.equal(d.echo({ msg: 'hi' }), 'hi#42');
    assert.throws(() => d.__pin, /Protected property/);
    assert.throws(() => d.echo({ msg: 99 }), /must be of type "string"/);
  });
});
