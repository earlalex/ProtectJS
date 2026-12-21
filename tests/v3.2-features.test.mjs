import test from 'node:test';
import assert from 'node:assert/strict';
import __Protect__, {
  VERSION,
  defineContract,
  plainObject,
  createSelfHealingBoundary,
  createPersistedSignal,
  getProtectDiagnostics,
  clearProtectDiagnostics,
  optional,
  range,
} from '../dist/protect.esm.min.js';

test('ProtectJS v3.2.0: plainObject() rejects arrays & primitives while accepting plain records', () => {
  assert.equal(VERSION, '3.2.0');
  const check = __Protect__.compileSchema(plainObject(), 'ConfigMap');
  assert.equal(check({ ok: true }).ok, true);
  assert.equal(check(['a', 'b']).ok, false);
  assert.equal(check(null).ok, false);
  assert.equal(check('str').ok, false);
});

test('ProtectJS v3.2.0: createSelfHealingBoundary strips __ keys, heals bad fields, and logs diagnostics', () => {
  clearProtectDiagnostics();
  const PricingContract = defineContract({
    mode: 'string',
    price: optional(range(0, 100000)),
  });

  let healCalls = 0;
  const ingestPricing = createSelfHealingBoundary(
    PricingContract,
    (raw) => ({
      mode: typeof raw?.mode === 'string' ? raw.mode : 'subscription',
      price: typeof raw?.price === 'number' && raw.price >= 0 ? raw.price : 4.95,
    }),
    {
      name: 'PricingBoundary',
      stripProtected: true,
      onHeal: () => { healCalls += 1; },
    }
  );

  // Valid payload strips __secret automatically and passes fast path
  const ok = ingestPricing({ mode: 'individual', price: 14.95, __secret: 'hidden' });
  assert.deepEqual(ok, { mode: 'individual', price: 14.95 });
  assert.equal('__secret' in ok, false);
  assert.equal(healCalls, 0);

  // Invalid negative price triggers healFn and records diagnostic telemetry
  const healed = ingestPricing({ mode: 999, price: -50, __secret: 'hidden' });
  assert.deepEqual(healed, { mode: 'subscription', price: 4.95 });
  assert.equal(healCalls, 1);

  const diag = getProtectDiagnostics();
  assert.equal(diag.version, '3.2.0');
  assert.equal(diag.totalChecks, 2);
  assert.equal(diag.healedCount, 1);
  assert.equal(diag.recentEvents.length, 1);
  assert.equal(diag.recentEvents[0].name, 'PricingBoundary');
});

test('ProtectJS v3.2.0: createPersistedSignal hydrates, self-heals corrupt storage, and persists typed updates', () => {
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, String(v)); },
  };

  // Seed corrupt wrong-type data in storage
  mockStorage.setItem('ea_theme', JSON.stringify(12345));

  const themeSig = createPersistedSignal('ea_theme', 'dark', 'string', {
    storage: mockStorage,
    onViolation: 'silent',
    syncTabs: false,
  });

  // Self-healed back to initialValue 'dark'
  assert.equal(themeSig.get(), 'dark');
  assert.equal(JSON.parse(mockStorage.getItem('ea_theme')), 'dark');

  // Typed update persists cleanly
  themeSig.set('obsidian');
  assert.equal(themeSig.get(), 'obsidian');
  assert.equal(JSON.parse(mockStorage.getItem('ea_theme')), 'obsidian');

  // Invalid type rejected without corrupting storage
  themeSig.set(999);
  assert.equal(themeSig.get(), 'obsidian');
  assert.equal(JSON.parse(mockStorage.getItem('ea_theme')), 'obsidian');

  themeSig.reset();
  assert.equal(themeSig.get(), 'dark');
  themeSig.dispose();
});
