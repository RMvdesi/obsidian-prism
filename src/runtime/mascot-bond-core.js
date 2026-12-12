// 桌宠羁绊等级与 18 项互动图鉴核心状态存储（0 外部依赖，0 innerHTML，严格 0fps 静止，支持守护进程磁盘持久化）
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && typeof root === 'object') {
    root.__agPrismMascotBond = api;
    try { if (root.window && root.window !== root) root.window.__agPrismMascotBond = api; } catch {}
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  const STORAGE_KEY = 'ag-prism:mascot-bond-v1';
  const CHROMA_KEY = '__op_chroma_v1';
  const EVENT_NAME = 'ag-prism:mascot-bond-updated';
  const PET_SPECIES = Object.freeze(['clawd', 'cat', 'dragon', 'whale']);
  const PET_SET = new Set(PET_SPECIES);
  const { isFinite: isFin } = Number;
  const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const isFn = (v) => typeof v === 'function';
  const isObj = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));

  const BOND_LEVELS = Object.freeze(
    [0, 30, 90, 200, 360].map((minXp, i) => Object.freeze({ lv: i + 1, minXp, titleKey: `mascotBondLv${i + 1}` }))
  );
  const entry = (id, cat, xp, cdMs, extra = null) =>
    Object.freeze({ id, cat, xp, cdMs, titleKey: `mc_${id}_t`, hintKey: `mc_${id}_h`, ...(extra || {}) });

  const CODEX_CATALOG = Object.freeze([
    entry('poke', 'direct', 4, 2500), entry('pet', 'direct', 6, 4000),
    entry('feed_donut', 'direct', 12, 8000), entry('feed_coffee', 'direct', 12, 8000),
    entry('sleep_wake', 'direct', 5, 5000), entry('tower_stack', 'direct', 10, 12000),
    entry('toss_angry', 'direct', 3, 10000),
    entry('chroma_cat', 'direct', 15, 30000, { secret: true, species: Object.freeze(['cat']) }),
    entry('typing_punct', 'workflow', 3, 8000), entry('send_salute', 'workflow', 4, 5000),
    entry('slash_theater', 'workflow', 8, 10000), entry('camp_handoff', 'workflow', 4, 6000),
    entry('code_copied', 'workflow', 5, 8000), entry('ripple_gaze', 'workflow', 3, 12000),
    entry('task_complete', 'ecosystem', 8, 15000), entry('files_changed', 'ecosystem', 5, 12000),
    entry('drag_social', 'ecosystem', 6, 15000), entry('mini_crabs', 'ecosystem', 10, 30000),
  ]);
  const CODEX_BY_ID = Object.fromEntries(CODEX_CATALOG.map((e) => [e.id, e]));

  const normalizeSpecies = (sp) => (typeof sp !== 'string' ? null : sp === 'crab' ? 'clawd' : PET_SET.has(sp) ? sp : null);

  function resolveBondLevel(xp) {
    const val = isFin(Number(xp)) ? Math.max(0, Number(xp)) : 0;
    let idx = 0;
    for (let i = 1; i < BOND_LEVELS.length; i++) if (val >= BOND_LEVELS[i].minXp) idx = i;
    const cur = BOND_LEVELS[idx], nxt = BOND_LEVELS[idx + 1] || null;
    const progress = nxt ? Math.max(0, Math.min(1, (val - cur.minXp) / (nxt.minXp - cur.minXp))) : 1;
    return { lv: cur.lv, titleKey: cur.titleKey, minXp: cur.minXp, nextMinXp: nxt ? nxt.minXp : null, xp: val, progress };
  }

  function resolveStorage(src, opts) {
    if (opts && opts.storage !== undefined) return opts.storage;
    try { return isFn(src?.getItem) ? src : (src?.localStorage || G?.localStorage || (typeof localStorage !== 'undefined' ? localStorage : null)); }
    catch { return null; }
  }

  const emptyRaw = () => ({ v: 1, pets: { clawd: { xp: 0 }, cat: { xp: 0 }, dragon: { xp: 0 }, whale: { xp: 0 } }, codex: {} });

  function copyChroma(dst, src) {
    if (typeof src?.chroma !== 'boolean') return dst;
    dst.chroma = src.chroma;
    const ts = Number(src.chromaUpdatedAt);
    if (isFin(ts) && ts > 0) dst.chromaUpdatedAt = Math.floor(ts);
    else delete dst.chromaUpdatedAt;
    return dst;
  }

  function pickChroma(a, b) {
    const hasA = typeof a?.chroma === 'boolean', hasB = typeof b?.chroma === 'boolean';
    if (!hasA && !hasB) return null;
    return hasA && hasB ? ((b.chromaUpdatedAt || 0) >= (a.chromaUpdatedAt || 0) ? b : a) : (hasB ? b : a);
  }

  function sanitizeObj(parsed, withChroma = true) {
    const base = emptyRaw();
    if (!isObj(parsed)) return base;
    for (const sp of PET_SPECIES) {
      const xp = Number(parsed.pets?.[sp]?.xp);
      if (isFin(xp) && xp > 0) base.pets[sp].xp = Math.floor(xp);
    }
    if (isObj(parsed.codex)) {
      for (const e of CODEX_CATALOG) {
        if (!hasOwn(parsed.codex, e.id)) continue;
        const rec = parsed.codex[e.id];
        if (!isObj(rec)) continue;
        const nRaw = Number(rec.n), n = isFin(nRaw) && nRaw > 0 ? Math.floor(nRaw) : 0;
        const p = Array.isArray(rec.p)
          ? [...new Set(rec.p.map(normalizeSpecies).filter((sp) => sp && (!e.species || e.species.includes(sp))))]
          : [];
        if (n > 0 || p.length > 0) base.codex[e.id] = { n, p };
      }
    }
    return withChroma ? copyChroma(base, parsed) : base;
  }

  function parseRaw(st) {
    try {
      const raw = st?.getItem?.(STORAGE_KEY);
      const parsed = typeof raw === 'string' && raw ? JSON.parse(raw) : null;
      const base = parsed && parsed.v === 1 ? sanitizeObj(parsed) : emptyRaw();
      if (st?.getItem?.(CHROMA_KEY) === '1' && base.chroma === undefined) base.chroma = true;
      return base;
    } catch { return emptyRaw(); }
  }

  function mergeSnapshots(aRaw, bRaw) {
    const a = sanitizeObj(aRaw), b = sanitizeObj(bRaw), out = emptyRaw();
    for (const sp of PET_SPECIES) out.pets[sp].xp = Math.max(a.pets[sp].xp, b.pets[sp].xp);
    for (const e of CODEX_CATALOG) {
      const ca = a.codex[e.id], cb = b.codex[e.id];
      if (!ca && !cb) continue;
      const n = Math.max(ca?.n || 0, cb?.n || 0);
      const p = [...new Set([...(ca?.p || []), ...(cb?.p || [])])];
      if (n > 0 || p.length > 0) out.codex[e.id] = { n, p };
    }
    return copyChroma(out, pickChroma(a, b));
  }

  const cloneSnapshot = (state, withChroma = false) => sanitizeObj(state, withChroma);

  const LIVE_STORES = typeof WeakMap === 'function' ? new WeakMap() : null;
  const HYDRATED_WINS = typeof WeakSet === 'function' ? new WeakSet() : null;
  const HYDRATE_TIMERS = new Set();

  function mergeDeltasInto(base, deltas) {
    for (const d of deltas) {
      for (const sp of Object.keys(d.pets)) if (base.pets[sp]) base.pets[sp].xp += d.pets[sp];
      for (const id of Object.keys(d.codex)) {
        const c = d.codex[id], tgt = base.codex[id] || (base.codex[id] = { n: 0, p: [] });
        tgt.n += c.n;
        for (const sp of c.p) if (!tgt.p.includes(sp)) tgt.p.push(sp);
      }
    }
    return base;
  }

  const getDockBridge = (win, opts) => {
    const br = win?.__agPrismDockBridge || (!opts?.storage ? G?.__agPrismDockBridge : null);
    return br && isFn(br.call) ? br : null;
  };
  const hasProgress = (s) => Boolean(s && (PET_SPECIES.some((sp) => (s.pets?.[sp]?.xp || 0) > 0) || Object.keys(s.codex || {}).length > 0 || typeof s.chroma === 'boolean'));
  const syncDisk = (win, snap, opts) => {
    const br = getDockBridge(win, opts);
    if (!br) return;
    try { const p = br.call('mascot-bond-sync', { snapshot: snap }); if (isFn(p?.catch)) p.catch(() => {}); } catch {}
  };
  const emitBondEv = (win, detail) => {
    try {
      const CEv = win?.CustomEvent || (typeof CustomEvent === 'function' ? CustomEvent : null);
      if (CEv && isFn(win?.dispatchEvent)) win.dispatchEvent(new CEv(EVENT_NAME, { detail }));
    } catch {}
  };

  function hydrateFromDisk(win, opts = {}) {
    const targetWin = win || (typeof window !== 'undefined' ? window : G);
    if (!targetWin || typeof targetWin !== 'object') return Promise.resolve({ ok: false, status: 'no-window' });
    if (!opts.force && HYDRATED_WINS?.has(targetWin)) return Promise.resolve({ ok: true, cached: true });
    const br = getDockBridge(targetWin, opts);
    if (!br) {
      const attempt = Number(opts._attempt) || 0;
      const canWait = opts.retry !== false && attempt < 20 && isFn(targetWin.__agPrismDockCall || (!opts.storage ? G?.__agPrismDockCall : null));
      if (canWait && typeof setTimeout === 'function') {
        const tid = setTimeout(() => { HYDRATE_TIMERS.delete(tid); hydrateFromDisk(targetWin, { ...opts, _attempt: attempt + 1 }); }, 250);
        if (isFn(tid?.unref)) tid.unref();
        HYDRATE_TIMERS.add(tid);
      }
      return Promise.resolve({ ok: false, status: 'bridge-pending' });
    }
    HYDRATED_WINS?.add(targetWin);
    return Promise.resolve().then(() => br.call('mascot-bond-load', {})).then((res) => {
      if (!res || res.ok !== true || !res.snapshot) { HYDRATED_WINS?.delete(targetWin); return { ok: false, status: 'load-failed' }; }
      const st = resolveStorage(targetWin, opts);
      const diskSnap = sanitizeObj(res.snapshot), merged = mergeSnapshots(diskSnap, parseRaw(st));
      const active = st && LIVE_STORES ? LIVE_STORES.get(st) : null;
      if (active?.size) {
        mergeDeltasInto(merged, [...active].map((s) => s.getDeltas()));
        for (const s of active) copyChroma(merged, pickChroma(merged, s.getChroma()));
      }
      const pubSnap = cloneSnapshot(merged), diskPayload = cloneSnapshot(merged, true);
      try {
        st?.setItem?.(STORAGE_KEY, JSON.stringify(pubSnap));
        if (merged.chroma === true) st?.setItem?.(CHROMA_KEY, '1');
        else if (merged.chroma === false) st?.removeItem?.(CHROMA_KEY);
      } catch {}
      if (active) for (const s of active) s.adoptHydrated(merged);
      emitBondEv(targetWin, { ok: true, hydrated: true, snapshot: pubSnap });
      if ((!res.exists && hasProgress(diskPayload)) || JSON.stringify(cloneSnapshot(diskSnap, true)) !== JSON.stringify(diskPayload)) {
        syncDisk(targetWin, diskPayload, opts);
      }
      return { ok: true, hydrated: true, snapshot: pubSnap };
    }).catch(() => { HYDRATED_WINS?.delete(targetWin); return { ok: false, status: 'load-error' }; });
  }

  function readSnapshot(win, opts) {
    const st = resolveStorage(win, opts), base = parseRaw(st);
    const active = st && LIVE_STORES ? LIVE_STORES.get(st) : null;
    if (active?.size) mergeDeltasInto(base, [...active].map((s) => s.getDeltas()));
    return cloneSnapshot(base);
  }

  function createBondStore(win, opts = {}) {
    const st = resolveStorage(win, opts), doc = opts.document || win?.document || null;
    const getNow = isFn(opts.nowFn) ? opts.nowFn : () => Date.now();
    let state = parseRaw(st), dirty = false, saveTimer = 0, disposed = false;
    const deltaPets = Object.create(null), deltaCodex = Object.create(null), lastByKey = new Map();
    const chromaState = copyChroma({}, state);

    const clearSaveTimer = () => { if (saveTimer) { try { clearTimeout(saveTimer); } catch {} saveTimer = 0; } };
    const resetDeltas = () => { for (const k in deltaPets) delete deltaPets[k]; for (const k in deltaCodex) delete deltaCodex[k]; };
    const getDeltas = () => ({ pets: deltaPets, codex: deltaCodex });
    const adoptHydrated = (snap) => {
      if (disposed) return;
      state = sanitizeObj(snap); resetDeltas(); dirty = false; clearSaveTimer(); copyChroma(chromaState, snap);
    };
    const reg = { getDeltas, getChroma: () => chromaState, adoptHydrated };
    if (st && LIVE_STORES) (LIVE_STORES.get(st) || LIVE_STORES.set(st, new Set()).get(st)).add(reg);

    const writeNow = () => {
      try {
        state = mergeDeltasInto(parseRaw(st), [getDeltas()]);
        resetDeltas();
        st?.setItem?.(STORAGE_KEY, JSON.stringify(cloneSnapshot(state)));
        if (opts.syncDisk !== false) syncDisk(win, copyChroma(cloneSnapshot(state), pickChroma(state, chromaState)), opts);
      } catch {}
    };
    const flush = () => { clearSaveTimer(); if (!dirty) return false; dirty = false; writeNow(); return true; };
    const scheduleSave = () => {
      dirty = true; clearSaveTimer();
      if (typeof setTimeout === 'function') {
        saveTimer = setTimeout(() => { saveTimer = 0; if (dirty) { dirty = false; writeNow(); } }, 2500);
        if (isFn(saveTimer?.unref)) saveTimer.unref();
      }
    };
    const setChroma = (on) => { if (!disposed) { chromaState.chroma = Boolean(on); chromaState.chromaUpdatedAt = Date.now(); } };
    const getSnapshot = () => cloneSnapshot(
      Object.keys(deltaPets).length || Object.keys(deltaCodex).length ? mergeDeltasInto(parseRaw(st), [getDeltas()]) : state
    );

    const record = (entryId, speciesOrList = [], nowMs) => {
      const item = hasOwn(CODEX_BY_ID, entryId) ? CODEX_BY_ID[entryId] : null;
      if (!item || disposed) return { ok: false, entryId, xpGained: 0, discoveredNew: false, leveledUpSpecies: [], grantedBySpecies: {} };
      const tNow = nowMs !== undefined && isFin(Number(nowMs)) ? Number(nowMs) : getNow();
      const rec = state.codex[entryId] || (state.codex[entryId] = { n: 0, p: [] });
      const dRec = deltaCodex[entryId] || (deltaCodex[entryId] = { n: 0, p: [] });
      const wasDiscovered = rec.n > 0 || rec.p.length > 0;
      rec.n += 1; dRec.n += 1;
      const list = Array.isArray(speciesOrList) ? speciesOrList : speciesOrList ? [speciesOrList] : [];
      const uniqueSp = [...new Set(list.map(normalizeSpecies).filter((sp) => sp && (!item.species || item.species.includes(sp))))];
      let xpGained = 0, discoveredNew = !wasDiscovered;
      const leveledUpSpecies = [], grantedBySpecies = {};
      for (const sp of uniqueSp) {
        const pet = state.pets[sp], prevLv = resolveBondLevel(pet.xp).lv, cdKey = `${entryId}:${sp}`;
        const firstForSp = !rec.p.includes(sp);
        if (firstForSp) { rec.p.push(sp); if (!dRec.p.includes(sp)) dRec.p.push(sp); discoveredNew = true; }
        const lastAt = lastByKey.get(cdKey);
        if (item.xp > 0 && (firstForSp || lastAt === undefined || tNow - lastAt >= item.cdMs)) {
          pet.xp += item.xp; deltaPets[sp] = (deltaPets[sp] || 0) + item.xp;
          xpGained += item.xp; grantedBySpecies[sp] = item.xp; lastByKey.set(cdKey, tNow);
        }
        if (resolveBondLevel(pet.xp).lv > prevLv) leveledUpSpecies.push(sp);
      }
      scheduleSave();
      const res = { ok: true, entryId, xpGained, discoveredNew, leveledUpSpecies, grantedBySpecies };
      const detail = { ...res, snapshot: getSnapshot() };
      if (isFn(opts.onChange)) try { opts.onChange(detail); } catch {}
      emitBondEv(win, detail);
      return res;
    };

    const onVis = () => { if (doc?.hidden) flush(); };
    const onHide = () => { flush(); };
    if (isFn(doc?.addEventListener)) doc.addEventListener('visibilitychange', onVis);
    if (isFn(win?.addEventListener)) { win.addEventListener('pagehide', onHide); win.addEventListener('beforeunload', onHide); }
    if (opts.syncDisk !== false && win && (getDockBridge(win, opts) || isFn(win.__agPrismDockCall))) hydrateFromDisk(win, { storage: opts.storage });

    const dispose = () => {
      if (disposed) return;
      disposed = true; flush();
      const set = st && LIVE_STORES ? LIVE_STORES.get(st) : null;
      if (set) { set.delete(reg); if (!set.size) LIVE_STORES.delete(st); }
      if (isFn(doc?.removeEventListener)) try { doc.removeEventListener('visibilitychange', onVis); } catch {}
      if (isFn(win?.removeEventListener)) { try { win.removeEventListener('pagehide', onHide); } catch {} try { win.removeEventListener('beforeunload', onHide); } catch {} }
    };
    return { record, flush, setChroma, getSnapshot, dispose };
  }

  const INTERACTION_TO_CODEX = {
    chromaAwaken: 'chroma_cat', chromaRest: 'chroma_cat', sleepWakeGrumpy: 'sleep_wake',
    feedCoffee: 'feed_coffee', feedDonut: 'feed_donut', 'aura-complete': 'task_complete',
    crabBump: 'mini_crabs', crabPass: 'mini_crabs', dragBump: 'drag_social',
    dragPass: 'drag_social', ballisticBump: 'drag_social', bump: 'drag_social',
  };

  function pulseStageActors(res, mains, now) {
    if (!res || (!res.discoveredNew && !res.leveledUpSpecies?.length) || !Array.isArray(mains)) return;
    const lvSet = new Set(res.leveledUpSpecies || []);
    const hitSet = new Set(lvSet.size ? res.leveledUpSpecies : Object.keys(res.grantedBySpecies || {}));
    for (const a of mains) {
      if (a && hitSet.has(a.kind) && (!a.sym || now >= a.symUntil)) {
        a.sym = lvSet.has(a.kind) ? 'heart' : 'spark'; a.symUntil = now + 1100;
      }
    }
  }

  function recordStageInteraction(store, type, pair, now, ctx) {
    if (!store || !type) return null;
    const t = String(type);
    const id = INTERACTION_TO_CODEX[t]
      || (t.startsWith('slash:') ? 'slash_theater'
        : t.startsWith('effort-tier:') ? 'camp_handoff'
        : (t === 'leapfrog' || t === 'autoPerch' || t === 'greetTurn') ? 'drag_social' : null);
    if (!id) return null;
    let sp;
    if (id === 'chroma_cat') sp = 'cat';
    else if (id === 'task_complete' || id === 'mini_crabs') sp = ctx.mK();
    else if (id === 'slash_theater' || id === 'camp_handoff') sp = ctx.wK();
    else if (id === 'drag_social') {
      const parts = String(pair || '').split(/->|-/).map(normalizeSpecies).filter(Boolean);
      if (parts.length < 2) return null;
      sp = parts;
    } else sp = pair;
    if (t === 'chromaAwaken' || t === 'chromaRest') store.setChroma?.(t === 'chromaAwaken');
    const res = store.record(id, sp, now);
    pulseStageActors(res, ctx.mains(), now);
    return res;
  }

  function stepHoverPet(states, ent, evt, now, blocked) {
    if (!ent) return false;
    let st = states.get(ent);
    const resetStroke = () => { if (st) { st.x = null; st.dir = st.flips = st.span = st.t0 = st.at = 0; } };
    if (!evt) { resetStroke(); return false; }
    if (evt.buttons > 0 || !isFin(evt.clientX)) return false;
    if (blocked || (st && st.cd && now < st.cd)) { resetStroke(); return false; }
    const x = evt.clientX;
    if (!st) { st = { x: null, dir: 0, flips: 0, span: 0, t0: 0, at: 0, cd: 0 }; states.set(ent, st); }
    if (st.x == null || now - st.at > 600 || now - st.t0 > 1500) {
      st.x = x; st.dir = st.flips = st.span = 0; st.t0 = st.at = now; return false;
    }
    const dx = x - st.x, adx = Math.abs(dx);
    if (!dx) return false;
    st.at = now;
    if (adx >= 6 && (!st.dir || dx * st.dir < 0)) {
      if (st.dir) st.flips += 1;
      st.dir = dx > 0 ? 1 : -1; st.span += adx; st.x = x;
    } else if (st.dir && dx * st.dir > 0) { st.span += adx; st.x = x; }
    if (st.flips >= 3 && st.span >= 24) { resetStroke(); st.cd = now + 2500; return true; }
    return false;
  }

  function mountRigBond(win, cfg) {
    const store = createBondStore(win, { storage: cfg.storage, nowFn: cfg.nowFn });
    const petStates = new WeakMap();
    const mK = () => cfg.mains().map((a) => a.kind);
    const wK = () => { const w = cfg.workers(); return (w.length ? w : cfg.mains()).map((a) => a.kind); };
    const tK = (id) => cfg.tower(id).map(cfg.ent).filter((e) => e && !cfg.isMini(e)).map((e) => e.kind);
    const rb = (id, spMode, now = cfg.nowFn()) => {
      const sp = spMode === 0 || spMode === undefined ? mK()
        : spMode === 1 ? wK()
        : typeof spMode === 'string' && spMode.startsWith('t:') ? tK(spMode.slice(2)) : spMode;
      const res = store.record(id, sp, now);
      pulseStageActors(res, cfg.mains(), now);
      return res;
    };
    const ri = (type, pair, now) => recordStageInteraction(store, type, pair, now, { mK, wK, mains: cfg.mains });
    const pet = (ent, evt, blocked) => stepHoverPet(petStates, ent, evt, cfg.nowFn(), blocked);
    return { rb, ri, pet, state: store.getSnapshot, flush: store.flush, dispose: store.dispose };
  }

  function openCodex(opts) {
    if (opts?.win) hydrateFromDisk(opts.win);
    const ui = opts?.win?.__agPrismMascotCodexUi || G?.__agPrismMascotCodexUi || G?.window?.__agPrismMascotCodexUi || (typeof window !== 'undefined' && window?.__agPrismMascotCodexUi) || null;
    return ui && isFn(ui.openCodex) ? ui.openCodex(opts) : { ok: false, status: 'codex-ui-not-loaded' };
  }

  function dispose() {
    for (const tid of [...HYDRATE_TIMERS]) { HYDRATE_TIMERS.delete(tid); try { clearTimeout(tid); } catch {} }
  }

  if (typeof window !== 'undefined' && window && (isFn(window.__agPrismDockCall) || isFn(window.__agPrismDockBridge?.call))) {
    hydrateFromDisk(window);
  }

  return {
    STORAGE_KEY, EVENT_NAME, PET_SPECIES, BOND_LEVELS, CODEX_CATALOG,
    normalizeSpecies, resolveBondLevel, readSnapshot, createBondStore, mountRigBond, openCodex, hydrateFromDisk, dispose,
  };
});
