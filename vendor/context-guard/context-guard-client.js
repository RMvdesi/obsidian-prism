// Obsidian Prism Channel 23 — Context Auto-Compact, Reading Scroll Shield & /clear Clean Restart
// Default-off on-demand channel: 0 B when disabled, 0 HTML-sink writes, 0 prototype pollution, 9 locales.
(function (root, factory) {
  const api = factory(root);
  if (root) root.__agPrismContextGuardFactory = api;
  if (typeof window !== 'undefined' && window && window !== root) window.__agPrismContextGuardFactory = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function (G) {
  'use strict';

  const OWNER_KEY = '__agSessionGuardOwner', STANDALONE_KEY = '__agSessionGuard', OWNER_TAG = 'obsidian-prism';
  const COMPACT_CMD = '/compact', AUTO_SEND_COOLDOWN_MS = 120000;
  const THRESHOLDS = Object.freeze(['off', '75', '80', '85', '90']);
  const SCROLL_NAV_KEYS = new Set(['PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'Home', 'End', ' ']);
  const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const SIDE_PANEL_SEL = '[data-side-panel-focus-scope="true"], [data-testid="side-question-panel"]';
  const BUBBLE_SEL = '[data-testid="user-message-bubble"], [data-testid="planner-response-text"], [data-testid="agent-response"]';
  const LOCALE_MAP = Object.freeze({ 'zh-cn': 0, 'zh-sg': 0, zh: 0, 'zh-tw': 1, 'zh-hk': 1, 'zh-mo': 1, 'zh-hant': 1, en: 2, ja: 3, ko: 4, es: 5, fr: 6, de: 7, tr: 8 });

  const COPY = Object.freeze({
    title: ['自动压缩', '自動壓縮', 'Auto-Compact', '自動圧縮', '자동 압축', 'Autocompactar', 'Auto-compaction', 'Auto-Kompakt', 'Oto Sikistir'],
    titleTip: [
      '达到阈值后空闲静默 /compact，并锁住阅读位置',
      '達到閾值後空閒靜默 /compact，並鎖住閱讀位置',
      'Silently runs /compact when idle without scrolling away',
      '閾値到達時に待機中で閲覧位置を保ち自動 /compact',
      '임계치 도달 시 유휴 상태에서 위치 고정 자동 /compact',
      'Ejecuta /compact en silencio sin mover tu lectura',
      'Lance /compact en silence sans deplacer votre lecture',
      'Lautloses /compact im Leerlauf ohne Wegscrollen',
      'Bosta iken okuma konumunu bozmadan sessiz /compact',
    ],
    off: ['关闭', '關閉', 'Off', 'オフ', '끄기', 'Apagado', 'Desactive', 'Aus', 'Kapali'],
    clearBtn: ['轻量重开', '輕量重開', 'Clean Restart', '軽量リスタート', '가볍게 재시작', 'Reinicio limpio', 'Reprise legere', 'Neustart', 'Temiz Baslat'],
    clearTip: [
      '带脱敏要点同项目开 0% 新会话（或敲 /clear）',
      '帶脫敏要點同專案開 0% 新會話（或敲 /clear）',
      'Fresh 0% same-project session with redacted brief (/clear)',
      '同プロジェクトで要約引継ぎ 0% 新規会話 (/clear)',
      '같은 프로젝트 민감정보 제거 요약 0% 새 대화 (/clear)',
      'Nueva sesion 0% en el mismo proyecto con resumen (/clear)',
      'Nouvelle session 0% meme projet avec resume (/clear)',
      'Neue 0%-Sitzung im selben Projekt mit Kurzfassung (/clear)',
      'Ayni projede temiz ozetle %0 yeni oturum (/clear)',
    ],
    briefHead: ['【轻量重开】', '【輕量重開】', '[Clean Restart]', '【軽量再開】', '[재시작 요약]', '[Reinicio]', '[Reprise]', '[Neustart]', '[Temiz Ozet]'],
    briefGoal: ['目标', '目標', 'Goal', '目標', '목표', 'Objetivo', 'Objectif', 'Ziel', 'Hedef'],
    briefLatest: ['进展', '進展', 'Latest', '最新', '최근', 'Ultimo', 'Dernier', 'Stand', 'Son'],
    briefNext: ['焦点', '焦點', 'Next', '焦点', '초점', 'Foco', 'Focus', 'Fokus', 'Odak'],
    briefTail: ['请直接继续。', '請直接繼續。', 'Continue directly.', 'そのまま続行してください。', '바로 이어서 진행해 주세요.', 'Continua.', 'Continuez.', 'Bitte fortfahren.', 'Devam edin.'],
  });

  const CARD_CSS =
    '.ag-pcg-sec{grid-column:2;margin-top:8px;padding-top:8px;border-top:1px solid var(--d,rgba(148,163,184,.18));display:flex;flex-direction:column;gap:6px;font-family:var(--ui,system-ui,sans-serif);}\n' +
    '.ag-pcg-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;line-height:1.2;color:var(--mu,#94a3b8);}\n' +
    '.ag-pcg-lbl{font-weight:600;color:var(--f,#eef1f7);}\n' +
    '.ag-pcg-clr{border:1px solid var(--d,rgba(148,163,184,.24));background:var(--ct,rgba(148,163,184,.1));color:var(--f,#eef1f7);border-radius:6px;padding:2px 7px;font-size:10.5px;font-weight:500;cursor:pointer;}\n' +
    '.ag-pcg-clr:hover,.ag-pcg-btn:hover{border-color:var(--ac,#3186ff);color:var(--f,#eef1f7);}\n' +
    '.ag-pcg-seg{display:flex;align-items:center;gap:4px;flex-wrap:wrap;}\n' +
    '.ag-pcg-btn{flex:1 1 auto;min-width:34px;border:1px solid var(--d,rgba(148,163,184,.22));background:var(--ct,rgba(148,163,184,.08));color:var(--mu,#94a3b8);border-radius:6px;padding:3px 6px;font-size:10.5px;font-weight:500;cursor:pointer;text-align:center;}\n' +
    '.ag-pcg-btn[aria-pressed="true"]{background:var(--sl,rgba(49,134,255,.18));color:var(--f,#eef1f7);border-color:var(--ac,#3186ff);font-weight:600;}';

  const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const safe = (fn) => { try { return fn(); } catch {} };
  const ga = (el, k) => el?.getAttribute?.(k);
  const sa = (el, k, v) => el?.setAttribute?.(k, v);
  const q = (el, s) => el?.querySelector?.(s) || null;
  const qa = (el, s) => Array.from(el?.querySelectorAll?.(s) || []);
  const numOpt = (v, min, def) => (Number.isFinite(Number(v)) ? Math.max(min, Number(v)) : def);
  const tCopy = (k, i) => (COPY[k] ? COPY[k][i] || COPY[k][2] || '' : '');
  const normTh = (raw) => { const s = String(raw ?? '80').trim().toLowerCase(); return THRESHOLDS.includes(s) ? s : '80'; };

  function resolveLocaleIdx(rawLang, doc, win) {
    const raw = String(
      (rawLang && rawLang !== 'auto' ? rawLang : '') ||
      ga(doc?.documentElement, 'data-ag-cs-lang') || ga(doc?.documentElement, 'data-ag-prism-lang') ||
      win?.navigator?.language || 'en'
    ).trim().toLowerCase().replace(/_/g, '-');
    if (hasOwn(LOCALE_MAP, raw)) return LOCALE_MAP[raw];
    if (/^zh-(tw|hk|mo|hant)/.test(raw)) return 1;
    if (/^zh|^yue/.test(raw)) return 0;
    const base = raw.split('-')[0];
    return hasOwn(LOCALE_MAP, base) ? LOCALE_MAP[base] : 2;
  }

  function markNoTranslate(el) {
    if (!el || typeof el.setAttribute !== 'function') return el;
    for (const [k, v] of [['data-ag-prism-cg-owned', '1'], ['data-ag-no-i18n', '1'], ['translate', 'no'], ['data-no-translate', 'true'], ['data-ag-localization-skip', 'true'], ['data-antigravity-zh-skip', '1']]) {
      el.setAttribute(k, v);
    }
    return el;
  }

  function redactText(input) {
    return String(input || '')
      .replace(/```[\s\S]*?```/g, ' [code] ')
      .replace(/-----BEGIN [A-Z0-9 ]+PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]+PRIVATE KEY-----/g, '[REDACTED_KEY]')
      .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{12,}/gi, 'Bearer [REDACTED]')
      .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[REDACTED_JWT]')
      .replace(/\b(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{25,}|AKIA[0-9A-Z]{16})\b/g, '[REDACTED_TOKEN]')
      .replace(/\s+/g, ' ').trim();
  }

  function parseClearCommand(raw) {
    const m = /^\/clear(?:\s+([\s\S]+))?$/i.exec(String(raw || '').replace(/\u200B/g, '').trim());
    if (!m) return null;
    const arg = String(m[1] || '').trim();
    if (!arg || arg.toLowerCase() === 'keep') return { mode: 'keep', focus: '' };
    if (/^(?:blank|empty|fresh)$/i.test(arg)) return { mode: 'blank', focus: '' };
    return { mode: 'keep', focus: arg.slice(0, 240) };
  }

  function findProtoDesc(obj, prop) {
    for (let c = obj ? Object.getPrototypeOf(obj) : null; c; c = Object.getPrototypeOf(c)) {
      const d = Object.getOwnPropertyDescriptor(c, prop);
      if (d) return d;
    }
    return null;
  }

  function isEditableTarget(t) {
    if (!t || typeof t !== 'object') return false;
    const tag = String(t.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' ||
      Boolean(t.isContentEditable || ga(t, 'contenteditable') === 'true' || t.closest?.('[contenteditable="true"], [data-lexical-editor="true"]'));
  }

  const inSidePanel = (n) => Boolean(n?.closest?.(SIDE_PANEL_SEL));
  const isClickable = (b) => Boolean(b && !inSidePanel(b) && !b.disabled && !b.hasAttribute?.('disabled') && ga(b, 'aria-disabled') !== 'true' && typeof b.click === 'function');

  function createContextGuardController(options = {}) {
    const win = options.win || G;
    const doc = options.doc || win?.document || null;
    const nowFn = typeof options.now === 'function' ? options.now : () => Date.now();
    const storage = options.storage !== undefined ? options.storage : safe(() => win?.sessionStorage || null);
    const PENDING_CLEAR_KEY = 'agPrism.pendingCleanRestart.v1';

    let cfg = { enabled: options.enabled !== undefined ? Boolean(options.enabled) : true, threshold: normTh(options.compactThreshold ?? '80'), lang: String(options.lang || 'auto') };
    let destroyed = false, blurred = false, pollTimer = null, silentTimer = null, clearFillTimer = null;
    const slashTimers = new Set(), listeners = [], sessionState = new Map(), canceledSessions = new Set();
    let activeShield = null, lastUserScrollAtMs = 0, lastSnapshot = null;
    let activeCardRoot = null, cardSectionEl = null, cardStyleEl = null, domBusUnsub = null;

    const getSess = (cid) => {
      const k = cid || 'default-session';
      let s = sessionState.get(k);
      if (!s) { s = { autoSentAtPct: null, lastAutoSentAtMs: 0, lastCompactedCount: 0, lowDropStreak: 0 }; sessionState.set(k, s); }
      return s;
    };

    safe(() => {
      if (win && cfg.enabled) {
        win[OWNER_KEY] = OWNER_TAG;
        if (typeof win[STANDALONE_KEY]?.destroy === 'function') win[STANDALONE_KEY].destroy();
      }
    });

    const addL = (t, ev, fn, opts) => {
      if (!t || typeof t.addEventListener !== 'function') return;
      t.addEventListener(ev, fn, opts);
      listeners.push(() => t.removeEventListener?.(ev, fn, opts));
    };

    const isHibernated = () => Boolean(blurred || doc?.hidden || ga(doc?.documentElement, 'data-ag-cs-win-blur') === '1');
    const getPulseHost = () => doc?.getElementById?.('ag-prism-pulse-bar') || q(doc, '[data-ag-prism-pulse-bar="true"], #ag-pulse-status-bar, [data-ag-pulse-bar="true"]');
    const findConvView = () => q(doc, '[data-testid="conversation-view"][data-active="true"], [data-testid="conversation-view"][data-focused="true"]') || q(doc, '[data-testid="conversation-view"]');
    const countConvBubbles = () => qa(findConvView() || doc, BUBBLE_SEL).length;

    const detectCascadeId = () => safe(() => {
      const cv = findConvView();
      const cid = ga(cv, 'data-cascade-id') || ga(cv?.closest?.('[data-cascade-id]'), 'data-cascade-id') || '';
      if (cid && GUID_RE.test(cid.trim())) return cid.trim().toLowerCase();
      const m = String(win?.location?.pathname || '').match(/\/c\/([0-9a-f-]{36})/i);
      return m && m[1] ? m[1].toLowerCase() : 'default-session';
    }) || 'default-session';

    const isStreaming = () => Boolean(q(doc, '[data-testid="agent-input-box"] [data-testid="input-cancel-button"], [data-testid="agent-input-box"] [data-testid="stop-button"], [data-testid="stop-button"], [data-testid="cancel-button"]'));

    const findComposer = () => {
      const edSel = '[data-lexical-editor="true"], [contenteditable="true"], textarea';
      for (const box of qa(doc, '[data-testid="agent-input-box"], .surface-composer-card')) {
        if (!box || inSidePanel(box)) continue;
        const ed = qa(box, edSel).find((el) => el && !inSidePanel(el));
        if (ed) return ed;
      }
      return qa(doc, edSel).find((el) => el && !inSidePanel(el)) || null;
    };

    const readDraft = () => {
      const ed = findComposer();
      if (!ed) return '';
      const tag = String(ed.tagName || '').toUpperCase();
      return String((tag === 'TEXTAREA' || tag === 'INPUT' ? ed.value : ed.textContent) || '').replace(/\u200B/g, '').trim();
    };

    const releaseShield = () => { if (activeShield) { safe(() => activeShield.release()); activeShield = null; } };

    const engageScrollShield = () => {
      releaseShield();
      const vp = q(findConvView(), '[data-testid="autoscroll-viewport"]') || q(doc, '[data-testid="autoscroll-viewport"]');
      if (!vp || vp.isConnected === false) return { active: false, release() {} };

      const shieldMs = numOpt(options.scrollShieldMs, 50, 2800), maxMs = numOpt(options.scrollShieldMaxMs, shieldMs, 14000);
      const startCid = lastSnapshot?.cascadeId || detectCascadeId();
      const hadTop = hasOwn(vp, 'scrollTop'), ownTop = hadTop ? Object.getOwnPropertyDescriptor(vp, 'scrollTop') : null;
      const protoTop = findProtoDesc(vp, 'scrollTop');
      const desc = protoTop?.get && protoTop?.set ? protoTop : (ownTop?.get && ownTop?.set ? ownTop : null);
      let rawTop = desc ? 0 : (Number(vp.scrollTop) || 0);
      const getTop = desc ? () => Number(desc.get.call(vp)) || 0 : () => rawTop;
      const setTop = desc ? (v) => safe(() => desc.set.call(vp, v)) : (v) => { rawTop = Math.max(0, Number(v) || 0); };

      let pinned = getTop(), intentUntil = 0, dy = 0, drag = false, rel = false, sawSt = false, relT = null, topOv = false;
      const t0 = nowFn(), sL = [], ovs = [];
      const isIntent = () => drag || nowFn() <= intentUntil;
      const mark = (ms = 400) => { intentUntil = Math.max(intentUntil, nowFn() + ms); };
      const handle = { active: true, release: () => {} };

      const release = () => {
        if (rel) return;
        rel = true; handle.active = false;
        if (relT) { clearTimeout(relT); relT = null; }
        while (sL.length) safe(() => sL.pop()());
        if (topOv) {
          safe(() => {
            if (!hadTop) delete vp.scrollTop;
            else if (ownTop) Object.defineProperty(vp, 'scrollTop', 'value' in ownTop ? { ...ownTop, value: getTop() } : ownTop);
          });
          topOv = false;
        }
        while (ovs.length) {
          const it = ovs.pop();
          safe(() => { if (!it.had) delete vp[it.n]; else if (it.d) Object.defineProperty(vp, it.n, it.d); });
        }
        if (activeShield === handle) activeShield = null;
      };
      handle.release = release;

      safe(() => {
        if (!hadTop || ownTop?.configurable !== false) {
          Object.defineProperty(vp, 'scrollTop', { configurable: true, enumerable: Boolean(ownTop?.enumerable), get: () => getTop(), set: () => {} });
          topOv = true;
        }
      });
      for (const n of ['scrollTo', 'scroll', 'scrollBy']) {
        safe(() => {
          const had = hasOwn(vp, n), d = had ? Object.getOwnPropertyDescriptor(vp, n) : null;
          if (!had || d?.configurable !== false) {
            Object.defineProperty(vp, n, { configurable: true, writable: true, enumerable: Boolean(d?.enumerable), value: () => {} });
            ovs.push({ n, had, d });
          }
        });
      }

      const addSL = (t, ev, fn, o) => { if (t?.addEventListener) { t.addEventListener(ev, fn, o); sL.push(() => t.removeEventListener?.(ev, fn, o)); } };
      const onW = (ev) => { dy = Number(ev?.deltaY) || 0; lastUserScrollAtMs = nowFn(); mark(420); };
      const onT = () => { dy = 0; lastUserScrollAtMs = nowFn(); mark(480); };
      addSL(vp, 'wheel', onW, { passive: true, capture: true });
      addSL(doc, 'wheel', onW, { passive: true, capture: true });
      addSL(vp, 'touchstart', onT, { passive: true });
      addSL(vp, 'touchmove', onT, { passive: true });
      addSL(doc, 'pointerdown', (ev) => {
        if (ev?.target?.closest?.('[data-testid="conversation-row-sidebar"]')) { release(); return; }
        const btn = ev?.target?.closest?.('button');
        if (btn && /scroll.?to.?bottom|滚动到底部|回到最新/i.test(`${ga(btn, 'aria-label') || ''} ${ga(btn, 'data-testid') || ''} ${btn.textContent || ''}`)) { release(); return; }
        if (ev?.target === vp || vp.contains?.(ev?.target)) { drag = true; mark(450); }
      }, true);
      addSL(doc, 'pointermove', (ev) => { if (drag && (ev?.buttons === undefined || ev.buttons > 0)) mark(350); }, true);
      addSL(doc, 'pointerup', () => { if (drag) { drag = false; mark(220); } }, true);
      addSL(doc, 'pointercancel', () => { drag = false; }, true);
      addSL(doc, 'keydown', (ev) => {
        if (!ev || !SCROLL_NAV_KEYS.has(ev.key) || isEditableTarget(ev.target)) return;
        dy = ev.key === 'ArrowUp' || ev.key === 'PageUp' || ev.key === 'Home' ? -1 : 1;
        lastUserScrollAtMs = nowFn(); mark(380);
      }, true);
      addSL(vp, 'scroll', () => {
        if (rel || destroyed) return;
        const cur = getTop();
        if ((!isIntent() || (dy < 0 && cur - pinned > 260)) && Math.abs(cur - pinned) > 1) { setTop(pinned); return; }
        pinned = cur;
        if (isIntent() && dy > 0 && (Number(vp.scrollHeight) || 0) - (Number(vp.clientHeight) || 0) - cur <= 24) release();
      }, false);

      const sched = (ms) => {
        if (rel || destroyed) return;
        relT = setTimeout(() => {
          relT = null;
          if (rel || destroyed || vp.isConnected === false) { release(); return; }
          const curCid = detectCascadeId();
          if (startCid !== 'default-session' && curCid !== 'default-session' && curCid !== startCid) { release(); return; }
          const el = nowFn() - t0, st = isStreaming();
          if (st) sawSt = true;
          if (el < maxMs && st) { sched(Math.min(600, maxMs - el)); return; }
          if (sawSt && el < maxMs) { sawSt = false; sched(Math.min(900, maxMs - el)); return; }
          release();
        }, ms);
        relT?.unref?.();
      };
      sched(shieldMs);
      activeShield = handle;
      return handle;
    };

    const writeComposer = (text, { allowEmptyOnly = true } = {}) => {
      if (allowEmptyOnly && readDraft().length > 0) return { ok: false, reason: 'draft-present' };
      const ed = findComposer();
      if (!ed) return { ok: false, reason: 'no-editor' };
      try {
        try { ed.focus?.({ preventScroll: true }); } catch { ed.focus?.(); }
        const tag = String(ed.tagName || '').toUpperCase();
        if (tag === 'TEXTAREA' || tag === 'INPUT') {
          ed.value = text;
          ed.dispatchEvent?.(new (win.Event || Event)('input', { bubbles: true }));
        } else {
          safe(() => {
            const sel = win?.getSelection?.() || doc?.getSelection?.();
            if (sel?.removeAllRanges && doc?.createRange) {
              const r = doc.createRange();
              r.selectNodeContents(ed); r.collapse(false);
              sel.removeAllRanges(); sel.addRange(r);
            }
          });
          if (!(typeof doc.execCommand === 'function' && doc.execCommand('insertText', false, text))) {
            ed.textContent = text;
            ed.dispatchEvent?.(new (win.Event || Event)('input', { bubbles: true }));
          }
        }
        return { ok: true, editor: ed };
      } catch { return { ok: false, reason: 'insert-failed' }; }
    };

    const findSlashCompactTarget = () => {
      for (const el of qa(doc, '[id^="typeahead-item-"][role="option"], [role="option"], [data-testid*="command-item"]')) {
        if (!el || ga(el, 'aria-disabled') === 'true' || q(el, '[data-testid="menu-category-row"], [aria-disabled="true"]')) continue;
        const id = String(ga(el, 'id') || ''), tid = String(ga(el, 'data-testid') || '').toLowerCase();
        if (!(id.startsWith('typeahead-item-') || tid.includes('command-item') || el.closest?.('[role="listbox"], [data-testid*="slash"], [data-testid*="typeahead"]'))) continue;
        const lbl = q(el, '[data-testid="menu-option-label"]');
        if (lbl) {
          const lv = String(lbl.textContent || '').trim().toLowerCase();
          if (lv === 'compact' || lv === '/compact') return { opt: el, clickTarget: lbl };
          continue;
        }
        if (/(?:^|\s)\/compact(?:\s|$)|^compact(?:\s|$)/.test(String(el.textContent || ga(el, 'data-value') || '').trim().toLowerCase())) {
          return { opt: el, clickTarget: el };
        }
      }
      return null;
    };

    const clickSendBtn = (ed) => {
      const box = ed?.closest?.('[data-testid="agent-input-box"], .surface-composer-card') || ed?.closest?.('form') || null;
      if (!box) return false;
      for (const sel of ['[data-testid="input-send-button"]', '[data-testid="send-button"]', 'button[aria-label*="Send" i]', 'button[type="submit"]']) {
        const btn = qa(box, sel).find(isClickable);
        if (btn) { btn.click(); return true; }
      }
      return false;
    };

    const scheduleSlash = (fn, ms) => {
      const t = setTimeout(() => { slashTimers.delete(t); if (!destroyed) fn(); }, ms);
      t?.unref?.(); slashTimers.add(t);
    };

    const triggerSilentCompact = () => {
      if (destroyed || !cfg.enabled || isStreaming() || readDraft().length > 0) return { ok: false };
      const edPrev = findComposer(), prevAct = doc?.activeElement || null;
      const inEd = Boolean(prevAct && edPrev && (prevAct === edPrev || edPrev.contains?.(prevAct)));
      const restoreFocus = (ed) => {
        if (inEd) return;
        safe(() => ed?.blur?.());
        if (prevAct && prevAct !== doc?.body && prevAct !== doc?.documentElement && prevAct.isConnected !== false) safe(() => prevAct.focus?.({ preventScroll: true }));
      };
      const shield = engageScrollShield(), wr = writeComposer(COMPACT_CMD, { allowEmptyOnly: true });
      if (!wr.ok) { shield.release(); return wr; }
      const startCid = lastSnapshot?.cascadeId || detectCascadeId(), sess = getSess(startCid);
      sess.autoSentAtPct = lastSnapshot?.usedPct ?? (Number(cfg.threshold) || 80);
      sess.lastAutoSentAtMs = nowFn();
      if (typeof options.onSubmitCompact === 'function') {
        options.onSubmitCompact({ command: COMPACT_CMD, cascadeId: startCid });
        restoreFocus(wr.editor);
        return { ok: true, submitted: true };
      }
      const isLex = Boolean(ga(wr.editor, 'data-lexical-editor') === 'true' || ga(wr.editor, 'contenteditable') === 'true');
      if (!isLex) {
        const sent = clickSendBtn(wr.editor);
        restoreFocus(wr.editor);
        if (!sent) { shield.release(); return { ok: false, reason: 'no-send-btn' }; }
        return { ok: true, submitted: true };
      }
      const pollMs = numOpt(options.slashPollMs, 5, 45), delayMs = numOpt(options.slashSubmitDelayMs, 0, 50);
      const sameSess = () => !destroyed && wr.editor?.isConnected !== false && !(startCid !== 'default-session' && detectCascadeId() !== 'default-session' && detectCascadeId() !== startCid);
      const pick = (t) => {
        safe(() => t.clickTarget.click());
        const fin = () => {
          if (!sameSess()) { shield.release(); return false; }
          const sent = clickSendBtn(wr.editor);
          restoreFocus(wr.editor);
          if (!sent) shield.release();
          return sent;
        };
        if (delayMs === 0) return fin();
        scheduleSlash(fin, delayMs);
        return true;
      };
      const imm = findSlashCompactTarget();
      if (imm) return pick(imm) ? { ok: true, submitted: true } : { ok: false, reason: 'no-send-btn' };
      let tries = 0;
      const poll = () => {
        if (!sameSess()) { shield.release(); return; }
        const hit = findSlashCompactTarget();
        if (hit) { pick(hit); return; }
        if (++tries < 8) scheduleSlash(poll, pollMs); else { restoreFocus(wr.editor); shield.release(); }
      };
      scheduleSlash(poll, pollMs);
      return { ok: true, pendingSlashOption: true };
    };

    const buildCleanBrief = (focusText = '') => {
      const idx = resolveLocaleIdx(cfg.lang, doc, win), cv = findConvView() || doc;
      const uNodes = qa(cv, '[data-testid="user-message-bubble"]');
      const aNodes = qa(cv, '[data-testid="planner-response-text"], [data-testid="agent-response"]');
      const g = redactText(uNodes[0]?.textContent || '').slice(0, 260);
      const lu = uNodes.length > 1 ? redactText(uNodes[uNodes.length - 1]?.textContent || '').slice(0, 220) : '';
      const la = redactText(aNodes[aNodes.length - 1]?.textContent || '').slice(0, 380);
      const lines = [tCopy('briefHead', idx)];
      if (g) lines.push(`- ${tCopy('briefGoal', idx)}: ${g}`);
      if (lu) lines.push(`- ${tCopy('briefLatest', idx)}: ${lu}`);
      if (la) lines.push(`- ${tCopy('briefLatest', idx)}: ${la}`);
      if (focusText) lines.push(`- ${tCopy('briefNext', idx)}: ${redactText(focusText).slice(0, 220)}`);
      lines.push('', tCopy('briefTail', idx));
      return lines.join('\n').slice(0, 1200);
    };

    const findNewConvTrigger = () => safe(() => {
      const pm = /[?&]project=([^&#]+)/.exec(String(win?.location?.search || '')), pid = pm ? decodeURIComponent(pm[1]) : '';
      const links = qa(doc, 'a[href]').filter(isClickable);
      if (pid) {
        const ex = links.find((a) => { const h = String(ga(a, 'href') || ''); return h === `/?project=${pid}` || h.endsWith(`/?project=${pid}`); });
        if (ex) return ex;
      }
      for (const sel of ['[data-testid="new-conversation-button"]', '[data-testid="app-icon-new-conversation-button"]']) {
        const hit = qa(doc, sel).find(isClickable);
        if (hit) return hit;
      }
      const ariaHit = qa(doc, 'button[aria-label]').find((b) => isClickable(b) && /new\s+(?:conversation|chat)/i.test(String(ga(b, 'aria-label') || '')));
      if (ariaHit) return ariaHit;
      return links.find((a) => String(ga(a, 'href') || '') === '/') || null;
    }) || null;

    const consumePendingBrief = () => {
      if (!storage || destroyed) return false;
      return Boolean(safe(() => {
        const raw = storage.getItem(PENDING_CLEAR_KEY);
        if (!raw) return false;
        const p = JSON.parse(raw);
        if (!p?.prompt || nowFn() - Number(p.at || 0) > 30000) { storage.removeItem(PENDING_CLEAR_KEY); return false; }
        const curCid = detectCascadeId();
        if (p.fromCid && p.fromCid !== 'default-session' && curCid === p.fromCid) return false;
        if (p.hadBubbles && curCid === 'default-session' && countConvBubbles() > 0) return false;
        if (!findComposer() || readDraft().length > 0) return false;
        if (writeComposer(p.prompt, { allowEmptyOnly: true }).ok) { storage.removeItem(PENDING_CLEAR_KEY); return true; }
        return false;
      }));
    };

    const triggerCleanRestart = ({ mode = 'keep', focus = '' } = {}) => {
      if (destroyed || !cfg.enabled) return { ok: false };
      const fromCid = detectCascadeId(), hadBubbles = countConvBubbles() > 0;
      const prompt = mode === 'blank' ? '' : buildCleanBrief(focus);
      if (prompt && storage) safe(() => storage.setItem(PENDING_CLEAR_KEY, JSON.stringify({ fromCid, hadBubbles, prompt, at: nowFn() })));
      if (typeof options.onNavigateNewConversation === 'function') options.onNavigateNewConversation({ fromCid, hadBubbles, mode, prompt });
      else {
        const trg = findNewConvTrigger();
        if (trg?.click) trg.click(); else return { ok: false, reason: 'no-new-conv-link', prompt };
      }
      if (prompt) {
        if (clearFillTimer) clearTimeout(clearFillTimer);
        let tries = 0;
        const retryMs = numOpt(options.clearRetryMs, 10, 350);
        const retry = () => { clearFillTimer = null; if (!destroyed && !consumePendingBrief() && ++tries < 12) { clearFillTimer = setTimeout(retry, retryMs); clearFillTimer?.unref?.(); } };
        clearFillTimer = setTimeout(retry, numOpt(options.clearInitialDelayMs, 10, 400)); clearFillTimer?.unref?.();
      }
      return { ok: true, mode, prompt };
    };

    const detachCardSection = () => { safe(() => cardSectionEl?.remove?.()); safe(() => cardStyleEl?.remove?.()); cardSectionEl = cardStyleEl = activeCardRoot = null; };

    const persistThreshold = (nextVal) => {
      const norm = normTh(nextVal);
      cfg.threshold = norm;
      safe(() => win?.__agPrismSetting?.(JSON.stringify({ key: 'compactThreshold', value: norm })));
      safe(() => { const st = (win?.__agPrism || G?.__agPrism)?.getState?.(); if (st?.cfg) st.cfg.compactThreshold = norm; });
      renderCardSection();
      void evaluateNow();
    };

    const renderCardSection = () => {
      if (destroyed || !cfg.enabled || !doc) { detachCardSection(); return false; }
      const sr = getPulseHost()?.shadowRoot || null, card = sr?.getElementById?.('context-card') || q(sr, '#context-card');
      if (!sr || !card) return false;
      const idx = resolveLocaleIdx(cfg.lang, doc, win);
      if (activeCardRoot !== sr || !cardStyleEl || cardStyleEl.isConnected === false) {
        detachCardSection(); activeCardRoot = sr;
        cardStyleEl = markNoTranslate(doc.createElement('style'));
        cardStyleEl.textContent = CARD_CSS;
        sr.appendChild(cardStyleEl);
      }
      if (!cardSectionEl || cardSectionEl.parentNode !== card) {
        const sec = markNoTranslate(doc.createElement('section')), hd = doc.createElement('div'), lbl = doc.createElement('span'), clrBtn = doc.createElement('button'), seg = doc.createElement('div');
        sec.className = 'ag-pcg-sec'; sa(sec, 'data-testid', 'ag-prism-context-guard-sec');
        hd.className = 'ag-pcg-hd'; lbl.className = 'ag-pcg-lbl';
        clrBtn.type = 'button'; clrBtn.className = 'ag-pcg-clr'; sa(clrBtn, 'data-ag-pcg-act', 'clear');
        clrBtn.addEventListener('click', (ev) => { ev?.preventDefault?.(); ev?.stopPropagation?.(); triggerCleanRestart({ mode: 'keep' }); });
        hd.appendChild(lbl); hd.appendChild(clrBtn); seg.className = 'ag-pcg-seg';
        for (const val of THRESHOLDS) {
          const b = doc.createElement('button');
          b.type = 'button'; b.className = 'ag-pcg-btn'; sa(b, 'data-ag-pcg-th', val);
          b.addEventListener('click', (ev) => { ev?.preventDefault?.(); ev?.stopPropagation?.(); persistThreshold(val); });
          seg.appendChild(b);
        }
        sec.appendChild(hd); sec.appendChild(seg);
        const note = sr.getElementById?.('context-note') || q(sr, '#context-note');
        if (note && note.parentNode === card) card.insertBefore(sec, note); else card.appendChild(sec);
        cardSectionEl = sec;
      }
      const lblEl = q(cardSectionEl, '.ag-pcg-lbl'), clrEl = q(cardSectionEl, '.ag-pcg-clr');
      if (lblEl) { lblEl.textContent = tCopy('title', idx); lblEl.title = tCopy('titleTip', idx); }
      if (clrEl) { clrEl.textContent = tCopy('clearBtn', idx); clrEl.title = tCopy('clearTip', idx); }
      for (const b of qa(cardSectionEl, 'button[data-ag-pcg-th]')) {
        const v = ga(b, 'data-ag-pcg-th');
        b.textContent = v === 'off' ? tCopy('off', idx) : `${v}%`;
        sa(b, 'aria-pressed', String(cfg.threshold === v));
      }
      return true;
    };

    const sampleSnapshot = async () => {
      const cid = detectCascadeId(), streaming = isStreaming(), draft = readDraft();
      if (typeof options.getContextSnapshot === 'function') {
        const c = await options.getContextSnapshot({ cascadeId: cid });
        if (c && Number.isFinite(c.usedFraction)) {
          return { cascadeId: c.cascadeId || cid, usedPct: Math.round(Math.max(0, c.usedFraction) * 100), compactedCount: Number(c.compactedCount) || 0, streaming: c.streaming !== undefined ? Boolean(c.streaming) : streaming, draft: c.draft !== undefined ? String(c.draft) : draft };
        }
      }
      const bridge = win?.__agPrismMetricsBridge;
      if (bridge && typeof bridge.getMetrics === 'function') {
        try {
          const payload = await Promise.race([Promise.resolve(bridge.getMetrics({ conversationId: cid, force: false })), new Promise((r) => setTimeout(() => r(null), 1500))]);
          const pCid = String(payload?.conversationId || payload?.cascadeId || payload?.speed?.conversationId || '').trim().toLowerCase();
          const frac = payload?.speed?.context?.usedFraction ?? payload?.context?.usedFraction;
          if ((!pCid || !GUID_RE.test(cid) || pCid === cid) && Number.isFinite(frac)) {
            const comp = payload?.compactedAtStepIndices || payload?.speed?.compactedAtStepIndices;
            return { cascadeId: cid, usedPct: Math.round(Math.max(0, frac) * 100), compactedCount: Array.isArray(comp) ? comp.length : 0, streaming, draft };
          }
        } catch {}
      }
      const pm = /(\d+(?:\.\d+)?)\s*%/.exec(getPulseHost()?.shadowRoot?.getElementById?.('context-percent')?.textContent || '');
      return pm ? { cascadeId: cid, usedPct: Math.round(Number(pm[1])), compactedCount: 0, streaming, draft } : null;
    };

    const stopSilent = () => { if (silentTimer) { clearTimeout(silentTimer); silentTimer = null; } };

    const evaluateNow = async () => {
      if (destroyed || !cfg.enabled || isHibernated()) return lastSnapshot;
      renderCardSection(); consumePendingBrief();
      const snap = await sampleSnapshot(), prevCid = lastSnapshot?.cascadeId || '';
      lastSnapshot = snap;
      if (activeShield && prevCid && snap?.cascadeId && snap.cascadeId !== prevCid) releaseShield();
      if (!snap || cfg.threshold === 'off') { stopSilent(); return snap; }

      const th = Number(cfg.threshold), sess = getSess(snap.cascadeId), isLow = snap.usedPct <= th - 10;
      sess.lowDropStreak = isLow ? sess.lowDropStreak + 1 : 0;
      if (snap.compactedCount > sess.lastCompactedCount || (isLow && sess.lowDropStreak >= 2)) {
        sess.lastCompactedCount = Math.max(sess.lastCompactedCount, snap.compactedCount);
        sess.autoSentAtPct = null; sess.lowDropStreak = 0; canceledSessions.delete(snap.cascadeId);
      }
      const inCooldown = Boolean(sess.lastAutoSentAtMs && nowFn() - sess.lastAutoSentAtMs < AUTO_SEND_COOLDOWN_MS);
      if (snap.streaming || snap.draft || snap.usedPct < th || sess.autoSentAtPct !== null || inCooldown || canceledSessions.has(snap.cascadeId)) {
        stopSilent(); return snap;
      }
      if (silentTimer) return snap;

      const delayMs = numOpt(options.silentIdleDelayMs, 0, 450);
      const settleMs = numOpt(options.scrollSettleMs, 0, options.silentIdleDelayMs === 0 ? 0 : 800);
      const targetCid = snap.cascadeId;
      const fire = () => {
        silentTimer = null;
        if (destroyed || !cfg.enabled || isHibernated() || isStreaming()) return;
        if (readDraft().length > 0) { canceledSessions.add(targetCid); return; }
        const curCid = lastSnapshot?.cascadeId || detectCascadeId();
        if (targetCid && curCid && targetCid !== curCid) return;
        if (settleMs > 0 && lastUserScrollAtMs > 0) {
          const since = nowFn() - lastUserScrollAtMs;
          if (since >= 0 && since < settleMs) { silentTimer = setTimeout(fire, Math.max(25, settleMs - since + 40)); silentTimer?.unref?.(); return; }
        }
        triggerSilentCompact();
      };
      const sinceInit = lastUserScrollAtMs > 0 ? nowFn() - lastUserScrollAtMs : Infinity;
      const effDelay = Math.max(delayMs, settleMs > 0 && sinceInit >= 0 && sinceInit < settleMs ? settleMs - sinceInit + 40 : 0);
      if (effDelay === 0) fire();
      else { silentTimer = setTimeout(fire, effDelay); silentTimer?.unref?.(); }
      return snap;
    };

    const onScrollAct = () => { if (!destroyed) lastUserScrollAtMs = nowFn(); };
    addL(doc, 'wheel', onScrollAct, { passive: true, capture: true });
    addL(doc, 'touchmove', onScrollAct, { passive: true, capture: true });
    addL(doc, 'keydown', (ev) => {
      if (destroyed || !cfg.enabled || !ev) return;
      if (SCROLL_NAV_KEYS.has(ev.key) && !isEditableTarget(ev.target)) { lastUserScrollAtMs = nowFn(); return; }
      if (ev.key === 'Enter' && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !ev.isComposing) {
        const ed = findComposer();
        if (ed && (ev.target === ed || ed.contains?.(ev.target))) {
          const parsed = parseClearCommand(readDraft());
          if (parsed) {
            ev.preventDefault?.(); ev.stopPropagation?.(); ev.stopImmediatePropagation?.();
            writeComposer('', { allowEmptyOnly: false });
            triggerCleanRestart(parsed);
          }
        }
      }
    }, true);
    addL(doc, 'input', (ev) => {
      if (!silentTimer) return;
      const ed = findComposer();
      if (ed && (ev?.target === ed || ed.contains?.(ev?.target)) && readDraft().length > 0) {
        stopSilent();
        const cid = lastSnapshot?.cascadeId || detectCascadeId();
        if (cid) canceledSessions.add(cid);
      }
    }, true);

    const unsubDomBus = () => { if (domBusUnsub) { safe(domBusUnsub); domBusUnsub = null; } };
    const subDomBus = () => {
      if (destroyed || !cfg.enabled || options.autoObserve === false || domBusUnsub) return;
      const bus = win?.__agPrismDomBus || G?.__agPrismDomBus || win?.__agDomBus || G?.__agDomBus;
      if (!bus || typeof bus.subscribe !== 'function') return;
      domBusUnsub = bus.subscribe('context-guard', () => {
        if (!destroyed && cfg.enabled && !isHibernated()) renderCardSection();
      }, {
        doc, win, priority: 'low', throttleMs: 120,
        observeOptions: { childList: true, subtree: true },
        filter: (m) => !destroyed && cfg.enabled && !isHibernated() && m?.type === 'childList' && !(cardSectionEl && cardSectionEl.isConnected !== false),
      });
    };

    const stopPoll = () => { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } };
    const startPoll = () => {
      stopPoll();
      if (destroyed || !cfg.enabled || options.autoPoll === false || isHibernated()) return;
      pollTimer = setInterval(() => {
        if (destroyed || !cfg.enabled || isHibernated()) { stopPoll(); stopSilent(); return; }
        void evaluateNow();
      }, numOpt(options.pollIntervalMs, 500, 3000));
      pollTimer?.unref?.();
    };

    addL(win, 'blur', () => { blurred = true; stopPoll(); stopSilent(); });
    addL(win, 'focus', () => { blurred = false; void evaluateNow(); startPoll(); });
    addL(doc, 'visibilitychange', () => { if (doc?.hidden) { stopPoll(); stopSilent(); } else { blurred = false; void evaluateNow(); startPoll(); } });

    const sync = (next = {}) => {
      if (destroyed) return;
      if (next.enabled !== undefined) cfg.enabled = Boolean(next.enabled);
      if (next.compactThreshold !== undefined) cfg.threshold = normTh(next.compactThreshold);
      if (next.lang !== undefined) cfg.lang = String(next.lang || 'auto');
      if (!cfg.enabled) { stopPoll(); stopSilent(); releaseShield(); detachCardSection(); unsubDomBus(); return; }
      renderCardSection(); subDomBus(); startPoll();
      if (options.autoPoll !== false) void evaluateNow();
    };

    const destroy = () => {
      if (destroyed) return;
      destroyed = true;
      stopPoll(); stopSilent();
      if (clearFillTimer) { clearTimeout(clearFillTimer); clearFillTimer = null; }
      for (const t of slashTimers) safe(() => clearTimeout(t));
      slashTimers.clear();
      releaseShield(); detachCardSection(); unsubDomBus();
      while (listeners.length) safe(() => listeners.pop()());
      sessionState.clear(); canceledSessions.clear();
      safe(() => { if (win && win[OWNER_KEY] === OWNER_TAG) delete win[OWNER_KEY]; });
    };

    const getDebugState = () => ({
      destroyed, enabled: cfg.enabled, threshold: cfg.threshold, lang: cfg.lang,
      cardMounted: Boolean(cardSectionEl && cardSectionEl.isConnected !== false),
      domBusSubscribed: Boolean(domBusUnsub),
      silentPending: Boolean(silentTimer),
      scrollShieldActive: Boolean(activeShield?.active),
      lastSnapshot: lastSnapshot ? { ...lastSnapshot } : null,
    });

    if (cfg.enabled) { renderCardSection(); subDomBus(); startPoll(); if (options.autoPoll !== false) void evaluateNow(); }
    return { sync, evaluateNow, triggerSilentCompact, triggerCleanRestart, renderCardSection, getDebugState, destroy };
  }

  return { THRESHOLDS, COPY, parseClearCommand, redactText, createContextGuardController };
});
