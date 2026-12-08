import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

import {
  buildRendererRpcExpression,
  normalizeRendererTrajectory,
} from '../vendor/pulse-dashboard/sidecars/panel/renderer-rpc-adapter.mjs';
import { trajectoryMetrics } from '../vendor/pulse-dashboard/sidecars/panel/metrics.mjs';
import { safeMetrics, shouldKeepSaved, reconcileMetrics } from '../vendor/pulse-dashboard/sidecars/panel/history.mjs';
import { AntigravityClient } from '../vendor/pulse-dashboard/sidecars/panel/client.mjs';
import { TrajectoryReader } from '../vendor/pulse-dashboard/sidecars/panel/trajectory-reader.mjs';
import { invokeRendererLsRpc } from '../src/daemon/telemetry-scope.mjs';
import {
  fetchBackendTrajectorySummaries,
  fetchUsageRollupBatch,
} from '../src/daemon/telemetry-service.mjs';
import {
  loadUsageDiskCache,
  flushUsageDiskCache,
} from '../src/daemon/telemetry-cache.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const sqCidMod = require(path.join(ROOT, 'vendor', 'pulse-dashboard', 'side-question-cid.js'));
const inlineMod = require(path.join(ROOT, 'vendor', 'pulse-dashboard', 'inline-fallback.js'));
const bridgeMod = require(path.join(ROOT, 'pulse-vial-bridge.js'));
const usageCore = require(path.join(ROOT, 'usage-core.js'));
const { createTelemetryChannelBuilders } = require(path.join(ROOT, 'src', 'channels', 'builders-telemetry.cjs'));
const { TELEMETRY_REMOVE_EXPRESSION } = require(path.join(ROOT, 'src', 'channels', 'channel-teardowns.cjs'));

const MAIN_CID = '11111111-aaaa-4111-8111-111111111111';
const BTW_CID_1 = '22222222-bbbb-4222-8222-222222222222';
const BTW_CID_2 = '33333333-cccc-4333-8333-333333333333';
const OLD_BTW_CID = '44444444-dddd-4444-8444-444444444444';

function createBtwMockDom({ href = `http://localhost/c/${MAIN_CID}` } = {}) {
  const docListeners = new Map();
  const winListeners = new Map();
  const mos = [];
  const ros = [];

  const addL = (map, t, fn) => {
    if (!map.has(t)) map.set(t, new Set());
    map.get(t).add(fn);
  };
  const remL = (map, t, fn) => map.get(t)?.delete(fn);
  const emitL = (map, t, ev = {}) => {
    for (const fn of [...(map.get(t) || [])]) fn({ type: t, ...ev });
  };

  function matchSingle(el, token) {
    let rest = token.trim();
    if (!rest) return false;
    const tagM = rest.match(/^[a-zA-Z0-9-]+/);
    if (tagM) {
      if (el.tagName !== tagM[0].toUpperCase()) return false;
      rest = rest.slice(tagM[0].length);
    }
    for (const m of rest.matchAll(/#([a-zA-Z0-9_-]+)/g)) {
      if (el.getAttribute('id') !== m[1]) return false;
    }
    for (const m of rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
      const cls = (el.getAttribute('class') || '').split(/\s+/).filter(Boolean);
      if (!cls.includes(m[1])) return false;
    }
    for (const m of rest.matchAll(/\[([a-zA-Z0-9_-]+)(?:(\^)?=["']?([^"'\]]*)["']?)?\]/g)) {
      if (!el.hasAttribute(m[1])) return false;
      const val = el.getAttribute(m[1]) || '';
      if (m[3] !== undefined) {
        if (m[2] === '^') {
          if (!val.startsWith(m[3])) return false;
        } else if (val !== m[3]) {
          return false;
        }
      }
    }
    return true;
  }

  function matchChain(el, sel) {
    const parts = sel.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return false;
    if (!matchSingle(el, parts[parts.length - 1])) return false;
    let cur = el.parentElement;
    for (let i = parts.length - 2; i >= 0; i -= 1) {
      let found = false;
      while (cur) {
        if (matchSingle(cur, parts[i])) {
          found = true;
          cur = cur.parentElement;
          break;
        }
        cur = cur.parentElement;
      }
      if (!found) return false;
    }
    return true;
  }

  function matchesSel(el, selector) {
    return String(selector).split(',').some((part) => matchChain(el, part.trim()));
  }

  function walk(root, cb) {
    for (const c of root.children || []) {
      cb(c);
      walk(c, cb);
    }
  }

  function mkNode(tag, ownerDoc) {
    const attrs = new Map();
    const listeners = new Map();
    const styleProps = new Map();
    const style = {
      setProperty(k, v) { styleProps.set(k, String(v)); this[k] = String(v); },
      getPropertyValue(k) { return styleProps.get(k) || ''; },
      removeProperty(k) { styleProps.delete(k); delete this[k]; },
    };
    const classList = {
      add(...cs) {
        const cur = new Set((attrs.get('class') || '').split(/\s+/).filter(Boolean));
        cs.forEach((c) => cur.add(c));
        attrs.set('class', [...cur].join(' '));
      },
      remove(...cs) {
        const cur = new Set((attrs.get('class') || '').split(/\s+/).filter(Boolean));
        cs.forEach((c) => cur.delete(c));
        attrs.set('class', [...cur].join(' '));
      },
      contains(c) { return (attrs.get('class') || '').split(/\s+/).filter(Boolean).includes(c); },
      toggle(c, f) { const on = f === undefined ? !this.contains(c) : Boolean(f); on ? this.add(c) : this.remove(c); return on; },
    };
    const el = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      ownerDocument: ownerDoc,
      children: [],
      parentNode: null,
      parentElement: null,
      shadowRoot: null,
      isConnected: true,
      textContent: '',
      hidden: false,
      style,
      classList,
      get id() { return attrs.get('id') || ''; },
      set id(v) { if (v) attrs.set('id', String(v)); else attrs.delete('id'); },
      get className() { return attrs.get('class') || ''; },
      set className(v) { if (v) attrs.set('class', String(v)); else attrs.delete('class'); },
      get firstChild() { return this.children[0] || null; },
      get firstElementChild() { return this.children[0] || null; },
      get nextSibling() {
        const p = this.parentNode;
        if (!p) return null;
        const idx = p.children.indexOf(this);
        return idx >= 0 ? p.children[idx + 1] || null : null;
      },
      get previousElementSibling() {
        const p = this.parentNode;
        if (!p) return null;
        const idx = p.children.indexOf(this);
        return idx > 0 ? p.children[idx - 1] || null : null;
      },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(child) {
        if (child.parentNode) child.parentNode.removeChild(child);
        child.parentNode = this;
        child.parentElement = this.nodeType === 1 ? this : null;
        this.children.push(child);
        return child;
      },
      insertBefore(child, ref) {
        if (!ref) return this.appendChild(child);
        if (child.parentNode) child.parentNode.removeChild(child);
        const idx = this.children.indexOf(ref);
        child.parentNode = this;
        child.parentElement = this.nodeType === 1 ? this : null;
        if (idx >= 0) this.children.splice(idx, 0, child);
        else this.children.push(child);
        return child;
      },
      removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx >= 0) this.children.splice(idx, 1);
        child.parentNode = null;
        child.parentElement = null;
        return child;
      },
      remove() { this.parentNode?.removeChild(this); },
      contains(target) {
        let cur = target;
        while (cur) {
          if (cur === this) return true;
          cur = cur.parentNode;
        }
        return false;
      },
      matches(sel) { return matchesSel(this, sel); },
      closest(sel) {
        let cur = this;
        while (cur && cur.nodeType === 1) {
          if (matchesSel(cur, sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelector(sel) {
        let hit = null;
        walk(this, (n) => { if (!hit && matchesSel(n, sel)) hit = n; });
        return hit;
      },
      querySelectorAll(sel) {
        const res = [];
        walk(this, (n) => { if (matchesSel(n, sel)) res.push(n); });
        return res;
      },
      getElementById(id) {
        let hit = null;
        walk(this, (n) => { if (!hit && n.getAttribute('id') === id) hit = n; });
        return hit;
      },
      getBoundingClientRect() { return { left: 40, top: 400, right: 760, bottom: 440, width: 720, height: 40 }; },
      addEventListener(t, fn) { addL(listeners, t, fn); },
      removeEventListener(t, fn) { remL(listeners, t, fn); },
      dispatchEvent(ev) { emitL(listeners, ev.type, { target: this, ...ev }); },
      attachShadow() {
        const sr = mkNode('shadow-root', ownerDoc);
        sr.nodeType = 11;
        sr.host = el;
        el.shadowRoot = sr;
        return sr;
      },
      getContext() {
        return {
          clearRect() {}, save() {}, restore() {}, beginPath() {}, closePath() {},
          moveTo() {}, lineTo() {}, quadraticCurveTo() {}, arc() {}, fill() {}, stroke() {},
          clip() {}, fillRect() {}, setTransform() {}, scale() {}, translate() {},
          createLinearGradient() { return { addColorStop() {} }; },
          createRadialGradient() { return { addColorStop() {} }; },
        };
      },
    };
    return el;
  }

  const doc = {
    hidden: false,
    title: 'Antigravity',
    documentElement: null,
    head: null,
    body: null,
    defaultView: null,
    createElement(tag) { return mkNode(tag, doc); },
    getElementById(id) { return doc.documentElement.getElementById(id); },
    querySelector(sel) { return doc.documentElement.querySelector(sel); },
    querySelectorAll(sel) { return doc.documentElement.querySelectorAll(sel); },
    addEventListener(t, fn) { addL(docListeners, t, fn); },
    removeEventListener(t, fn) { remL(docListeners, t, fn); },
    dispatchDocEvent(ev) { emitL(docListeners, ev.type, ev); },
  };
  doc.documentElement = mkNode('html', doc);
  doc.head = mkNode('head', doc);
  doc.body = mkNode('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  const parsedUrl = new URL(href);
  const win = {
    document: doc,
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 1,
    location: { href: parsedUrl.href, pathname: parsedUrl.pathname, hash: parsedUrl.hash, search: parsedUrl.search },
    navigator: { language: 'en-US', languages: ['en-US'] },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    requestAnimationFrame: (fn) => setTimeout(() => fn(Date.now()), 16),
    cancelAnimationFrame: (id) => clearTimeout(id),
    getComputedStyle: () => ({ display: 'flex', visibility: 'visible', opacity: '1', position: 'relative' }),
    addEventListener(t, fn) { addL(winListeners, t, fn); },
    removeEventListener(t, fn) { remL(winListeners, t, fn); },
    MutationObserver: class {
      constructor(cb) { this.cb = cb; this.opts = null; mos.push(this); }
      observe(target, opts) { this.target = target; this.opts = opts; }
      disconnect() { this.disconnected = true; }
    },
    ResizeObserver: class {
      constructor(cb) { this.cb = cb; ros.push(this); }
      observe() {}
      disconnect() {}
    },
    __agCsSideQuestionCid: sqCidMod,
  };
  doc.defaultView = win;

  // Build real Antigravity v2.38.0 DOM topology:
  // [data-testid="aux-pane-split"]
  //   ├── [data-testid="conversation-view"][data-cascade-id=MAIN_CID] > .agy-composer-footer
  //   └── .side-panel-wrap
  //         ├── [data-side-panel-strip] (tabs)
  //         └── [data-side-panel-body] > [data-testid="side-question-panel"] > textarea + .agy-composer-footer
  const rootEl = doc.createElement('div');
  rootEl.id = 'root';
  doc.body.appendChild(rootEl);

  const auxSplit = doc.createElement('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  rootEl.appendChild(auxSplit);

  const mainView = doc.createElement('div');
  mainView.setAttribute('data-testid', 'conversation-view');
  mainView.setAttribute('data-cascade-id', MAIN_CID);
  const mainFooter = doc.createElement('div');
  mainFooter.className = 'agy-composer-footer';
  mainView.appendChild(mainFooter);
  auxSplit.appendChild(mainView);

  const sideWrap = doc.createElement('div');
  auxSplit.appendChild(sideWrap);

  const strip = doc.createElement('div');
  strip.setAttribute('data-side-panel-strip', '');
  sideWrap.appendChild(strip);

  const sideBody = doc.createElement('div');
  sideBody.setAttribute('data-side-panel-body', '');
  sideWrap.appendChild(sideBody);

  const sqPanel = doc.createElement('section');
  sqPanel.setAttribute('data-testid', 'side-question-panel');
  const sqTextarea = doc.createElement('textarea');
  const sqFooter = doc.createElement('div');
  sqFooter.className = 'agy-composer-footer';
  sqPanel.appendChild(sqTextarea);
  sqPanel.appendChild(sqFooter);
  sideBody.appendChild(sqPanel);

  return {
    win,
    doc,
    rootEl,
    auxSplit,
    mainView,
    mainFooter,
    sideWrap,
    strip,
    sideBody,
    sqPanel,
    sqTextarea,
    sqFooter,
    mos,
    addStripTab(tabId, { active = false, useBgSecondary = false, useIdAttr = false } = {}) {
      const btn = doc.createElement('button');
      if (useIdAttr) btn.setAttribute('id', tabId);
      else btn.setAttribute('data-tab-id', tabId);
      if (active) {
        if (useBgSecondary) btn.className = 'bg-secondary';
        else btn.setAttribute('aria-selected', 'true');
      } else {
        btn.className = 'bg-secondary bg-transparent';
      }
      strip.appendChild(btn);
      return btn;
    },
  };
}

function makeSnapshot(cid, { hitRate, tps, ttft, usedFraction, usedTokens }) {
  return {
    connection: 'live',
    groups: [
      { id: 'five', displayName: '5h', remainingFraction: 0.72, resetAt: new Date(Date.now() + 3600000).toISOString() },
    ],
    speed: {
      conversationId: cid,
      tps,
      windowTps: tps,
      latestTps: tps,
      sessionTps: tps,
      ttftSeconds: ttft,
      cacheHitRate: hitRate,
      cache: { hitRate, latestHitRate: hitRate },
      context: {
        usedTokens,
        maxTokens: 200000,
        usedFraction,
        sampledAt: new Date().toISOString(),
      },
    },
  };
}

test('side-question-cid resolves via strip, bounded Fiber, and read-only Redux while blocking parent bleed and draft leakage', () => {
  // 1) Strip active tab (data-tab-id and id, aria-selected and .bg-secondary)
  {
    const env = createBtwMockDom();
    assert.equal(sqCidMod.isSidePanelNode(env.mainFooter), false);
    assert.equal(sqCidMod.resolveSideCascadeId(env.mainFooter, env.win, env.doc), null);

    env.addStripTab(`side_question__${OLD_BTW_CID}`, { active: false });
    env.addStripTab(`side_question__${BTW_CID_1}`, { active: true });
    assert.equal(sqCidMod.resolveSideCascadeId(env.sqFooter, env.win, env.doc), BTW_CID_1);
  }

  // 2) Strip .bg-secondary:not(.bg-transparent) + id attribute fallback
  {
    const env = createBtwMockDom();
    env.addStripTab(`side_question__${OLD_BTW_CID}`, { active: false });
    env.addStripTab(`side_question__${BTW_CID_2}`, { active: true, useBgSecondary: true, useIdAttr: true });
    assert.equal(sqCidMod.resolveSideCascadeId(env.sqFooter, env.win, env.doc), BTW_CID_2);
  }

  // 3) Bounded Fiber resolution + strict stop at [data-side-panel-body] (never reads parent mainCid above body)
  {
    const env = createBtwMockDom();
    // Put a parent fiber ABOVE sideBody carrying MAIN_CID — must NEVER be read
    const parentAboveBody = { stateNode: env.auxSplit, memoizedProps: { sideQuestionView: { cascadeId: MAIN_CID } }, return: null };
    const bodyFiber = { stateNode: env.sideBody, memoizedProps: {}, return: parentAboveBody };
    const panelFiber = { stateNode: env.sqPanel, memoizedProps: {}, return: bodyFiber };
    env.sqPanel.__reactFiber$test = panelFiber;
    assert.equal(sqCidMod.resolveSideCascadeId(env.sqFooter, env.win, env.doc), null, 'must stop at [data-side-panel-body] boundary');

    // Now attach valid sideQuestionView.cascadeId inside sideBody
    const innerCompFiber = { stateNode: null, memoizedProps: { sideQuestionView: { cascadeId: BTW_CID_1 } }, return: bodyFiber };
    panelFiber.return = innerCompFiber;
    assert.equal(sqCidMod.resolveSideCascadeId(env.sqFooter, env.win, env.doc), BTW_CID_1);

    // Also verify cascadeId + parentCascadeId shape
    innerCompFiber.memoizedProps = { cascadeId: BTW_CID_2, parentCascadeId: MAIN_CID };
    assert.equal(sqCidMod.resolveSideCascadeId(env.sqFooter, env.win, env.doc), BTW_CID_2);
  }

  // 4) Read-only Redux sidePanelV2 (never calls subscribe/dispatch) + draft rejection
  {
    const env = createBtwMockDom();
    let subscribeCalls = 0;
    let dispatchCalls = 0;
    let reduxCid = 'draft';
    const store = {
      getState: () => ({
        sidePanelV2: {
          conversationPanes: {
            [MAIN_CID]: {
              activeTabId: 'side_question__draft',
              tabs: [
                { id: `side_question__${OLD_BTW_CID}`, content: { type: 'sideQuestionView', sideQuestionView: { cascadeId: OLD_BTW_CID } } },
                { id: 'side_question__draft', content: { type: 'sideQuestionView', sideQuestionView: { cascadeId: reduxCid } } },
              ],
            },
          },
        },
      }),
      subscribe: () => { subscribeCalls += 1; },
      dispatch: () => { dispatchCalls += 1; },
    };
    env.rootEl.__reactContainer$test = { current: { memoizedProps: { value: { store } }, child: null, sibling: null, return: null } };
    env.addStripTab(`side_question__${OLD_BTW_CID}`, { active: false });
    env.addStripTab('side_question__draft', { active: true });

    // Draft active tab + draft in Redux -> must return null, NEVER OLD_BTW_CID or MAIN_CID
    assert.equal(sqCidMod.resolveSideCascadeId(env.sqFooter, env.win, env.doc), null);
    assert.equal(subscribeCalls, 0);
    assert.equal(dispatchCalls, 0);
    assert.ok(env.win.__agPrismSqStoreRef, 'caches store WeakRef under __agPrismSqStoreRef');

    // First message sent: Redux populates formal UUID while strip still shows draft tab
    reduxCid = BTW_CID_1;
    assert.equal(sqCidMod.resolveSideCascadeId(env.sqFooter, env.win, env.doc), BTW_CID_1);
    assert.equal(subscribeCalls, 0);
    assert.equal(dispatchCalls, 0);
  }
});

test('Dual-pane Main + /btw live telemetry renders independent cache hit rate, TPS, TTFT, and context in inline-fallback & pulse-vial-bridge without setting data-cascade-id on host', async () => {
  const env = createBtwMockDom();
  env.addStripTab(`side_question__${BTW_CID_1}`, { active: true });

  const requestedIds = [];
  const mainSnap = makeSnapshot(MAIN_CID, { hitRate: 0.925, tps: 88.4, ttft: 0.65, usedFraction: 0.42, usedTokens: 84000 });
  const btwSnap = makeSnapshot(BTW_CID_1, { hitRate: 0.48, tps: 112.2, ttft: 0.31, usedFraction: 0.14, usedTokens: 28000 });

  env.win.__agPrismMetricsCall = (payloadStr) => {
    const req = JSON.parse(payloadStr);
    const cid = req?.input?.conversationId ?? null;
    requestedIds.push(cid);
    const snap = cid === BTW_CID_1 ? btwSnap : mainSnap;
    queueMicrotask(() => env.win.__agPrismMetricsResolve?.(req.id, snap));
  };

  const ctrl = inlineMod.createTelemetryController({ window: env.win, document: env.doc });
  let bridge = null;
  try {
    ctrl.sync({ telemetryModule: 'on', telemetryQuotaMode: 'compact', telemetryMetrics: 'auto,speed,ttft,cache,context' });
    await ctrl.refresh({ immediate: true });

    const bars = ctrl.getBars();
    assert.equal(bars.length, 2, 'must mount bars in both main composer and /btw composer');
    const mainBar = ctrl.getBarForView(env.mainFooter);
    const btwBar = ctrl.getBarForView(env.sqTextarea);
    assert.ok(mainBar && btwBar && mainBar !== btwBar, 'getBarForView(btwTextarea) must resolve the /btw bar for /compact');

    // Critical trap guard: NEVER write data-cascade-id onto bar host
    assert.equal(btwBar.hasAttribute('data-cascade-id'), false, 'must never set data-cascade-id on /btw bar host');
    assert.ok(requestedIds.includes(MAIN_CID), 'must request mainCid');
    assert.ok(requestedIds.includes(BTW_CID_1), 'must request /btw cascadeId');

    assert.equal(ctrl.getSnapshotForBar(mainBar)?.speed?.conversationId, MAIN_CID);
    assert.equal(ctrl.getSnapshotForBar(btwBar)?.speed?.conversationId, BTW_CID_1);
    assert.match(mainBar.shadowRoot.getElementById('cache-rate')?.textContent || '', /92\.5%/);
    assert.match(btwBar.shadowRoot.getElementById('cache-rate')?.textContent || '', /48\.0%/);
    assert.match(btwBar.shadowRoot.getElementById('tps')?.textContent || '', /112\.2/);
    assert.match(btwBar.shadowRoot.getElementById('ttft-val')?.textContent || '', /0\.31s/);
    assert.match(btwBar.shadowRoot.getElementById('context-percent')?.textContent || '', /14%/);

    // Mount pulse-vial-bridge and focus the /btw editor so bridge targets /btw bar
    // Clear shared cache to prove pulse-vial-bridge itself resolves BTW_CID_1 and populates /btw metrics
    const btwCallsBefore = requestedIds.filter((id) => id === BTW_CID_1).length;
    bridge = bridgeMod.mountPulseVialBridge({ win: env.win, doc: env.doc, autoPoll: false });
    await bridge.sync();
    env.doc.dispatchDocEvent({ type: 'focusin', target: env.sqTextarea });
    env.win.__agPrismMetricsLast?.clear?.();
    const syncRes = await bridge.sync();
    assert.ok(syncRes, 'pulse-vial-bridge sync should succeed on /btw host');
    assert.ok(bridge.getActiveHost() === btwBar, 'pulse-vial-bridge should focus /btw bar');
    assert.ok(requestedIds.filter((id) => id === BTW_CID_1).length > btwCallsBefore, 'pulse-vial-bridge must request BTW_CID_1 directly');
    assert.equal(btwBar.hasAttribute('data-cascade-id'), false, 'pulse-vial-bridge must not set data-cascade-id on host');
    assert.equal(syncRes.usedFraction, 0.14, 'pulse-vial-bridge must reflect /btw context usedFraction');
    assert.equal(syncRes.usedTokens, 28000, 'pulse-vial-bridge must reflect /btw usedTokens');
    assert.equal(syncRes.tps, 112.2, 'pulse-vial-bridge must reflect /btw TPS');
    assert.equal(syncRes.ttftSeconds, 0.31, 'pulse-vial-bridge must reflect /btw TTFT');
  } finally {
    bridge?.destroy();
    ctrl.destroy();
  }

  // Also verify dual-pane live resolution via bounded Fiber and read-only Redux sidePanelV2
  for (const mode of ['fiber', 'redux']) {
    const env2 = createBtwMockDom();
    if (mode === 'fiber') {
      const bodyFiber = { stateNode: env2.sideBody, memoizedProps: {}, return: { stateNode: env2.auxSplit, memoizedProps: { sideQuestionView: { cascadeId: MAIN_CID } }, return: null } };
      env2.sqPanel.__reactFiber$test = { stateNode: env2.sqPanel, memoizedProps: { sideQuestionView: { cascadeId: BTW_CID_2 } }, return: bodyFiber };
    } else {
      const store = {
        getState: () => ({
          sidePanelV2: {
            conversationPanes: {
              [MAIN_CID]: {
                activeTabId: `side_question__${BTW_CID_2}`,
                tabs: [{ id: `side_question__${BTW_CID_2}`, content: { type: 'sideQuestionView', sideQuestionView: { cascadeId: BTW_CID_2 } } }],
              },
            },
          },
        }),
      };
      env2.rootEl.__reactContainer$test = { current: { memoizedProps: { value: { store } }, child: null, sibling: null, return: null } };
    }
    const btwSnap2 = makeSnapshot(BTW_CID_2, { hitRate: 0.77, tps: 130.5, ttft: 0.22, usedFraction: 0.18, usedTokens: 36000 });
    env2.win.__agPrismMetricsCall = (payloadStr) => {
      const req = JSON.parse(payloadStr);
      const cid = req?.input?.conversationId ?? null;
      const snap = cid === BTW_CID_2 ? btwSnap2 : mainSnap;
      queueMicrotask(() => env2.win.__agPrismMetricsResolve?.(req.id, snap));
    };
    const c2 = inlineMod.createTelemetryController({ window: env2.win, document: env2.doc });
    try {
      c2.sync({ telemetryModule: 'on', telemetryMetrics: 'auto,speed,ttft,cache,context' });
      await c2.refresh({ immediate: true });
      const b2 = c2.getBarForView(env2.sqTextarea);
      assert.equal(c2.getSnapshotForBar(b2)?.speed?.conversationId, BTW_CID_2, `${mode} path must resolve BTW_CID_2`);
      assert.match(b2.shadowRoot.getElementById('cache-rate')?.textContent || '', /77\.0%/);
      assert.equal(b2.hasAttribute('data-cascade-id'), false);
    } finally {
      c2.destroy();
    }
  }
});

test('/btw draft state rejects main/inactive bleed, refreshes on data-tab-id mutation to UUID, and fast-refreshes on strip tab click', async () => {
  const env = createBtwMockDom();
  const tabOld = env.addStripTab(`side_question__${OLD_BTW_CID}`, { active: false });
  const tabDraft = env.addStripTab('side_question__draft', { active: true });
  const tabSecond = env.addStripTab(`side_question__${BTW_CID_2}`, { active: false });

  const mainSnap = makeSnapshot(MAIN_CID, { hitRate: 0.91, tps: 70, ttft: 0.8, usedFraction: 0.5, usedTokens: 100000 });
  const btwSnap1 = makeSnapshot(BTW_CID_1, { hitRate: 0.64, tps: 95, ttft: 0.4, usedFraction: 0.12, usedTokens: 24000 });
  const btwSnap2 = makeSnapshot(BTW_CID_2, { hitRate: 0.83, tps: 104, ttft: 0.25, usedFraction: 0.19, usedTokens: 38000 });

  env.win.__agPrismMetricsCall = (payloadStr) => {
    const req = JSON.parse(payloadStr);
    const cid = req?.input?.conversationId ?? null;
    const snap = cid === BTW_CID_1 ? btwSnap1 : cid === BTW_CID_2 ? btwSnap2 : mainSnap;
    queueMicrotask(() => env.win.__agPrismMetricsResolve?.(req.id, snap));
  };

  const ctrl = inlineMod.createTelemetryController({ window: env.win, document: env.doc });
  try {
    ctrl.sync({ telemetryModule: 'on', telemetryMetrics: 'auto,speed,cache,context' });
    await ctrl.refresh({ immediate: true });

    const btwBar = ctrl.getBarForView(env.sqTextarea);
    assert.ok(btwBar);
    // Draft state: must drop MAIN_CID fallback snapshot and never borrow OLD_BTW_CID
    assert.equal(ctrl.getSnapshotForBar(btwBar), null, 'draft /btw must not adopt mainCid or old tab snapshot');
    assert.equal(tabOld.getAttribute('aria-selected'), null);

    // Transition draft -> formal UUID via data-tab-id mutation (observed by sObs)
    tabDraft.setAttribute('data-tab-id', `side_question__${BTW_CID_1}`);
    const tabMos = env.mos.filter((m) => !m.disconnected && Array.isArray(m.opts?.attributeFilter) && m.opts.attributeFilter.includes('data-tab-id'));
    assert.ok(tabMos.length >= 1, 'sObs must observe data-tab-id attribute mutations');
    for (const mo of tabMos) mo.cb([{ type: 'attributes', attributeName: 'data-tab-id', target: tabDraft }]);
    await new Promise((r) => setTimeout(r, 90));
    assert.equal(ctrl.getSnapshotForBar(btwBar)?.speed?.conversationId, BTW_CID_1);
    assert.match(btwBar.shadowRoot.getElementById('cache-rate')?.textContent || '', /64\.0%/);

    // Click second /btw tab in [data-side-panel-strip] -> immediate fast refresh without waiting 5s
    tabDraft.removeAttribute('aria-selected');
    tabSecond.setAttribute('aria-selected', 'true');
    env.doc.dispatchDocEvent({ type: 'click', target: tabSecond });
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(ctrl.getSnapshotForBar(btwBar)?.speed?.conversationId, BTW_CID_2);
    assert.match(btwBar.shadowRoot.getElementById('cache-rate')?.textContent || '', /83\.0%/);
  } finally {
    ctrl.destroy();
  }
});

test('Renderer RPC & normalizeRendererTrajectory preserve /btw metadata.workspaces & parentReferences, fetchUsageRollupBatch inherits workspace & self-heals legacy cache once', async () => {
  // 1) In-renderer RPC projection & normalizeRendererTrajectory
  const rawLsTrajectory = {
    status: 3,
    numTotalSteps: 2,
    numTotalGeneratorMetadata: 1,
    trajectory: {
      cascadeId: BTW_CID_1,
      metadata: {
        workspaces: [
          { workspaceFolderAbsoluteUri: 'file:///C:/Users/dev/workspace/demo-project', gitRootAbsoluteUri: 'file:///C:/Users/dev/workspace/demo-project', extraSecret: 'STRIP_ME' },
        ],
        createdAt: { seconds: 1796500000n, nanos: 0 },
        parentConversationId: '',
        rootConversationId: MAIN_CID,
        nestingDepth: 0,
        secretTitle: 'MUST_NOT_LEAK',
      },
      parentReferences: [
        { conversationId: MAIN_CID, snippet: 'PRIVATE_PROMPT_TEXT' },
        { conversationId: 'not-a-guid' },
      ],
      steps: [
        {
          type: 2,
          status: 3,
          step: { case: 'plannerResponse', value: { response: 'SECRET_ANSWER_BODY', toolCalls: [] } },
          metadata: { createdAt: { seconds: 1796500000, nanos: 0 }, completedAt: { seconds: 1796500005, nanos: 0 } },
        },
      ],
      generatorMetadata: [
        {
          stepIndices: [0],
          metadata: {
            case: 'chatModel',
            value: {
              model: 1001,
              modelDisplayName: 'Gemini 4',
              usage: { inputTokens: 1000n, outputTokens: 200n, cacheReadTokens: 8000n, cacheWriteTokens: 500n, apiProvider: 24 },
            },
          },
        },
      ],
    },
  };

  const sandbox = {
    Date,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    WeakRef,
    JSON,
    RegExp,
    document: {
      getElementById: () => ({
        __reactContainer$test: {
          memoizedProps: {
            value: {
              getUserStatus: async () => ({}),
              getCascadeTrajectory: async () => rawLsTrajectory,
            },
          },
          child: null,
          sibling: null,
        },
      }),
    },
    location: { href: 'http://localhost/' },
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;

  const fullExpr = buildRendererRpcExpression('GetCascadeTrajectory', { cascadeId: BTW_CID_1 });
  const rpcRes = await vm.runInNewContext(fullExpr, sandbox);
  assert.equal(rpcRes.ok, true);
  assert.equal(rpcRes.data.trajectory.metadata.workspaces.length, 1);
  assert.equal(rpcRes.data.trajectory.metadata.workspaces[0].workspaceFolderAbsoluteUri, 'file:///C:/Users/dev/workspace/demo-project');
  assert.equal(rpcRes.data.trajectory.metadata.workspaces[0].extraSecret, undefined);
  assert.equal(rpcRes.data.trajectory.metadata.secretTitle, undefined);
  assert.equal(rpcRes.data.trajectory.metadata.rootConversationId, MAIN_CID);
  assert.deepEqual(JSON.parse(JSON.stringify(rpcRes.data.trajectory.parentReferences)), [{ conversationId: MAIN_CID }]);
  assert.equal(JSON.stringify(rpcRes.data).includes('PRIVATE_PROMPT_TEXT'), false);
  assert.equal(JSON.stringify(rpcRes.data).includes('SECRET_ANSWER_BODY'), false);

  // Unchanged incremental path must remain lightweight
  const unchExpr = buildRendererRpcExpression('GetCascadeTrajectory', {
    cascadeId: BTW_CID_1,
    lastStepCount: 2,
    lastStepSig: rpcRes.data.lastStepSig,
  });
  const unchRes = await vm.runInNewContext(unchExpr, sandbox);
  assert.equal(unchRes.ok, true);
  assert.equal(unchRes.data.unchanged, true);
  assert.equal(unchRes.data.trajectory, undefined);

  // normalizeRendererTrajectory preserves metadata & parentReferences
  const norm = normalizeRendererTrajectory(rpcRes.data, BTW_CID_1);
  assert.equal(norm.trajectory.metadata.workspaces[0].workspaceFolderAbsoluteUri, 'file:///C:/Users/dev/workspace/demo-project');
  assert.deepEqual(norm.trajectory.parentReferences, [{ conversationId: MAIN_CID }]);

  // 2) fetchUsageRollupBatch: workspace via metadata.workspaces, parentReferences fallback, and one-time legacy diskCache self-heal
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-btw-cache-'));
  const cacheFile = path.join(tmpDir, 'usage-cache.json');
  try {
    const legacyRec = {
      cascadeId: BTW_CID_1,
      stepCount: 2,
      lastModifiedSec: 1796500005,
      dbMtimeSec: 1796500005,
      dbSize: 4096,
      gmCount: 1,
      subagent: false,
      workspace: '',
      parentId: '',
      calls: 1,
      days: {
        '2026-12-06': {
          calls: 1,
          input: 1000,
          output: 200,
          cacheRead: 8000,
          cacheWrite: 500,
          total: 9700,
          hours: { 10: 1 },
          models: { 'Gemini 4': { calls: 1, input: 1000, output: 200, cacheRead: 8000, cacheWrite: 500, total: 9700 } },
        },
      },
    };
    fs.writeFileSync(cacheFile, JSON.stringify({
      version: 2,
      scopes: {
        local: {
          [BTW_CID_1]: {
            stepCount: 2,
            lastModifiedSec: 1796500005,
            dbMtimeSec: 1796500005,
            dbSize: 4096,
            record: legacyRec,
          },
        },
      },
    }), 'utf8');

    const trajFetchCounts = new Map();
    const mockClient = {
      server: { mode: 'renderer-proxy', scopeKey: 'local' },
      call: async (method) => {
        if (method === 'GetAllCascadeTrajectories') {
          return {
            trajectorySummaries: {
              [MAIN_CID]: {
                summary: 'Main demo chat',
                stepCount: 4,
                lastModifiedTime: '2026-12-06T10:00:00.000Z',
                workspaces: [{ workspaceFolderAbsoluteUri: 'file:///C:/Users/dev/workspace/demo-project' }],
              },
            },
          };
        }
        return {};
      },
      trajectory: async (cid) => {
        const key = cid.toLowerCase();
        trajFetchCounts.set(key, (trajFetchCounts.get(key) || 0) + 1);
        if (key === BTW_CID_1) return norm;
        if (key === BTW_CID_2) {
          // No metadata.workspaces -> must inherit workspace from parentReferences -> MAIN_CID while keeping subagent: false
          return normalizeRendererTrajectory({
            ...rpcRes.data,
            trajectory: {
              ...rpcRes.data.trajectory,
              cascadeId: BTW_CID_2,
              metadata: { createdAt: { seconds: 1796500010, nanos: 0 }, nestingDepth: 0 },
              parentReferences: [{ conversationId: MAIN_CID }],
            },
          }, BTW_CID_2);
        }
        return norm;
      },
    };

    const tel = {
      _rootDir: ROOT,
      _usageCacheFile: cacheFile,
      ensureLsClient: async () => mockClient,
      discoverLocalAppConversations: async () => ({
        conversations: [
          { id: BTW_CID_1, dbMtimeMs: 1796500005 * 1000, dbSize: 4096 },
          { id: BTW_CID_2, dbMtimeMs: 1796500010 * 1000, dbSize: 2048 },
        ],
      }),
    };

    // First list-summaries: legacy BTW_CID_1 must NOT be marked diskUnchanged so Home Studio triggers fetch-batch
    const sumRes1 = await fetchUsageRollupBatch(tel, [], { action: 'list-summaries' });
    const btwSum1 = sumRes1.summaries.find((s) => s.id === BTW_CID_1);
    assert.ok(btwSum1, 'legacy /btw must appear in local summaries');
    assert.notEqual(btwSum1.diskUnchanged, true, 'legacy empty-workspace /btw must bypass diskUnchanged once');
    assert.ok(btwSum1.stepCount > 2, 'bumped stepCount forces Home Studio staleIds refresh');

    // First fetch-batch: self-heals BTW_CID_1 (metadata.workspaces) and resolves BTW_CID_2 (parentReferences)
    const batch1 = await fetchUsageRollupBatch(tel, [
      { id: BTW_CID_1, stepCount: btwSum1.stepCount, lastModifiedSec: 1796500005 },
      { id: BTW_CID_2, stepCount: 0, lastModifiedSec: 1796500010, dbMtimeSec: 1796500010, dbSize: 2048 },
    ]);
    const rec1 = batch1.records.find((r) => r.id === BTW_CID_1);
    const rec2 = batch1.records.find((r) => r.id === BTW_CID_2);
    assert.equal(rec1.workspace, 'demo-project');
    assert.equal(rec1.record.workspace, 'demo-project');
    assert.equal(rec1.record.subagent, false);
    assert.equal(rec1.record.parentId, '');
    assert.equal(rec1.record.dbMtimeSec, 1796500005);
    assert.equal(rec1.record.dbSize, 4096);

    assert.equal(rec2.workspace, 'demo-project', 'BTW_CID_2 must inherit workspace from parentReferences');
    assert.equal(rec2.record.workspace, 'demo-project');
    assert.equal(rec2.record.subagent, false, '/btw must stay subagent: false');
    assert.equal(rec2.record.parentId, '', '/btw must keep empty parentId');
    assert.equal(trajFetchCounts.get(BTW_CID_1), 1);
    assert.equal(trajFetchCounts.get(BTW_CID_2), 1);

    // Persist and verify disk cache stored wsResolved: 1
    flushUsageDiskCache(tel);
    const savedJson = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    assert.equal(savedJson.scopes.local[BTW_CID_1].wsResolved, 1);
    assert.equal(savedJson.scopes.local[BTW_CID_1].record.workspace, 'demo-project');
    assert.equal(savedJson.scopes.local[BTW_CID_2].wsResolved, 1);

    // Reload from disk and verify second list-summaries & fetch-batch hit cache with 0 RPC calls
    tel._usageDiskCache = null;
    loadUsageDiskCache(tel);
    const sumRes2 = await fetchUsageRollupBatch(tel, [], { action: 'list-summaries' });
    const btwSum2 = sumRes2.summaries.find((s) => s.id === BTW_CID_1);
    assert.equal(btwSum2.diskUnchanged, true, 'healed /btw must be diskUnchanged on subsequent runs');
    assert.equal(btwSum2.workspace, 'demo-project');

    const batch2 = await fetchUsageRollupBatch(tel, [
      { id: BTW_CID_1, stepCount: btwSum2.stepCount, lastModifiedSec: btwSum2.lastModifiedSec, dbMtimeSec: 1796500005, dbSize: 4096 },
      { id: BTW_CID_2, stepCount: 2, lastModifiedSec: 1796500010, dbMtimeSec: 1796500010, dbSize: 2048 },
    ]);
    assert.equal(batch2.records.length, 2);
    assert.equal(trajFetchCounts.get(BTW_CID_1), 1, 'healed /btw must not re-fetch on second run');
    assert.equal(trajFetchCounts.get(BTW_CID_2), 1, 'cached /btw must not re-fetch on second run');

    // Verify aggregateUsageRollup under workspace filter 'demo-project' includes /btw cache hit rate & tokens
    const agg = usageCore.aggregateUsageRollup([rec1.record, rec2.record], { workspace: 'demo-project', range: 'all' });
    assert.equal(agg.sessions, 2);
    assert.equal(agg.subagentSessions, 0);
    assert.equal(agg.calls, 2);
    assert.equal(agg.cacheReadTokens, 16000);
    assert.ok(agg.cacheHitRate > 0.8, `expected >80% cacheHitRate, got ${agg.cacheHitRate}`);
    assert.equal(agg.tokens, 19400);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Ch13 telemetry bundle compiles with 0 require(), mounts __agCsSideQuestionCid, and TELEMETRY_REMOVE_EXPRESSION leaves 0 residual globals', () => {
  const builders = createTelemetryChannelBuilders({ rootDir: ROOT });
  const built = builders.buildTelemetryChannelExpression({ telemetryModule: 'auto' }, { noDiskCache: true });
  const expr = typeof built === 'string' ? built : built.expression || built.expr;
  assert.equal(typeof expr, 'string');
  assert.ok(Buffer.byteLength(expr, 'utf8') <= 144 * 1024, 'Ch13 must stay <= 144 KB');
  assert.equal(/\brequire\s*\(/.test(expr), false, 'Ch13 compiled bundle must contain 0 require()');
  new vm.Script(expr, { filename: 'ch13-btw-check.js' });

  const env = createBtwMockDom({ href: `vscode-file://vscode-app/c/${MAIN_CID}` });
  env.doc.body.classList.add('theme-standalone');
  const sandbox = {
    window: env.win,
    document: env.doc,
    location: { protocol: 'vscode-file:', href: env.win.location.href, pathname: env.win.location.pathname, hash: '', search: '' },
    navigator: env.win.navigator,
    setTimeout: env.win.setTimeout,
    clearTimeout: env.win.clearTimeout,
    setInterval: env.win.setInterval,
    clearInterval: env.win.clearInterval,
    requestAnimationFrame: env.win.requestAnimationFrame,
    cancelAnimationFrame: env.win.cancelAnimationFrame,
    getComputedStyle: env.win.getComputedStyle,
    MutationObserver: env.win.MutationObserver,
    ResizeObserver: env.win.ResizeObserver,
    WeakRef,
    WeakMap,
    WeakSet,
    Map,
    Set,
    URL,
    URLSearchParams,
    Date,
    Math,
    JSON,
    console,
    performance: { now: () => Date.now() },
    DecompressionStream: globalThis.DecompressionStream,
    Response: globalThis.Response,
    TextDecoder: globalThis.TextDecoder,
    Uint8Array,
    Promise,
  };
  delete env.win.__agCsSideQuestionCid;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  sandbox.top = sandbox;
  sandbox.window = sandbox;
  env.doc.defaultView = sandbox;

  const mountRes = vm.runInNewContext(expr, sandbox);
  assert.equal(mountRes.ok, true);
  assert.equal(typeof sandbox.__agCsSideQuestionCid?.resolveSideCascadeId, 'function', 'Ch13 must mount __agCsSideQuestionCid');
  assert.equal(typeof sandbox.__agPrismTelemetry?.destroy, 'function');
  assert.equal(typeof sandbox.__agCsPulseVialBridge?.mountPulseVialBridge, 'function');

  // Populate weak store ref cache then execute TELEMETRY_REMOVE_EXPRESSION
  sandbox.__agPrismSqStoreRef = { r: { getState: () => ({}) }, t: Date.now() };
  const rmRes = vm.runInNewContext(TELEMETRY_REMOVE_EXPRESSION, sandbox);
  assert.equal(rmRes.ok, true);
  for (const key of [
    '__agPrismTelemetry',
    '__agVialCore',
    '__agPrismCapsuleSkin',
    '__agCsSideQuestionCid',
    '__agPrismSqStoreRef',
    '__agCsPulseVialBridge',
    '__agCsPulseBridgeInst',
    '__agCsPulseCardLayout',
    '__agCsTelemetrySpeedCard',
  ]) {
    assert.equal(sandbox[key], undefined, `teardown must delete global ${key}`);
  }
});

test('ephemeralFork 13,776-step trajectory slicing, rebasing, inherited context, Home Studio zero double-billing, packed >=256 fast transfer & HTTP TrajectoryReader fallback', async () => {
  const FORK_IDX = 13772;
  const TOTAL_RAW_STEPS = 13776;
  const PARENT_GMS = 4000;
  const rawSteps = new Array(TOTAL_RAW_STEPS);
  for (let i = 0; i <= FORK_IDX; i += 1) {
    rawSteps[i] = {
      type: i % 10 === 0 ? 'CORTEX_STEP_TYPE_USER_INPUT' : 'CORTEX_STEP_TYPE_PLANNER_RESPONSE',
      status: 3,
      step: { case: i % 10 === 0 ? 'userInput' : 'plannerResponse', value: { response: 'parent', toolCalls: [] } },
      metadata: { createdAt: { seconds: 1796400000 + i, nanos: 0 }, completedAt: { seconds: 1796400001 + i, nanos: 0 } },
    };
  }
  rawSteps[13773] = {
    type: 'CORTEX_STEP_TYPE_USER_INPUT',
    status: 3,
    step: { case: 'userInput', value: {} },
    metadata: { createdAt: '2026-12-06T12:00:00.000Z', completedAt: '2026-12-06T12:00:00.500Z' },
  };
  rawSteps[13774] = {
    type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE',
    status: 3,
    step: { case: 'plannerResponse', value: { response: 'SECRET_BTW_REPLY', toolCalls: [] } },
    metadata: { createdAt: '2026-12-06T12:00:02.000Z', completedAt: '2026-12-06T12:00:05.000Z' },
  };
  rawSteps[13775] = {
    type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE',
    status: 3,
    step: { case: 'plannerResponse', value: { response: 'SECRET_BTW_TAIL', toolCalls: [] } },
    metadata: { createdAt: '2026-12-06T12:00:06.000Z', completedAt: '2026-12-06T12:00:08.000Z' },
  };

  const rawGms = new Array(PARENT_GMS + 1);
  for (let i = 0; i < PARENT_GMS; i += 1) {
    rawGms[i] = {
      stepIndices: [Math.min(FORK_IDX, i * 3 + 1)],
      metadata: {
        case: 'chatModel',
        value: {
          model: 1001,
          modelDisplayName: 'Gemini 4',
          usage: { inputTokens: 10000n, outputTokens: 2000n, cacheReadTokens: 80000n, cacheWriteTokens: 1000n, apiProvider: 24 },
          chatStartMetadata: {
            createdAt: { seconds: 1796400000 + i, nanos: 0 },
            startStepIndex: Math.min(FORK_IDX, i * 3),
            contextWindowMetadata: { estimatedTokensUsed: 150000, maxContextTokens: 512000 },
          },
        },
      },
    };
  }
  rawGms[PARENT_GMS] = {
    stepIndices: [13774, 13775],
    metadata: {
      case: 'chatModel',
      value: {
        model: 1001,
        modelDisplayName: 'Gemini 4',
        timeToFirstToken: { seconds: 0, nanos: 350000000 },
        streamingDuration: { seconds: 3, nanos: 0 },
        usage: { inputTokens: 1200n, outputTokens: 300n, cacheReadTokens: 18000n, cacheWriteTokens: 500n, apiProvider: 24 },
        chatStartMetadata: {
          createdAt: '2026-12-06T12:00:01.000Z',
          startStepIndex: 13773,
          contextWindowMetadata: { estimatedTokensUsed: 155000, maxContextTokens: 512000 },
        },
      },
    },
  };

  const forkedRawTraj = {
    status: 1,
    numTotalSteps: TOTAL_RAW_STEPS,
    numTotalGeneratorMetadata: PARENT_GMS + 1,
    contextWindowUsage: { estimatedTokensUsed: 156000, maxContextTokens: 512000, generatorMetadataIndex: PARENT_GMS, lastStepIndex: 13775, estimatedAfterCompaction: false },
    compactedAtStepIndices: [4000, 9000, 13775],
    trajectory: {
      cascadeId: BTW_CID_1,
      trajectoryType: 22,
      metadata: {
        createdAt: '2026-12-06T11:59:59.000Z',
        rootConversationId: MAIN_CID,
        nestingDepth: 0,
      },
      parentReferences: [
        { conversationId: MAIN_CID, stepIndex: FORK_IDX, referenceType: 2, snippet: 'PRIVATE_PARENT_SNIPPET' },
      ],
      steps: rawSteps,
      generatorMetadata: rawGms,
    },
  };

  let activeTraj = forkedRawTraj;
  const mkSandbox = () => {
    const sb = {
      Date, Math, Number, String, Boolean, Array, Object, Map, Set, WeakRef, JSON, RegExp, Promise,
      document: {
        getElementById: () => ({
          __reactContainer$test: {
            memoizedProps: {
              value: {
                getUserStatus: async () => ({}),
                getCascadeTrajectory: async () => activeTraj,
              },
            },
            child: null,
            sibling: null,
          },
        }),
      },
      location: { href: 'http://localhost/' },
    };
    sb.globalThis = sb;
    sb.window = sb;
    return sb;
  };

  // 1) Renderer RPC slices cloned prefix down to 3 own steps + 1 own gm (small -> .data, not .packed)
  const sb = mkSandbox();
  const rpcRes = await vm.runInNewContext(buildRendererRpcExpression('GetCascadeTrajectory', { cascadeId: BTW_CID_1 }), sb);
  assert.equal(rpcRes.ok, true);
  assert.equal(rpcRes.packed, undefined, 'sliced 3-step /btw must return lightweight .data');
  assert.equal(rpcRes.data.numTotalSteps, 3);
  assert.equal(rpcRes.data.numTotalGeneratorMetadata, 1);
  assert.equal(rpcRes.data.rawTotalSteps, TOTAL_RAW_STEPS);
  assert.equal(rpcRes.data.trajectory._forkSliced, true);
  assert.equal(rpcRes.data.trajectory.trajectoryType, 22);
  assert.equal(rpcRes.data.trajectory.steps.length, 3);
  assert.equal(rpcRes.data.trajectory.generatorMetadata.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(rpcRes.data.trajectory.generatorMetadata[0].stepIndices)), [1, 2]);
  assert.equal(rpcRes.data.trajectory.generatorMetadata[0].chatModel.chatStartMetadata.startStepIndex, 0);
  assert.equal(rpcRes.data.contextWindowUsage.lastStepIndex, 2);
  assert.equal(rpcRes.data.contextWindowUsage.generatorMetadataIndex, undefined, 'pre-fork generatorMetadataIndex must be stripped');
  assert.deepEqual(JSON.parse(JSON.stringify(rpcRes.data.compactedAtStepIndices)), [2]);
  assert.deepEqual(JSON.parse(JSON.stringify(rpcRes.data.trajectory.parentReferences)), [
    { conversationId: MAIN_CID, stepIndex: FORK_IDX, referenceType: 2 },
  ]);
  assert.equal(JSON.stringify(rpcRes.data).includes('PRIVATE_PARENT_SNIPPET'), false);

  // 2) unchanged fast-path matches BOTH rebased lastStepCount (3) and raw lastStepCount (13776)
  for (const countArg of [3, TOTAL_RAW_STEPS]) {
    const unch = await vm.runInNewContext(
      buildRendererRpcExpression('GetCascadeTrajectory', { cascadeId: BTW_CID_1, lastStepCount: countArg, lastStepSig: rpcRes.data.lastStepSig }),
      mkSandbox()
    );
    assert.equal(unch.ok, true);
    assert.equal(unch.data.unchanged, true);
    assert.equal(unch.data.numTotalSteps, 3);
    assert.equal(unch.data.numTotalGeneratorMetadata, 1);
    assert.equal(unch.data.rawTotalSteps, TOTAL_RAW_STEPS);
  }

  // 3) normalizeRendererTrajectory is idempotent on _forkSliced and also slices unsliced raw input identically
  const normFromSliced = normalizeRendererTrajectory(rpcRes.data, BTW_CID_1);
  const normFromRaw = normalizeRendererTrajectory(forkedRawTraj, BTW_CID_1);
  for (const norm of [normFromSliced, normFromRaw]) {
    assert.equal(norm.numTotalSteps, 3);
    assert.equal(norm.numTotalGeneratorMetadata, 1);
    assert.equal(norm.rawTotalSteps, TOTAL_RAW_STEPS);
    assert.equal(norm.trajectory._forkSliced, true);
    assert.equal(norm.trajectory.steps.length, 3);
    assert.equal(norm.trajectory.generatorMetadata.length, 1);
    assert.deepEqual(norm.trajectory.generatorMetadata[0].stepIndices, [1, 2]);
    assert.equal(norm.trajectory.generatorMetadata[0].chatModel.chatStartMetadata.startStepIndex, 0);
    assert.equal(norm.contextWindowUsage.lastStepIndex, 2);
    assert.equal(norm.contextWindowUsage.generatorMetadataIndex, undefined);
    assert.deepEqual(norm.compactedAtStepIndices, [2]);
  }

  // 4) trajectoryMetrics & Home Studio analyzeTrajectoryForUsage count ONLY /btw's own 1 round / 1 call & inherit parent workspace
  const met = trajectoryMetrics(normFromSliced);
  assert.equal(met.forkSliced, true, 'sliced /btw trajectoryMetrics must tag forkSliced: true');
  assert.equal(met.rounds, 1, 'must count only /btw own USER_INPUT round (not 1,378 parent rounds)');
  assert.equal(met.requests, 1, 'must count only /btw own model call (not 4,001)');
  assert.equal(met.cache.cachedTokens, 18000);
  assert.ok(met.cache.hitRate > 0.91 && met.cache.hitRate < 0.92);

  // 4b) history-v1 self-heal: forkSliced fresh metrics must supersede legacy unsliced saved record (requests=2846) and its cache
  const legacyUnslicedSaved = safeMetrics({
    ...met,
    forkSliced: undefined,
    requests: 2846,
    measuredRequests: 2846,
    counts: { input: 28460000, output: 5692000, responseOutput: 5692000, thinkingOutput: 0, cacheRead: 227680000, cacheWrite: 2846000 },
    cache: { ...met.cache, measuredRequests: 2846, cachedTokens: 227680000, inputTokens: 258986000, hitRate: 0.879 },
  }, BTW_CID_1);
  assert.equal(legacyUnslicedSaved.forkSliced, undefined);
  assert.equal(safeMetrics(met, BTW_CID_1).forkSliced, true, 'safeMetrics must persist forkSliced: true');
  assert.equal(shouldKeepSaved(legacyUnslicedSaved, met), false, 'forkSliced fresh must replace legacy unsliced history');
  const healed = reconcileMetrics(legacyUnslicedSaved, met, '2026-12-06T11:50:00.000Z');
  assert.equal(healed.forkSliced, true);
  assert.equal(healed.requests, 1, 'reconcileMetrics must overwrite legacy 2846 requests with 1 own request');
  assert.equal(healed.cache.measuredRequests, 1, 'reconcileMetrics must NOT backfill legacy 2846-request cache');
  assert.equal(healed.cache.cachedTokens, 18000);
  assert.equal(healed.restoredFromHistory, false);
  assert.equal(healed.cacheRestoredFromHistory, false);
  // Once both saved & fresh are forkSliced, normal monotonic guard remains intact
  const savedSlicedHigher = safeMetrics({ ...met, requests: 3, counts: { ...met.counts, output: 900 }, cache: { ...met.cache, measuredRequests: 3 } }, BTW_CID_1);
  assert.equal(shouldKeepSaved(savedSlicedHigher, met), true);

  const usageRec = usageCore.analyzeTrajectoryForUsage(normFromSliced, {}, BTW_CID_1);
  assert.equal(usageRec.calls, 1, 'Home Studio must bill only 1 own call, 0 parent double-billing');
  assert.equal(usageRec.days['2026-12-06'].total, 20000);
  assert.equal(usageRec.days['2026-12-06'].cacheRead, 18000);

  // Verify parent workspace inheritance via fetchUsageRollupBatch
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-fork-ws-'));
  try {
    const telMock = {
      _rootDir: ROOT,
      _usageCacheFile: path.join(tmpDir, 'usage-cache.json'),
      ensureLsClient: async () => ({
        server: { mode: 'renderer-proxy', scopeKey: 'local' },
        call: async (method) => (method === 'GetAllCascadeTrajectories' ? {
          trajectorySummaries: {
            [MAIN_CID]: { summary: 'Parent', stepCount: TOTAL_RAW_STEPS, lastModifiedTime: '2026-12-06T12:00:00Z', workspaces: [{ workspaceFolderAbsoluteUri: 'file:///C:/Users/dev/workspace/demo-project' }] },
          },
        } : {}),
        trajectory: async () => normFromSliced,
      }),
      discoverLocalAppConversations: async () => ({ conversations: [] }),
    };
    const batch = await fetchUsageRollupBatch(telMock, [{ id: BTW_CID_1, stepCount: 3, lastModifiedSec: 1796558408 }]);
    const rec = batch.records.find((r) => r.id === BTW_CID_1);
    assert.equal(rec.workspace, 'demo-project', 'sliced /btw must still inherit parent workspace via parentReferences');
    assert.equal(rec.record.calls, 1);
    assert.equal(rec.record.days['2026-12-06'].total, 20000);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // 5) Pre-fork inherited contextWindowUsage fallback when /btw has 0 own generatorMetadata & no contextWindowUsage
  const emptyForkTraj = {
    status: 1,
    numTotalSteps: FORK_IDX + 1,
    numTotalGeneratorMetadata: PARENT_GMS,
    trajectory: {
      cascadeId: BTW_CID_2,
      trajectoryType: 22,
      parentReferences: [{ conversationId: MAIN_CID, stepIndex: FORK_IDX, referenceType: 2 }],
      steps: rawSteps.slice(0, FORK_IDX + 1),
      generatorMetadata: rawGms.slice(0, PARENT_GMS),
    },
  };
  const normEmptyFork = normalizeRendererTrajectory(emptyForkTraj, BTW_CID_2);
  assert.equal(normEmptyFork.trajectory.steps.length, 0);
  assert.equal(normEmptyFork.trajectory.generatorMetadata.length, 0);
  assert.deepEqual(normEmptyFork.contextWindowUsage, { estimatedTokensUsed: 150000, maxContextTokens: 512000, lastStepIndex: 0 });
  const emptyMet = trajectoryMetrics(normEmptyFork);
  assert.equal(emptyMet.rounds, 0);
  assert.equal(emptyMet.requests, 0);
  assert.equal(emptyMet.context.usedTokens, 150000);

  // 6) client.mjs _proxyContextSig aligns with rawTotalSteps so PeekContextState never busts 20s cache
  const client = new AntigravityClient();
  try {
    assert.equal(client._proxyContextSig(normFromSliced).steps, TOTAL_RAW_STEPS);
  } finally {
    client.dispose();
  }

  // 7) Direct HTTP TrajectoryReader handles /btw absent from summaries (unbounded pagination; throws only when empty)
  {
    const httpReader = new TrajectoryReader({
      now: () => 1000,
      discover: async () => ({ pid: 1, port: 4321, csrf: 'tok' }),
      call: async (method, body) => {
        if (method === 'GetAllCascadeTrajectories') return { trajectorySummaries: {} };
        if (method === 'GetCascadeTrajectorySteps') {
          return body.stepOffset === 0 && body.cascadeId === BTW_CID_1
            ? { steps: [{ type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: '2026-12-06T12:00:00Z' } }] }
            : { steps: [] };
        }
        if (method === 'GetCascadeTrajectoryGeneratorMetadata') return { generatorMetadata: [] };
        return {};
      },
    });
    const btwHttp = await httpReader.read(BTW_CID_1);
    assert.equal(btwHttp.trajectory.steps.length, 1);
    await assert.rejects(() => httpReader.read(BTW_CID_2), /会话暂时没有可用统计/);
  }

  // 8) Long main conversation (>= 256 steps) returns packed JSON string and invokeRendererLsRpc unpacks transparently with 25000ms timeout
  const longMainSteps = Array.from({ length: 300 }, (_, i) => ({
    type: i === 0 ? 'CORTEX_STEP_TYPE_USER_INPUT' : 'CORTEX_STEP_TYPE_PLANNER_RESPONSE',
    status: 3,
    step: { case: i === 0 ? 'userInput' : 'plannerResponse', value: { response: `r-${i}`, toolCalls: [] } },
    metadata: { createdAt: '2026-12-06T12:00:00.000Z', completedAt: '2026-12-06T12:00:01.000Z' },
  }));
  activeTraj = {
    status: 1,
    numTotalSteps: 300,
    numTotalGeneratorMetadata: 1,
    trajectory: {
      cascadeId: MAIN_CID,
      steps: longMainSteps,
      generatorMetadata: [{ stepIndices: [1], chatModel: { model: 1001, usage: { inputTokens: 500n, outputTokens: 100n, apiProvider: 24 } } }],
    },
  };
  const longSb = mkSandbox();
  const packedRes = await vm.runInNewContext(buildRendererRpcExpression('GetCascadeTrajectory', { cascadeId: MAIN_CID }), longSb);
  assert.equal(packedRes.ok, true);
  assert.equal(typeof packedRes.packed, 'string', '>=256 steps must use packed JSON string');
  assert.equal(packedRes.data, undefined);

  const recordedTimeouts = [];
  const fakeEntry = {
    pageId: 'p1',
    url: 'vscode-file://vscode-app/index.html',
    sidebarDocument: 0,
    _rendererRpcInstalledDocGen: -1,
    session: {
      closed: false,
      evaluate: async (expr, _awaitP, timeoutMs) => {
        recordedTimeouts.push(timeoutMs);
        return vm.runInNewContext(expr, mkSandbox());
      },
    },
  };
  const fakeTel = {
    getRendererRpcCandidates: () => [fakeEntry],
    _rendererModelLabels: new Map(),
  };
  const unpacked = await invokeRendererLsRpc(fakeTel, 'GetCascadeTrajectory', { cascadeId: MAIN_CID });
  assert.equal(recordedTimeouts[0], 25000, 'GetCascadeTrajectory RPC timeout must be 25000ms');
  assert.equal(unpacked.numTotalSteps, 300);
  assert.equal(unpacked.trajectory.steps.length, 300);
});

test('Cold /btw >4.5s (5200ms) avoids premature local-estimate fallback in inline-fallback & pulse-vial-bridge, and LT late-settle refreshes UI past timeout', async () => {
  const origSetTimeout = globalThis.setTimeout;
  const origClearTimeout = globalThis.clearTimeout;
  let vNow = 10000;
  let nextTid = 1;
  const vTimers = new Map();
  const recordedDelays = [];
  const fakeSetTimeout = (fn, ms = 0, ...args) => {
    const id = nextTid++;
    const delay = Math.max(0, Number(ms) || 0);
    recordedDelays.push(delay);
    vTimers.set(id, { fn, args, due: vNow + delay });
    return { id, unref() {} };
  };
  const fakeClearTimeout = (handle) => {
    const id = typeof handle === 'object' && handle ? handle.id : handle;
    vTimers.delete(id);
  };
  const advanceMs = async (delta) => {
    const target = vNow + delta;
    while (true) {
      let pickId = null;
      let pick = null;
      for (const [id, t] of vTimers.entries()) {
        if (t.due <= target && (!pick || t.due < pick.due)) {
          pickId = id;
          pick = t;
        }
      }
      if (!pick) break;
      vNow = pick.due;
      vTimers.delete(pickId);
      pick.fn(...pick.args);
      await Promise.resolve();
      await Promise.resolve();
    }
    vNow = target;
  };

  globalThis.setTimeout = fakeSetTimeout;
  globalThis.clearTimeout = fakeClearTimeout;
  let ctrl = null;
  let bridge = null;
  try {
    // 1) Cold /btw taking 5200ms must NOT fall back to local-estimate in inline-fallback or pulse-vial-bridge
    const env = createBtwMockDom();
    env.win.setTimeout = fakeSetTimeout;
    env.win.clearTimeout = fakeClearTimeout;
    env.win.requestAnimationFrame = (fn) => fakeSetTimeout(() => fn(vNow), 16);
    env.win.cancelAnimationFrame = fakeClearTimeout;
    const tab1 = env.addStripTab(`side_question__${BTW_CID_1}`, { active: true });

    const mainSnap = makeSnapshot(MAIN_CID, { hitRate: 0.91, tps: 80, ttft: 0.6, usedFraction: 0.4, usedTokens: 80000 });
    const btwSnap1 = makeSnapshot(BTW_CID_1, { hitRate: 0.86, tps: 94.5, ttft: 0.28, usedFraction: 0.22, usedTokens: 44000 });
    const pendingByCid = new Map();

    env.win.__agPrismMetricsCall = (payloadStr) => {
      const req = JSON.parse(payloadStr);
      const cid = req?.input?.conversationId ?? null;
      if (cid === BTW_CID_1) {
        pendingByCid.set(BTW_CID_1, req.id);
        fakeSetTimeout(() => env.win.__agPrismMetricsResolve?.(req.id, btwSnap1), 5200);
      } else if (cid === BTW_CID_2) {
        pendingByCid.set(BTW_CID_2, req.id);
      } else {
        fakeSetTimeout(() => env.win.__agPrismMetricsResolve?.(req.id, mainSnap), 20);
      }
    };

    ctrl = inlineMod.createTelemetryController({ window: env.win, document: env.doc });
    ctrl.sync({ telemetryModule: 'on', telemetryMetrics: 'auto,speed,ttft,cache,context' });
    bridge = bridgeMod.mountPulseVialBridge({ win: env.win, doc: env.doc, autoPoll: false });
    env.doc.dispatchDocEvent({ type: 'focusin', target: env.sqTextarea });

    const refreshP = ctrl.refresh({ immediate: true });
    const bridgeP = bridge.sync();

    assert.ok(recordedDelays.includes(16000), 'cold /btw rSn must relax timeout to 16000ms');
    assert.ok(recordedDelays.includes(16500), 'cold /btw rSF inflight guard must relax timeout to 16500ms');

    // At 4600ms (past old 4500ms / 1800ms cutoffs): must still be waiting, NOT settled as local-estimate
    await advanceMs(4600);
    const btwBar = ctrl.getBarForView(env.sqTextarea);
    assert.notEqual(ctrl.getSnapshotForBar(btwBar)?.connection, 'local-estimate', 'must not prematurely fall back at 4600ms');

    // At 5250ms: real response arrives and populates both inline-fallback and pulse-vial-bridge
    await advanceMs(650);
    await Promise.all([refreshP, bridgeP]);
    assert.equal(ctrl.getSnapshotForBar(btwBar)?.connection, 'live');
    assert.match(btwBar.shadowRoot.getElementById('cache-rate')?.textContent || '', /86\.0%/);
    assert.equal(bridge.getActiveHost(), btwBar);
    assert.equal(bridge.getDebugState().usedFraction, 0.22);

    // 2) Over-threshold (>16000ms) late-settle (LT) response still backfills /btw cache hit rate (even with older idle sampledAt)
    tab1.setAttribute('data-tab-id', `side_question__${BTW_CID_2}`);
    const refreshP2 = ctrl.refresh({ immediate: true });
    await advanceMs(16100);
    await refreshP2;
    assert.equal(ctrl.getSnapshotForBar(btwBar)?.connection, 'local-estimate', 'past 16000ms falls back to local-estimate');
    assert.equal(btwBar.shadowRoot.getElementById('cache-rate')?.textContent, '—');

    const lateId = pendingByCid.get(BTW_CID_2);
    assert.ok(lateId, 'must capture timed-out BTW_CID_2 request id');
    const lateRealSnap = makeSnapshot(BTW_CID_2, { hitRate: 0.793, tps: 108, ttft: 0.24, usedFraction: 0.31, usedTokens: 62000 });
    lateRealSnap.speed.context.sampledAt = new Date(Date.now() - 600000).toISOString();
    env.win.__agPrismMetricsResolve(lateId, lateRealSnap);

    assert.equal(ctrl.getSnapshotForBar(btwBar)?.connection, 'live', 'LT late-settle must supersede local-estimate');
    assert.equal(ctrl.getSnapshotForBar(btwBar)?.speed?.conversationId, BTW_CID_2);
    assert.match(btwBar.shadowRoot.getElementById('cache-rate')?.textContent || '', /79\.3%/);
  } finally {
    bridge?.destroy();
    ctrl?.destroy();
    vTimers.clear();
    globalThis.setTimeout = origSetTimeout;
    globalThis.clearTimeout = origClearTimeout;
  }
});

test('Tab-mode side-question-tab-content/composer, hidden old-tab isolation, Redux sideQuestion.states fallback & data-active-tab-id auto fast-refresh', async () => {
  const env = createBtwMockDom();
  // Replace panel-mode sqPanel with v2.38.0 tab-mode containers (including a hidden old tab carrying OLD_BTW_CID)
  env.sqPanel.remove();

  const hiddenOldTab = env.doc.createElement('div');
  hiddenOldTab.setAttribute('data-testid', 'side-question-tab-content');
  hiddenOldTab.className = 'hidden';
  const hiddenOldCid = env.doc.createElement('div');
  hiddenOldCid.setAttribute('data-cascade-id', OLD_BTW_CID);
  hiddenOldTab.appendChild(hiddenOldCid);
  env.sideBody.appendChild(hiddenOldTab);

  const activeTab = env.doc.createElement('div');
  activeTab.setAttribute('data-testid', 'side-question-tab-content');
  const activeComposer = env.doc.createElement('div');
  activeComposer.setAttribute('data-testid', 'side-question-tab-composer');
  const tabTextarea = env.doc.createElement('textarea');
  const tabFooter = env.doc.createElement('div');
  tabFooter.className = 'agy-composer-footer';
  activeComposer.appendChild(tabTextarea);
  activeComposer.appendChild(tabFooter);
  activeTab.appendChild(activeComposer);
  env.sideBody.appendChild(activeTab);

  const focusScope = env.doc.createElement('div');
  focusScope.setAttribute('data-side-panel-focus-scope', 'true');
  env.sideWrap.appendChild(focusScope);

  assert.equal(sqCidMod.isSidePanelNode(activeTab), true);
  assert.equal(sqCidMod.isSidePanelNode(activeComposer), true);
  assert.equal(sqCidMod.isSidePanelNode(focusScope), true);

  // Hidden old tab inside [data-side-panel-body] MUST NOT leak OLD_BTW_CID to active draft/tab
  assert.equal(sqCidMod.resolveSideCascadeId(tabFooter, env.win, env.doc), null, 'hidden sibling tab data-cascade-id must never leak');

  // Tier 4 Redux fallback: state.sideQuestion.states[curMain] when sidePanelV2/sidePanel absent
  delete env.win.__agPrismSqStoreRef;
  let sqReduxCid = 'draft';
  const sqStore = {
    getState: () => ({ sideQuestion: { states: { [MAIN_CID]: { cascadeId: sqReduxCid } } } }),
  };
  env.rootEl.__reactContainer$test = { current: { memoizedProps: { value: { store: sqStore } }, child: null, sibling: null, return: null } };
  assert.equal(sqCidMod.resolveSideCascadeId(tabFooter, env.win, env.doc), null, 'sideQuestion.states draft must return null');
  sqReduxCid = BTW_CID_2;
  assert.equal(sqCidMod.resolveSideCascadeId(tabFooter, env.win, env.doc), BTW_CID_2, 'sideQuestion.states fallback must resolve valid UUID');
  delete env.rootEl.__reactContainer$test;
  delete env.win.__agPrismSqStoreRef;

  // Strip data-active-tab-id controls active tab-mode /btw and triggers fast-refresh on attribute mutation
  env.strip.setAttribute('data-active-tab-id', `side_question__${BTW_CID_1}`);
  assert.equal(sqCidMod.resolveSideCascadeId(tabFooter, env.win, env.doc), BTW_CID_1);

  const mainSnap = makeSnapshot(MAIN_CID, { hitRate: 0.9, tps: 75, ttft: 0.7, usedFraction: 0.45, usedTokens: 90000 });
  const btwSnap1 = makeSnapshot(BTW_CID_1, { hitRate: 0.61, tps: 98, ttft: 0.35, usedFraction: 0.15, usedTokens: 30000 });
  const btwSnap2 = makeSnapshot(BTW_CID_2, { hitRate: 0.88, tps: 115, ttft: 0.21, usedFraction: 0.27, usedTokens: 54000 });
  env.win.__agPrismMetricsCall = (payloadStr) => {
    const req = JSON.parse(payloadStr);
    const cid = req?.input?.conversationId ?? null;
    const snap = cid === BTW_CID_1 ? btwSnap1 : cid === BTW_CID_2 ? btwSnap2 : mainSnap;
    queueMicrotask(() => env.win.__agPrismMetricsResolve?.(req.id, snap));
  };

  const ctrl = inlineMod.createTelemetryController({ window: env.win, document: env.doc });
  let bridge = null;
  try {
    ctrl.sync({ telemetryModule: 'on', telemetryMetrics: 'auto,speed,cache,context' });
    await ctrl.refresh({ immediate: true });

    const btwBar = ctrl.getBarForView(tabTextarea);
    assert.ok(btwBar, 'getBarForView must locate /btw bar inside side-question-tab-content');
    assert.equal(btwBar.hasAttribute('data-cascade-id'), false);
    assert.equal(ctrl.getSnapshotForBar(btwBar)?.speed?.conversationId, BTW_CID_1);
    assert.match(btwBar.shadowRoot.getElementById('cache-rate')?.textContent || '', /61\.0%/);

    bridge = bridgeMod.mountPulseVialBridge({ win: env.win, doc: env.doc, autoPoll: false });
    await bridge.sync();
    env.doc.dispatchDocEvent({ type: 'focusin', target: tabTextarea });
    const bState = await bridge.sync();
    assert.equal(bridge.getActiveHost(), btwBar, 'pulse-vial-bridge cV must focus tab-mode /btw bar');
    assert.equal(bState.usedFraction, 0.15);

    // Mutate data-active-tab-id on [data-side-panel-strip] (clicking in-stream /btw bubble) -> auto fast-refresh
    env.strip.setAttribute('data-active-tab-id', `side_question__${BTW_CID_2}`);
    const activeTabMos = env.mos.filter((m) => !m.disconnected && Array.isArray(m.opts?.attributeFilter) && m.opts.attributeFilter.includes('data-active-tab-id'));
    assert.ok(activeTabMos.length >= 1, 'sObs attributeFilter must observe data-active-tab-id');
    for (const mo of activeTabMos) mo.cb([{ type: 'attributes', attributeName: 'data-active-tab-id', target: env.strip }]);
    await new Promise((r) => setTimeout(r, 90));
    assert.equal(ctrl.getSnapshotForBar(btwBar)?.speed?.conversationId, BTW_CID_2);
    assert.match(btwBar.shadowRoot.getElementById('cache-rate')?.textContent || '', /88\.0%/);
  } finally {
    bridge?.destroy();
    ctrl.destroy();
  }
});

test('8dae1be isSubSum sorting protection does not demote /btw under subagent flood and fetchBackendTrajectorySummaries keeps /btw non-subagent with inherited workspace', async () => {
  const SUB_COUNT = 1400;
  const subIds = Array.from({ length: SUB_COUNT }, (_, i) =>
    `55555555-0000-4000-8000-${String(i + 1).padStart(12, '0')}`
  );
  const rawSummaries = {
    [MAIN_CID]: {
      summary: 'Main parent chat',
      stepCount: 20,
      lastModifiedTime: { seconds: 1796500100, nanos: 0 },
      workspaces: [{ workspaceFolderAbsoluteUri: 'file:///C:/Users/dev/workspace/demo-project' }],
    },
    [BTW_CID_1]: {
      summary: 'BTW by trajectoryType',
      stepCount: 3,
      trajectoryType: 22,
      lastModifiedTime: { seconds: 1796500010, nanos: 0 },
      trajectoryMetadata: { rootConversationId: MAIN_CID },
    },
    [BTW_CID_2]: {
      summary: 'BTW by parentReferences referenceType=2',
      stepCount: 2,
      rootConversationId: MAIN_CID,
      lastModifiedTime: { seconds: 1796500005, nanos: 0 },
      parentReferences: [{ conversationId: MAIN_CID, stepIndex: 10, referenceType: 2 }],
    },
  };
  for (let i = 0; i < SUB_COUNT; i += 1) {
    rawSummaries[subIds[i]] = {
      summary: `Subagent ${i}`,
      stepCount: 5,
      parentConversationId: MAIN_CID,
      lastModifiedTime: { seconds: 1796600000 + i, nanos: 0 },
    };
  }

  // 1) RPC getAllCascadeTrajectories path under maxEntries=100
  const rpcSb = {
    Date, Math, Number, String, Boolean, Array, Object, Map, Set, WeakRef, JSON, RegExp, Promise,
    document: {
      getElementById: () => ({
        __reactContainer$test: {
          memoizedProps: {
            value: {
              getUserStatus: async () => ({}),
              getCascadeTrajectory: async () => ({}),
              getAllCascadeTrajectories: async () => ({ trajectorySummaries: rawSummaries }),
            },
          },
          child: null,
          sibling: null,
        },
      }),
    },
    location: { href: 'http://localhost/' },
  };
  rpcSb.globalThis = rpcSb;
  rpcSb.window = rpcSb;

  const rpcList = await vm.runInNewContext(
    buildRendererRpcExpression('GetAllCascadeTrajectories', { maxEntries: 100 }),
    rpcSb
  );
  assert.equal(rpcList.ok, true);
  const rpcMap = rpcList.data.trajectorySummaries;
  assert.equal(Object.keys(rpcMap).length, 100);
  assert.ok(rpcMap[MAIN_CID], 'MAIN_CID must survive subagent flood');
  assert.ok(rpcMap[BTW_CID_1], '/btw (trajectoryType=22) must NOT be demoted as subagent under flood');
  assert.ok(rpcMap[BTW_CID_2], '/btw (referenceType=2) must NOT be demoted as subagent under flood');
  assert.equal(rpcMap[BTW_CID_1].trajectoryType, 22);
  assert.deepEqual(JSON.parse(JSON.stringify(rpcMap[BTW_CID_2].parentReferences)), [
    { conversationId: MAIN_CID, stepIndex: 10, referenceType: 2 },
  ]);

  // 2) Redux fallback path under maxEntries=100
  const reduxStore = {
    getState: () => ({
      trajectorySummaries: {
        summaries: rawSummaries,
      },
    }),
  };
  const reduxConvNode = {
    __reactFiber$test: { memoizedProps: { store: reduxStore }, return: null },
  };
  const reduxSb = {
    Date, Math, Number, String, Boolean, Array, Object, Map, Set, WeakRef, JSON, RegExp, Promise,
    document: {
      getElementById: () => ({
        __reactContainer$test: {
          memoizedProps: {
            value: {
              getUserStatus: async () => ({}),
              getCascadeTrajectory: async () => ({}),
            },
          },
          child: null,
          sibling: null,
        },
      }),
      querySelectorAll: () => [reduxConvNode],
    },
    location: { href: 'http://localhost/' },
  };
  reduxSb.globalThis = reduxSb;
  reduxSb.window = reduxSb;

  const reduxList = await vm.runInNewContext(
    buildRendererRpcExpression('GetAllCascadeTrajectories', { maxEntries: 100 }),
    reduxSb
  );
  assert.equal(reduxList.ok, true);
  const reduxMap = reduxList.data.trajectorySummaries;
  assert.equal(Object.keys(reduxMap).length, 100);
  assert.ok(reduxMap[MAIN_CID], 'Redux fallback must keep MAIN_CID');
  assert.ok(reduxMap[BTW_CID_1], 'Redux fallback must not demote /btw (trajectoryType=22)');
  assert.ok(reduxMap[BTW_CID_2], 'Redux fallback must not demote /btw (referenceType=2)');

  // 3) fetchBackendTrajectorySummaries keeps /btw subagent:false + no parentId/rootId + inherits workspace
  const mockClient = {
    server: { mode: 'renderer-proxy', scopeKey: 'local' },
    call: async (method) => (method === 'GetAllCascadeTrajectories' ? { trajectorySummaries: rpcMap } : {}),
  };
  const tel = {
    _rootDir: ROOT,
    discoverLocalAppConversations: async () => ({ conversations: [] }),
  };
  const pack = await fetchBackendTrajectorySummaries(tel, mockClient, usageCore, true, { scopeKey: 'local' });
  const btw1 = pack.byId.get(BTW_CID_1);
  const btw2 = pack.byId.get(BTW_CID_2);
  const anySub = pack.list.find((it) => it.id.startsWith('55555555-'));
  assert.equal(btw1?.subagent, false, '/btw (trajectoryType=22) must stay subagent: false');
  assert.equal(btw1?.parentId, undefined);
  assert.equal(btw1?.rootId, undefined);
  assert.equal(btw1?.workspace, 'demo-project', '/btw (trajectoryType=22) must inherit parent workspace via rootConversationId');
  assert.equal(btw2?.subagent, false, '/btw (referenceType=2) must stay subagent: false');
  assert.equal(btw2?.parentId, undefined);
  assert.equal(btw2?.rootId, undefined);
  assert.equal(btw2?.workspace, 'demo-project', '/btw (referenceType=2) must inherit parent workspace via parentReferences');
  assert.equal(anySub?.subagent, true, 'real subagents must remain subagent: true');
  assert.equal(anySub?.parentId, MAIN_CID);
});

test('357b1f5 TrajectoryReader subagent includeSubtrajectories retry coexists with /btw unbounded pagination fallback', async () => {
  const SUB_CID = '66666666-ffff-4666-8666-666666666666';
  const summaryCalls = [];
  const stepCalls = [];
  let fakeNow = 2000;
  const subSteps = [
    { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: '2026-12-07T01:00:00Z' } },
    { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-12-07T01:00:02Z' } },
  ];
  const btwSteps = [
    { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: '2026-12-07T01:05:00Z' } },
  ];
  const reader = new TrajectoryReader({
    now: () => fakeNow,
    discover: async () => ({ pid: 2, port: 4322, csrf: 'tok2' }),
    call: async (method, body) => {
      if (method === 'GetAllCascadeTrajectories') {
        const wantSub = body?.excludeSubtrajectories === false;
        summaryCalls.push(wantSub);
        if (wantSub) {
          return {
            trajectorySummaries: {
              [MAIN_CID]: { stepCount: 10 },
              [SUB_CID]: { stepCount: 2, parentConversationId: MAIN_CID },
            },
          };
        }
        return { trajectorySummaries: { [MAIN_CID]: { stepCount: 10 } } };
      }
      if (method === 'GetCascadeTrajectorySteps') {
        stepCalls.push({ cid: body.cascadeId, offset: body.stepOffset });
        if (body.cascadeId === SUB_CID) return { steps: subSteps.slice(body.stepOffset) };
        if (body.cascadeId === BTW_CID_1) return { steps: btwSteps.slice(body.stepOffset) };
        return { steps: [] };
      }
      if (method === 'GetCascadeTrajectoryGeneratorMetadata') return { generatorMetadata: [] };
      return {};
    },
  });

  // 1) Subagent missing from default summary triggers includeSubtrajectories:true retry and caches in subOnlyIds
  const subRes = await reader.read(SUB_CID);
  assert.equal(subRes.trajectory.steps.length, 2);
  assert.equal(reader.subOnlyIds.has(SUB_CID), true, 'subagent resolved via retry must be remembered in subOnlyIds');
  assert.deepEqual(summaryCalls, [false, true]);
  // Bounded by summary.stepCount=2 -> only 1 steps page needed (no extra empty probe)
  assert.deepEqual(stepCalls.filter((c) => c.cid === SUB_CID), [{ cid: SUB_CID, offset: 0 }]);

  // Advance clock past 6s summary cache TTL: second read of SUB_CID goes straight to includeSubtrajectories:true (no wasted false summary call)
  fakeNow += 7000;
  summaryCalls.length = 0;
  const subRes2 = await reader.read(SUB_CID);
  assert.equal(subRes2.trajectory.steps.length, 2);
  assert.deepEqual(summaryCalls, [true]);

  // 2) /btw absent from BOTH default & includeSubtrajectories summaries falls back to unbounded pagination without polluting subOnlyIds
  fakeNow += 7000;
  summaryCalls.length = 0;
  const btwRes = await reader.read(BTW_CID_1);
  assert.equal(btwRes.trajectory.steps.length, 1);
  assert.deepEqual(summaryCalls, [false, true], '/btw must attempt subtrajectory retry before unbounded fallback');
  assert.equal(reader.subOnlyIds.has(BTW_CID_1), false, '/btw absent from sub summaries must NOT be added to subOnlyIds');
  assert.deepEqual(stepCalls.filter((c) => c.cid === BTW_CID_1), [
    { cid: BTW_CID_1, offset: 0 },
    { cid: BTW_CID_1, offset: 1 },
  ]);

  // 3) Truly empty / nonexistent conversation still throws after retry + unbounded fallback
  await assert.rejects(() => reader.read(BTW_CID_2), /会话暂时没有可用统计/);
});

test('ephemeralFork baseline pre-flight early return keeps own step counts + rawTotalSteps, accepts own/raw caller counts, and force:true bypasses it', async () => {
  const FORK_IDX = 4, RAW_STEPS = 8;
  let lsCalls = 0;
  const forkTraj = {
    status: 'CASCADE_RUN_STATUS_IDLE',
    numTotalSteps: RAW_STEPS,
    numTotalGeneratorMetadata: 2,
    trajectory: {
      cascadeId: BTW_CID_1,
      trajectoryType: 22,
      parentReferences: [{ conversationId: MAIN_CID, stepIndex: FORK_IDX, referenceType: 2, snippet: 'PRIVATE_PARENT_SNIPPET' }],
      steps: Array.from({ length: RAW_STEPS }, (_, idx) => ({ type: 2, status: 3, metadata: { completedAt: { seconds: String(1796500000 + idx), nanos: 0 } } })),
      generatorMetadata: [
        { stepIndices: [2], chatModel: { model: 1, usage: { inputTokens: '9000', outputTokens: '900' } } },
        { stepIndices: [6, 7], chatModel: { model: 1, usage: { inputTokens: '1200', outputTokens: '300' } } },
      ],
    },
  };
  const lsObj = { getUserStatus: async () => ({}), getCascadeTrajectory: async () => { lsCalls += 1; return forkTraj; } };
  const agentMgr = {
    peek: () => ({ getState: () => ({ status: 1, trajectorySlice: { totalStepsLength: RAW_STEPS } }) }),
    getAgentStates: () => new Map(),
  };
  const summaries = { [BTW_CID_1]: { stepCount: RAW_STEPS, status: 'CASCADE_RUN_STATUS_IDLE', lastModifiedTime: { seconds: '1796500100', nanos: 0 } } };
  const reduxStore = { getState: () => ({ trajectorySummaries: { summaries } }) };
  const rootFiber = { memoizedProps: { value: lsObj }, child: { memoizedProps: { value: agentMgr, store: reduxStore }, child: null, sibling: null }, sibling: null };
  const rootEl = { __reactContainer$test: rootFiber };
  const doc = {
    title: 'Antigravity',
    documentElement: { getAttribute: () => 'local' },
    body: rootEl,
    getElementById: (id) => (id === 'root' ? rootEl : null),
    querySelectorAll: (sel) => (String(sel).includes('new-conversation-button') || String(sel).includes('conversation-view') ? [rootEl] : []),
    querySelector: () => rootEl,
  };
  const sandbox = { document: doc, location: { href: 'file:///C:/repo' }, Set, Map, WeakRef, Date, Object, Array, Number, String, Boolean, JSON, Math, RegExp, Promise };
  sandbox.globalThis = sandbox;
  const runRpc = (body) => vm.runInNewContext(buildRendererRpcExpression('GetCascadeTrajectory', body), sandbox);

  // 1) Full fetch slices to own 3 steps / 1 gm and seeds the pre-flight baseline with own + raw counts
  const r1 = await runRpc({ cascadeId: BTW_CID_1 });
  assert.equal(r1.ok, true);
  assert.equal(lsCalls, 1);
  assert.equal(r1.data.numTotalSteps, 3);
  assert.equal(r1.data.numTotalGeneratorMetadata, 1);
  assert.equal(r1.data.rawTotalSteps, RAW_STEPS);
  assert.equal(JSON.stringify(r1.data).includes('PRIVATE_PARENT_SNIPPET'), false);
  const preMap = sandbox.__agPrismTrajPreCheck;
  assert.ok(preMap instanceof Map, 'pre-flight baseline map must be seeded');
  const base = preMap.get(BTW_CID_1);
  assert.equal(base.ownStepCount, 3);
  assert.equal(base.ownGmCount, 1);
  assert.equal(base.rawTotalSteps, RAW_STEPS);

  // 2) Pre-flight early return (0 LS RPC) accepts own (3) and raw (8) caller counts and never leaks parent step counts
  for (const countArg of [3, RAW_STEPS]) {
    const hit = await runRpc({ cascadeId: BTW_CID_1, lastStepCount: countArg, lastStepSig: r1.data.lastStepSig });
    assert.equal(hit.ok, true);
    assert.equal(hit.data.unchanged, true);
    assert.equal(hit.data.numTotalSteps, 3);
    assert.equal(hit.data.numTotalGeneratorMetadata, 1);
    assert.equal(hit.data.rawTotalSteps, RAW_STEPS);
    assert.equal(lsCalls, 1, `pre-flight must short-circuit getCascadeTrajectory for lastStepCount=${countArg}`);
    const norm = normalizeRendererTrajectory(hit.data, BTW_CID_1);
    assert.equal(norm.unchanged, true);
    assert.equal(norm.numTotalSteps, 3);
    assert.equal(norm.rawTotalSteps, RAW_STEPS);
  }

  // 3) Mismatched caller count does not hit pre-flight, but the post-fetch fork-aware compare still answers unchanged
  const miss = await runRpc({ cascadeId: BTW_CID_1, lastStepCount: 5, lastStepSig: r1.data.lastStepSig });
  assert.equal(lsCalls, 2);
  assert.equal(miss.data.unchanged, undefined);
  assert.equal(miss.data.numTotalSteps, 3);

  // 4) force:true bypasses both pre-flight and post-fetch unchanged even with a matching baseline
  const forced = await runRpc({ cascadeId: BTW_CID_1, lastStepCount: 3, lastStepSig: r1.data.lastStepSig, force: true });
  assert.equal(forced.ok, true);
  assert.equal(lsCalls, 3);
  assert.equal(forced.data.unchanged, undefined);
  assert.equal(forced.data.numTotalSteps, 3);
  assert.equal(forced.data.rawTotalSteps, RAW_STEPS);
  assert.equal(forced.data.trajectory.steps.length, 3);
  assert.equal(forced.data.trajectory._forkSliced, true);
});
