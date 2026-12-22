(function (G) {
  'use strict';
  if (!G) return;

  const STYLE_ID = 'ag-prism-br-quota-pace-css';
  const PACE_LOC = Object.freeze(
    'zh-CN|偏快|正常|偏慢|应余 {p}%\nzh-TW|偏快|正常|偏慢|應餘 {p}%\nen|Fast|On pace|Slow|Exp {p}%\nja|速め|適正|緩やか|目安 {p}%\nko|빠름|적정|여유|예상 {p}%\nes|Rápido|Normal|Lento|Esp. {p}%\nfr|Rapide|Normal|Lent|Att. {p}%\nde|Schnell|Im Takt|Langsam|Soll {p}%\ntr|Hızlı|Dengeli|Yavaş|Bekl. %{p}\nvi|Nhanh|Ổn định|Chậm|Dự kiến {p}%\npt-BR|Rápido|No ritmo|Lento|Esp. {p}%'
      .split('\n')
      .reduce((acc, row) => {
        const [k, fast, steady, slow, exp] = row.split('|');
        acc[k] = Object.freeze({ fast, steady, slow, exp });
        return acc;
      }, {})
  );
  const CSS =
    '.hv4-m3e-wavy-bar{position:relative}' +
    '.hv4-week-track,.ag-br-aq-track{overflow:visible!important}' +
    '.ag-cs-br-mark{position:absolute;width:2px;margin-left:-1px;border-radius:99px;background:#FFFFFFEB;box-shadow:0 0 4px #060B187A;pointer-events:none;z-index:3}' +
    '.ag-cs-br-mark.is-wavy{top:4px;bottom:4px;left:clamp(4px,calc(var(--exp-pct,0%) - 2px),calc(100% - 4px))}' +
    '.ag-cs-br-mark.is-wavy[data-on-fill="1"]{background:#091124B8;box-shadow:0 0 3px #FFFFFF52}' +
    '.ag-cs-br-mark.is-thin{top:-2px;bottom:-2px;width:1.5px;margin-left:-.75px}' +
    'html[data-ag-borealis-polarity="light"] .ag-cs-br-mark{background:#18191CD9;box-shadow:0 0 3px #FFFFFFCC}' +
    'html[data-ag-borealis-polarity="light"] .ag-cs-br-mark.is-wavy[data-on-fill="1"]{background:#18191CE6;box-shadow:0 0 3px #FFFFFFA8}';

  const isFn = (v) => typeof v === 'function';
  const fin = Number.isFinite;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  const normLang = (raw) => {
    const s = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
    if (!s) return 'en';
    if (/^(?:yue|zh)(?:$|-)/.test(s)) return s[0] === 'z' && /tw|hk|mo|hant/.test(s) ? 'zh-TW' : 'zh-CN';
    if (/^pt(?:$|-)/.test(s)) return 'pt-BR';
    if (/^vi(?:$|-)/.test(s)) return 'vi';
    const m = s.match(/^(en|ja|ko|es|fr|de|tr)(?:$|-)/);
    return m ? m[1] : 'en';
  };

  const getLang = (doc, cfg) => {
    const h = doc?.documentElement;
    const raw = h?.getAttribute?.('data-ag-cs-lang') || cfg?.language || cfg?.lang || doc?.documentElement?.lang || 'zh-CN';
    return normLang(raw);
  };

  const parseEtaMs = (raw) => {
    const s = String(raw || '').trim();
    if (!s) return NaN;
    let total = 0;
    let hit = 0;
    for (const [re, mult] of [[/(\d+)\s*d/i, 864e5], [/(\d+)\s*h/i, 36e5], [/(\d+)\s*m/i, 6e4]]) {
      const m = re.exec(s);
      if (m) { total += Number(m[1]) * mult; hit = 1; }
    }
    return hit ? total : NaN;
  };

  const parseResetMs = (raw) => {
    if (typeof raw === 'number' && fin(raw)) return raw > 1e11 ? raw : raw * 1000;
    if (typeof raw === 'string' && raw.trim()) {
      const p = Date.parse(raw);
      if (fin(p)) return p;
      const n = Number(raw);
      if (fin(n)) return n > 1e11 ? n : n * 1000;
    }
    if (raw && typeof raw === 'object' && raw.seconds != null) return Number(raw.seconds) * 1000;
    return NaN;
  };

  const computePaceMeta = (rem0, resetMs, winKey, lang, nowMs, uc) => {
    if (!fin(rem0)) return null;
    if (uc && isFn(uc.quotaForecast) && isFn(uc.quotaPaceMeta) && fin(resetMs)) {
      const fc = uc.quotaForecast({ remaining: rem0, resetAt: resetMs }, winKey, nowMs);
      const pm = uc.quotaPaceMeta(fc, lang);
      if (pm) return pm;
    }
    const rem = clamp(rem0, 0, 1);
    const spanMs = winKey === 'weekly' ? 6048e5 : 18e6;
    if (!fin(resetMs) || resetMs <= nowMs) return null;
    const leftMs = clamp(resetMs - nowMs, 0, spanMs);
    if (!(leftMs > 0 && leftMs < spanMs && (rem < 0.995 || leftMs < spanMs * 0.98))) return null;
    const exp = +clamp(leftMs / spanMs, 0, 1).toFixed(4);
    const delta = +(rem - exp).toFixed(4);
    const trend = (rem <= 0.01 && exp > 0.02) || delta <= -0.05 ? 'fast' : delta >= 0.05 ? 'slow' : 'steady';
    const sev = trend === 'fast' ? (rem <= 0.15 || delta <= -0.2 ? 2 : 1) : 0;
    const loc = PACE_LOC[lang] || PACE_LOC.en;
    const remPct = Math.round(rem * 100);
    const expPct = Math.round(exp * 100);
    const diffPct = Math.abs(remPct - expPct);
    const label = loc[trend];
    const expectedText = loc.exp.replace('{p}', String(expPct));
    const diffTag = trend === 'fast' && diffPct > 0 ? ` (-${diffPct}%)` : trend === 'slow' && diffPct > 0 ? ` (+${diffPct}%)` : '';
    return { expectedRemaining: exp, expectedPct: expPct, remainingPct: remPct, delta, diffPct, trend, sev, onFill: exp <= rem, label, expectedText, full: `${expectedText} · ${label}${diffTag}` };
  };

  const classifyGroup = (g, uc) => {
    let k = '';
    try { k = String(uc?.quotaGroupKind?.(g) || '').toLowerCase(); } catch {}
    if (k === 'claude' || k === 'partner' || k === 'gpt') return 'partner';
    if (k === 'gemini') return 'gemini';
    const txt = [g?.id, g?.groupId, g?.name, g?.label, g?.displayName].filter(Boolean).join(' ');
    if (/claude|anthropic|gpt|openai|codex/i.test(txt)) return 'partner';
    if (/gemini|google|neon|carbon|hydrogen|argon|helium|orchestrator/i.test(txt)) return 'gemini';
    return 'other';
  };

  const readLatestGroups = (win) => {
    let sn = null;
    try { sn = win?.__agPrismTelemetry?.getLatestSnapshot?.() || null; } catch {}
    if (Array.isArray(sn?.groups) && sn.groups.length) return sn.groups;
    const cache = win?.__agPrismMetricsLast;
    if (isFn(cache?.values)) {
      let bestAt = -1;
      let best = null;
      try {
        for (const entry of cache.values()) {
          const s = entry && typeof entry === 'object' ? (entry.snap || entry) : null;
          if (Array.isArray(s?.groups) && s.groups.length && +(entry.at || s.at || 0) >= bestAt) {
            bestAt = +(entry.at || s.at || 0);
            best = s.groups;
          }
        }
      } catch {}
      if (best) return best;
    }
    return [];
  };

  const resolvePoolPace = (win, kind, lang, nowMs) => {
    const uc = win?.__agCsUsageCore || G.__agCsUsageCore || null;
    const groups = readLatestGroups(win);
    const grp = groups.find((g) => classifyGroup(g, uc) === kind) || null;
    const brSnap = win?.__agBrQuotaSnapshot;
    const brPool = brSnap && typeof brSnap === 'object' ? (kind === 'partner' ? (brSnap.partner || brSnap.claude) : brSnap.gemini) : null;
    const resolveWin = (winKey) => {
      const bucket = grp ? (winKey === 'weekly' ? (grp.windows?.weekly || grp.weekly) : (grp.windows?.['5h'] || grp.fiveHour)) : null;
      if (bucket && bucket.available !== false && bucket.disabled !== true) {
        const remRaw = Number(bucket.remaining ?? bucket.remainingFraction);
        const resetMs = parseResetMs(bucket.resetAt ?? bucket.resetTime);
        if (fin(remRaw) && fin(resetMs)) {
          const pm = computePaceMeta(remRaw, resetMs, winKey, lang, nowMs, uc);
          if (pm) return pm;
        }
      }
      if (!brPool) return null;
      const pct = winKey === 'weekly' ? brPool.pctWeek : brPool.pct5h;
      if (pct == null || !fin(Number(pct))) return null;
      const rawMs = parseResetMs(winKey === 'weekly' ? brPool.resetMsWeek : brPool.resetMs5h);
      const etaMs = parseEtaMs(winKey === 'weekly' ? brPool.etaWeek : brPool.eta5h);
      const resetMs = fin(rawMs) && rawMs > nowMs ? rawMs : (fin(etaMs) && etaMs > 0 ? nowMs + etaMs : NaN);
      return computePaceMeta(clamp(Number(pct) / 100, 0, 1), resetMs, winKey, lang, nowMs, uc);
    };
    return { h5: resolveWin('5h'), week: resolveWin('weekly') };
  };

  const makeEl = (doc, tag, cls, text, attrs) => {
    const el = doc.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    if (attrs) for (const k in attrs) if (attrs[k] != null) el.setAttribute(k, String(attrs[k]));
    return el;
  };

  const upsertMark = (doc, parent, cls, pm, isWavy) => {
    if (!parent) return;
    const cur = parent.querySelector?.('.ag-cs-br-mark');
    if (!pm) { cur?.remove?.(); return; }
    const mark = cur || makeEl(doc, 'i', `ag-cs-br-mark ${cls}`, null, { 'aria-hidden': 'true' });
    mark.setAttribute('data-pace-trend', pm.trend);
    mark.setAttribute('data-expected-pct', String(pm.expectedPct));
    if (pm.onFill) mark.setAttribute('data-on-fill', '1');
    else mark.removeAttribute?.('data-on-fill');
    const pctStr = `${(pm.expectedRemaining * 100).toFixed(1)}%`;
    if (isWavy) {
      mark.style?.setProperty?.('--exp-pct', pctStr);
      if (mark.style) mark.style.left = '';
    } else if (mark.style) {
      mark.style.left = pctStr;
    }
    if (!cur) parent.appendChild(mark);
  };

  const syncDom = (doc, win, cfg) => {
    if (!doc) return;
    try { doc.querySelectorAll?.('.ag-cs-br-pace')?.forEach?.((n) => n.remove?.()); } catch {}
    const qDock = doc.querySelector?.('.hv4-island-stack.is-quotas');
    const aqEl = doc.getElementById?.('ag-br-account-quota');
    if (!qDock && !aqEl) return;
    const lang = getLang(doc, cfg);
    const nowMs = Date.now();
    const pairMap = {
      gemini: resolvePoolPace(win, 'gemini', lang, nowMs),
      partner: resolvePoolPace(win, 'partner', lang, nowMs),
    };
    if (qDock) {
      const cards = Array.from(qDock.querySelectorAll?.('.hv4-island-card.is-pool') || []);
      const kinds = ['gemini', 'partner'];
      for (let i = 0; i < cards.length && i < kinds.length; i += 1) {
        const card = cards[i];
        const { h5, week } = pairMap[kinds[i]];
        const wavyBar = card.querySelector?.('.hv4-m3e-wavy-bar');
        upsertMark(doc, wavyBar, 'is-wavy', h5, true);
        if (wavyBar) {
          const curSub = wavyBar.getAttribute?.('data-real-tip-sub') || '';
          const prevW = wavyBar.getAttribute?.('data-ag-pace-tip-written') || '';
          const baseSub = curSub && curSub !== prevW ? curSub : (wavyBar.getAttribute?.('data-ag-pace-base-tip') || curSub);
          if (baseSub) {
            wavyBar.setAttribute?.('data-ag-pace-base-tip', baseSub);
            const extras = [];
            if (h5) extras.push(`5h ${h5.expectedText}`);
            if (week) extras.push(week.expectedText);
            const merged = extras.length ? `${baseSub} · ${extras.join(' · ')}` : baseSub;
            wavyBar.setAttribute?.('data-ag-pace-tip-written', merged);
            wavyBar.setAttribute?.('data-real-tip-sub', merged);
          }
        }
        const weekBox = card.querySelector?.('.hv4-pool-week');
        const weekTrack = weekBox?.querySelector?.('.hv4-week-track');
        upsertMark(doc, weekTrack, 'is-thin', week, false);
        if (weekBox) {
          if (week) weekBox.setAttribute?.('title', week.full);
          else weekBox.removeAttribute?.('title');
        }
      }
    }
    if (aqEl) {
      const pools = Array.from(aqEl.querySelectorAll?.('.ag-br-aq-pool') || []);
      for (const pool of pools) {
        const kind = pool.getAttribute?.('data-tone') === 'sage' ? 'partner' : 'gemini';
        const pair = pairMap[kind];
        for (const row of Array.from(pool.querySelectorAll?.('.ag-br-aq-row') || [])) {
          const pm = row.getAttribute?.('data-win') === 'week' ? pair.week : pair.h5;
          const trk = row.querySelector?.('.ag-br-aq-track');
          upsertMark(doc, trk, 'is-thin', pm, false);
          if (pm) row.setAttribute?.('title', pm.full);
          else row.removeAttribute?.('title');
        }
      }
    }
  };

  let active = null;

  const ensureStyle = (doc) => {
    const head = doc?.head || doc?.documentElement;
    if (!head) return;
    let st = doc.getElementById?.(STYLE_ID);
    if (!st) {
      st = makeEl(doc, 'style', '', CSS, { 'data-ag-prism-theme-pack-owned': '1' });
      st.id = STYLE_ID;
      head.appendChild(st);
    } else if (st.textContent !== CSS) {
      st.textContent = CSS;
    }
  };

  const destroy = () => {
    if (!active) return;
    const { win, doc, timers, lsns } = active;
    active = null;
    const clrT = isFn(win?.clearTimeout) ? win.clearTimeout.bind(win) : G.clearTimeout;
    for (const id of timers) clrT(id);
    timers.clear();
    for (const [t, ev, fn, cap] of lsns) {
      try { t.removeEventListener(ev, fn, cap); } catch {}
    }
    lsns.length = 0;
    try { doc?.getElementById?.(STYLE_ID)?.remove?.(); } catch {}
    try { doc?.querySelectorAll?.('.ag-cs-br-mark,.ag-cs-br-pace')?.forEach?.((n) => n.remove?.()); } catch {}
  };

  const mount = (cfg, opts) => {
    const win = opts?.win || (typeof window < 'u' ? window : G);
    const doc = opts?.doc || win?.document || (typeof document < 'u' ? document : null);
    if (!doc) return null;
    if (active && active.doc === doc && active.win === win) {
      active.cfg = cfg || active.cfg;
      ensureStyle(doc);
      syncDom(doc, win, active.cfg);
      return active;
    }
    destroy();
    const timers = new Set();
    const lsns = [];
    const state = { win, doc, cfg: cfg || null, timers, lsns };
    active = state;
    const run = () => {
      if (active !== state) return;
      ensureStyle(doc);
      syncDom(doc, win, state.cfg);
    };
    const sched = (ms) => {
      if (active !== state) return;
      const setT = isFn(win?.setTimeout) ? win.setTimeout.bind(win) : G.setTimeout;
      const id = setT(() => { timers.delete(id); run(); }, ms);
      try { id?.unref?.(); } catch {}
      timers.add(id);
    };
    const addL = (target, ev, fn, cap) => {
      if (!isFn(target?.addEventListener)) return;
      target.addEventListener(ev, fn, cap);
      lsns.push([target, ev, fn, cap]);
    };
    addL(win, 'ag-br:quota-snapshot', () => { run(); sched(80); }, false);
    addL(doc, 'click', (ev) => {
      const t = ev?.target;
      if (!isFn(t?.closest)) return;
      if (t.closest('.ag-br-ruler-btn[data-panel="quotas"],[data-testid="borealis-quota-refresh-btn"],[data-testid*="settings"],[role="dialog"]')) {
        sched(40);
        sched(240);
        sched(600);
      }
    }, true);
    addL(doc, 'keydown', (ev) => {
      if ((ev?.ctrlKey || ev?.metaKey) && ev?.key === ',') { sched(120); sched(400); }
    }, true);
    run();
    sched(300);
    sched(1200);
    return state;
  };

  const sync = (cfg, opts) => {
    if (!active) return mount(cfg, opts);
    if (cfg) active.cfg = cfg;
    ensureStyle(active.doc);
    syncDom(active.doc, active.win, active.cfg);
    return active;
  };

  const api = { STYLE_ID, CSS, computePaceMeta, syncDom, mount, sync, destroy };
  if (typeof module === 'object' && module.exports) module.exports = api;
  G.__agPrismBrQuotaPace = api;
})(typeof globalThis < 'u' ? globalThis : window);
