// Sidebar group-by toggle (Projects <-> Status), partition layout anchor & per-partition expand/collapse all.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.__agPrismSidebarGroupToggle = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const L_RAW = {
    'zh-CN': '按项目·切按状态|按状态·切按项目|展开分区项目|收起分区项目',
    'zh-TW': '按專案·切按狀態|按狀態·切按專案|展開分區專案|收起分區專案',
    en: 'Projects · To Status|Status · To Projects|Expand partition|Collapse partition',
    ja: 'プロジェクト·状態へ|状態·プロジェクトへ|全プロジェクト展開|全プロジェクト収納',
    ko: '프로젝트·상태로|상태·프로젝트로|모두 펼치기|모두 접기',
    es: 'Proyectos · A estado|Estado · A proyectos|Expandir todo|Contraer todo',
    fr: 'Projets · Par statut|Statut · Par projet|Tout déplier|Tout replier',
    de: 'Projekt · Zu Status|Status · Zu Projekt|Alle öffnen|Alle schließen',
    tr: 'Proje · Duruma|Durum · Projeye|Tümünü aç|Tümünü kapat',
  };

  const ICONS = {
    folder: ['M3 7.5A2 2 0 0 1 5 5.5h4.6l1.8 2H19a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z'],
    status: ['M22 12h-4l-3 7-6-14-3 7H2'],
    expand: ['m7 15 5 5 5-5', 'm7 9 5-5 5 5'],
    collapse: ['m7 20 5-5 5 5', 'm7 4 5 5 5-5'],
  };

  const STYLE_ID = 'ag-cs-sb-group-toggle-css';
  const TIP_ID = 'ag-cs-sb-tip';
  const A_MODE = 'data-ag-sidebar-group-mode';
  const A_HAS = 'data-ag-part-host';
  const CLS_TOGGLE = 'ag-cs-sb-group-toggle';
  const CLS_PART = 'ag-cs-part-expand-all-btn';
  const S_CUST = '[data-testid="customize-sidebar-button"]';
  const S_LIST = '[data-testid="conversation-list-sidebar"]';
  const S_PART_ROOT = '.ag-prism-partitions-root';
  const PP_KEY = '__agPrismProjectPartitions';
  const CSS =
    'html[data-ag-sidebar-group-mode="status"] .ag-prism-partitions-root{display:none!important}' +
    '[data-ag-part-host="1"]{display:flex!important;flex-direction:column!important}' +
    '[data-ag-part-host="1"]>*{flex-shrink:0!important}' +
    '[data-ag-part-host="1"]>.ag-prism-partitions-root{order:1!important}' +
    '.ag-cs-sb-group-toggle[aria-pressed="true"],.ag-cs-part-expand-all-btn[aria-pressed="true"]{color:var(--primary,#3b82f6)!important}' +
    '.ag-cs-sb-group-toggle[aria-pressed="true"]{background:color-mix(in srgb,var(--primary,#3b82f6) 14%,transparent)!important}' +
    '#ag-cs-sb-tip{position:fixed;z-index:2147483646;pointer-events:none;padding:4px 8px;border-radius:7px;font-size:12px;white-space:nowrap;color:var(--foreground,#fff);background:var(--popover,#1e1e22);border:1px solid var(--card-border,rgba(255,255,255,.12));box-shadow:0 6px 18px rgba(0,0,0,.3);opacity:0;transition:opacity .12s}' +
    '#ag-cs-sb-tip[data-open="1"]{opacity:1}';

  const isCtrl = (p) => !!(p && typeof p === 'object' && typeof p.setGroupBy === 'function' && typeof p.groupBy === 'string');

  function resolveSidebarGroupControl(btn) {
    if (!btn) return null;
    const fk = Object.keys(btn).find((k) => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'));
    let f = fk ? btn[fk] : null;
    let hostRoot = null;
    for (let d = 0; f && d < 42; d++, f = f.return) {
      const mp = f.memoizedProps;
      if (isCtrl(mp)) return mp;
      if (mp && typeof mp === 'object' && 'scrollElementRef' in mp && 'scrollMargin' in mp && !('items' in mp)) {
        hostRoot = f;
      }
    }
    if (!hostRoot) return null;
    const stack = [[hostRoot, 0]];
    for (let v = 0; stack.length && v < 500; v++) {
      const [n, d] = stack.pop();
      if (isCtrl(n?.memoizedProps)) return n.memoizedProps;
      if (n?.sibling) stack.push([n.sibling, d]);
      if (n?.child && d < 14) stack.push([n.child, d + 1]);
    }
    return null;
  }

  function create(ctx) {
    const {
      doc, win, getLang = () => 'en', normLang = (l) => l || 'en',
      markOwn = (e) => e, mut = (fn) => fn(), setA, qs, qa, ga, sa, ra, sched,
    } = ctx;
    let dead = false;
    let tipTid = 0;
    let tipAnchor = null;
    let partObs = null;
    let obsRoot = null;

    const labels = () => (L_RAW[normLang(getLang())] || L_RAW.en).split('|');
    const getPP = () => win?.[PP_KEY] || globalThis?.[PP_KEY];
    const resync = (fn, ms) => {
      win?.requestAnimationFrame?.(() => { if (!dead) fn(); });
      if (ms) sched?.(fn, ms);
    };

    const mkBtn = (cls) => {
      const b = markOwn(doc.createElement('button'));
      b.type = 'button';
      b.className = cls;
      return b;
    };

    function ensureStyle() {
      if (!doc?.getElementById || doc.getElementById(STYLE_ID)) return;
      const head = doc.head || doc.documentElement;
      if (!head) return;
      const st = markOwn(doc.createElement('style'));
      st.id = STYLE_ID;
      st.textContent = CSS;
      head.appendChild(st);
    }

    function setIcon(btn, paths, size) {
      const ns = 'http://www.w3.org/2000/svg';
      const svg = doc.createElementNS(ns, 'svg');
      for (const [k, v] of [
        ['width', size], ['height', size], ['viewBox', '0 0 24 24'],
        ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.8'],
        ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true'],
      ]) sa(svg, k, v);
      for (const d of paths) {
        const p = doc.createElementNS(ns, 'path');
        sa(p, 'd', d);
        svg.appendChild(p);
      }
      btn.textContent = '';
      btn.appendChild(svg);
    }

    function hideTip() {
      if (tipTid) { clearTimeout(tipTid); tipTid = 0; }
      tipAnchor = null;
      const el = doc?.getElementById?.(TIP_ID);
      if (el) ra(el, 'data-open');
    }

    function showTip(anchor, now) {
      if (dead || !doc?.body || !anchor) return;
      if (tipTid) { clearTimeout(tipTid); tipTid = 0; }
      tipAnchor = anchor;
      const draw = () => {
        tipTid = 0;
        const txt = ga(anchor, 'aria-label');
        const r = anchor.getBoundingClientRect?.();
        if (dead || tipAnchor !== anchor || anchor.isConnected === false || !txt || !r || (!r.width && !r.height)) {
          hideTip();
          return;
        }
        let el = doc.getElementById?.(TIP_ID);
        if (!el) {
          el = markOwn(doc.createElement('div'));
          el.id = TIP_ID;
          sa(el, 'role', 'tooltip');
          doc.body.appendChild(el);
        }
        el.textContent = txt;
        const tw = el.offsetWidth || 120;
        const th = el.offsetHeight || 24;
        const vw = win?.innerWidth || 1200;
        el.style.left = `${Math.round(Math.max(8, Math.min(vw - tw - 8, r.left + r.width / 2 - tw / 2)))}px`;
        el.style.top = `${Math.round(r.top - th - 6 < 8 ? r.bottom + 6 : r.top - th - 6)}px`;
        sa(el, 'data-open', '1');
      };
      if (now) draw();
      else tipTid = setTimeout(draw, 160);
    }

    function applyBtn(btn, active, icon, size, tip, onClick) {
      const pressed = active ? 'true' : 'false';
      if (ga(btn, 'aria-pressed') !== pressed || !btn.firstChild) {
        setA(btn, 'aria-pressed', pressed);
        setIcon(btn, icon, size);
      }
      ra(btn, 'title');
      setA(btn, 'aria-label', tip);
      btn._agClick = onClick;
      if (!btn._agWired) {
        btn._agWired = true;
        sa(btn, 'data-no-drag', '');
        const onIn = () => showTip(btn, false);
        const onOut = () => { if (tipAnchor === btn) hideTip(); };
        for (const [ev, fn] of [
          ['pointerdown', (e) => e.stopPropagation?.()],
          ['click', (e) => { e.preventDefault?.(); e.stopPropagation?.(); btn._agClick?.(); }],
          ['mouseenter', onIn],
          ['focus', onIn],
          ['mouseleave', onOut],
          ['blur', onOut],
        ]) btn.addEventListener(ev, fn);
      }
      if (tipAnchor === btn) showTip(btn, true);
    }

    function updateToggle(btn, mode) {
      ensureStyle();
      if (doc?.documentElement) setA(doc.documentElement, A_MODE, mode);
      const isStatus = mode === 'status';
      const l = labels();
      applyBtn(btn, isStatus, isStatus ? ICONS.status : ICONS.folder, 15, isStatus ? l[1] : l[0], () => {
        const live = resolveSidebarGroupControl(qs(doc, S_CUST));
        if (!live) return;
        const next = live.groupBy === 'status' ? 'project' : 'status';
        live.setGroupBy(next);
        updateToggle(btn, next);
        resync(sync, 80);
      });
    }

    function togglePartitionAll(partId, ids) {
      const pp = getPP();
      const st = pp?.getState?.();
      if (!pp || !st || !ids.length) return;
      const exp = st.expandedProjects || {};
      const collapsed = !!st.partitions?.find((x) => x?.id === partId)?.collapsed;
      if (!collapsed && ids.every((id) => !!exp[id])) {
        for (const id of ids) if (exp[id]) pp.toggleProjectExpanded?.(id, false);
      } else {
        if (collapsed) pp.togglePartitionCollapsed?.(partId);
        for (const id of ids) if (!exp[id]) pp.toggleProjectExpanded?.(id, true);
      }
      resync(syncPartitionExpandButtons, 90);
    }

    function syncPartitionExpandButtons() {
      if (dead || !doc) return;
      const listEl = qs(doc, S_LIST);
      const rootEl = qs(doc, S_PART_ROOT);
      if (listEl) {
        if (rootEl && rootEl.parentElement === listEl) {
          ensureStyle();
          setA(listEl, A_HAS, '1');
        } else {
          ra(listEl, A_HAS);
        }
      }
      const pp = getPP();
      if (!rootEl || !pp) return;
      if (obsRoot !== rootEl) {
        try { partObs?.disconnect?.(); } catch {}
        obsRoot = rootEl;
        const MO = (win || globalThis).MutationObserver;
        if (typeof MO === 'function') {
          partObs = new MO(() => resync(syncPartitionExpandButtons, 0));
          try { partObs.observe(rootEl, { childList: true }); } catch {}
        }
      }
      const expMap = pp.getState?.()?.expandedProjects || {};
      const l = labels();
      mut(() => {
        for (const sec of qa(rootEl, '.ag-prism-part-section[data-part-id]')) {
          const partId = ga(sec, 'data-part-id') || '';
          const acts = qs(sec, '.ag-prism-part-sec-actions');
          if (!partId || !acts) continue;
          const ids = [...qa(sec, '.ag-prism-part-project[data-project-id]')]
            .map((n) => ga(n, 'data-project-id'))
            .filter(Boolean);
          let btn = qs(acts, '.' + CLS_PART);
          if (!ids.length) { btn?.remove(); continue; }
          if (!btn) {
            btn = mkBtn('ag-prism-part-icon-btn ' + CLS_PART);
            acts.insertBefore(btn, acts.firstChild || null);
          }
          const allExp = ga(sec, 'data-collapsed') !== 'true' && ids.every((id) => !!expMap[id]);
          applyBtn(btn, allExp, allExp ? ICONS.collapse : ICONS.expand, 14, allExp ? l[3] : l[2], () => {
            togglePartitionAll(partId, ids);
          });
        }
      });
    }

    function sync() {
      if (dead || !doc) return;
      syncPartitionExpandButtons();
      const cust = qs(doc, S_CUST);
      const box = cust?.parentElement;
      if (!cust || !box) return;
      const mode = resolveSidebarGroupControl(cust)?.groupBy || 'project';
      mut(() => {
        let btn = qs(box, '.' + CLS_TOGGLE);
        if (!btn) {
          btn = mkBtn(`${(cust.className || 'agy-button agy-button-icon-sm').trim()} ${CLS_TOGGLE}`);
          sa(btn, 'data-testid', 'ag-sidebar-group-toggle');
          box.insertBefore(btn, cust);
        } else if (btn.nextElementSibling !== cust) {
          box.insertBefore(btn, cust);
        }
        updateToggle(btn, mode);
      });
    }

    function destroy() {
      if (dead) return;
      dead = true;
      hideTip();
      try { partObs?.disconnect?.(); } catch {}
      partObs = obsRoot = null;
      if (doc?.querySelectorAll) {
        mut(() => {
          qa(doc, `.${CLS_TOGGLE},.${CLS_PART},#${STYLE_ID},#${TIP_ID}`).forEach((n) => n.remove());
          if (doc.documentElement) ra(doc.documentElement, A_MODE);
          qa(doc, `[${A_HAS}]`).forEach((el) => ra(el, A_HAS));
        });
      }
    }

    return { sync, destroy };
  }

  return { create, LOCALES: L_RAW, resolveSidebarGroupControl };
});
