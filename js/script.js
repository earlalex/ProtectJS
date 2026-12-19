/**
 * ProtectJS v3.1.0 — Interactive Documentation & Live Sandbox
 * Powered directly by ../dist/protect.esm.js (Zero-Proxy Fast Mode, Composable Boundary Validation,
 * Multi-Level Protected Inheritance, and Zero-Proxy Typed Reactive Signals).
 */

import __Protect__, {
  VERSION,
  toPlain,
  defineContract,
  createBoundary,
  literal,
  oneOf,
  arrayOf,
  optional,
  discriminatedUnion,
  email,
  range,
  createSignal,
  createComputed,
  createReactiveStore,
} from '../dist/protect.esm.js';

const outputEl = document.getElementById('pg-output');
const messageInput = document.getElementById('pg-message');
const priorityInput = document.getElementById('pg-priority');

function nowStamp() {
  return new Date().toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function appendLog(level, tag, text) {
  if (!outputEl) return;

  const entry = document.createElement('div');
  entry.className = `log-entry ${level}`;

  const head = document.createElement('div');
  head.className = 'log-entry-head';

  const tagEl = document.createElement('span');
  tagEl.className = 'log-tag';
  tagEl.textContent = tag;

  const timeEl = document.createElement('span');
  timeEl.className = 'log-time';
  timeEl.textContent = nowStamp();

  const body = document.createElement('div');
  body.textContent = text;

  head.append(tagEl, timeEl);
  entry.append(head, body);
  outputEl.appendChild(entry);
  outputEl.scrollTop = outputEl.scrollHeight;
}

/* ==========================================================================
   1. PROTECTED CLASS + AOP + ZERO-PROXY FAST MODE INHERITANCE
   ========================================================================== */
const SecureVault = __Protect__(false, class SecureVault {
  #dispatchCount = 0;

  constructor() {
    this.__Debug__ = true;
    this.serviceName = 'ProtectJS-v3.1-Vault';
    this.__secretKey = 'sk_live_protected_9f3c8a';

    this.__Interface__ = {
      dispatch: {
        message: 'string',
        priority: 'number',
        __before: (params) => {
          const normalized = params.message.trim();
          appendLog(
            'hook',
            '__before',
            `Normalized message "${params.message}" -> "${normalized}" (priority=${params.priority})`
          );
          return { ...params, message: normalized };
        },
        __return: 'string',
        __after: (result) => {
          const formatted = `[SIGNED] ${result.toUpperCase()}`;
          appendLog('hook', '__after', `Transformed return value -> "${formatted}"`);
          return formatted;
        },
      },
      signPayload: {
        payload: 'string',
        __return: 'Promise<string>',
        __after: (resolved) => `${resolved} (verified)`,
      },
    };
  }

  dispatch({ message, priority }) {
    this.#dispatchCount += 1;
    this.__internalAudit(message, priority);
    return `P${priority}: ${message} (#${this.#dispatchCount})`;
  }

  async signPayload({ payload }) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    return `sig(${this.__secretKey.slice(0, 7)}***)::${payload.trim()}`;
  }

  __internalAudit(message, priority) {
    appendLog(
      'info',
      'internal __method',
      `this.__internalAudit() ran inside class context for P${priority} ("${message}")`
    );
  }
});

const BaseAccount = __Protect__(true, class BaseAccount {
  constructor(currency) {
    this.currency = currency;
    this.__apiKey = 'sk_live_hidden_fast';
    this.__Interface__ = {
      charge: {
        __boundary: true,
        amount: 'number',
        userId: 'string|number',
        __return: 'number',
      },
    };
  }
  charge({ amount }) {
    return amount * 1.05;
  }
}, { mode: 'fast' });

const VipAccount = __Protect__(false, class VipAccount extends BaseAccount {
  constructor(currency) {
    super(currency);
    this.__vipSecret = 'tier-1-obsidian';
  }
  charge({ amount, userId }) {
    return Number((super.charge({ amount, userId }) * 0.9).toFixed(2));
  }
}, { mode: 'fast' });

const vault = new SecureVault();
const vipAcct = new VipAccount('USD');

/* ==========================================================================
   2. COMPOSABLE BOUNDARY VALIDATION (protectjs/boundary)
   ========================================================================== */
const OrderSchema = defineContract({
  id: 'string|number',
  email: email(),
  status: oneOf(['pending', 'paid', 'refunded']),
  age: range(18, 120),
  items: arrayOf({ sku: 'string', qty: 'number' }),
  note: optional('string'),
  event: discriminatedUnion('kind', {
    click: { kind: literal('click'), x: 'number', y: 'number' },
    key: { kind: literal('key'), code: 'string' },
  }),
});

const handleOrder = createBoundary(
  OrderSchema,
  (data) => ({ ok: true, id: data.id, email: data.email, status: data.status }),
  {
    onViolation: 'silent',
    fallback: (err) => ({ ok: false, error: err?.message || 'Boundary validation failed' }),
  }
);

/* ==========================================================================
   3. ZERO-PROXY TYPED REACTIVE SIGNALS & STORE (protectjs/signals)
   ========================================================================== */
const priceSignal = createSignal(25, 'number');
const qtySignal = createSignal(3, 'number');
const totalComputed = createComputed(
  [priceSignal, qtySignal],
  () => priceSignal.get() * qtySignal.get(),
  'number'
);

let subscriberFires = 0;

const demoStore = createReactiveStore(
  { count: 0, theme: 'obsidian', __sessionToken: 'hidden_store_token' },
  { count: 'number', theme: 'string' }
);

function syncSignalDom() {
  const pEl = document.getElementById('sig-price-val');
  const qEl = document.getElementById('sig-qty-val');
  const tEl = document.getElementById('sig-total-val');
  const fEl = document.getElementById('sig-fires-val');
  if (pEl) pEl.textContent = `$${priceSignal.get()}`;
  if (qEl) qEl.textContent = String(qtySignal.get());
  if (tEl) tEl.textContent = `$${totalComputed.get()}`;
  if (fEl) fEl.textContent = String(subscriberFires);
}

totalComputed.subscribe((next, prev) => {
  subscriberFires += 1;
  syncSignalDom();
  appendLog('ok', 'createComputed', `Total updated reactively: $${prev} -> $${next} (Zero Proxy / Zero VDOM)`);
});

demoStore.subscribe('count', (next, prev) => {
  subscriberFires += 1;
  syncSignalDom();
  appendLog('hook', 'store.batch', `demoStore.count subscriber fired ONCE: ${prev} -> ${next}`);
});

/* ==========================================================================
   4. INSTALL SNIPPETS, HERO CODE TABS & PLAYGROUND TABS
   ========================================================================== */
const INSTALL_SNIPPETS = {
  npm: 'npm install protectjs',
  esm: "import __Protect__, { toPlain } from 'protectjs';",
  boundary: "import { defineContract, createBoundary, email, range } from 'protectjs/boundary';",
  signals: "import { createSignal, createComputed, createReactiveStore } from 'protectjs/signals';",
  cdn: '<script src="https://unpkg.com/protectjs@3.1.0/dist/protect.min.js"></script>',
};

const installSnippetEl = document.getElementById('install-snippet');
const copyBtn = document.getElementById('copy-install-btn');

document.querySelectorAll('.install-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.install-tab').forEach((t) => {
      t.classList.remove('active');
      t.setAttribute('aria-selected', 'false');
    });
    tab.classList.add('active');
    tab.setAttribute('aria-selected', 'true');
    const key = tab.getAttribute('data-install');
    if (installSnippetEl && key && INSTALL_SNIPPETS[key]) {
      installSnippetEl.textContent = INSTALL_SNIPPETS[key];
    }
  });
});

if (copyBtn && installSnippetEl) {
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(installSnippetEl.textContent || '');
      copyBtn.textContent = 'Copied!';
      setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1500);
    } catch {
      copyBtn.textContent = 'Select & Copy';
      setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1500);
    }
  });
}

// Hero code tabs
document.querySelectorAll('.code-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    const target = tab.getAttribute('data-code-tab');
    document.querySelectorAll('.code-tab').forEach((t) => {
      const on = t === tab;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', String(on));
    });
    document.querySelectorAll('[data-code-panel]').forEach((panel) => {
      panel.hidden = panel.getAttribute('data-code-panel') !== target;
    });
  });
});

// Playground mode tabs
document.querySelectorAll('.pg-mode-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    const target = tab.getAttribute('data-pg-tab');
    document.querySelectorAll('.pg-mode-tab').forEach((t) => {
      const on = t === tab;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', String(on));
    });
    document.querySelectorAll('[data-pg-panel]').forEach((panel) => {
      panel.hidden = panel.getAttribute('data-pg-panel') !== target;
    });
  });
});

/* ==========================================================================
   5. PLAYGROUND ACTION HANDLERS
   ========================================================================== */
document.getElementById('btn-valid-call')?.addEventListener('click', () => {
  try {
    const message = messageInput ? messageInput.value : 'Deploy release v3.1.0';
    const priority = priorityInput ? Number(priorityInput.value) : 1;
    const result = vault.dispatch({ message, priority });
    appendLog('ok', 'result', `vault.dispatch() returned: "${result}"`);
  } catch (err) {
    appendLog('error', err.name, err.message);
  }
});

document.getElementById('btn-fast-mode')?.addEventListener('click', () => {
  try {
    const charged = vipAcct.charge({ amount: 100, userId: 'u_42' });
    const plain = toPlain(vipAcct);
    let blocked = false;
    try { void vipAcct.__vipSecret; } catch { blocked = true; }
    appendLog(
      'ok',
      'fast mode',
      `vipAcct.charge({ amount: 100, userId: "u_42" }) => $${charged} | toPlain() => ${JSON.stringify(plain)} | external __vipSecret blocked=${blocked}`
    );
  } catch (err) {
    appendLog('error', err.name, err.message);
  }
});

document.getElementById('btn-invalid-type')?.addEventListener('click', () => {
  try {
    vault.dispatch({ message: 404, priority: 1 });
  } catch (err) {
    appendLog('warn', `Caught ${err.name}`, err.message);
  }
});

document.getElementById('btn-missing-arg')?.addEventListener('click', () => {
  try {
    vault.dispatch({ message: 'Missing priority field' });
  } catch (err) {
    appendLog('warn', `Caught ${err.name}`, err.message);
  }
});

document.getElementById('btn-read-secret')?.addEventListener('click', () => {
  try {
    void vault.__secretKey;
  } catch (err) {
    appendLog('error', `Blocked (${err.name})`, err.message);
  }
});

document.getElementById('btn-call-protected')?.addEventListener('click', () => {
  try {
    vault.__internalAudit('tamper', 1);
  } catch (err) {
    appendLog('error', `Blocked (${err.name})`, err.message);
  }
});

document.getElementById('btn-test-extends')?.addEventListener('click', () => {
  try {
    class RogueVault extends SecureVault {}
    new RogueVault();
  } catch (err) {
    appendLog('error', `Lock Enforced (${err.name})`, err.message);
  }
});

document.getElementById('btn-async-promise')?.addEventListener('click', async () => {
  try {
    const payload = messageInput ? messageInput.value : 'release-v3.1';
    appendLog('info', 'async', 'Calling await vault.signPayload({ payload })...');
    const signed = await vault.signPayload({ payload });
    appendLog('ok', 'Promise<string>', `Resolved & validated: "${signed}"`);
  } catch (err) {
    appendLog('error', err.name, err.message);
  }
});

document.getElementById('btn-inspect-keys')?.addEventListener('click', () => {
  const objectKeys = Object.keys(vault);
  const reflectKeys = Reflect.ownKeys(vault);
  appendLog(
    'info',
    'enumeration',
    `Object.keys(vault) => ${JSON.stringify(objectKeys)} | Reflect.ownKeys(vault) => ${JSON.stringify(reflectKeys)} (all __* keys hidden!)`
  );
});

// Boundary handlers
document.getElementById('btn-bnd-validate')?.addEventListener('click', () => {
  const emailVal = document.getElementById('bnd-email')?.value || '';
  const ageVal = Number(document.getElementById('bnd-age')?.value);
  const statusVal = document.getElementById('bnd-status')?.value || 'paid';
  const res = handleOrder({
    id: 'ord_310',
    email: emailVal,
    status: statusVal,
    age: ageVal,
    items: [{ sku: 'PJS-PRO', qty: 1 }],
    event: { kind: 'click', x: 120, y: 240 },
  });
  if (res.ok) {
    appendLog('ok', 'boundary PASS', `Validated OrderSchema cleanly: ${JSON.stringify(res)}`);
  } else {
    appendLog('warn', 'boundary FALLBACK', `Violation safely caught -> ${res.error}`);
  }
});

document.getElementById('btn-bnd-bad-union')?.addEventListener('click', () => {
  const res = handleOrder({
    id: 'ord_bad',
    email: 'architect@protectjs.dev',
    status: 'paid',
    age: 30,
    items: [{ sku: 'PJS-PRO', qty: 1 }],
    event: { kind: 'click', code: 'Enter' }, // missing numeric x, y for 'click' branch
  });
  appendLog('warn', 'discriminatedUnion', `Rejected malformed union branch -> ${res.error}`);
});

// Signal handlers
document.getElementById('btn-sig-inc-price')?.addEventListener('click', () => {
  priceSignal.set(priceSignal.get() + 5);
});

document.getElementById('btn-sig-inc-qty')?.addEventListener('click', () => {
  qtySignal.set(qtySignal.get() + 1);
});

document.getElementById('btn-sig-batch')?.addEventListener('click', () => {
  demoStore.batch((s) => {
    const start = s.get('count');
    s.set('count', start + 1);
    s.set('count', start + 2);
    s.set('count', start + 3);
  });
});

document.getElementById('btn-sig-bad-type')?.addEventListener('click', () => {
  try {
    priceSignal.set('not-a-number');
  } catch (err) {
    appendLog('error', `Signal Guard (${err.name})`, err.message);
  }
});

document.getElementById('btn-clear-log')?.addEventListener('click', () => {
  if (outputEl) outputEl.innerHTML = '';
  appendLog('info', 'ready', `Console cleared. ProtectJS v${VERSION} ready.`);
});

syncSignalDom();
appendLog(
  'info',
  'ready',
  `ProtectJS v${VERSION} ESM engine loaded (serviceName="${vault.serviceName}"). Test Classes, Fast Mode, Boundary Contracts, or Zero-Proxy Signals.`
);
