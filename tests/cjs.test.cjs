const assert = require('node:assert/strict');
const pkg = require('../dist/protect.cjs');

const __Protect__ = pkg.__Protect__ || pkg.default;

assert.equal(typeof __Protect__, 'function', 'CJS export should expose __Protect__');
assert.equal(pkg.VERSION, '3.0.0', 'CJS export should expose VERSION');
assert.strictEqual(globalThis.__Protect__, __Protect__, 'globalThis.__Protect__ should be attached');

const Greeter = __Protect__(false, class Greeter {
  constructor() {
    this.__secret = 'cjs-ok';
    this.__Interface__ = {
      say: { name: 'string', __return: 'string' },
    };
  }
  say({ name }) {
    return `${this.__secret}:${name}`;
  }
});

const g = new Greeter();
assert.equal(g.say({ name: 'Node' }), 'cjs-ok:Node');
assert.throws(() => g.__secret, ReferenceError);
assert.throws(() => g.say({ name: 123 }), TypeError);

console.log('CJS smoke test passed!');
