// Electron native Windows titleBarOverlay synchronization (prevents dark/light race on theme switches)
(function (root, factory) {
  const api = factory(root);
  if (root) root.__agPrismTitleBarOverlay = api;
  if (typeof window !== 'undefined' && window && window !== root) {
    window.__agPrismTitleBarOverlay = api;
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (G) {
  'use strict';

  let lastOverlay = null;
  let cvCtx = null;
  let boundWin = null;
  let savedOpts = null;
  let rzTimer = 0;

  const onWinFocus = () => {
    if (savedOpts) syncTitleBarOverlay({ ...savedOpts, isDark: undefined });
  };
  const onWinResize = () => {
    if (!savedOpts || rzTimer || typeof boundWin?.setTimeout !== 'function') return;
    rzTimer = boundWin.setTimeout(() => {
      rzTimer = 0;
      if (savedOpts) syncTitleBarOverlay({ ...savedOpts, isDark: undefined });
    }, 180);
  };
  function unbindWin() {
    unwatch();
    if (rzTimer && typeof boundWin?.clearTimeout === 'function') {
      try { boundWin.clearTimeout(rzTimer); } catch {}
    }
    rzTimer = 0;
    if (boundWin && typeof boundWin.removeEventListener === 'function') {
      try { boundWin.removeEventListener('focus', onWinFocus); } catch {}
      try { boundWin.removeEventListener('resize', onWinResize); } catch {}
    }
    boundWin = null;
    savedOpts = null;
  }

  const hex2 = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  const rgbToHex = (c) => '#' + hex2(c[0]) + hex2(c[1]) + hex2(c[2]);

  const parseChan = (tok, scale = 1) => {
    const s = String(tok || '').trim();
    if (!s) return NaN;
    const pct = s.endsWith('%');
    const v = parseFloat(pct ? s.slice(0, -1) : s);
    return Number.isFinite(v) ? (pct ? (v * 255) / 100 : v * scale) : NaN;
  };

  const parseAlpha = (tok) => {
    if (tok === undefined) return 1;
    const s = String(tok).trim();
    if (!s) return 1;
    const pct = s.endsWith('%');
    const v = parseFloat(pct ? s.slice(0, -1) : s);
    return Number.isFinite(v) ? Math.max(0, Math.min(1, pct ? v / 100 : v)) : 1;
  };

  function parseOverlayRgb(raw, baseRgb, doc, allowCv = true) {
    const s = String(raw || '').trim();
    if (!s || s.toLowerCase() === 'transparent') return null;
    let rgba = null;
    if (s[0] === '#') {
      const h = s.slice(1);
      if (/^[0-9a-f]{3,4}$/i.test(h)) {
        rgba = [
          parseInt(h[0] + h[0], 16),
          parseInt(h[1] + h[1], 16),
          parseInt(h[2] + h[2], 16),
          h[3] ? parseInt(h[3] + h[3], 16) / 255 : 1,
        ];
      } else if (/^[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(h)) {
        rgba = [
          parseInt(h.slice(0, 2), 16),
          parseInt(h.slice(2, 4), 16),
          parseInt(h.slice(4, 6), 16),
          h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
        ];
      }
    } else {
      const rm = /^rgba?\(([^)]+)\)$/i.exec(s) || /^color\(\s*srgb\s+([^)]+)\)$/i.exec(s);
      if (rm) {
        const scale = /^color\(/i.test(s) ? 255 : 1;
        const slash = rm[1].split('/');
        const chans = slash[0].trim().split(/[\s,]+/).filter(Boolean);
        if (chans.length >= 3) {
          const r = parseChan(chans[0], scale);
          const g = parseChan(chans[1], scale);
          const b = parseChan(chans[2], scale);
          const a = parseAlpha(slash.length > 1 ? slash[1] : chans[3]);
          if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) rgba = [r, g, b, a];
        }
      } else if (allowCv && doc && typeof doc.createElement === 'function') {
        if (cvCtx === null) {
          try {
            cvCtx = doc.createElement('canvas')?.getContext?.('2d') || false;
          } catch {
            cvCtx = false;
          }
        }
        if (cvCtx) {
          cvCtx.fillStyle = '#010203';
          cvCtx.fillStyle = s;
          const norm = String(cvCtx.fillStyle || '');
          if (norm && norm !== '#010203') return parseOverlayRgb(norm, baseRgb, doc, false);
        }
      }
    }
    if (!rgba || rgba[3] <= 0) return null;
    const a = rgba[3];
    if (a < 1) {
      if (!baseRgb) return null;
      return [
        Math.round(rgba[0] * a + baseRgb[0] * (1 - a)),
        Math.round(rgba[1] * a + baseRgb[1] * (1 - a)),
        Math.round(rgba[2] * a + baseRgb[2] * (1 - a)),
      ];
    }
    return [
      Math.max(0, Math.min(255, Math.round(rgba[0]))),
      Math.max(0, Math.min(255, Math.round(rgba[1]))),
      Math.max(0, Math.min(255, Math.round(rgba[2]))),
    ];
  }

  function parseRgba(raw) {
    const m = /^(rgba?|oklab)\(([^)]+)\)$/i.exec(raw);
    const sl = m && m[2].split('/');
    const ch = m && sl[0].trim().split(/[\s,]+/);
    if (!ch || ch.length < 3) return null;
    const a = parseAlpha(sl[1] || ch[3]);
    let o = ch.slice(0, 3).map((t) => parseChan(t));
    if (m[1].length > 4) {
      const L = parseFloat(ch[0]) / (ch[0].endsWith('%') ? 100 : 1);
      const x = L * L * L;
      o = parseFloat(ch[1]) || parseFloat(ch[2]) ? [NaN] : Array(3).fill(255 * Math.max(0, Math.min(1, x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)));
    }
    return o.every(Number.isFinite) && a > 0 ? o.concat(a) : null;
  }
  const compositeLayers = (base, layers) =>
    layers.reduceRight((o, l) => o.map((v, i) => l[i] * l[3] + v * (1 - l[3])), base).map(Math.round);
  function sample(win, doc) {
    const out = [];
    try {
      let r = win.navigator?.windowControlsOverlay?.getTitlebarAreaRect?.();
      r = r?.width ? r : doc.querySelector('[data-testid="title-menu-bar"]')?.getBoundingClientRect();
      for (const el of r?.width ? doc.elementsFromPoint(r.right - 3, r.top + r.height / 2) : []) {
        const st = win.getComputedStyle(el);
        const c = parseRgba(st.backgroundColor);
        if (!c) continue;
        if (c[3] > 0.99) break;
        c[3] *= Math.min(1, st.opacity) || 0;
        out.push(c);
      }
    } catch {}
    return out;
  }

  let watch = null;
  function unwatch() {
    try {
      watch.mo?.disconnect();
      watch.doc.removeEventListener('transitionend', watch.fire, true);
      watch.win.clearTimeout(watch.timer);
    } catch {}
    watch = null;
  }
  function bindWatch(win, doc) {
    if (watch?.doc === doc) return;
    unwatch();
    const w = (watch = { win, doc, timer: 0 });
    w.fire = () => {
      w.timer ||= win.setTimeout(() => {
        w.timer = 0;
        if (savedOpts) syncTitleBarOverlay({ ...savedOpts, dedupe: true });
      }, 60);
    };
    try {
      w.mo = new win.MutationObserver(w.fire);
      w.mo.observe(doc.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
      w.mo.observe(doc.body, { childList: true });
      doc.addEventListener('transitionend', w.fire, true);
    } catch {}
  }

  function detectDarkTheme(doc) {
    for (const el of [doc?.body, doc?.documentElement]) {
      const cl = el && el.classList;
      if (!cl || typeof cl.contains !== 'function') continue;
      if (cl.contains('theme-light') || cl.contains('light-theme') || cl.contains('light')) return false;
      if (cl.contains('theme-dark') || cl.contains('dark') || cl.contains('dark-theme')) return true;
    }
    return true;
  }

  function syncTitleBarOverlay(opts = {}) {
    const win = opts.win || (typeof window !== 'undefined' ? window : G);
    const doc = opts.doc || win?.document || (typeof document !== 'undefined' ? document : null);
    const en = win?.electronNative;
    if (!en || typeof en.setTitleBarOverlay !== 'function' || en.customWindowControls === true) return null;

    const teardown = opts.teardown === true;
    const dk = typeof opts.isDark === 'boolean' ? opts.isDark : detectDarkTheme(doc);
    const pal = teardown ? 'host' : String(opts.palette || 'obsidian');
    const lp = String(opts.lightPreset || 'crystal');
    const styleId = String(opts.styleId || 'ag-prism-css');

    if (teardown) {
      unbindWin();
    } else {
      if (boundWin !== win) {
        unbindWin();
        if (typeof win?.addEventListener === 'function') {
          try {
            win.addEventListener('focus', onWinFocus);
            win.addEventListener('resize', onWinResize);
            boundWin = win;
          } catch {}
        }
      }
      savedOpts = { win, doc, palette: pal, lightPreset: lp, styleId };
      bindWatch(win, doc);
    }

    const [fbBg, fbSym] =
      pal === 'warm'
        ? (dk ? ['#10100f', '#cec8bc'] : ['#ebe6dc', '#3f3830'])
        : pal === 'host'
          ? (dk ? ['#131313', '#fafafa'] : ['#ffffff', '#000000'])
          : (dk ? ['#09090b', '#c4c4ce'] : lp === 'alabaster' ? ['#ebe6dc', '#3f3830'] : ['#e8eef6', '#334155']);

    const html = doc?.documentElement || null;
    const canReadCss = teardown || pal === 'host' || Boolean(doc?.getElementById?.(styleId)?.sheet);
    let cs = null;
    if (html && canReadCss && typeof win?.getComputedStyle === 'function') {
      try {
        cs = win.getComputedStyle(html);
      } catch {
        cs = null;
      }
    }
    const readVar = (k) => String(cs?.getPropertyValue?.(k) || html?.style?.getPropertyValue?.(k) || '').trim();
    const baseBg = (canReadCss && parseOverlayRgb(readVar('--background'), null, doc)) || (dk ? [19, 19, 19] : [255, 255, 255]);
    const sbRgb = canReadCss ? parseOverlayRgb(readVar('--sidebar'), baseBg, doc) : null;
    const baseColor = sbRgb ? rgbToHex(sbRgb) : fbBg;
    const scrim = teardown ? [] : sample(win, doc);
    const fgBase = sbRgb || parseOverlayRgb(baseColor, null, doc);
    const color = scrim.length ? rgbToHex(compositeLayers(fgBase || [0, 0, 0], scrim)) : baseColor;
    const symRgb = canReadCss ? parseOverlayRgb(readVar('--secondary-foreground'), fgBase, doc) : null;
    const symbolColor = symRgb ? rgbToHex(symRgb) : fbSym;

    if (opts.dedupe === true && lastOverlay && lastOverlay.color === color && lastOverlay.symbolColor === symbolColor) return { ...lastOverlay };
    lastOverlay = teardown ? null : { color, symbolColor };
    try {
      en.setTitleBarOverlay({ color, symbolColor });
    } catch {}
    return lastOverlay ? { ...lastOverlay } : { color, symbolColor };
  }

  return {
    parseOverlayRgb,
    rgbToHex,
    parseRgba,
    compositeLayers,
    syncTitleBarOverlay,
    getLastOverlay: () => (lastOverlay ? { ...lastOverlay } : null),
    dispose: (doc, win) => {
      unbindWin();
      syncTitleBarOverlay({ win: win || (typeof window !== 'undefined' ? window : G), doc, teardown: true });
      lastOverlay = null;
      cvCtx = null;
    },
  };
});
