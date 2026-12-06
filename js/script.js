/**
 * ProtectJS v2.0.0 — Interactive Documentation Playground
 * Demonstrates live Design-by-Contract, AOP hooks, protected `__` members,
 * inheritance locks, and async Promise<T> validation in the browser.
 */

const __Protect__ = globalThis.__Protect__;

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

// Define a locked (__Protect__(false, ...)) class powering the interactive sandbox
const SecureVault = __Protect__(false, class SecureVault {
  #dispatchCount = 0;

  constructor() {
    this.__Debug__ = true;
    this.serviceName = 'ProtectJS-DemoVault';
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
    await new Promise((resolve) => setTimeout(resolve, 60));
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

const vault = new SecureVault();

// Wire up install snippet tabs & copy button
const INSTALL_SNIPPETS = {
  npm: 'npm install protectjs',
  esm: "import { __Protect__ } from 'protectjs';",
  cdn: '<script src="https://unpkg.com/protectjs@2.0.0/dist/protect.min.js"></script>',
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
      setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 1500);
    } catch {
      copyBtn.textContent = 'Select & Copy';
      setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 1500);
    }
  });
}

// Playground action handlers
document.getElementById('btn-valid-call')?.addEventListener('click', () => {
  try {
    const message = messageInput ? messageInput.value : 'Deploy release v2.0.0';
    const priority = priorityInput ? Number(priorityInput.value) : 1;
    const result = vault.dispatch({ message, priority });
    appendLog('ok', 'result', `vault.dispatch() returned: "${result}"`);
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
    const payload = messageInput ? messageInput.value : 'release-v2';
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

document.getElementById('btn-clear-log')?.addEventListener('click', () => {
  if (outputEl) outputEl.innerHTML = '';
  appendLog('info', 'ready', 'Console cleared. Click any button to test ProtectJS v2.0.0.');
});

// Initial welcome message
appendLog(
  'info',
  'ready',
  `ProtectJS v2.0.0 initialized (serviceName="${vault.serviceName}"). Click any action button to inspect runtime enforcement live.`
);
