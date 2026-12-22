import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const usageCore = require(path.join(ROOT, 'usage-core.js'));
const homeExpand = require(path.join(ROOT, 'src', 'runtime', 'home-studio-expand.js'));
const homeStudio = require(path.join(ROOT, 'home-studio-panel.js'));
const pulseVialBridge = require(path.join(ROOT, 'pulse-vial-bridge.js'));
const borealisPace = require(path.join(ROOT, 'src', 'runtime', 'borealis-quota-pace.js'));

function makeNode(tag, attrs = {}) {
  const attrMap = new Map(Object.entries(attrs).map(([k, v]) => [k, String(v)]));
  const styleProps = new Map();
  const listeners = new Map();
  const node = {
    tagName: String(tag || 'div').toUpperCase(),
    children: [],
    parentElement: null,
    parentNode: null,
    textContent: '',
    title: '',
    type: '',
    hidden: false,
    disabled: false,
    isConnected: false,
    style: {
      width: '',
      left: '',
      setProperty(k, v) { styleProps.set(k, String(v)); },
      getPropertyValue(k) { return styleProps.get(k) || ''; },
      removeProperty(k) { styleProps.delete(k); },
    },
    get className() { return attrMap.get('class') || ''; },
    set className(v) { attrMap.set('class', String(v || '')); },
    get id() { return attrMap.get('id') || ''; },
    set id(v) { attrMap.set('id', String(v || '')); },
    get firstChild() { return this.children[0] || null; },
    get childElementCount() { return this.children.length; },
    get nextSibling() {
      if (!this.parentElement) return null;
      const idx = this.parentElement.children.indexOf(this);
      return idx >= 0 ? (this.parentElement.children[idx + 1] || null) : null;
    },
    get previousSibling() {
      if (!this.parentElement) return null;
      const idx = this.parentElement.children.indexOf(this);
      return idx > 0 ? this.parentElement.children[idx - 1] : null;
    },
    setAttribute(k, v) { attrMap.set(k, String(v)); },
    getAttribute(k) { return attrMap.has(k) ? attrMap.get(k) : null; },
    hasAttribute(k) { return attrMap.has(k); },
    removeAttribute(k) { attrMap.delete(k); },
    appendChild(child) {
      if (!child) return child;
      if (child.parentElement) child.parentElement.removeChild(child);
      child.parentElement = this;
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    insertBefore(child, ref) {
      if (!ref) return this.appendChild(child);
      if (child.parentElement) child.parentElement.removeChild(child);
      const idx = this.children.indexOf(ref);
      child.parentElement = this;
      child.parentNode = this;
      if (idx >= 0) this.children.splice(idx, 0, child);
      else this.children.push(child);
      return child;
    },
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        child.parentElement = null;
        child.parentNode = null;
      }
      return child;
    },
    replaceWith(next) {
      if (!this.parentElement) return;
      this.parentElement.insertBefore(next, this);
      this.remove();
    },
    replaceChildren(...items) {
      for (const c of [...this.children]) this.removeChild(c);
      for (const it of items) this.appendChild(it);
    },
    remove() {
      if (this.parentElement) this.parentElement.removeChild(this);
    },
    addEventListener(ev, fn) {
      const list = listeners.get(ev) || [];
      list.push(fn);
      listeners.set(ev, list);
    },
    removeEventListener(ev, fn) {
      const list = listeners.get(ev);
      if (list) listeners.set(ev, list.filter((f) => f !== fn));
    },
    click() {
      for (const fn of listeners.get('click') || []) fn({ target: this, preventDefault() {}, stopPropagation() {} });
    },
    matches(sel) {
      const s = String(sel || '').trim();
      if (!s || s.includes(' ')) return false;
      const clsMatches = [...s.matchAll(/\.([A-Za-z0-9_-]+)/g)].map((m) => m[1]);
      const idMatch = s.match(/#([A-Za-z0-9_-]+)/);
      const attrMatches = [...s.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g)];
      const tagMatch = s.match(/^([A-Za-z0-9_-]+)/);
      if (tagMatch && this.tagName !== tagMatch[1].toUpperCase()) return false;
      if (idMatch && this.id !== idMatch[1]) return false;
      const ownCls = this.className.split(/\s+/).filter(Boolean);
      for (const c of clsMatches) if (!ownCls.includes(c)) return false;
      for (const am of attrMatches) {
        if (am[2] === undefined ? !attrMap.has(am[1]) : attrMap.get(am[1]) !== am[2]) return false;
      }
      return Boolean(tagMatch || idMatch || clsMatches.length || attrMatches.length);
    },
    querySelectorAll(sel) {
      const parts = String(sel || '').split(',').map((p) => p.trim()).filter(Boolean);
      const out = [];
      const walk = (n) => {
        for (const c of n.children || []) {
          if (parts.some((p) => c.matches(p))) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    },
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
    getElementById(id) { return this.querySelector('#' + id); },
    closest() { return null; },
  };
  return node;
}

test('quotaForecast and quotaPaceMeta classify slow/steady/fast/idle with consistent integer diffs and onFill state', () => {
  const nowMs = Date.parse('2026-12-22T12:00:00.000Z');
  const fcSlow = usageCore.quotaForecast({ remaining: 0.61, resetAt: new Date(nowMs + 13 * 60 * 1000).toISOString() }, '5h', nowMs);
  assert.equal(fcSlow.paceTrend, 'slow');
  const metaSlowZh = usageCore.quotaPaceMeta(fcSlow, 'zh-CN');
  assert.equal(metaSlowZh.expectedPct, 4);
  assert.equal(metaSlowZh.diffPct, 57);
  assert.equal(metaSlowZh.onFill, true);
  assert.equal(metaSlowZh.full, '应余 4% · 偏慢 (+57%)');

  const fcSteady = usageCore.quotaForecast({ remaining: 0.94, resetAt: new Date(nowMs + (4 * 60 + 25) * 60 * 1000).toISOString() }, '5h', nowMs);
  const metaSteadyZh = usageCore.quotaPaceMeta(fcSteady, 'zh-CN');
  assert.equal(metaSteadyZh.expectedPct, 88);
  assert.equal(metaSteadyZh.onFill, true);

  const fcEdge = usageCore.quotaForecast({ remaining: 0.793, resetAt: new Date(nowMs + (5 * 24 + 22) * 3600 * 1000).toISOString() }, 'weekly', nowMs);
  assert.equal(fcEdge.paceTrend, 'fast');
  const metaEdgeZh = usageCore.quotaPaceMeta(fcEdge, 'zh-CN');
  assert.equal(metaEdgeZh.remainingPct, 79);
  assert.equal(metaEdgeZh.expectedPct, 85);
  assert.equal(metaEdgeZh.diffPct, 6);
  assert.equal(metaEdgeZh.onFill, false);
  assert.equal(metaEdgeZh.full, '应余 85% · 偏快 (-6%)');

  const fcFast = usageCore.quotaForecast({ remaining: 0.04, resetAt: new Date(nowMs + (2 * 24 + 1) * 3600 * 1000).toISOString() }, 'weekly', nowMs);
  const metaFastEn = usageCore.quotaPaceMeta(fcFast, 'en');
  assert.equal(metaFastEn.sev, 2);
  assert.equal(metaFastEn.onFill, false);
  assert.equal(metaFastEn.full, 'Exp 29% · Fast (-25%)');

  const fcIdle = usageCore.quotaForecast({ remaining: 1 }, '5h', nowMs);
  assert.equal(fcIdle.expectedRemaining, null);
  assert.equal(usageCore.quotaPaceMeta(fcIdle, 'zh-CN'), null);
});

test('compiled Ch12 homeStudio keeps quotaPaceMeta localization rows intact', () => {
  const expr = cdp.buildHomeStudioChannelExpression({ ...cdp.DEFAULT_CONFIG, language: 'zh-CN' }, { noDiskCache: true });
  const win = {
    location: { href: 'http://127.0.0.1/' },
    __agPrism: { getState: () => ({ cfg: { ...cdp.DEFAULT_CONFIG, language: 'zh-CN' } }), detachHomeStudio() {}, syncHomeStudio() {} },
  };
  win.window = win;
  win.self = win;
  win.top = win;
  const ctx = vm.createContext({ window: win, globalThis: win, document: { documentElement: makeNode('html') }, Date, Math, Object, Array, Number, String, Boolean, RegExp, Map, Set, Promise, JSON, parseInt, parseFloat, isFinite, isNaN, setTimeout, clearTimeout, URL, Uint8Array });
  vm.runInContext(expr, ctx);
  const nowMs = Date.parse('2026-12-22T12:00:00.000Z');
  const fc = win.__agCsUsageCore.quotaForecast({ remaining: 0.04, resetAt: new Date(nowMs + (2 * 24 + 1) * 3600 * 1000).toISOString() }, 'weekly', nowMs);
  const pm = win.__agCsUsageCore.quotaPaceMeta(fc, 'zh-CN');
  assert.equal(pm.full, '应余 29% · 偏快 (-25%)');
});

test('Home Studio Quotas tab and Expanded Overview render only clean vertical ticks without text hints or arrows', async () => {
  const nowMs = Date.now();
  const doc = {
    documentElement: makeNode('html', { 'data-ag-cs-lang': 'zh-CN' }),
    head: makeNode('head'),
    body: makeNode('body'),
    createElement: (tag) => makeNode(tag),
    createElementNS: (_ns, tag) => makeNode(tag),
    getElementById(id) { return this.head.getElementById(id) || this.body.getElementById(id); },
    querySelector(sel) { return this.body.querySelector(sel); },
  };
  const home = makeNode('div', { class: 'agy-home' });
  home.appendChild(makeNode('h1', { 'data-testid': 'home-greeting' }));
  doc.body.appendChild(home);

  const groups = [
    {
      id: 'gemini',
      name: 'Gemini',
      windows: {
        '5h': { available: true, remaining: 0.61, resetAt: new Date(nowMs + 13 * 60 * 1000).toISOString() },
        weekly: { available: true, remaining: 0.81, resetAt: new Date(nowMs + (5 * 24 + 22) * 3600 * 1000).toISOString() },
      },
    },
    {
      id: 'claude',
      name: 'Claude / GPT',
      windows: {
        '5h': { available: true, remaining: 1 },
        weekly: { available: true, remaining: 0.04, resetAt: new Date(nowMs + (2 * 24 + 1) * 3600 * 1000).toISOString() },
      },
    },
  ];

  const panel = makeNode('div');
  homeExpand.renderExpandedOverview({
    panel,
    doc,
    mainNodes: [],
    lang: 'zh-CN',
    ui: {},
    fb: [],
    liveQuotaSnap: { groups },
    quotaPending: false,
    usageCore,
    onSyncQuota: () => {},
    onInspectQuotas: () => {},
  });

  assert.equal(panel.querySelectorAll('.ag-cs-hs-mark').length, 3);
  assert.equal(panel.querySelectorAll('.ag-cs-pace-chip,.ag-cs-hs-trend,.ag-cs-hs-ref').length, 0);

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  globalThis.document = doc;
  globalThis.window = {
    document: doc,
    location: { href: 'http://127.0.0.1/' },
    agPulseHost: { getMetrics: async () => ({ groups }) },
    __agPrismHomeExpand: homeExpand,
  };
  try {
    const ctl = homeStudio.createHomeStudioPanelController({
      usageCore,
      isDestroyed: () => false,
      getHomeLayout: () => 'studio',
      getLang: () => 'zh-CN',
      uiText: () => ({}),
      getDisplayName: () => 'User',
      ensureHooks: () => ({ store: { getState: () => ({ trajectorySummaries: { summaries: {} } }) } }),
      canMountRealCanvas: () => false,
      setAttrIfChanged: (el, k, v) => el.setAttribute(k, v),
      runGuardedMut: (fn) => fn(),
    });
    await ctl.refreshLiveTelemetrySnapshot(true);
    ctl.renderHomePanel(true);
    home.querySelector('[data-tab="quotas"]').click();
    assert.equal(home.querySelectorAll('.ag-cs-qbar-mark').length, 3);
    assert.equal(home.querySelectorAll('.ag-cs-pace-chip,.ag-cs-quota-trend,.ag-cs-quota-ref').length, 0);
    ctl.dispose();
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
    if (prevWin === undefined) delete globalThis.window; else globalThis.window = prevWin;
  }
});

test('pulse-vial-bridge renders only clean vertical ticks with hover tooltips and zero arrows or extra text rows', async () => {
  const nowMs = Date.now();
  const rootEl = makeNode('html', { 'data-ag-cs-lang': 'zh-CN', 'data-ag-cs-telemetry': 'on' });
  const sr = makeNode('shadow-root');
  const card = makeNode('section', { id: 'context-card' });
  card.appendChild(makeNode('div', { class: 'heading' }));
  card.appendChild(makeNode('div', { id: 'context-track' }));
  card.appendChild(makeNode('p', { id: 'context-note' }));
  sr.appendChild(card);

  const host = makeNode('div', { id: 'ag-prism-pulse-bar', 'data-ag-prism-fallback': '1' });
  host.shadowRoot = sr;
  host.isConnected = true;

  const doc = {
    documentElement: rootEl,
    hidden: false,
    activeElement: null,
    createElement: (tag) => makeNode(tag),
    querySelectorAll: (sel) => (sel.includes('ag-prism-pulse-bar') ? [host] : []),
    querySelector: (sel) => (sel.includes('ag-prism-pulse-bar') ? host : null),
    getElementById: (id) => (id === 'ag-prism-pulse-bar' ? host : null),
  };
  const win = {
    document: doc,
    location: { pathname: '/c/11111111-2222-3333-4444-555555555555' },
    agPulseHost: {
      __prismFallback: true,
      getMetrics: async () => ({
        connection: 'live',
        quotaContext: 'ctx-pace-test',
        speed: { context: { usedFraction: 0.25, maxTokens: 512000, model: 'Claude Opus 4.6' } },
        groups: [
          {
            id: 'claude',
            name: 'Claude / GPT',
            windows: {
              '5h': { available: true, remaining: 1, resetAt: new Date(nowMs + (4 * 60 + 58) * 60 * 1000).toISOString() },
              weekly: { available: true, remaining: 0.04, resetAt: new Date(nowMs + 48 * 3600 * 1000).toISOString() },
            },
          },
        ],
      }),
    },
  };

  const inst = pulseVialBridge.mountPulseVialBridge({ win, doc, autoPoll: false, defaultMode: 'bar' });
  try {
    await inst.sync();
    const rows = sr.querySelectorAll('.pv-qrow');
    assert.equal(rows.length, 2);
    assert.equal(rows[0].querySelector('.pv-qmark'), null);
    assert.equal(rows[1].querySelector('.pv-qmark')?.getAttribute('data-ag-pulse-quota-expected'), '29');
    assert.equal(sr.querySelectorAll('.pv-qico,.pv-qmeta').length, 0);
    assert.equal(rows[1].getAttribute('title'), '应余 29% · 偏快 (-25%)');
  } finally {
    inst.destroy();
  }
});

test('borealis-quota-pace renders only clean vertical ticks with on-fill contrast and zero pills or arrows', () => {
  const nowMs = Date.now();
  const doc = {
    documentElement: makeNode('html', { 'data-ag-cs-lang': 'zh-CN', 'data-ag-theme-id': 'borealis' }),
    head: makeNode('head'),
    body: makeNode('body'),
    createElement: (tag) => makeNode(tag),
    createElementNS: (_ns, tag) => makeNode(tag),
    getElementById(id) { return this.head.getElementById(id) || this.body.getElementById(id); },
    querySelector(sel) { return this.body.querySelector(sel); },
    querySelectorAll(sel) { return this.body.querySelectorAll(sel); },
    addEventListener() {},
    removeEventListener() {},
  };

  const makePoolCard = (tone) => {
    const card = makeNode('div', { class: 'hv4-island-card is-pool' });
    const heroRow = makeNode('div', { class: 'hv4-pool-hero-row' });
    heroRow.appendChild(makeNode('span', { class: 'hv4-pool-hero-pct' }));
    heroRow.appendChild(makeNode('span', { class: 'hv4-pool-win-tag' }));
    const wavy = makeNode('button', { class: `hv4-m3e-wavy-bar is-${tone}`, 'data-real-tip-sub': '5h 剩余 94% · 周余量 79%' });
    const week = makeNode('div', { class: 'hv4-pool-week' });
    const weekMeta = makeNode('div', { class: 'hv4-pool-week-meta' });
    weekMeta.appendChild(makeNode('span', { class: 'hv4-pool-week-label' }));
    weekMeta.appendChild(makeNode('span', { class: 'hv4-pool-week-pct' }));
    const weekTrack = makeNode('div', { class: `hv4-week-track is-${tone}` });
    week.appendChild(weekMeta);
    week.appendChild(weekTrack);
    card.appendChild(heroRow);
    card.appendChild(wavy);
    card.appendChild(week);
    return card;
  };

  const qDock = makeNode('div', { class: 'hv4-island-stack is-quotas' });
  const gemCard = makePoolCard('cobalt');
  const clCard = makePoolCard('sage');
  qDock.appendChild(gemCard);
  qDock.appendChild(clCard);
  doc.body.appendChild(qDock);

  const aq = makeNode('section', { id: 'ag-br-account-quota' });
  const aqPool = makeNode('div', { class: 'ag-br-aq-pool', 'data-tone': 'sage' });
  const aqRow = makeNode('div', { class: 'ag-br-aq-row', 'data-win': 'week' });
  aqRow.appendChild(makeNode('div', { class: 'ag-br-aq-track' }));
  aqPool.appendChild(aqRow);
  aq.appendChild(aqPool);
  doc.body.appendChild(aq);

  const win = {
    document: doc,
    __agCsUsageCore: usageCore,
    __agBrQuotaSnapshot: {
      gemini: { pct5h: 94, eta5h: '4h25m', resetMs5h: nowMs + (4 * 60 + 25) * 60 * 1000, pctWeek: 79, etaWeek: '5d21h', resetMsWeek: nowMs + (5 * 24 + 21) * 3600 * 1000 },
      partner: { pct5h: 100, eta5h: '4h57m', resetMs5h: nowMs + (4 * 60 + 57) * 60 * 1000, pctWeek: 4, etaWeek: '2d0h', resetMsWeek: nowMs + 48 * 3600 * 1000 },
    },
    addEventListener() {},
    removeEventListener() {},
    setTimeout: () => 0,
    clearTimeout() {},
  };

  borealisPace.mount({ language: 'zh-CN' }, { win, doc });
  try {
    assert.ok(doc.getElementById(borealisPace.STYLE_ID));
    assert.equal(doc.querySelectorAll('.ag-cs-br-pace').length, 0);
    const gemWavyMark = gemCard.querySelector('.hv4-m3e-wavy-bar').querySelector('.ag-cs-br-mark');
    assert.equal(gemWavyMark?.getAttribute('data-expected-pct'), '88');
    assert.equal(gemWavyMark?.getAttribute('data-on-fill'), '1');
    assert.equal(gemWavyMark?.style.getPropertyValue('--exp-pct'), '88.3%');
    const gemWeekMark = gemCard.querySelector('.hv4-week-track').querySelector('.ag-cs-br-mark');
    assert.equal(gemWeekMark?.getAttribute('data-expected-pct'), '84');
    assert.equal(gemWeekMark?.getAttribute('data-on-fill'), null);
    assert.equal(clCard.querySelector('.hv4-m3e-wavy-bar').querySelector('.ag-cs-br-mark'), null);
    assert.equal(clCard.querySelector('.hv4-week-track').querySelector('.ag-cs-br-mark')?.getAttribute('data-expected-pct'), '29');
    assert.equal(aqRow.querySelector('.ag-br-aq-track').querySelector('.ag-cs-br-mark')?.getAttribute('data-expected-pct'), '29');
  } finally {
    borealisPace.destroy();
  }
  assert.equal(doc.getElementById(borealisPace.STYLE_ID), null);
  assert.equal(doc.querySelectorAll('.ag-cs-br-mark').length, 0);
});
