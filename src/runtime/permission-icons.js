// Antigravity 本地权限图标语义着色模块（Ch15 前置运行期模块：0 外部依赖、0 innerHTML、0 :has(、100% ASCII CSS）
(function (G) {
  'use strict';
  if (!G) return;

  const STYLE_ID = 'ag-prism-perm-icons-css';
  const ATTR_PRESET = 'data-ag-perm-preset';
  const frz = Object.freeze;
  const pair = (dark, light) => frz({ dark, light });

  /* @host-compat host-selectors.cjs#HOST_INTERACTION_SELECTORS */
  const S_TRIG = '[data-testid="permissions-selector-trigger"]';
  const S_MENU = '[data-testid="permissions-menu"]';
  const S_OPT = '[data-testid^="permissions-preset-option-"]';
  const S_GLOB = '[data-testid="permissions-use-global-settings"]';
  const OPT_PFX = S_OPT.slice(15, -2);
  const GLOB_TID = S_GLOB.slice(14, -2);

  // 严格对应 Antigravity 当前 4 个真实本地权限预设（安全 -> 高危色谱：绿 / 蓝 / 琥珀 / 红）
  // 宿主原文与 host-i18n 已验证译文：
  // - request_review: Request Review / 请求审查 / İnceleme İste
  // - default:        Default / 默认 / Varsayılan
  // - auto:           Auto / 自动 / Otomatik
  // - turbo:          Turbo / 极速 / Turbo
  const PERM_PRESET_PALETTE = frz({
    request_review: pair('#34D399', '#059669'),
    default: pair('#60A5FA', '#2563EB'),
    auto: pair('#FBBF24', '#D97706'),
    turbo: pair('#F87171', '#DC2626'),
  });

  // 按暗/亮主题生成纯 ASCII 样式表，通过 --ag-perm-ink 驱动底栏触发按钮与下拉菜单图标着色
  function buildPermIconsCss() {
    const H = 'html[data-ag-cs-style]';
    const HL = `${H}[data-ag-cs-theme="light"]`;
    const T = `${H} .agy-composer-footer ${S_TRIG}[${ATTR_PRESET}]`;
    const TH = `${T}:not(:disabled,[aria-disabled="true"],[data-disabled=""],[data-disabled="true"]):is(:hover,[aria-expanded="true"])`;
    const M = `${H} ${S_MENU}`;
    const MI = `${M} :is(${S_OPT},${S_GLOB}[${ATTR_PRESET}])`;
    const SEL = `${S_OPT}[data-ag-perm-selected="1"]`;
    const MS = `${M} ${SEL}`;
    const ink = 'var(--ag-perm-ink)';
    const I = '!important';
    const cm = (p) => `color-mix(in srgb,${ink} ${p}%,transparent)`;
    const bs = (p) => `box-shadow:inset 0 0 0 1px ${cm(p)}`;
    const bg = (p) => `background-color:${cm(p)}${I}`;
    const sv = (s) => `${s}>svg:first-of-type,${s}>span:first-child>svg`;
    const rules = [];
    for (const [k, pal] of Object.entries(PERM_PRESET_PALETTE)) {
      const sel = `:is([${ATTR_PRESET}="${k}"],[data-testid="${OPT_PFX}${k}"])`;
      rules.push(`${H} ${sel}{--ag-perm-ink:${pal.dark}}`, `${HL} ${sel}{--ag-perm-ink:${pal.light}}`);
    }
    rules.push(
      // >svg:first-of-type 匹配真实宿主 eid 直出 SVG；>span:first-child>svg 仅兼容本地模拟器 workbench/replica.js
      `${sv(T)}{color:${ink}${I};opacity:.96${I}}`,
      `${TH}{background:${cm(11)}${I};border-color:${cm(28)}${I}}`,
      `${sv(TH)}{opacity:1${I}}`,
      // 下拉菜单项图标固定包裹在 FQ 组件的 [data-icon] 容器内
      `${MI} [data-icon]{width:28px;height:28px;border-radius:7px;background:${cm(13)};${bs(24)};color:${ink}${I};transition:background-color .14s ease,box-shadow .14s ease}`,
      `${MI} [data-icon] svg{color:${ink}${I};opacity:1${I}}`,
      `${MI}:is(:hover,[data-highlighted]){${bg(8)};${bs(18)}${I}}`,
      `${MS}{${bg(11)};${bs(24)},inset 0 1px 0 rgba(255,255,255,.07)${I}}`,
      `${MS} [data-icon]{background:${cm(19)};${bs(36)}}`,
      // 亮色主题显式覆盖 style.css 中菜单选中项的默认灰底
      `${HL} ${S_MENU} ${SEL}{${bg(10)};${bs(22)}${I}}`
    );
    return rules.join('\n');
  }

  const PERM_ICONS_CSS = buildPermIconsCss();

  const ga = (e, k) => e?.getAttribute?.(k);
  const ra = (e, k) => e?.removeAttribute?.(k);
  const qs = (e, s) => e?.querySelector?.(s) || null;
  const qa = (e, s) => e?.querySelectorAll?.(s) || [];

  // 仅识别英文宿主原文与已验证的 zh-CN / tr host-i18n 译文，未知值一律 Fail-Closed 返回空串
  function normPermPreset(raw) {
    // 剥离土耳其语大写 İ 经 toLowerCase() 产生的组合上点 U+0307，确保 'İnceleme İste' 正确匹配
    const s = String(raw || '').trim().toLowerCase().replace(/\u0307/g, '');
    if (!s) return '';
    if (/request[_ -]?review|请求审查|inceleme iste/.test(s)) return 'request_review';
    if (/\bturbo\b|极速/.test(s)) return 'turbo';
    if (/\bauto\b|\botomatik\b|自动/.test(s)) return 'auto';
    if (/\bdefault\b|\bvarsay[ıi]lan\b|默认/.test(s)) return 'default';
    return '';
  }

  // 缓存 React Fiber 键名，与 host-workbench-enhancer 300Hz 热路径保持一致
  let cachedFiberKey = '';
  // 从权限图标 SVG 向上回溯 React Fiber，读取宿主 eid 组件的 preset 属性（语言无关）
  function readFiberPreset(svgNode) {
    if (!svgNode) return '';
    try {
      let f = cachedFiberKey ? svgNode[cachedFiberKey] : null;
      if (!f) {
        const fk = Object.keys(svgNode).find((k) => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'));
        if (fk) f = svgNode[(cachedFiberKey = fk)];
      }
      for (let d = 0; d < 10 && f; d++, f = f.return) {
        const p = f.memoizedProps?.preset;
        const norm = typeof p === 'string' && p ? normPermPreset(p) : '';
        if (norm) return norm;
      }
    } catch {}
    return '';
  }

  // 预设解析链：data-testid 后缀 -> SVG React Fiber preset -> 模拟器 data-ag-perm-mode / aria-label / 文本兜底
  function readPermPreset(el) {
    if (!el) return '';
    const tid = ga(el, 'data-testid') || '';
    if (tid.startsWith(OPT_PFX)) return normPermPreset(tid.slice(26));
    const fromFiber = readFiberPreset(qs(el, 'svg'));
    if (fromFiber) return fromFiber;
    // permissions-use-global-settings 仅信 Fiber，避免描述文本误命中关键词
    if (tid === GLOB_TID) return '';
    // data-ag-perm-mode 仅由本地模拟器 workbench/replica.js 输出，真实宿主走 aria-label / textContent 兜底
    return normPermPreset(ga(el, 'data-ag-perm-mode')) || normPermPreset(ga(el, 'aria-label')) || normPermPreset(el.textContent);
  }

  function ensureStyle(doc) {
    if (!doc?.createElement) return null;
    const existing = doc.getElementById?.(STYLE_ID);
    if (existing) return existing;
    const host = doc.head || doc.documentElement;
    if (!host?.appendChild) return null;
    const st = doc.createElement('style');
    st.id = STYLE_ID;
    st.textContent = PERM_ICONS_CSS;
    host.appendChild(st);
    return st;
  }

  // 先读后写并交由调用方 runMut / setA 批处理，避免触发 DOM MutationObserver 自激
  function sync(doc, runMut, setA) {
    if (!doc?.querySelectorAll) return;
    const trigs = qa(doc, S_TRIG);
    const menus = qa(doc, S_MENU);
    const hasStyle = Boolean(doc.getElementById?.(STYLE_ID));
    if (hasStyle && !trigs.length && !menus.length) return;
    const run = typeof runMut === 'function' ? runMut : (fn) => fn();
    const put = typeof setA === 'function' ? setA : (el, k, v) => { if (el && ga(el, k) !== v) el.setAttribute?.(k, String(v)); };
    const tag = (el, p) => (p ? put(el, ATTR_PRESET, p) : el?.hasAttribute?.(ATTR_PRESET) && ra(el, ATTR_PRESET));
    run(() => {
      if (!hasStyle) ensureStyle(doc);
      for (const tr of trigs) tag(tr, readPermPreset(tr));
      for (const menu of menus) {
        for (const o of qa(menu, S_OPT)) tag(o, readPermPreset(o));
        const glob = qs(menu, S_GLOB);
        if (glob) tag(glob, readPermPreset(glob));
      }
    });
  }

  function destroy(doc) {
    if (!doc) return;
    try { doc.getElementById?.(STYLE_ID)?.remove?.(); } catch {}
    try { for (const el of qa(doc, `[${ATTR_PRESET}]`)) ra(el, ATTR_PRESET); } catch {}
  }

  const api = {
    STYLE_ID,
    ATTR_PRESET,
    PERM_PRESET_PALETTE,
    PERM_ICONS_CSS,
    normPermPreset,
    readFiberPreset,
    readPermPreset,
    ensureStyle,
    sync,
    destroy,
  };
  G.__agPrismPermIcons = api;
  if (G.window && G.window !== G) G.window.__agPrismPermIcons = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
