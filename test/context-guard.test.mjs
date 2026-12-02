import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const cgMod = require(path.join(ROOT, 'vendor', 'context-guard', 'context-guard-client.js'));

function createMiniDom() {
  const matches = (el, selList) =>
    selList.split(',').some((raw) => {
      const s = raw.trim();
      if (!s) return false;
      if (s.startsWith('#')) return el.id === s.slice(1);
      let rest = s;
      const tm = /^[a-zA-Z0-9-]+/.exec(rest);
      if (tm) {
        if (el.tagName !== tm[0].toUpperCase()) return false;
        rest = rest.slice(tm[0].length);
      }
      for (const m of rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
        if (!el.classList.contains(m[1])) return false;
      }
      for (const m of rest.matchAll(/\[([^\]=^$*]+)(?:([\^$*]?=)"([^"]*)"(?:\s+([iI]))?)?\]/g)) {
        if (!el.hasAttribute(m[1])) return false;
        const val = el.getAttribute(m[1]) || '';
        const lhs = m[4] ? val.toLowerCase() : val;
        const rhs = m[4] ? (m[3] || '').toLowerCase() : (m[3] || '');
        if (m[2] === '=' && lhs !== rhs) return false;
        if (m[2] === '^=' && !lhs.startsWith(rhs)) return false;
        if (m[2] === '*=' && !lhs.includes(rhs)) return false;
      }
      return true;
    });

  const makeEl = (tag) => {
    const attrs = new Map();
    const cls = new Set();
    const ls = new Map();
    const el = {
      tagName: String(tag).toUpperCase(),
      nodeType: 1,
      id: '',
      value: '',
      title: '',
      disabled: false,
      style: {},
      _text: '',
      children: [],
      parentElement: null,
      parentNode: null,
      shadowRoot: null,
      get isConnected() {
        let p = el;
        while (p) {
          if (p === doc.documentElement || p === pulseHost.shadowRoot) return true;
          p = p.parentNode || p.parentElement;
        }
        return false;
      },
      get className() { return [...cls].join(' '); },
      set className(v) { cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => cls.add(c)); },
      classList: {
        add: (...a) => a.forEach((c) => c && cls.add(c)),
        remove: (...a) => a.forEach((c) => c && cls.delete(c)),
        contains: (c) => cls.has(c),
      },
      get textContent() { return el.children.length ? el._text + el.children.map((c) => c.textContent).join('') : el._text; },
      set textContent(v) { el._text = String(v ?? ''); el.children.length = 0; },
      get nextSibling() {
        const p = el.parentNode;
        if (!p) return null;
        const idx = p.children.indexOf(el);
        return idx >= 0 && idx + 1 < p.children.length ? p.children[idx + 1] : null;
      },
      setAttribute(k, v) { attrs.set(k, String(v)); if (k === 'id') el.id = String(v); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(c) {
        if (c.parentNode) c.remove();
        c.parentNode = el;
        c.parentElement = el;
        el.children.push(c);
        return c;
      },
      insertBefore(c, ref) {
        if (c.parentNode) c.remove();
        c.parentNode = el;
        c.parentElement = el;
        const idx = el.children.indexOf(ref);
        if (idx >= 0) el.children.splice(idx, 0, c);
        else el.children.push(c);
        return c;
      },
      removeChild(c) {
        el.children = el.children.filter((x) => x !== c);
        c.parentNode = null;
        c.parentElement = null;
        return c;
      },
      remove() { if (el.parentNode) el.parentNode.removeChild(el); },
      contains(target) {
        let cur = target;
        while (cur) { if (cur === el) return true; cur = cur.parentNode || cur.parentElement; }
        return false;
      },
      closest(sel) {
        let cur = el;
        while (cur) { if (cur.nodeType === 1 && matches(cur, sel)) return cur; cur = cur.parentElement; }
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children || []) {
            if (matches(c, sel)) out.push(c);
            walk(c);
          }
        };
        walk(el);
        return out;
      },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
      getElementById(id) { return el.querySelector(`#${id}`); },
      addEventListener(ev, fn) { if (!ls.has(ev)) ls.set(ev, new Set()); ls.get(ev).add(fn); },
      removeEventListener(ev, fn) { ls.get(ev)?.delete(fn); },
      dispatchEvent(ev) { for (const fn of ls.get(ev.type) || []) fn(ev); },
      focus() { doc.activeElement = el; },
      blur() { if (doc.activeElement === el) doc.activeElement = doc.body; },
      click() { if (!el.disabled) for (const fn of ls.get('click') || []) fn({ preventDefault() {}, stopPropagation() {} }); },
    };
    return el;
  };

  const docLs = new Map();
  const rootEl = makeEl('html');
  const body = makeEl('body');
  rootEl.appendChild(body);
  const doc = {
    hidden: false,
    activeElement: body,
    documentElement: rootEl,
    body,
    createElement: makeEl,
    querySelectorAll: (sel) => rootEl.querySelectorAll(sel),
    querySelector: (sel) => rootEl.querySelector(sel),
    getElementById: (id) => rootEl.querySelector(`#${id}`),
    addEventListener(ev, fn) { if (!docLs.has(ev)) docLs.set(ev, new Set()); docLs.get(ev).add(fn); },
    removeEventListener(ev, fn) { docLs.get(ev)?.delete(fn); },
    dispatchEvent(ev) { for (const fn of docLs.get(ev.type) || []) fn(ev); },
  };

  const conv = makeEl('div');
  conv.setAttribute('data-testid', 'conversation-view');
  conv.setAttribute('data-cascade-id', '11111111-2222-3333-4444-555555555555');
  body.appendChild(conv);

  const pulseHost = makeEl('div');
  pulseHost.setAttribute('id', 'ag-prism-pulse-bar');
  pulseHost.setAttribute('data-ag-prism-pulse-bar', 'true');
  const sr = makeEl('shadow');
  const card = makeEl('div');
  card.setAttribute('id', 'context-card');
  const note = makeEl('div');
  note.setAttribute('id', 'context-note');
  card.appendChild(note);
  sr.appendChild(card);
  pulseHost.shadowRoot = sr;
  body.appendChild(pulseHost);

  const inputBox = makeEl('div');
  inputBox.setAttribute('data-testid', 'agent-input-box');
  const editor = makeEl('div');
  editor.setAttribute('data-lexical-editor', 'true');
  editor.setAttribute('contenteditable', 'true');
  const sendBtn = makeEl('button');
  sendBtn.setAttribute('data-testid', 'input-send-button');
  inputBox.appendChild(editor);
  inputBox.appendChild(sendBtn);
  body.appendChild(inputBox);

  const winLs = new Map();
  const store = new Map();
  const win = {
    document: doc,
    Event: globalThis.Event,
    navigator: { language: 'zh-CN' },
    location: { pathname: '/c/11111111-2222-3333-4444-555555555555', search: '?project=demo-proj' },
    sessionStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    addEventListener(ev, fn) { if (!winLs.has(ev)) winLs.set(ev, new Set()); winLs.get(ev).add(fn); },
    removeEventListener(ev, fn) { winLs.get(ev)?.delete(fn); },
  };
  return { win, doc, conv, pulseHost, card, note, inputBox, editor, sendBtn, store };
}

test('Channel 23 contextGuard: default off produces 0 B, zero Ch9 intrusion, enabled compiles within budget & 9 locales have 0 CJK leaks', () => {
  const ch = cdp.findChannel('contextGuard');
  assert.ok(ch, 'contextGuard channel must be registered in CHANNEL_REGISTRY');
  assert.equal(ch.channelNumber, 23);
  assert.equal(ch.order, 230);
  assert.equal(ch.tier, 'addon');
  assert.equal(cdp.DEFAULT_CONFIG.contextGuard, 'off');
  assert.equal(cdp.DEFAULT_CONFIG.compactThreshold, '80');
  assert.equal(ch.shouldEnable(cdp.DEFAULT_CONFIG), false);
  assert.equal(ch.build(cdp.DEFAULT_CONFIG, { noDiskCache: true }), '');

  // Option A: zero intrusion into frozen Ch9 settings panel
  const settingsCh = cdp.findChannel('settings');
  assert.equal(settingsCh.files.some((f) => f.includes('context-guard')), false, 'Ch9 must remain untouched');
  assert.equal(settingsCh.configKeys.includes('contextGuard'), false);
  assert.equal(settingsCh.configKeys.includes('compactThreshold'), false);
  assert.equal(fs.existsSync(path.join(ROOT, 'src', 'runtime', 'settings-context-guard.js')), false);

  const onCfg = { ...cdp.DEFAULT_CONFIG, contextGuard: 'on', compactThreshold: '85' };
  assert.equal(ch.shouldEnable(onCfg), true);
  const expr = ch.build(onCfg, { noDiskCache: true });
  assert.ok(expr.length > 0 && Buffer.byteLength(expr, 'utf8') <= ch.budgetBytes);
  assert.doesNotThrow(() => new vm.Script(expr), 'Channel 23 expression must parse cleanly');
  assert.doesNotThrow(() => new vm.Script(ch.teardown), 'Channel 23 teardown must parse cleanly');

  // Verify no standalone MutationObserver on document.body
  const clientSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'context-guard', 'context-guard-client.js'), 'utf8');
  assert.equal(/\bnew\s+(?:win\.)?MutationObserver\b/.test(clientSrc), false, 'must use shared domBus instead of standalone MutationObserver');

  // Verify 9 locales complete and non-CJK indices (en=2, ko=4, es=5, fr=6, de=7, tr=8) contain 0 Han chars
  const HAN_RE = /[\u4E00-\u9FFF]/;
  for (const [k, row] of Object.entries(cgMod.COPY)) {
    assert.equal(row.length, 9, `COPY.${k} must have 9 locale entries`);
    for (const idx of [2, 4, 5, 6, 7, 8]) {
      assert.equal(HAN_RE.test(row[idx]), false, `COPY.${k}[${idx}] leaked CJK: ${row[idx]}`);
    }
  }

  // Verify global REMOVE_EXPRESSION cleans up Ch23 globals and Shadow DOM nodes
  const env = createMiniDom();
  const owned = env.doc.createElement('section');
  owned.setAttribute('data-ag-prism-cg-owned', '1');
  env.card.appendChild(owned);
  let destroyed = false;
  const remWin = {
    document: env.doc,
    __agPrismContextGuard: { destroy() { destroyed = true; } },
    __agPrismContextGuardFactory: {},
    __agSessionGuardOwner: 'obsidian-prism',
  };
  remWin.window = remWin;
  remWin.globalThis = remWin;
  vm.runInNewContext(cdp.REMOVE_EXPRESSION, remWin);
  assert.equal(destroyed, true);
  assert.equal(remWin.__agPrismContextGuard, undefined);
  assert.equal(remWin.__agPrismContextGuardFactory, undefined);
  assert.equal(remWin.__agSessionGuardOwner, undefined);
  assert.equal(env.card.querySelector('[data-ag-prism-cg-owned="1"]'), null);
});

test('contextGuard subscribes to shared domBus with fast-path filter and unsubscribes on sync(disabled) & destroy', () => {
  const env = createMiniDom();
  const subs = [];
  let unsubCalls = 0;
  env.win.__agPrismDomBus = {
    subscribe(id, cb, opts) {
      const entry = { id, cb, opts, active: true };
      subs.push(entry);
      return () => {
        if (entry.active) {
          entry.active = false;
          unsubCalls += 1;
        }
      };
    },
  };

  const ctl = cgMod.createContextGuardController({
    win: env.win,
    doc: env.doc,
    autoPoll: false,
    compactThreshold: '80',
    lang: 'en',
  });

  assert.equal(subs.length, 1, 'must subscribe to __agPrismDomBus');
  assert.equal(subs[0].opts.priority, 'low');
  assert.equal(subs[0].opts.throttleMs, 120);
  assert.deepEqual(subs[0].opts.observeOptions, { childList: true, subtree: true });
  assert.equal(ctl.getDebugState().domBusSubscribed, true);

  // Fast-path filter returns false while cardSectionEl is already mounted & connected
  assert.equal(subs[0].opts.filter({ type: 'childList' }), false);

  // When host re-renders and detaches card section, filter returns true and callback remounts it
  env.card.querySelector('[data-testid="ag-prism-context-guard-sec"]').remove();
  assert.equal(subs[0].opts.filter({ type: 'childList' }), true);
  assert.equal(subs[0].opts.filter({ type: 'attributes' }), false);
  subs[0].cb([]);
  assert.ok(env.card.querySelector('[data-testid="ag-prism-context-guard-sec"]'), 'domBus callback must remount detached card section');

  // sync({ enabled: false }) unsubscribes domBus and removes UI; sync({ enabled: true }) re-subscribes
  ctl.sync({ enabled: false });
  assert.equal(unsubCalls, 1);
  assert.equal(ctl.getDebugState().domBusSubscribed, false);
  assert.equal(env.card.querySelector('[data-testid="ag-prism-context-guard-sec"]'), null);

  ctl.sync({ enabled: true });
  assert.equal(subs.length, 2);
  assert.equal(ctl.getDebugState().domBusSubscribed, true);

  ctl.destroy();
  assert.equal(unsubCalls, 2);
  assert.equal(ctl.getDebugState().domBusSubscribed, false);
});

test('contextGuard persists threshold via single-arg JSON __agPrismSetting, guards reading viewport during Lexical /compact, and destroys cleanly', async () => {
  const env = createMiniDom();
  const vp = env.doc.createElement('div');
  vp.setAttribute('data-testid', 'autoscroll-viewport');
  vp.scrollHeight = 3600;
  vp.clientHeight = 720;
  let nativeTop = 1400;
  Object.setPrototypeOf(vp, Object.create(Object.prototype, {
    scrollTop: {
      configurable: true,
      enumerable: true,
      get() { return nativeTop; },
      set(v) { nativeTop = Math.max(0, Math.min(2880, Number(v) || 0)); },
    },
    scrollTo: {
      configurable: true,
      writable: true,
      value(arg) { nativeTop = Math.max(0, Math.min(2880, Number(arg?.top ?? arg) || 0)); },
    },
    scroll: { configurable: true, writable: true, value(arg) { this.scrollTo(arg); } },
    scrollBy: { configurable: true, writable: true, value(arg) { nativeTop += Number(arg?.top ?? arg) || 0; } },
  }));
  env.conv.appendChild(vp);

  const opt = env.doc.createElement('div');
  opt.setAttribute('id', 'typeahead-item-0');
  opt.setAttribute('role', 'option');
  const lbl = env.doc.createElement('span');
  lbl.setAttribute('data-testid', 'menu-option-label');
  lbl.textContent = 'compact';
  let slashPicked = 0;
  lbl.addEventListener('click', () => { slashPicked += 1; });
  opt.appendChild(lbl);
  env.doc.body.appendChild(opt);

  let sendClicks = 0;
  env.sendBtn.addEventListener('click', () => {
    sendClicks += 1;
    vp.scrollTop = vp.scrollHeight;
    vp.scrollTo({ top: vp.scrollHeight });
    nativeTop = 2880;
    vp.dispatchEvent({ type: 'scroll' });
  });

  const settingPayloads = [];
  env.win.__agPrismSetting = (...args) => settingPayloads.push(args);

  let standaloneDestroyed = false;
  env.win.__agSessionGuard = { destroy() { standaloneDestroyed = true; } };

  let fakeNow = 5000;
  const ctl = cgMod.createContextGuardController({
    win: env.win,
    doc: env.doc,
    autoPoll: false,
    autoObserve: false,
    now: () => fakeNow,
    silentIdleDelayMs: 0,
    scrollSettleMs: 0,
    slashPollMs: 5,
    slashSubmitDelayMs: 0,
    scrollShieldMs: 400,
    compactThreshold: '80',
    lang: 'zh-CN',
    getContextSnapshot: () => ({ usedFraction: 0.84, streaming: false }),
  });

  assert.equal(standaloneDestroyed, true, 'must gracefully yield standalone Session Guard');
  assert.equal(env.win.__agSessionGuardOwner, 'obsidian-prism');

  // Verify #context-card Shadow DOM embedding & single-arg JSON __agPrismSetting contract
  const sec = env.card.querySelector('[data-testid="ag-prism-context-guard-sec"]');
  assert.ok(sec, 'must mount minimal section inside #context-card');
  sec.querySelector('button[data-ag-pcg-th="85"]').click();
  assert.equal(settingPayloads[0].length, 1, '__agPrismSetting must be called with a single JSON string argument');
  assert.deepEqual(JSON.parse(settingPayloads[0][0]), { key: 'compactThreshold', value: '85' });
  sec.querySelector('button[data-ag-pcg-th="80"]').click();

  await ctl.evaluateNow();
  assert.equal(slashPicked, 1);
  assert.equal(sendClicks, 1);
  assert.equal(vp.scrollTop, 1400, 'host jump-to-bottom must be blocked with 0px jump');
  assert.equal(ctl.getDebugState().scrollShieldActive, true);

  vp.dispatchEvent({ type: 'wheel', deltaY: -150 });
  nativeTop = 1250;
  vp.dispatchEvent({ type: 'scroll' });
  assert.equal(vp.scrollTop, 1250);

  fakeNow += 500;
  vp.scrollTop = 2880;
  assert.equal(vp.scrollTop, 1250);

  ctl.destroy();
  assert.equal(Object.prototype.hasOwnProperty.call(vp, 'scrollTop'), false);
  assert.equal(env.card.querySelector('[data-testid="ag-prism-context-guard-sec"]'), null);
  assert.equal(env.win.__agSessionGuardOwner, undefined);
});

test('contextGuard scopes submit button strictly to composer container, skips side-panel composers, and releases scroll shield when no send button exists', () => {
  const env = createMiniDom();
  const vp = env.doc.createElement('div');
  vp.setAttribute('data-testid', 'autoscroll-viewport');
  vp.scrollTop = 500;
  env.conv.appendChild(vp);

  // Add a side-panel composer BEFORE the main composer to verify findComposer skips side panels
  const sidePanel = env.doc.createElement('div');
  sidePanel.setAttribute('data-side-panel-focus-scope', 'true');
  const sideBox = env.doc.createElement('div');
  sideBox.setAttribute('data-testid', 'agent-input-box');
  const sideEditor = env.doc.createElement('textarea');
  const sideSend = env.doc.createElement('button');
  sideSend.setAttribute('data-testid', 'input-send-button');
  let sideClicks = 0;
  sideSend.addEventListener('click', () => { sideClicks += 1; });
  sideBox.appendChild(sideEditor);
  sideBox.appendChild(sideSend);
  sidePanel.appendChild(sideBox);
  env.doc.body.insertBefore(sidePanel, env.inputBox);

  // Remove main send button and place an unrelated global submit button elsewhere in document
  env.sendBtn.remove();
  const globalSubmit = env.doc.createElement('button');
  globalSubmit.setAttribute('type', 'submit');
  let globalClicks = 0;
  globalSubmit.addEventListener('click', () => { globalClicks += 1; });
  env.doc.body.appendChild(globalSubmit);

  // Use a non-Lexical textarea in main box so triggerSilentCompact clicks send synchronously
  env.editor.remove();
  const mainTa = env.doc.createElement('textarea');
  env.inputBox.appendChild(mainTa);

  const prevFocused = env.doc.createElement('button');
  env.doc.body.appendChild(prevFocused);
  env.doc.activeElement = prevFocused;

  const ctl = cgMod.createContextGuardController({
    win: env.win,
    doc: env.doc,
    autoPoll: false,
    autoObserve: false,
    compactThreshold: '80',
    lang: 'en',
  });

  const res = ctl.triggerSilentCompact();
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'no-send-btn');
  assert.equal(globalClicks, 0, 'must NEVER click unrelated global button[type="submit"]');
  assert.equal(sideClicks, 0, 'must NEVER target side-panel composer or send button');
  assert.equal(sideEditor.value, '', 'side-panel editor must remain untouched');
  assert.equal(mainTa.value, '/compact', 'main composer must be targeted');
  assert.equal(ctl.getDebugState().scrollShieldActive, false, 'scroll shield must be released when no send button exists');
  assert.equal(env.doc.activeElement, prevFocused, 'focus must be restored when no send button exists');

  ctl.destroy();
});

test('contextGuard /clear supports Web project link, native new-conversation triggers & SPA default-session hadBubbles guard', async () => {
  // 1) Web same-project link + secret redaction
  const env = createMiniDom();
  const uMsg = env.doc.createElement('div');
  uMsg.setAttribute('data-testid', 'user-message-bubble');
  uMsg.textContent = 'Refactor auth with key sk-secret1234567890abcdef and Bearer tok_1234567890abcd';
  env.conv.appendChild(uMsg);

  const projLink = env.doc.createElement('a');
  projLink.setAttribute('href', '/?project=demo-proj');
  let navigated = 0;
  projLink.addEventListener('click', () => { navigated += 1; });
  env.doc.body.appendChild(projLink);

  const ctl = cgMod.createContextGuardController({
    win: env.win,
    doc: env.doc,
    autoPoll: false,
    autoObserve: false,
    compactThreshold: 'off',
    lang: 'en',
  });

  env.editor.textContent = '/clear keep';
  let prevented = false;
  env.doc.dispatchEvent({
    type: 'keydown',
    key: 'Enter',
    target: env.editor,
    preventDefault() { prevented = true; },
    stopPropagation() {},
    stopImmediatePropagation() {},
  });
  assert.equal(prevented, true);
  assert.equal(navigated, 1, 'must click exact same-project new conversation link');
  const pending = JSON.parse(env.store.get('agPrism.pendingCleanRestart.v1') || '{}');
  assert.ok(pending.prompt.includes('[REDACTED_TOKEN]'), 'must redact API keys in clean restart brief');
  assert.equal(pending.prompt.includes('sk-secret1234567890abcdef'), false);
  assert.equal(pending.hadBubbles, true);
  ctl.destroy();

  // 2) Native desktop Antigravity trigger (no ?project= URL, default-session SPA switch)
  const nativeEnv = createMiniDom();
  nativeEnv.win.location = { pathname: '/workbench.html', search: '' };
  nativeEnv.conv.removeAttribute('data-cascade-id');
  const oldBubble = nativeEnv.doc.createElement('div');
  oldBubble.setAttribute('data-testid', 'user-message-bubble');
  oldBubble.textContent = 'Investigate memory leak in worker';
  nativeEnv.conv.appendChild(oldBubble);

  // Side-panel new-conversation button must be ignored
  const sidePanel = nativeEnv.doc.createElement('div');
  sidePanel.setAttribute('data-testid', 'side-question-panel');
  const sideNewBtn = nativeEnv.doc.createElement('button');
  sideNewBtn.setAttribute('data-testid', 'new-conversation-button');
  let sideNewClicks = 0;
  sideNewBtn.addEventListener('click', () => { sideNewClicks += 1; });
  sidePanel.appendChild(sideNewBtn);
  nativeEnv.doc.body.appendChild(sidePanel);

  // Real native new-conversation button
  const nativeNewBtn = nativeEnv.doc.createElement('button');
  nativeNewBtn.setAttribute('data-testid', 'new-conversation-button');
  let nativeClicks = 0;
  nativeNewBtn.addEventListener('click', () => { nativeClicks += 1; });
  nativeEnv.doc.body.appendChild(nativeNewBtn);

  const nativeCtl = cgMod.createContextGuardController({
    win: nativeEnv.win,
    doc: nativeEnv.doc,
    autoPoll: false,
    autoObserve: false,
    compactThreshold: 'off',
    lang: 'en',
  });

  const restartRes = nativeCtl.triggerCleanRestart({ mode: 'keep', focus: 'check leak' });
  assert.equal(restartRes.ok, true);
  assert.equal(sideNewClicks, 0, 'must ignore side-panel new-conversation-button');
  assert.equal(nativeClicks, 1, 'must click native desktop new-conversation-button');

  // While old bubbles are still mounted in default-session, brief must NOT be injected prematurely
  await nativeCtl.evaluateNow();
  assert.equal(nativeEnv.editor.textContent, '', 'must wait for old bubbles to clear before writing pending brief in default-session');
  assert.ok(nativeEnv.store.get('agPrism.pendingCleanRestart.v1'), 'pending brief must stay queued until SPA clears old bubbles');

  // Once SPA clears old bubbles, brief is injected into fresh composer and cleared from storage
  oldBubble.remove();
  await nativeCtl.evaluateNow();
  assert.ok(nativeEnv.editor.textContent.includes('[Clean Restart]'), 'must inject clean restart brief after SPA clears bubbles');
  assert.ok(nativeEnv.editor.textContent.includes('check leak'));
  assert.equal(nativeEnv.store.get('agPrism.pendingCleanRestart.v1'), undefined);

  // 3) ARIA fallback trigger (New Chat) when no data-testid trigger exists
  nativeNewBtn.remove();
  const ariaBtn = nativeEnv.doc.createElement('button');
  ariaBtn.setAttribute('aria-label', 'Start New Chat');
  let ariaClicks = 0;
  ariaBtn.addEventListener('click', () => { ariaClicks += 1; });
  nativeEnv.doc.body.appendChild(ariaBtn);
  const ariaRes = nativeCtl.triggerCleanRestart({ mode: 'blank' });
  assert.equal(ariaRes.ok, true);
  assert.equal(ariaClicks, 1, 'must fall back to ARIA New Chat / New Conversation button');

  nativeCtl.destroy();
});
