import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import __Protect__, {
  isValidTypeDescriptor,
  compileValidator,
  compileSchema,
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
  createSignal,
  createComputed,
  toPlain,
} from '../src/protect.js';
import * as BoundaryModule from '../src/boundary.js';
import * as SignalsModule from '../src/signals.js';

describe('ProtectJS v3.1 Review Fix #1 — Clean Subpath Tree-Shaking & Cohesion', () => {
  it('keeps protectjs/boundary strictly free of signals and class wrappers', () => {
    assert.equal(typeof BoundaryModule.compileSchema, 'function');
    assert.equal(typeof BoundaryModule.discriminatedUnion, 'function');
    assert.equal('createSignal' in BoundaryModule, false);
    assert.equal('createComputed' in BoundaryModule, false);
    assert.equal('createReactiveStore' in BoundaryModule, false);
    assert.equal('__Protect__' in BoundaryModule, false);
  });

  it('keeps protectjs/signals strictly free of class wrappers and boundary schema compilers', () => {
    assert.equal(typeof SignalsModule.createSignal, 'function');
    assert.equal(typeof SignalsModule.createComputed, 'function');
    assert.equal(typeof SignalsModule.createReactiveStore, 'function');
    assert.equal('__Protect__' in SignalsModule, false);
    assert.equal('compileSchema' in SignalsModule, false);
    assert.equal('createBoundary' in SignalsModule, false);
  });
});

describe('ProtectJS v3.1 Review Fix #2 — Real Encapsulation in `mode: "fast"` & `mode: "boundary"`', () => {
  it('blocks external reads, overwrites, and calls on `__` fields/methods in `fast` mode while keeping public slots raw V8', async () => {
    const FastVault = __Protect__(false, class FastVault {
      constructor() {
        this.pub = 10;
        this.__secret = 'top-secret';
        this.__count = 1;
        this.__Interface__ = {
          pubValue: 'number',
          bump: { n: 'number', __return: 'number' },
          readAsync: { __return: 'Promise<string>' },
        };
      }

      get pubValue() {
        return this.__count;
      }

      set pubValue(v) {
        this.__count = v;
      }

      __helper() {
        return `${this.__secret}:${this.__count}`;
      }

      bump({ n }) {
        this.__count += n;
        return this.__count;
      }

      async readAsync() {
        await Promise.resolve();
        return this.__helper();
      }
    }, { mode: 'fast' });

    const fv = new FastVault();

    // Public data field works natively
    assert.equal(fv.pub, 10);
    fv.pub = 20;
    assert.equal(fv.pub, 20);

    // External reads/writes/calls to `__` members MUST throw ReferenceError in fast mode!
    assert.throws(() => fv.__secret, ReferenceError);
    assert.throws(() => { fv.__secret = 'OVERWRITTEN'; }, ReferenceError);
    assert.throws(() => fv.__helper(), ReferenceError);
    assert.throws(() => fv.__Interface__, ReferenceError);

    // Internal sync & async methods + getters/setters access `__` members cleanly
    assert.equal(fv.bump({ n: 4 }), 5);
    assert.equal(fv.pubValue, 5);
    fv.pubValue = 9;
    assert.equal(fv.pubValue, 9);
    assert.throws(() => { fv.pubValue = 'not-a-number'; }, TypeError);

    // Async method accessing `this.__secret` and `this.__helper()` after `await`
    const asyncOut = await fv.readAsync();
    assert.equal(asyncOut, 'top-secret:9');

    // After async completes, external access is blocked again
    assert.throws(() => fv.__secret, ReferenceError);
    assert.equal(fv.__v_skip, true);
    assert.deepEqual(Object.keys(fv), ['pub']);
    assert.deepEqual(structuredClone(toPlain(fv)), { pub: 20 });
  });
});

describe('ProtectJS v3.1 Review Fix #3 — Multi-Level Subclassing, `async` & `__fallback` Factories', () => {
  for (const mode of ['strict', 'fast']) {
    it(`supports multi-level protected inheritance (GrandChild extends Child extends Base) in "${mode}" mode`, async () => {
      const Base = __Protect__(true, class Base {
        constructor(name) {
          this.name = name;
          this.__baseSecret = 'base-secret';
          this.__Interface__ = {
            greet: { who: 'string', __return: 'string' },
          };
        }
        __readBase() {
          return this.__baseSecret;
        }
        greet({ who }) {
          return `Base(${this.name}):${who}`;
        }
      }, { mode });

      const Child = __Protect__(true, class Child extends Base {
        constructor(name, dept) {
          super(name);
          this.dept = dept;
          this.__childSecret = 'child-secret';
          this.__Interface__ = {
            compute: { n: 'number', __return: 'Promise<number>' },
          };
        }
        async compute({ n }) {
          await Promise.resolve();
          return n * 2;
        }
        readCombined() {
          return `${this.__readBase()}+${this.__childSecret}`;
        }
      }, { mode });

      const GrandChild = __Protect__(false, class GrandChild extends Child {
        constructor(name, dept, level) {
          super(name, dept);
          this.level = level;
          this.__grandSecret = 'grand-secret';
        }
        greet({ who }) {
          return `${super.greet({ who })}#${this.level}`;
        }
        readAllSecrets() {
          return `${this.readCombined()}+${this.__grandSecret}`;
        }
      }, { mode });

      const gc = new GrandChild('Ada', 'R&D', 3);

      // instanceof across every level
      assert.ok(gc instanceof GrandChild);
      assert.ok(gc instanceof Child);
      assert.ok(gc instanceof Base);

      // Inherited + merged contracts enforced across all levels
      assert.equal(gc.greet({ who: 'World' }), 'Base(Ada):World#3');
      assert.throws(() => gc.greet({ who: 123 }), TypeError);
      assert.equal(await gc.compute({ n: 21 }), 42);
      assert.throws(() => gc.compute({ n: 'bad' }), TypeError);

      // All `__` secrets across all 3 levels are encapsulated externally & accessible internally
      assert.equal(gc.readAllSecrets(), 'base-secret+child-secret+grand-secret');
      assert.throws(() => gc.__baseSecret, ReferenceError);
      assert.throws(() => gc.__childSecret, ReferenceError);
      assert.throws(() => gc.__grandSecret, ReferenceError);
      assert.throws(() => gc.__readBase(), ReferenceError);

      // No `__` leakage into Object.keys() or JSON
      assert.deepEqual(Object.keys(gc), ['name', 'dept', 'level']);
      assert.deepEqual(JSON.parse(JSON.stringify(gc)), { name: 'Ada', dept: 'R&D', level: 3 });

      // Locked leaf class cannot be subclassed
      class Rogue extends GrandChild {}
      assert.throws(() => new Rogue('x', 'y', 1), TypeError);
    });
  }

  it('invokes function `__fallback` factories cleanly under fail-safe `onViolation`', () => {
    const SafeCalc = __Protect__(false, class SafeCalc {
      constructor() {
        this.__Interface__ = {
          add: {
            a: 'number',
            b: 'number',
            __return: 'number',
            __fallback: (_err, ctx) => (ctx.kind === 'params' ? -1 : -2),
          },
        };
      }
      add({ a, b }) {
        return a + b;
      }
    }, { onViolation: 'silent' });

    const c = new SafeCalc();
    assert.equal(c.add({ a: 2, b: 3 }), 5);
    assert.equal(c.add({ a: 'bad', b: 3 }), -1);
  });
});

describe('ProtectJS v3.1 Review Fix #4 — Depth-Aware DSL Parser & Composable Schema Combinators', () => {
  it('parses nested Promise unions and grouped arrays correctly', () => {
    assert.equal(isValidTypeDescriptor('Promise<string|number>|null'), true);
    assert.equal(isValidTypeDescriptor('(string|number)[]'), true);
    assert.equal(isValidTypeDescriptor('(string|number)[]?'), true);

    const checkPromiseOrNull = compileValidator('Promise<string|number>|null');
    assert.equal(checkPromiseOrNull(null), true);
    assert.equal(checkPromiseOrNull(Promise.resolve('hi')), true);
    assert.equal(checkPromiseOrNull(42), false);

    const checkMixedArray = compileValidator('(string|number)[]');
    assert.equal(checkMixedArray(['a', 1, 'b', 2]), true);
    assert.equal(checkMixedArray(['a', true]), false);
  });

  it('validates literal, oneOf, arrayOf(object), optional(object), nullable, discriminatedUnion, lazy recursion, and refinements', () => {
    const TreeNode = lazy(() => ({
      id: 'string',
      children: optional(arrayOf(TreeNode)),
    }));

    const EventSchema = discriminatedUnion('kind', {
      click: { kind: literal('click'), x: range(0, 4096), y: range(0, 4096) },
      key: { kind: literal('key'), code: pattern(/^[A-Z0-9]+$/), repeat: 'boolean?' },
    });

    const OrderSchema = compileSchema({
      email: email(),
      status: oneOf(['pending', 'paid', 'refunded']),
      coupon: nullable(minLength(4)),
      note: optional(maxLength(20)),
      items: arrayOf({
        sku: pattern(/^[A-Z]{2}-\d{3}$/),
        qty: refine('number', (n) => Number.isInteger(n) && n > 0, 'positive-int'),
      }),
      shipping: optional({
        city: 'string',
        zip: 'string',
      }),
      event: EventSchema,
      tree: TreeNode,
    }, 'Order');

    const good = OrderSchema({
      email: 'buyer@example.com',
      status: 'paid',
      coupon: null,
      items: [{ sku: 'AB-101', qty: 2 }],
      event: { kind: 'click', x: 100, y: 200 },
      tree: {
        id: 'root',
        children: [{ id: 'leaf-1' }, { id: 'leaf-2', children: [{ id: 'deep' }] }],
      },
    });
    assert.equal(good.ok, true);

    const bad = OrderSchema({
      email: 'not-an-email',
      status: 'cancelled',
      coupon: 'AB',
      items: [{ sku: 'bad', qty: -1 }],
      event: { kind: 'hover', x: 0 },
      tree: { id: 'root', children: [{ id: 999 }] },
    });
    assert.equal(bad.ok, false);
    const paths = bad.issues.map((i) => i.path);
    assert.ok(paths.includes('email'));
    assert.ok(paths.includes('status'));
    assert.ok(paths.includes('coupon'));
    assert.ok(paths.includes('items[0].sku'));
    assert.ok(paths.includes('items[0].qty'));
    assert.ok(paths.includes('event.kind'));
    assert.ok(paths.includes('tree.children[0].id'));
  });
});

describe('ProtectJS v3.1 — Derived Computed Signals (`createComputed`)', () => {
  it('propagates updates, deduplicates unchanged results, and cleans up on dispose()', () => {
    const a = createSignal(2, 'number');
    const b = createSignal(3, 'number');
    const sum = createComputed([a, b], () => a.get() + b.get(), 'number');

    const log = [];
    sum.subscribe((next) => log.push(next));

    assert.equal(sum.get(), 5);
    a.set(4); // sum -> 7
    b.set(1); // sum -> 5
    a.set(4); // unchanged -> no notify
    assert.deepEqual(log, [7, 5]);

    sum.dispose();
    a.set(100);
    assert.equal(sum.get(), 5);
    assert.deepEqual(log, [7, 5]);
  });
});
