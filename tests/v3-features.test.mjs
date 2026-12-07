import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import __Protect__, {
  configureProtect,
  getProtectConfig,
  defineContract,
  compileValidator,
  compileSchema,
  validateBoundary,
  createBoundary,
  createSignal,
  createReactiveStore,
  toPlain,
} from '../src/protect.js';
import noopProtect, {
  VERSION as NOOP_VERSION,
  validateBoundary as noopValidate,
  createSignal as noopSignal,
} from '../src/noop.js';
import {
  validateBoundary as boundaryEntryValidate,
} from '../src/boundary.js';
import {
  createSignal as signalsEntrySignal,
} from '../src/signals.js';

describe('ProtectJS v3.0 — Zero-Proxy Fast Mode, Boundary Mode & Production Strip Mode', () => {
  it('runs in zero-Proxy `fast` mode with native structuredClone, JSON.stringify, sealed properties, and compiled contracts', () => {
    const FastOrder = __Protect__(false, class FastOrder {
      constructor(id, amount) {
        this.id = id;
        this.amount = amount;
        this.__internalToken = 'secret-xyz';
        this.__Interface__ = {
          applyDiscount: { percent: 'number', __return: 'number' },
        };
      }

      applyDiscount({ percent }) {
        this.amount = this.amount * (1 - percent / 100);
        return this.amount;
      }

      getTokenLength() {
        return this.__internalToken.length;
      }
    }, { mode: 'fast' });

    const order = new FastOrder('ORD-1', 100);
    assert.equal(order.applyDiscount({ percent: 20 }), 80);
    assert.equal(order.getTokenLength(), 10);

    // Contract enforcement still active
    assert.throws(() => order.applyDiscount({ percent: '20' }), TypeError);

    // Protected __ properties hidden from Object.keys & JSON.stringify
    assert.deepEqual(Object.keys(order), ['id', 'amount']);
    assert.deepEqual(JSON.parse(JSON.stringify(order)), { id: 'ORD-1', amount: 80 });

    // Native structuredClone works directly on fast-mode instances (no Proxy DataCloneError!)
    const cloned = structuredClone(toPlain(order));
    assert.deepEqual(cloned, { id: 'ORD-1', amount: 80 });

    // Sealed against adding rogue properties when allowExtend === false
    assert.throws(() => {
      order.hacked = true;
    }, TypeError);
  });

  it('runs in `boundary` mode — validates ONLY __boundary: true methods, skipping internal overhead', () => {
    const ApiService = __Protect__(false, class ApiService {
      constructor() {
        this.__Interface__ = {
          ingestPayload: { __boundary: true, email: 'string', __return: 'string' },
          internalHelper: { n: 'number', __return: 'number' },
        };
      }

      ingestPayload({ email }) {
        return email.toLowerCase();
      }

      internalHelper(n) {
        return n;
      }
    }, { mode: 'boundary' });

    const svc = new ApiService();
    // Boundary method IS strictly validated
    assert.equal(svc.ingestPayload({ email: 'DEV@TEST.COM' }), 'dev@test.com');
    assert.throws(() => svc.ingestPayload({ email: 999 }), TypeError);

    // Internal method skips runtime validation (zero double-checking with TypeScript!)
    assert.equal(svc.internalHelper('bypassed-internal'), 'bypassed-internal');
  });

  it('runs in `off` mode and supports <200B `protectjs/noop` production strip entry', () => {
    const Stripped = __Protect__(false, class Stripped {
      constructor(v) {
        this.v = v;
      }
    }, { mode: 'off' });

    const inst = new Stripped(7);
    assert.equal(inst.v, 7);
    class Rogue extends Stripped {}
    assert.throws(() => new Rogue(1), TypeError);

    assert.equal(NOOP_VERSION, '3.1.0-noop');
    const NoopClass = noopProtect(false, class Plain { constructor(x) { this.x = x; } });
    assert.equal(new NoopClass(9).x, 9);
    assert.deepEqual(noopValidate({ a: 'number' }, { a: 'anything' }), { ok: true, data: { a: 'anything' } });
    const ns = noopSignal(1);
    ns.set(2);
    assert.equal(ns.get(), 2);
  });
});

describe('ProtectJS v3.0 — Boundary Validation (`compileSchema`, `validateBoundary`, `createBoundary`)', () => {
  it('validates nested objects, typed arrays (`string[]`), optionals, and returns non-throwing issues', () => {
    const schema = defineContract({
      id: 'string|number',
      email: 'string',
      tags: 'string[]',
      note: 'string?',
      profile: {
        age: 'number',
        verified: 'boolean',
      },
    });

    const check = compileSchema(schema, 'SignupPayload');

    const okRes = check({
      id: 42,
      email: 'ada@example.com',
      tags: ['founder', 'pro'],
      profile: { age: 30, verified: true },
    });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.data.email, 'ada@example.com');

    const badRes = check({
      id: 42,
      email: 123,
      tags: ['ok', 99],
      profile: { age: 'thirty', verified: true },
    });
    assert.equal(badRes.ok, false);
    assert.equal(badRes.issues.length, 3);
    assert.deepEqual(badRes.issues.map((i) => i.path), ['email', 'tags', 'profile.age']);
  });

  it('wraps entry-point handlers via createBoundary with graceful fallback policy', () => {
    const telemetry = [];
    const safeHandler = createBoundary(
      { userId: 'string', amount: 'number' },
      (payload) => payload.amount * 2,
      {
        name: 'CheckoutBoundary',
        onViolation: (err, ctx) => {
          telemetry.push({ msg: err.message, kind: ctx.kind, issues: ctx.issues.length });
          return -1;
        },
      }
    );

    assert.equal(safeHandler({ userId: 'u_1', amount: 25 }), 50);
    assert.equal(safeHandler({ userId: 'u_1', amount: 'bad' }), -1);
    assert.equal(telemetry.length, 1);
    assert.equal(telemetry[0].kind, 'boundary');

    // Verify standalone boundary & signals subpaths work cleanly
    const r = boundaryEntryValidate({ ok: 'boolean' }, { ok: true });
    assert.equal(r.ok, true);
    const bs = signalsEntrySignal(10, 'number');
    assert.equal(bs.get(), 10);
  });
});

describe('ProtectJS v3.0 — Fail-Safe Production Violation Policies (No Uncaught Crashes)', () => {
  it('supports `warn`, `silent`, and custom telemetry callback with `__fallback` return values', () => {
    const reported = [];
    const Resilient = __Protect__(false, class Resilient {
      constructor() {
        this.__secret = 'top-secret';
        this.__Interface__ = {
          double: { n: 'number', __return: 'number', __fallback: 0 },
        };
      }
      double({ n }) {
        return n * 2;
      }
    }, {
      onViolation: (err, ctx) => {
        reported.push({ message: err.message, kind: ctx.kind });
      },
    });

    const r = new Resilient();
    assert.equal(r.double({ n: 5 }), 10);
    // Invalid input does NOT crash production user — reports telemetry & returns __fallback!
    assert.equal(r.double({ n: 'oops' }), 0);
    // External protected access does NOT crash — reports telemetry & returns undefined
    assert.equal(r.__secret, undefined);
    assert.equal(reported.length, 2);
    assert.equal(reported[0].kind, 'params');
    assert.equal(reported[1].kind, 'access');
  });

  it('supports global configureProtect() and safely restores default config', () => {
    const prev = getProtectConfig();
    try {
      configureProtect({ mode: 'fast', onViolation: 'silent' });
      assert.deepEqual(getProtectConfig(), { mode: 'fast', onViolation: 'silent' });
    } finally {
      configureProtect(prev);
    }
    assert.deepEqual(getProtectConfig(), { mode: 'strict', onViolation: 'throw' });
  });
});

describe('ProtectJS v3.0 — Serialization, Framework Compatibility & Zero-Proxy Signals/Store', () => {
  it('supports JSON.stringify, structuredClone via toPlain, Vue __v_skip, and custom Node inspect in strict mode', () => {
    const SafeModel = __Protect__(false, class SafeModel {
      constructor(name) {
        this.name = name;
        this.__apiKey = 'sk_live_hidden';
      }
    });

    const m = new SafeModel('Alpha');
    assert.equal(m.__v_skip, true);
    assert.deepEqual(JSON.parse(JSON.stringify(m)), { name: 'Alpha' });
    assert.deepEqual(structuredClone(toPlain(m)), { name: 'Alpha' });

    const inspectFn = m[Symbol.for('nodejs.util.inspect.custom')];
    assert.equal(typeof inspectFn, 'function');
    const summary = inspectFn();
    assert.equal(summary.name, 'Alpha');
    assert.equal('__apiKey' in summary, false);
  });

  it('runs Zero-Proxy typed signals and batched reactive store cleanly', () => {
    const score = createSignal(10, 'number', { name: 'Score' });
    const seen = [];
    const unsub = score.subscribe((next, prev) => seen.push([prev, next]));

    score.set(20);
    score.update((v) => v + 5);
    assert.equal(score.get(), 25);
    assert.equal(score.version, 2);
    assert.deepEqual(seen, [[10, 20], [20, 25]]);
    assert.throws(() => score.set('bad'), TypeError);
    unsub();

    const store = createReactiveStore(
      { count: 0, label: 'init', __token: 'hidden' },
      { count: 'number', label: 'string' },
      { name: 'AppStore' }
    );
    const changes = [];
    store.subscribe((key, next) => changes.push(`${key}=${next}`));

    store.batch((s) => {
      s.set('count', 1);
      s.set('count', 2);
      s.set('label', 'done');
    });

    // Batched: only 1 notification per changed key!
    assert.deepEqual(changes, ['count=2', 'label=done']);
    assert.throws(() => store.get('__token'), ReferenceError);
    assert.throws(() => store.set('count', 'nope'), TypeError);
    assert.deepEqual(structuredClone(store.snapshot()), { count: 2, label: 'done' });
    assert.deepEqual(JSON.parse(JSON.stringify(store)), { count: 2, label: 'done' });
  });

  it('supports Foundation-style positional __params and __allowExtraArgs contracts', () => {
    const RouterLike = __Protect__(false, class RouterLike {
      constructor() {
        this.__Interface__ = {
          navigate: { __params: ['string', 'boolean?'], __return: 'string' },
          log: { __params: ['string'], __allowExtraArgs: true, __return: 'number' },
        };
      }
      navigate(path, replace = false) {
        return `${path}:${replace}`;
      }
      log(msg, ...rest) {
        return msg.length + rest.length;
      }
    });

    const r = new RouterLike();
    assert.equal(r.navigate('/home'), '/home:false');
    assert.equal(r.navigate('/about', true), '/about:true');
    assert.throws(() => r.navigate(123), TypeError);
    assert.equal(r.log('hi', 1, 2, 3), 5);
  });

  it('supports pre-compiled custom predicates via { test, label }', () => {
    const isPositive = compileValidator({ test: (v) => typeof v === 'number' && v > 0, label: 'PositiveNumber' });
    assert.equal(isPositive(5), true);
    assert.equal(isPositive(0), false);
    assert.equal(isPositive(-3), false);
  });
});
