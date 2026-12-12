// Mascot Bond & Interaction Codex UI (reusable panel, modal shell & Casting Stage compat; 0 innerHTML, 0 idle rAF)
(function (root, factory) {
  const api = factory(root);
  if (root && typeof root === 'object') root.__agPrismMascotCodexUi = api;
  if (typeof window !== 'undefined' && window && window !== root) window.__agPrismMascotCodexUi = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function (G) {
  'use strict';

  const STYLE_ID = 'ag-prism-mascot-codex-css';
  const STORAGE_KEY = 'ag-prism:mascot-bond-v1';
  const EVENT_NAME = 'ag-prism:mascot-bond-updated';

  const PET_META = Object.freeze([
    { kind: 'clawd', slot: 'c', hex: '#d97757', nameKey: 'mascotSpeciesCrab', fb: 'Claude Crab' },
    { kind: 'cat', slot: 'k', hex: '#947fd6', nameKey: 'mascotSpeciesCat', fb: 'Gemini Cat' },
    { kind: 'dragon', slot: 'd', hex: '#d7dfef', ring: '#8e9db5', nameKey: 'mascotSpeciesDragon', fb: 'GPT Dragon' },
    { kind: 'whale', slot: 'w', hex: '#4e6fff', nameKey: 'mascotSpeciesWhale', fb: 'DeepSeek Whale' },
  ]);
  const PET_BY_KIND = Object.freeze(Object.fromEntries(PET_META.map((m) => [m.kind, m])));
  const PET_KINDS = Object.freeze(PET_META.map((m) => m.kind));
  const FB_LEVELS = Object.freeze([0, 30, 90, 200, 360].map((minXp, i) => ({ lv: i + 1, minXp, titleKey: `mascotBondLv${i + 1}` })));
  const FB_CATALOG = Object.freeze(
    'poke:direct:4 pet:direct:6 feed_donut:direct:12 feed_coffee:direct:12 sleep_wake:direct:5 tower_stack:direct:10 toss_angry:direct:3 chroma_cat:direct:15:1 typing_punct:workflow:3 send_salute:workflow:4 slash_theater:workflow:8 camp_handoff:workflow:4 code_copied:workflow:5 ripple_gaze:workflow:3 task_complete:ecosystem:8 files_changed:ecosystem:5 drag_social:ecosystem:6 mini_crabs:ecosystem:10'
      .split(' ').map((r) => { const [id, cat, xp, sec] = r.split(':'); return sec ? { id, cat, xp: +xp, secret: true, species: ['cat'] } : { id, cat, xp: +xp }; })
  );
  const CAT_DEFS = Object.freeze([
    ['direct', 'mascotCodexCatDirect', 'Direct Touch'],
    ['workflow', 'mascotCodexCatWorkflow', 'Typing & Commands'],
    ['ecosystem', 'mascotCodexCatEcosystem', 'Tasks & Collabs'],
  ]);
  const STATUS_DEFS = Object.freeze([
    ['all', 'mascotCodexFilterAll', 'All'],
    ['unlocked', 'mascotCodexFilterUnlocked', 'Unlocked'],
    ['locked', 'mascotCodexFilterLocked', 'Locked'],
  ]);

  // 100% ASCII, 0 parent-selector pseudo-class, 0 short CSS vars; Prism Dock OKLCH tokens first with safe fallbacks
  const CODEX_CSS = `
.cdx-panel,.cdx-view,.cdx-dialog,.cdx-toggle,.ag-cs-bond-lv-pill{--cdx-bd:var(--hairline-strong,var(--ag-cs-border,rgba(148,163,184,.24)));--cdx-rec:var(--recessed,var(--ag-cs-surface-2,rgba(148,163,184,.08)));--cdx-bg:var(--group-bg,var(--ag-cs-surface-2,rgba(148,163,184,.1)));--cdx-acc:var(--accent,var(--ag-cs-accent,#60a5fa));--cdx-accbg:var(--accent-soft,rgba(96,165,250,.16));--cdx-okbg:var(--ok-soft,rgba(16,185,129,.14));--cdx-ink:var(--ink-primary,inherit);--cdx-sub:var(--ink-secondary,inherit);--cdx-dim:var(--ink-muted,inherit);}
.cdx-panel,.cdx-view,.cdx-hero,.cdx-pet,.cdx-cats,.cdx-cat,.cdx-entry,.cdx-dialog{display:flex;flex-direction:column;min-width:0;box-sizing:border-box;}
.cdx-toolbar,.cdx-pet-top,.cdx-pet-tier,.cdx-cat-hdr,.cdx-entry-top,.cdx-dialog-hdr{display:flex;align-items:center;justify-content:space-between;gap:6px;}
.cdx-toggle,.cdx-toolbar-left,.cdx-toolbar-right,.cdx-status-grp,.cdx-entry-mark,.cdx-close-btn{display:inline-flex;align-items:center;}
.cdx-toggle,.ag-cs-bond-lv-pill,.cdx-sum-pill,.cdx-filter-btn,.cdx-pet-lv,.cdx-cat-prog,.cdx-entry-pill,.cdx-close-btn,.cdx-prog-track,.cdx-prog-fill,.cdx-bar,.cdx-bar-fill{border-radius:999px;}
.cdx-toggle,.ag-cs-bond-lv-pill,.cdx-sum-pill,.cdx-pet-lv,.cdx-pet-xp,.cdx-cat-prog,.cdx-entry-pill{font-family:var(--font-mono,inherit);font-variant-numeric:tabular-nums;}
.cdx-toggle,.ag-cs-bond-lv-pill,.cdx-hero,.cdx-filter-btn,.cdx-pet,.cdx-entry,.cdx-entry-pill,.cdx-close-btn,.cdx-dialog{border:1px solid var(--cdx-bd);}
.cdx-toggle,.cdx-filter-btn,.cdx-status-btn,.cdx-pet,.cdx-close-btn{cursor:pointer;transition:.14s ease;}
.cdx-toggle,.ag-cs-bond-lv-pill,.cdx-hero,.cdx-pet-lv,.cdx-bar,.cdx-cat-prog,.cdx-entry,.cdx-entry-pill,.cdx-empty,.cdx-close-btn{background:var(--cdx-rec);}
.cdx-filter-btn,.cdx-status-grp,.cdx-prog-track,.cdx-pet,.cdx-entry[data-discovered="1"],.cdx-entry-mark{background:var(--cdx-bg);}
.cdx-toggle{gap:5px;padding:2px 9px;font-size:11px;font-weight:600;color:var(--cdx-ink);}.cdx-toggle[data-active="1"]{border-color:rgba(148,127,214,.65);background:rgba(148,127,214,.18);}
.ag-cs-bond-lv-pill{padding:0 6px;font-size:9.5px;font-weight:700;line-height:1.45;opacity:.92;}
.cdx-view,.cdx-panel{gap:12px;width:100%;container-type:inline-size;color:var(--cdx-ink);}.cdx-view{display:none;}.cdx-modal-body{width:100%;max-width:100%;min-width:0;box-sizing:border-box;}
.cdx-hero{gap:8px;padding:11px 13px;border-radius:12px;}.cdx-toolbar,.cdx-toolbar-left,.cdx-toolbar-right{gap:6px;flex-wrap:wrap;min-width:0;}
.cdx-sum-pill{padding:2px 9px;font-size:11.5px;font-weight:700;border:1px solid rgba(16,185,129,.34);background:var(--cdx-okbg);color:var(--cdx-ink);}
.cdx-filter-btn{padding:3px 10px;font-size:11px;font-weight:600;color:var(--cdx-sub);}.cdx-filter-btn:hover,.cdx-pet:hover{background:var(--group-hover,rgba(148,163,184,.14));color:var(--cdx-ink);}
.cdx-filter-btn[aria-pressed="true"],.cdx-pet[data-selected="1"]{border-color:var(--cdx-acc);background:var(--cdx-accbg);color:var(--cdx-ink);}
.cdx-status-grp{gap:2px;padding:2px;border-radius:9px;border:1px solid var(--hairline,var(--ag-cs-border,rgba(148,163,184,.18)));}
.cdx-status-btn{padding:3px 9px;border-radius:7px;border:0;background:transparent;color:var(--cdx-sub);font-size:11px;font-weight:600;white-space:nowrap;}.cdx-status-btn:hover{color:var(--cdx-ink);}.cdx-status-btn[aria-pressed="true"]{background:var(--seg-active-bg,var(--cdx-accbg));color:var(--seg-active-ink,var(--cdx-ink));box-shadow:var(--seg-active-shadow,none);}
.cdx-prog-track{height:6px;overflow:hidden;}.cdx-prog-fill{height:100%;width:0%;background:linear-gradient(90deg,var(--cdx-acc),#10b981);transition:width .22s ease;}.cdx-hint{font-size:11px;line-height:1.45;color:var(--cdx-dim);opacity:.9;margin:0;}
.cdx-pets{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;}.cdx-pet{gap:5px;padding:9px 10px;border-radius:11px;color:var(--cdx-ink);text-align:left;}
.cdx-pet:hover{border-color:var(--cdx-acc);}.cdx-pet[data-selected="1"]{box-shadow:inset 0 0 0 1px var(--cdx-accbg);}
.cdx-pet-left,.cdx-entry-left{display:flex;align-items:center;gap:6px;min-width:0;}.cdx-pet-dot{width:10px;height:10px;border-radius:3px;flex-shrink:0;box-shadow:0 0 0 1px var(--cdx-bd),inset 0 1px 0 rgba(255,255,255,.32);}
.cdx-pet-name,.cdx-entry-title{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}.cdx-pet-name{font-size:11.5px;color:var(--cdx-ink);}.cdx-entry-title{font-size:12px;color:var(--cdx-sub);}
.cdx-pet-lv{padding:1px 6px;font-size:10px;font-weight:700;white-space:nowrap;flex-shrink:0;color:var(--cdx-ink);}.cdx-pet-tier{font-size:10.5px;color:var(--cdx-sub);}.cdx-pet-xp{font-size:10px;color:var(--cdx-dim);white-space:nowrap;}
.cdx-bar{height:5px;overflow:hidden;}.cdx-bar-fill{height:100%;transition:width .18s ease;}
.cdx-cats{gap:12px;}.cdx-cat{gap:7px;}.cdx-cat[hidden],.cdx-empty[hidden]{display:none;}.cdx-cat-hdr{padding:0 2px;font-size:12px;font-weight:700;color:var(--cdx-ink);}.cdx-cat-prog{padding:1px 7px;font-size:10.5px;font-weight:600;color:var(--cdx-dim);}
.cdx-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}.cdx-entry{gap:6px;padding:10px 12px;border-radius:11px;transition:.14s ease;}
.cdx-entry[data-discovered="1"]{border-color:rgba(16,185,129,.42);box-shadow:inset 3px 0 0 #10b981;}.cdx-entry[data-discovered="1"] .cdx-entry-title{color:var(--cdx-ink);}
.cdx-entry[data-secret="1"][data-discovered="0"]{border-style:dashed;border-color:rgba(148,127,214,.52);background:linear-gradient(135deg,rgba(148,127,214,.09),rgba(78,111,255,.05));}
.cdx-entry[data-secret="1"][data-discovered="1"]{border-color:rgba(148,127,214,.62);box-shadow:inset 3px 0 0 #947fd6,0 0 12px rgba(148,127,214,.14);}
.cdx-entry-mark{justify-content:center;width:17px;height:17px;border-radius:50%;flex-shrink:0;font-size:10px;font-weight:700;color:var(--cdx-dim);}.cdx-entry[data-discovered="1"] .cdx-entry-mark{background:var(--cdx-okbg);color:#10b981;}.cdx-entry[data-secret="1"][data-discovered="1"] .cdx-entry-mark{background:rgba(148,127,214,.18);color:#947fd6;}
.cdx-entry-pill{font-size:10px;font-weight:600;padding:1px 7px;color:var(--cdx-dim);flex-shrink:0;}.cdx-entry[data-discovered="1"] .cdx-entry-pill{background:var(--cdx-okbg);border-color:rgba(16,185,129,.34);color:var(--cdx-ink);}
.cdx-entry-desc{font-size:11px;line-height:1.48;color:var(--cdx-dim);}.cdx-entry[data-discovered="1"] .cdx-entry-desc{color:var(--cdx-sub);}
.cdx-entry-sps{display:flex;align-items:center;gap:5px;margin-top:auto;padding-top:2px;}.cdx-sp-dot{width:11px;height:11px;border-radius:3.5px;border:1.5px solid transparent;box-sizing:border-box;flex-shrink:0;transition:opacity .14s ease;}
.cdx-sp-dot[data-unlocked="0"]{box-shadow:0 0 0 1px var(--cdx-bd);}.cdx-sp-dot[data-unlocked="1"]{box-shadow:0 0 0 1px var(--cdx-bd),inset 0 1px 0 rgba(255,255,255,.3);}.cdx-sp-dot[data-focus="1"]{outline:1.5px solid var(--cdx-acc);outline-offset:1px;}
.cdx-empty{padding:18px 12px;border-radius:11px;border:1px dashed var(--cdx-bd);color:var(--cdx-dim);font-size:12px;text-align:center;}
.cdx-backdrop{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(9,11,18,.62);}
.cdx-dialog{width:min(740px,calc(100vw - 32px));max-height:min(84vh,760px);border-radius:16px;background:var(--dock-solid,var(--ag-prism-codex-bg,#12151f));color:var(--ink-primary,var(--ag-prism-codex-fg,#e5e7eb));box-shadow:0 24px 64px rgba(0,0,0,.5);overflow:hidden;}
.cdx-dialog-hdr{flex:0 0 auto;padding:14px 18px;border-bottom:1px solid var(--hairline,var(--ag-prism-codex-border,rgba(148,163,184,.2)));}.cdx-dialog-title{font-size:15px;font-weight:700;margin:0;}.cdx-close-btn{justify-content:center;min-width:26px;height:26px;padding:0 9px;color:var(--cdx-ink);font-size:12px;font-weight:600;}
.cdx-dialog-body{flex:1 1 auto;min-height:0;padding:14px 18px 16px;overflow-y:auto;overscroll-behavior:contain;}
@container (max-width:560px){.cdx-pets{grid-template-columns:repeat(2,minmax(0,1fr));}.cdx-grid{grid-template-columns:1fr;}}
`.trim().replace(/\.cdx-/g, '.ag-cs-codex-');

  const styleRefCounts = new WeakMap();
  const activeInstances = new Set();
  const isFn = (v) => typeof v === 'function';
  const cx = (s) => `ag-cs-codex-${s}`;
  const sa = (el, k, v = '') => {
    if (!el?.setAttribute) return;
    if (typeof k === 'object' && k) { for (const [ak, av] of Object.entries(k)) el.setAttribute(ak, String(av)); }
    else el.setAttribute(k, String(v));
  };
  const ra = (el, k) => el?.removeAttribute?.(k);
  const st = (el, o) => { if (el?.style) Object.assign(el.style, o); };
  const clr = (el) => { while (el.firstChild) el.removeChild(el.firstChild); };
  const setHidden = (el, hide) => { if (!el) return; el.hidden = Boolean(hide); hide ? sa(el, 'hidden', '') : ra(el, 'hidden'); };
  const trackInst = (doc, disposeFn) => { const rec = { doc, dispose: disposeFn }; activeInstances.add(rec); return rec; };
  const hasEntryHit = (rec) => Boolean(rec && ((Array.isArray(rec.p) && rec.p.length > 0) || (Number(rec.n) || 0) > 0));

  const resolveBondMod = (win) =>
    G.__agPrismMascotBond || win?.__agPrismMascotBond || G.__agDualMascotRig?.bond || win?.__agDualMascotRig?.bond || null;
  const resolveI18nMod = (win) => G.__agPrismMascotBondI18n || win?.__agPrismMascotBondI18n || null;
  const resolveDocWin = (opts, el) => {
    const doc = opts.doc || el?.ownerDocument || opts.win?.document || (typeof document !== 'undefined' ? document : null);
    return { doc, win: opts.win || doc?.defaultView || (typeof window !== 'undefined' ? window : G) };
  };

  const normalizePetFilter = (pet) => (!pet || pet === 'all' ? null : pet === 'crab' ? 'clawd' : PET_BY_KIND[pet] ? pet : null);
  const normalizeStatusFilter = (s) => (s === 'unlocked' || s === 'locked' ? s : 'all');

  const fbResolveLevel = (xpRaw) => {
    const xp = Math.max(0, Math.floor(Number(xpRaw) || 0));
    let cur = FB_LEVELS[0], next = FB_LEVELS[1] || null;
    for (let i = 0; i < FB_LEVELS.length; i++) if (xp >= FB_LEVELS[i].minXp) { cur = FB_LEVELS[i]; next = FB_LEVELS[i + 1] || null; }
    const nextMinXp = next ? next.minXp : null;
    return { lv: cur.lv, titleKey: cur.titleKey, minXp: cur.minXp, nextMinXp, xp, progress: nextMinXp ? Math.max(0, Math.min(1, (xp - cur.minXp) / (nextMinXp - cur.minXp))) : 1 };
  };

  const fbReadSnapshot = (win) => {
    const pets = Object.fromEntries(PET_KINDS.map((k) => [k, { xp: 0 }])), codex = {};
    try {
      const parsed = JSON.parse((win?.localStorage || (typeof localStorage !== 'undefined' ? localStorage : null))?.getItem?.(STORAGE_KEY) || 'null');
      if (parsed && typeof parsed === 'object') {
        for (const k of PET_KINDS) { const v = Number(parsed.pets?.[k]?.xp); if (Number.isFinite(v) && v > 0) pets[k].xp = Math.floor(v); }
        if (parsed.codex && typeof parsed.codex === 'object') {
          for (const e of FB_CATALOG) {
            const rec = parsed.codex[e.id];
            if (!rec || typeof rec !== 'object') continue;
            const n = Number(rec.n);
            codex[e.id] = { n: Number.isFinite(n) && n > 0 ? Math.floor(n) : 0, p: Array.isArray(rec.p) ? rec.p.filter((x) => PET_BY_KIND[x]) : [] };
          }
        }
      }
    } catch {}
    return { v: 1, pets, codex };
  };

  const getCatalogAndData = (win, snapOverride) => {
    const bondMod = resolveBondMod(win);
    const catalog = Array.isArray(bondMod?.CODEX_CATALOG) && bondMod.CODEX_CATALOG.length ? bondMod.CODEX_CATALOG : FB_CATALOG;
    const rawSnap = snapOverride?.pets && snapOverride?.codex ? snapOverride : (isFn(bondMod?.readSnapshot) ? bondMod.readSnapshot(win) : fbReadSnapshot(win));
    return { catalog, resolveLv: isFn(bondMod?.resolveBondLevel) ? bondMod.resolveBondLevel : fbResolveLevel, pets: rawSnap?.pets || {}, codex: rawSnap?.codex || {} };
  };

  const makeTranslator = (win, getLang, uiText) => (key, fb) => {
    const l = isFn(getLang) ? getLang() : 'en', mod = resolveI18nMod(win);
    if (isFn(mod?.t)) { const v = mod.t(l, key); if (v && v !== key) return v; }
    if (isFn(uiText)) { const u = uiText(l); if (u && typeof u[key] === 'string' && u[key]) return u[key]; }
    return fb || String(key);
  };

  const isShadowRoot = (doc, node) => Boolean(node && node !== doc && node.host && isFn(node.appendChild));
  const resolveShadowRoot = (doc, node) => {
    try { const rn = isFn(node?.getRootNode) ? node.getRootNode() : null; return isShadowRoot(doc, rn) ? rn : null; }
    catch { return null; }
  };

  const findStyleInRoot = (doc, rootTarget) => {
    if (!rootTarget) return null;
    if (rootTarget === doc) return isFn(doc?.getElementById) ? doc.getElementById(STYLE_ID) : null;
    return isFn(rootTarget.querySelector) ? rootTarget.querySelector(`#${STYLE_ID}`) : (Array.isArray(rootTarget.children) ? rootTarget.children.find((c) => c?.id === STYLE_ID) || null : null);
  };

  const ensureStyleInRoot = (doc, rootTarget) => {
    const host = !doc || !rootTarget ? null : (rootTarget !== doc ? rootTarget : doc.head);
    if (!host || !isFn(host.appendChild)) return;
    styleRefCounts.set(rootTarget, (styleRefCounts.get(rootTarget) || 0) + 1);
    if (findStyleInRoot(doc, rootTarget)) return;
    const s = doc.createElement('style');
    s.id = STYLE_ID;
    s.textContent = CODEX_CSS;
    host.appendChild(s);
  };

  const releaseStyleInRoot = (doc, rootTarget, force = false) => {
    if (!rootTarget) return;
    const next = force ? 0 : Math.max(0, (styleRefCounts.get(rootTarget) || 0) - 1);
    if (next > 0) { styleRefCounts.set(rootTarget, next); return; }
    styleRefCounts.delete(rootTarget);
    try { findStyleInRoot(doc, rootTarget)?.remove?.(); } catch {}
  };

  const makeDomHelpers = (doc) => ({
    mk: (tag, cls, txt, attrs) => {
      const el = doc.createElement(tag);
      if (tag === 'button') el.type = 'button';
      if (cls) el.className = cls;
      if (txt !== undefined && txt !== null) el.textContent = String(txt);
      if (attrs) sa(el, attrs);
      return el;
    },
    ap: (p, ...cs) => { for (const c of cs) if (c) p.appendChild(c); return p; },
  });

  const bindFilterClicks = (ui, onAll, onPet, onStatus) => {
    const fns = new Map();
    const bind = (el, fn0) => { if (!el) return; const fn = (ev) => { ev?.stopPropagation?.(); fn0(); }; fns.set(el, fn); el.addEventListener('click', fn); };
    for (const k of PET_KINDS) bind(ui.petCardRefs[k]?.card, () => onPet(k));
    for (const [id] of STATUS_DEFS) bind(ui.statusBtns[id], () => onStatus(id));
    bind(ui.allFilterBtn, onAll);
    return () => { for (const [el, fn] of fns) el.removeEventListener?.('click', fn); };
  };

  const buildCodexContent = ({ doc, win, tr, showHint, showClose, onClose }) => {
    const { mk, ap } = makeDomHelpers(doc);
    const rootEl = mk('div', cx('panel'), null, { 'data-ag-mascot-codex-panel': '1', 'data-ag-mascot-codex-view': '1' });
    const sumCountPill = mk('span', cx('sum-pill'), null, { 'data-ag-codex-summary-count': '1' });
    const allFilterBtn = mk('button', cx('filter-btn'), null, { 'data-ag-codex-filter': 'all' });
    const statusGrp = mk('div', cx('status-grp'), null, { role: 'group' }), statusBtns = {};
    for (const [id] of STATUS_DEFS) {
      const sb = mk('button', cx('status-btn'), null, { 'data-ag-codex-status': id, 'aria-pressed': id === 'all' ? 'true' : 'false' });
      statusBtns[id] = sb;
      ap(statusGrp, sb);
    }

    const closeBtn = showClose && isFn(onClose) ? mk('button', cx('close-btn'), null, { 'data-ag-codex-close': '1' }) : null;
    const progFill = mk('div', cx('prog-fill'));
    const progTrack = ap(mk('div', cx('prog-track'), null, { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'data-ag-codex-progress': '1' }), progFill);
    const hintEl = showHint ? mk('p', cx('hint'), null, { 'data-ag-codex-hint': '1' }) : null;
    const hero = ap(mk('div', cx('hero')), ap(mk('div', cx('toolbar')), ap(mk('div', cx('toolbar-left')), sumCountPill, allFilterBtn), ap(mk('div', cx('toolbar-right')), statusGrp, closeBtn)), progTrack, hintEl);

    const petsRow = mk('div', cx('pets')), petCardRefs = {};
    for (const meta of PET_META) {
      const card = mk('button', cx('pet'), null, { 'data-ag-codex-pet': meta.kind, 'aria-pressed': 'false', 'data-selected': '0' });
      const dot = mk('span', cx('pet-dot'), null, { 'aria-hidden': 'true' });
      st(dot, { background: meta.hex });
      const nm = mk('span', cx('pet-name')), lvEl = mk('span', cx('pet-lv'), null, { 'data-ag-codex-pet-lv': meta.kind });
      const tierName = mk('span'), xpText = mk('span', cx('pet-xp')), barFill = mk('div', cx('bar-fill'));
      st(barFill, { background: meta.hex, width: '0%' });
      ap(petsRow, ap(card, ap(mk('div', cx('pet-top')), ap(mk('div', cx('pet-left')), dot, nm), lvEl), ap(mk('div', cx('pet-tier')), tierName, xpText), ap(mk('div', cx('bar')), barFill)));
      petCardRefs[meta.kind] = { card, nm, lvEl, tierName, xpText, barFill };
    }

    const catsWrap = mk('div', cx('cats')), catRefs = {};
    for (const [cat] of CAT_DEFS) {
      const secEl = mk('div', cx('cat'), null, { 'data-ag-codex-cat': cat });
      const secTitle = mk('span'), secProg = mk('span', cx('cat-prog')), grid = mk('div', cx('grid'));
      ap(catsWrap, ap(secEl, ap(mk('div', cx('cat-hdr')), secTitle, secProg), grid));
      catRefs[cat] = { secEl, secTitle, secProg, grid };
    }

    const emptyEl = mk('div', cx('empty'), null, { 'data-ag-codex-empty': '1' });
    setHidden(emptyEl, true);
    ap(rootEl, hero, petsRow, ap(catsWrap, emptyEl));

    const renderBody = (selectedPet, data, statusRaw = 'all') => {
      const statusFilter = normalizeStatusFilter(statusRaw);
      const { catalog, resolveLv, pets, codex } = data || getCatalogAndData(win);
      if (hintEl) hintEl.textContent = tr('mascotCodexHint', 'Interact with mascots on the composer to earn bond XP.');
      if (closeBtn) { closeBtn.textContent = tr('mascotCodexClose', 'Close'); sa(closeBtn, 'aria-label', closeBtn.textContent); }
      sa(rootEl, { 'data-ag-codex-filter-pet': selectedPet || 'all', 'data-ag-codex-filter-status': statusFilter });
      allFilterBtn.textContent = tr('mascotCodexAllPets', 'All Pets');
      sa(allFilterBtn, 'aria-pressed', selectedPet === null ? 'true' : 'false');

      for (const [id, key, fb] of STATUS_DEFS) {
        const btn = statusBtns[id], on = statusFilter === id;
        btn.textContent = tr(key, fb);
        sa(btn, { 'aria-pressed': on ? 'true' : 'false', 'data-active': on ? '1' : '0' });
      }

      for (const meta of PET_META) {
        const ref = petCardRefs[meta.kind], info = resolveLv(pets[meta.kind]?.xp || 0);
        const lv = info.lv ?? info.level ?? 1, nextMin = info.nextMinXp ?? info.nextXp ?? null, xp = info.xp ?? Number(pets[meta.kind]?.xp || 0);
        const sel = selectedPet === meta.kind;
        sa(ref.card, { 'aria-pressed': sel ? 'true' : 'false', 'data-selected': sel ? '1' : '0' });
        ref.nm.textContent = tr(meta.nameKey, meta.fb);
        ref.lvEl.textContent = `Lv.${lv}`;
        ref.tierName.textContent = tr(info.titleKey || info.key || `mascotBondLv${lv}`, `Lv.${lv}`);
        ref.xpText.textContent = nextMin ? `${xp}/${nextMin}` : `${xp} · ${tr('mascotCodexMax', 'MAX')}`;
        st(ref.barFill, { width: `${Math.round((info.progress || 0) * 100)}%` });
      }

      const stUnlocked = tr('mascotCodexFilterUnlocked', 'Unlocked'), stLocked = tr('mascotCodexFilterLocked', 'Locked');
      let scopeTotal = 0, scopeDiscovered = 0, totalShown = 0;

      for (const [cat, titleKey, fb] of CAT_DEFS) {
        const cRef = catRefs[cat];
        cRef.secTitle.textContent = tr(titleKey, fb);
        clr(cRef.grid);

        const items = catalog.filter((e) => e.cat === cat && (!selectedPet || !Array.isArray(e.species) || e.species.includes(selectedPet)));
        let catDone = 0, catShown = 0;
        for (const e of items) {
          const rec = codex[e.id] || { n: 0, p: [] }, pList = Array.isArray(rec.p) ? rec.p : [], nCount = Number(rec.n) || 0;
          const discovered = selectedPet ? pList.includes(selectedPet) : hasEntryHit(rec);
          if (discovered) { catDone += 1; scopeDiscovered += 1; }
          scopeTotal += 1;
          if ((statusFilter === 'unlocked' && !discovered) || (statusFilter === 'locked' && discovered)) continue;
          catShown += 1;
          totalShown += 1;

          const cardAttrs = { 'data-ag-codex-entry': e.id, 'data-discovered': discovered ? '1' : '0', ...(e.secret ? { 'data-secret': '1' } : null) };
          const isMasked = Boolean(e.secret && !discovered);
          const titleTxt = isMasked ? `??? · ${tr('mascotCodexSecret', 'Secret')}` : tr(e.titleKey || `mc_${e.id}_t`, e.id);
          const pillTxt = discovered ? (selectedPet ? '✓' : nCount > 0 ? `×${nCount}` : '✓') : `+${e.xp ?? e.firstXp ?? 0} XP`;
          const top = ap(mk('div', cx('entry-top')), ap(mk('div', cx('entry-left')), mk('span', cx('entry-mark'), discovered ? '✓' : e.secret ? '?' : '•'), mk('span', cx('entry-title'), titleTxt)), mk('span', cx('entry-pill'), pillTxt));
          const descTxt = isMasked ? tr('mc_chroma_cat_clue', 'A certain purple cat hides a secret…') : tr(e.hintKey || `mc_${e.id}_h`, '');
          const spRow = mk('div', cx('entry-sps'));
          for (const sp of (Array.isArray(e.species) && e.species.length ? e.species : PET_KINDS)) {
            const meta = PET_BY_KIND[sp];
            if (!meta) continue;
            const hasSp = pList.includes(sp), tip = `${tr(meta.nameKey, meta.fb)}: ${hasSp ? stUnlocked : stLocked}`;
            const spDot = mk('span', cx('sp-dot'), null, { 'data-ag-codex-entry-sp': sp, 'data-unlocked': hasSp ? '1' : '0', title: tip, 'aria-label': tip, ...(selectedPet === sp ? { 'data-focus': '1' } : null) });
            st(spDot, { background: hasSp ? meta.hex : 'transparent', borderColor: hasSp ? meta.hex : (meta.ring || meta.hex), opacity: hasSp ? '1' : '0.58' });
            ap(spRow, spDot);
          }
          ap(cRef.grid, ap(mk('div', cx('entry'), null, cardAttrs), top, mk('div', cx('entry-desc'), descTxt), spRow));
        }

        setHidden(cRef.secEl, catShown === 0);
        cRef.secProg.textContent = `${statusFilter === 'all' ? catDone : catShown}/${items.length}`;
      }

      const pct = scopeTotal > 0 ? Math.round((scopeDiscovered / scopeTotal) * 100) : 0;
      sumCountPill.textContent = `${scopeDiscovered}/${scopeTotal}`;
      sa(progTrack, 'aria-valuenow', pct);
      st(progFill, { width: `${pct}%` });
      emptyEl.textContent = tr('mascotCodexEmpty', 'No entries match this filter');
      setHidden(emptyEl, totalShown > 0);
      return { visibleDiscovered: scopeDiscovered, visibleTotal: scopeTotal, shownCount: totalShown };
    };

    return { rootEl, allFilterBtn, statusBtns, closeBtn, petCardRefs, renderBody };
  };

  function mountCodexPanel(opts = {}) {
    const container = opts.container || opts.inlineHost || null;
    const { doc, win } = resolveDocWin(opts, container);
    if (!doc || !container) return null;

    const styleRoots = new Set();
    const attachRoot = (r) => { if (!r || styleRoots.has(r)) return false; styleRoots.add(r); ensureStyleInRoot(doc, r); return true; };
    const attachShadowRoot = (sr) => (isShadowRoot(doc, sr) ? attachRoot(sr) : false);
    attachRoot(doc);
    attachShadowRoot(isShadowRoot(doc, opts.shadowRoot) ? opts.shadowRoot : resolveShadowRoot(doc, container));

    const tr = makeTranslator(win, opts.getLang, opts.uiText);
    const ui = buildCodexContent({ doc, win, tr, showHint: opts.showHint !== false, showClose: opts.showClose !== false && isFn(opts.onClose), onClose: opts.onClose });
    container.appendChild(ui.rootEl);

    let selectedPet = normalizePetFilter(opts.selectedPet), statusFilter = normalizeStatusFilter(opts.statusFilter), disposed = false;
    const sync = (snap) => { if (!disposed) ui.renderBody(selectedPet, snap ? getCatalogAndData(win, snap) : undefined, statusFilter); };
    const setSelectedPet = (pet) => { if (!disposed) { selectedPet = normalizePetFilter(pet); sync(); } return selectedPet; };
    const setStatusFilter = (s) => { if (!disposed) { statusFilter = normalizeStatusFilter(s); sync(); } return statusFilter; };
    const onBondUpdated = (ev) => sync(ev?.detail?.snapshot);
    const onCloseClick = (ev) => { ev?.stopPropagation?.(); try { opts.onClose?.(); } catch {} };
    const unbindFilters = bindFilterClicks(ui, () => { selectedPet = null; sync(); }, (k) => { selectedPet = selectedPet === k ? null : k; sync(); }, (s) => { statusFilter = normalizeStatusFilter(s); sync(); });

    ui.closeBtn?.addEventListener('click', onCloseClick);
    win?.addEventListener?.(EVENT_NAME, onBondUpdated);

    const disposePanel = () => {
      if (disposed) return;
      disposed = true;
      activeInstances.delete(record);
      try { win?.removeEventListener?.(EVENT_NAME, onBondUpdated); } catch {}
      unbindFilters();
      ui.closeBtn?.removeEventListener?.('click', onCloseClick);
      clr(ui.rootEl);
      ui.rootEl.remove?.();
      for (const r of styleRoots) releaseStyleInRoot(doc, r);
      styleRoots.clear();
    };

    const record = trackInst(doc, disposePanel);
    sync();
    return { el: ui.rootEl, sync, attachShadowRoot, getSelectedPet: () => selectedPet, setSelectedPet, getStatusFilter: () => statusFilter, setStatusFilter, dispose: disposePanel };
  }

  function openCodex(opts = {}) {
    const inlineTarget = opts.container || opts.inlineHost || null;
    const { doc, win } = resolveDocWin(opts, inlineTarget);
    if (!doc) return { ok: false, close() {}, dispose() {}, panel: null };

    const tr = makeTranslator(win, opts.getLang, opts.uiText);
    const titleText = opts.title || tr('mascotCodexTitle', 'Mascot Bond & Codex');
    const closeText = tr('mascotCodexClose', 'Close');
    const shared = { doc, win, shadowRoot: opts.shadowRoot, getLang: opts.getLang, uiText: opts.uiText, selectedPet: opts.selectedPet, statusFilter: opts.statusFilter };

    // Mode 1: Host-provided modal callback (e.g. Prism Dock ctx.openModal)
    if (isFn(opts.openModal)) {
      const contentEl = doc.createElement('div');
      contentEl.className = cx('modal-body');
      sa(contentEl, 'data-ag-mascot-codex-modal', '1');
      const panel = mountCodexPanel({ ...shared, container: contentEl, showClose: false });
      let modalHandle = null, closed = false;
      const cleanup = (triggerClose) => {
        if (closed) return;
        closed = true;
        activeInstances.delete(record);
        if (triggerClose && isFn(modalHandle?.close)) { const mh = modalHandle; modalHandle = null; try { mh.close(); } catch {} }
        panel?.dispose?.();
        contentEl.remove?.();
        try { opts.onClose?.(); } catch {}
      };
      const record = trackInst(doc, () => cleanup(true));
      modalHandle = opts.openModal({
        title: titleText, wide: true, content: contentEl,
        actions: [{ label: closeText, variant: 'primary', onClick: (c) => (isFn(c) ? c(true) : cleanup(true)) }],
        onClose: () => cleanup(false), onCancel: () => cleanup(false),
      });
      if (!closed) { const postShadow = resolveShadowRoot(doc, contentEl); if (postShadow) panel?.attachShadowRoot?.(postShadow); }
      return { ok: true, mode: 'modal-callback', close: () => cleanup(true), dispose: () => cleanup(true), panel, modalHandle };
    }

    // Mode 2: Inline container mount
    if (inlineTarget) {
      if (inlineTarget.hidden) setHidden(inlineTarget, false);
      let closed = false, panel = null;
      const cleanup = () => { if (closed) return; closed = true; activeInstances.delete(record); panel?.dispose?.(); try { opts.onClose?.(); } catch {} };
      panel = mountCodexPanel({ ...shared, container: inlineTarget, onClose: cleanup, showClose: opts.showClose });
      const record = trackInst(doc, cleanup);
      return { ok: true, mode: 'inline', close: cleanup, dispose: cleanup, panel };
    }

    // Mode 3: Standalone accessible dialog shell on doc.body
    const hostParent = doc.body || doc.documentElement;
    if (!hostParent) return { ok: false, close() {}, dispose() {}, panel: null };
    ensureStyleInRoot(doc, doc);
    const { mk, ap } = makeDomHelpers(doc);
    const overlay = mk('div', cx('backdrop'), null, { 'data-ag-mascot-codex-modal': '1' });
    const dialog = mk('div', cx('dialog'), null, { role: 'dialog', 'aria-modal': 'true', 'aria-label': titleText });
    const closeBtn = mk('button', cx('close-btn'), '×', { 'data-ag-codex-modal-close': '1', 'aria-label': closeText });
    const bodyEl = mk('div', cx('dialog-body'));
    ap(hostParent, ap(overlay, ap(dialog, ap(mk('div', cx('dialog-hdr')), mk('h3', cx('dialog-title'), titleText), closeBtn), bodyEl)));

    const panel = mountCodexPanel({ ...shared, container: bodyEl, showClose: false });
    let closed = false;
    const keyTarget = isFn(doc.addEventListener) ? doc : win;
    const dialogEvs = [
      [overlay, 'click', (ev) => { if (!ev || ev.target === overlay) closeDialog(); }],
      [closeBtn, 'click', (ev) => { ev?.stopPropagation?.(); closeDialog(); }],
      [keyTarget, 'keydown', (ev) => { if (ev && (ev.key === 'Escape' || ev.code === 'Escape')) { ev.preventDefault?.(); closeDialog(); } }],
    ];
    for (const [t, ev, fn] of dialogEvs) t?.addEventListener?.(ev, fn);

    function closeDialog() {
      if (closed) return;
      closed = true;
      activeInstances.delete(record);
      for (const [t, ev, fn] of dialogEvs) t?.removeEventListener?.(ev, fn);
      panel?.dispose?.();
      overlay.remove?.();
      releaseStyleInRoot(doc, doc);
      try { opts.onClose?.(); } catch {}
    }

    const record = trackInst(doc, closeDialog);
    return { ok: true, mode: 'dialog', el: overlay, dialog, close: closeDialog, dispose: closeDialog, panel };
  }

  function attachToStage({ doc, win, view, hdrRight, api, getLang, uiText }) {
    if (!doc || !view || !hdrRight) return null;
    const stageShadow = resolveShadowRoot(doc, view);
    ensureStyleInRoot(doc, doc);
    if (stageShadow) ensureStyleInRoot(doc, stageShadow);

    const { mk, ap } = makeDomHelpers(doc);
    const q = (sel) => (isFn(view.querySelector) ? view.querySelector(sel) : null);
    const qa = (sel) => (isFn(view.querySelectorAll) ? view.querySelectorAll(sel) : []);

    const stageEls = ['[data-ag-stage-frame="1"]', '[data-ag-stage-dock="1"]', '[data-ag-stage-presets="1"]'].map(q).filter(Boolean);
    const hintEl = q('[data-ag-stage-hint="1"]');
    const savedVis = new Map(stageEls.map((el) => [el, {
      h: Boolean(el.hidden), ha: Boolean(el.hasAttribute?.('hidden')), hv: el.getAttribute?.('hidden') ?? '',
      d: el.style?.getPropertyValue?.('display') || el.style?.display || '', p: el.style?.getPropertyPriority?.('display') || '',
    }]));

    const tr = makeTranslator(win, getLang, uiText);
    const toggleBtn = mk('button', cx('toggle'), null, { 'data-ag-stage-codex-toggle': '1', 'aria-pressed': 'false', 'data-active': '0' });
    hdrRight.insertBefore ? hdrRight.insertBefore(toggleBtn, hdrRight.firstChild || null) : ap(hdrRight, toggleBtn);

    const lvBadges = {};
    for (const meta of PET_META) {
      const btn = q(`button[data-ag-stage-slot="${meta.slot}"]`) || [...qa('button[data-ag-stage-slot]')].find((b) => b.getAttribute?.('data-ag-stage-slot') === meta.slot);
      if (btn) lvBadges[meta.kind] = ap(btn, mk('span', 'ag-cs-bond-lv-pill', 'Lv.1', { 'data-ag-mascot-bond-lv': meta.kind, 'data-lv': '1' })).children[btn.children.length - 1];
    }

    const ui = buildCodexContent({ doc, win, tr, showHint: false, showClose: false });
    const codexView = ui.rootEl;
    codexView.className = cx('view');
    setHidden(codexView, true);
    st(codexView, { display: 'none' });
    ap(view, codexView);

    let mode = 'stage', selectedPet = null, statusFilter = 'all', listening = false, pausedByCodex = false, disposed = false;

    const syncCodex = (snapOverride) => {
      if (disposed) return;
      const data = getCatalogAndData(win, snapOverride), { catalog, resolveLv, pets, codex } = data;
      const done = catalog.filter((e) => hasEntryHit(codex[e.id])).length;
      sa(toggleBtn, { 'data-mode': mode, 'data-active': mode === 'codex' ? '1' : '0', 'aria-pressed': mode === 'codex' ? 'true' : 'false' });
      toggleBtn.textContent = mode === 'codex' ? `← ${tr('mascotCodexBack', 'Back to Stage')}` : `${tr('mascotCodexBtn', 'Bond Codex')} ${done}/${catalog.length}`;

      for (const k of PET_KINDS) {
        const badge = lvBadges[k];
        if (!badge) continue;
        const lv = resolveLv(pets[k]?.xp || 0).lv ?? 1;
        badge.textContent = `Lv.${lv}`;
        sa(badge, 'data-lv', lv);
      }
      sa(view, 'data-ag-stage-mode', mode);
      if (mode !== 'codex') return;
      if (hintEl) hintEl.textContent = tr('mascotCodexHint', 'Interact with mascots on the composer to earn bond XP.');
      ui.renderBody(selectedPet, data, statusFilter);
    };

    const setMode = (nextMode, fromClose = false) => {
      if (disposed) return;
      const target = nextMode === 'codex' ? 'codex' : 'stage';
      if (mode === target && !fromClose) return;
      mode = target;
      const isCodex = mode === 'codex';
      for (const el of stageEls) {
        const orig = savedVis.get(el);
        if (isCodex) { setHidden(el, true); st(el, { display: 'none' }); }
        else if (orig) {
          el.hidden = orig.h;
          orig.ha ? sa(el, 'hidden', orig.hv) : ra(el, 'hidden');
          if (el.style) isFn(el.style.setProperty) ? el.style.setProperty('display', orig.d, orig.p) : (el.style.display = orig.d);
        }
      }
      setHidden(codexView, !isCodex);
      st(codexView, { display: isCodex ? 'flex' : 'none' });
      if (isCodex) { if (!fromClose && !pausedByCodex) { api?.setPaused?.(true); pausedByCodex = true; } }
      else if (pausedByCodex) { pausedByCodex = false; api?.setPaused?.(false); api?.sync?.(); }
      syncCodex();
    };

    const onBondUpdated = (ev) => syncCodex(ev?.detail?.snapshot);
    const onToggleClick = (ev) => { ev?.stopPropagation?.(); setMode(mode === 'codex' ? 'stage' : 'codex'); };
    const unbindFilters = bindFilterClicks(ui, () => { selectedPet = null; syncCodex(); }, (k) => { selectedPet = selectedPet === k ? null : k; syncCodex(); }, (s) => { statusFilter = normalizeStatusFilter(s); syncCodex(); });
    toggleBtn.addEventListener('click', onToggleClick);

    const onOpen = () => { if (disposed) return; if (!listening && isFn(win?.addEventListener)) { win.addEventListener(EVENT_NAME, onBondUpdated); listening = true; } setMode('stage', true); };
    const onClose = () => { if (listening && isFn(win?.removeEventListener)) { win.removeEventListener(EVENT_NAME, onBondUpdated); listening = false; } selectedPet = null; statusFilter = 'all'; setMode('stage', true); };
    const disposeCtrl = () => {
      if (disposed) return;
      onClose();
      disposed = true;
      activeInstances.delete(record);
      toggleBtn.removeEventListener?.('click', onToggleClick);
      unbindFilters();
      toggleBtn.remove?.();
      codexView.remove?.();
      for (const b of Object.values(lvBadges)) b?.remove?.();
      releaseStyleInRoot(doc, doc);
      if (stageShadow) releaseStyleInRoot(doc, stageShadow);
    };

    const record = trackInst(doc, disposeCtrl);
    syncCodex();
    return { sync: syncCodex, onOpen, onClose, dispose: disposeCtrl, getMode: () => mode };
  }

  function dispose(doc) {
    const targetDoc = doc || (typeof document !== 'undefined' ? document : null);
    for (const inst of [...activeInstances]) { if (!doc || inst.doc === targetDoc) try { inst.dispose(); } catch {} }
    try { targetDoc?.querySelectorAll?.('[data-ag-mascot-codex-modal="1"]')?.forEach?.((n) => n.remove?.()); } catch {}
    if (targetDoc) releaseStyleInRoot(targetDoc, targetDoc, true);
  }

  return { STYLE_ID, STORAGE_KEY, EVENT_NAME, PET_META, attachToStage, mountCodexPanel, openCodex, dispose };
});
