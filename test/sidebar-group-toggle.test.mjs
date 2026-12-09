import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const mod = require('../src/runtime/sidebar-group-toggle.js');

function createMiniSidebarDom() {
  const matchesSingle = (node, sel) => {
    const s = sel.trim();
    if (!s) return false;
    if (s.startsWith('#')) return node.id === s.slice(1);
    let rest = s;
    const tagMatch = rest.match(/^[a-zA-Z0-9-]+/);
    if (tagMatch) {
      if (node.tagName !== tagMatch[0].toUpperCase()) return false;
      rest = rest.slice(tagMatch[0].length);
    }
    for (const m of rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
      if (!node.className.split(/\s+/).includes(m[1])) return false;
    }
    for (const m of rest.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)) {
      if (!node.hasAttribute(m[1])) return false;
      if (m[2] !== undefined && node.getAttribute(m[1]) !== m[2]) return false;
    }
    return true;
  };
  const matches = (node, selList) => selList.split(',').some((s) => matchesSingle(node, s));

  const walk = (root, out = []) => {
    for (const child of root.children) {
      out.push(child);
      walk(child, out);
    }
    return out;
  };

  function makeEl(tag) {
    const attrs = new Map();
    const listeners = new Map();
    const el = {
      tagName: String(tag).toUpperCase(),
      id: '',
      type: '',
      className: '',
      children: [],
      parentElement: null,
      style: {},
      _text: '',
      _rect: { left: 200, top: 80, bottom: 104, width: 24, height: 24 },
      offsetWidth: 110,
      offsetHeight: 24,
      get firstChild() { return el.children[0] || null; },
      get nextElementSibling() {
        if (!el.parentElement) return null;
        const idx = el.parentElement.children.indexOf(el);
        return idx >= 0 ? el.parentElement.children[idx + 1] || null : null;
      },
      get isConnected() {
        let cur = el;
        while (cur) {
          if (cur === doc.documentElement) return true;
          cur = cur.parentElement;
        }
        return false;
      },
      get textContent() { return el._text; },
      set textContent(v) {
        el._text = String(v ?? '');
        el.children.length = 0;
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') el.id = String(v);
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) {
        attrs.delete(k);
        if (k === 'id') el.id = '';
      },
      appendChild(child) {
        if (child.parentElement) child.parentElement.removeChild(child);
        child.parentElement = el;
        el.children.push(child);
        return child;
      },
      insertBefore(child, ref) {
        if (child.parentElement) child.parentElement.removeChild(child);
        child.parentElement = el;
        const idx = ref ? el.children.indexOf(ref) : -1;
        if (idx >= 0) el.children.splice(idx, 0, child);
        else el.children.push(child);
        return child;
      },
      removeChild(child) {
        const idx = el.children.indexOf(child);
        if (idx >= 0) el.children.splice(idx, 1);
        child.parentElement = null;
        return child;
      },
      remove() { if (el.parentElement) el.parentElement.removeChild(el); },
      querySelector(sel) { return walk(el).find((n) => matches(n, sel)) || null; },
      querySelectorAll(sel) { return walk(el).filter((n) => matches(n, sel)); },
      getBoundingClientRect() { return el._rect; },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      dispatch(ev, payload = {}) {
        const list = listeners.get(ev) || [];
        for (const fn of list) fn({ preventDefault() {}, stopPropagation() {}, ...payload });
      },
    };
    return el;
  }

  const doc = {
    documentElement: null,
    head: null,
    body: null,
    createElement: (tag) => makeEl(tag),
    createElementNS: (_ns, tag) => makeEl(tag),
    getElementById(id) {
      return walk(doc.documentElement).find((n) => n.id === id) || null;
    },
    querySelector(sel) { return doc.documentElement.querySelector(sel); },
    querySelectorAll(sel) { return doc.documentElement.querySelectorAll(sel); },
  };
  doc.documentElement = makeEl('html');
  doc.head = doc.documentElement.appendChild(makeEl('head'));
  doc.body = doc.documentElement.appendChild(makeEl('body'));

  return { doc, makeEl };
}

function makeCtx(doc, win, lang = 'zh-CN') {
  const ga = (e, k) => e?.getAttribute?.(k) ?? null;
  const sa = (e, k, v) => e?.setAttribute?.(k, v);
  const ra = (e, k) => e?.removeAttribute?.(k);
  const setA = (e, k, v) => { if (ga(e, k) !== String(v)) sa(e, k, v); };
  const qs = (r, s) => r?.querySelector?.(s) || null;
  const qa = (r, s) => r?.querySelectorAll?.(s) || [];
  return {
    doc,
    win,
    getLang: () => lang,
    normLang: (l) => l || 'en',
    markOwn: (e) => e,
    mut: (fn) => fn(),
    setA,
    qs,
    qa,
    ga,
    sa,
    ra,
    sched: () => {},
  };
}

test('resolveSidebarGroupControl skips inner items-bearing fiber and finds groupBy/setGroupBy', () => {
  const ctrl = { groupBy: 'project', setGroupBy() {} };
  const controlLeaf = { memoizedProps: ctrl, child: null, sibling: null };
  const innerList = { memoizedProps: { scrollElementRef: {}, scrollMargin: 0, items: [] }, child: null, sibling: controlLeaf };
  const outerHost = { memoizedProps: { scrollElementRef: {}, scrollMargin: 0 }, child: innerList, sibling: null };
  const btnFiber = { memoizedProps: {}, return: { memoizedProps: { scrollElementRef: {}, scrollMargin: 0, items: [] }, return: outerHost } };
  const fakeBtn = { __reactFiber$test: btnFiber };

  assert.equal(mod.resolveSidebarGroupControl(fakeBtn), ctrl);
  assert.equal(mod.resolveSidebarGroupControl(null), null);
});

test('sidebar group toggle mounts left of customize button, switches project <-> status, and updates tooltip in place', async () => {
  const { doc, makeEl } = createMiniSidebarDom();
  let mode = 'project';
  const calls = [];
  const ctrl = {
    get groupBy() { return mode; },
    setGroupBy(next) { calls.push(next); mode = next; },
  };

  const sidebar = doc.body.appendChild(makeEl('div'));
  sidebar.setAttribute('data-testid', 'conversation-list-sidebar');
  const headerActions = sidebar.appendChild(makeEl('div'));
  const custBtn = headerActions.appendChild(makeEl('button'));
  custBtn.setAttribute('data-testid', 'customize-sidebar-button');
  custBtn.className = 'agy-button agy-button-icon-sm';
  custBtn.__reactFiber$t = { memoizedProps: ctrl, return: null };

  const win = { innerWidth: 1200, requestAnimationFrame: (fn) => fn() };
  const ctl = mod.create(makeCtx(doc, win, 'en'));
  ctl.sync();

  const toggleBtn = headerActions.querySelector('.ag-cs-sb-group-toggle');
  assert.ok(toggleBtn, 'toggle button should be injected');
  assert.equal(toggleBtn.nextElementSibling, custBtn, 'toggle button must sit immediately left of customize-sidebar-button');
  assert.equal(toggleBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(toggleBtn.hasAttribute('title'), false, 'must not set native title attribute');
  assert.equal(doc.documentElement.getAttribute('data-ag-sidebar-group-mode'), 'project');
  assert.ok(doc.getElementById('ag-cs-sb-group-toggle-css'), 'style tag should be injected');

  // Hover opens custom tooltip after delay, and clicking while hovered updates tooltip immediately
  toggleBtn.dispatch('mouseenter');
  await new Promise((r) => setTimeout(r, 200));
  const tip = doc.getElementById('ag-cs-sb-tip');
  assert.ok(tip, 'tooltip element should mount in body');
  assert.equal(tip.getAttribute('data-open'), '1');
  assert.equal(tip.textContent, 'Projects · To Status');

  toggleBtn.dispatch('click');
  assert.deepEqual(calls, ['status']);
  assert.equal(mode, 'status');
  assert.equal(toggleBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(doc.documentElement.getAttribute('data-ag-sidebar-group-mode'), 'status');
  assert.equal(tip.textContent, 'Status · To Projects', 'tooltip should update in place on click');

  toggleBtn.dispatch('mouseleave');
  assert.equal(tip.getAttribute('data-open'), null);

  // Clicking again switches back to project mode
  toggleBtn.dispatch('click');
  assert.deepEqual(calls, ['status', 'project']);
  assert.equal(toggleBtn.getAttribute('aria-pressed'), 'false');

  ctl.destroy();
  assert.equal(doc.querySelector('.ag-cs-sb-group-toggle'), null);
  assert.equal(doc.getElementById('ag-cs-sb-group-toggle-css'), null);
  assert.equal(doc.getElementById('ag-cs-sb-tip'), null);
  assert.equal(doc.documentElement.hasAttribute('data-ag-sidebar-group-mode'), false);
});

test('per-partition expand/collapse all button handles collapsed partition, expands all, collapses all, and cleans up on destroy', () => {
  const { doc, makeEl } = createMiniSidebarDom();
  const state = {
    partitions: [
      { id: 'part-1', collapsed: true },
      { id: 'part-empty', collapsed: false },
    ],
    expandedProjects: { p1: true, p2: false },
  };
  const ops = [];
  const win = {
    innerWidth: 1200,
    requestAnimationFrame: (fn) => fn(),
    __agPrismProjectPartitions: {
      getState: () => state,
      togglePartitionCollapsed(partId) {
        ops.push(['part', partId]);
        const p = state.partitions.find((x) => x.id === partId);
        if (p) {
          p.collapsed = !p.collapsed;
          sec1.setAttribute('data-collapsed', p.collapsed ? 'true' : 'false');
        }
      },
      toggleProjectExpanded(projId, next) {
        ops.push(['proj', projId, next]);
        state.expandedProjects[projId] = next;
      },
    },
  };

  const sidebar = doc.body.appendChild(makeEl('div'));
  sidebar.setAttribute('data-testid', 'conversation-list-sidebar');
  const partRoot = sidebar.appendChild(makeEl('div'));
  partRoot.className = 'ag-prism-partitions-root';

  const sec1 = partRoot.appendChild(makeEl('section'));
  sec1.className = 'ag-prism-part-section';
  sec1.setAttribute('data-part-id', 'part-1');
  sec1.setAttribute('data-collapsed', 'true');
  const acts1 = sec1.appendChild(makeEl('div'));
  acts1.className = 'ag-prism-part-sec-actions';
  const menuBtn1 = acts1.appendChild(makeEl('button'));
  menuBtn1.className = 'ag-prism-part-menu-btn';
  for (const pid of ['p1', 'p2']) {
    const row = sec1.appendChild(makeEl('div'));
    row.className = 'ag-prism-part-project';
    row.setAttribute('data-project-id', pid);
  }

  const secEmpty = partRoot.appendChild(makeEl('section'));
  secEmpty.className = 'ag-prism-part-section';
  secEmpty.setAttribute('data-part-id', 'part-empty');
  const actsEmpty = secEmpty.appendChild(makeEl('div'));
  actsEmpty.className = 'ag-prism-part-sec-actions';

  const ctl = mod.create(makeCtx(doc, win, 'zh-CN'));
  ctl.sync();

  assert.equal(sidebar.getAttribute('data-ag-part-host'), '1', 'sidebar should be marked as partition host without :has()');
  assert.equal(actsEmpty.querySelector('.ag-cs-part-expand-all-btn'), null, 'empty partition should not render expand-all button');

  const expBtn = acts1.querySelector('.ag-cs-part-expand-all-btn');
  assert.ok(expBtn, 'partition with projects should render expand-all button');
  assert.equal(expBtn.nextElementSibling, menuBtn1, 'expand-all button should sit before the section menu button');
  assert.equal(expBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(expBtn.getAttribute('aria-label'), '展开分区项目');

  // First click on collapsed partition: expands partition first, then expands missing projects
  expBtn.dispatch('click');
  assert.deepEqual(ops, [['part', 'part-1'], ['proj', 'p2', true]]);
  assert.equal(expBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(expBtn.getAttribute('aria-label'), '收起分区项目');

  // Second click when all expanded: collapses all projects in this partition
  ops.length = 0;
  expBtn.dispatch('click');
  assert.deepEqual(ops, [['proj', 'p1', false], ['proj', 'p2', false]]);
  assert.equal(expBtn.getAttribute('aria-pressed'), 'false');

  // Removing partitions root clears data-ag-part-host attribute
  partRoot.remove();
  ctl.sync();
  assert.equal(sidebar.hasAttribute('data-ag-part-host'), false);

  ctl.destroy();
  assert.equal(doc.querySelector('.ag-cs-part-expand-all-btn'), null);
});

test('all 9 locales are complete with 4 labels each and 0 CJK in non-CJK locales', () => {
  const required = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr'];
  const nonCjk = ['en', 'ko', 'es', 'fr', 'de', 'tr'];
  const cjkRe = /[\u4e00-\u9fff]/;

  for (const locale of required) {
    const raw = mod.LOCALES[locale];
    assert.equal(typeof raw, 'string', `missing locale ${locale}`);
    const parts = raw.split('|');
    assert.equal(parts.length, 4, `locale ${locale} must contain 4 pipe-separated labels`);
    for (const p of parts) {
      assert.ok(p.trim().length > 0, `locale ${locale} has empty label`);
      if (nonCjk.includes(locale)) {
        assert.equal(cjkRe.test(p), false, `non-CJK locale ${locale} must not contain Han characters: ${p}`);
      }
    }
  }
});
