'use strict';
(function (root, factory) {
  const mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.__agPrismUserBubbleStyle = mod;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  const STYLE_ID = 'ag-prism-user-bubble-css';
  const LG = 'linear-gradient(';
  const MK = `${LG}#FFF 0 0)`;
  const MASK = `content:"";position:absolute;pointer-events:none;-webkit-mask:${MK} content-box,${MK};-webkit-mask-composite:xor;mask:${MK} content-box,${MK};mask-composite:exclude;`;

  function buildCss(dark, mode, auraStyle, lightPreset, perfOff) {
    const isPrism = mode === 'prism';
    if (!isPrism && mode !== 'aura') return '';
    const sel = `html:root[data-ag-cs-style="1"][data-ag-cs-theme="${dark ? 'dark' : 'light'}"] :is([data-testid="user-message-bubble"],.agy-user-bubble)`;
    const alab = !dark && lightPreset === 'alabaster';
    const neon = dark && auraStyle === 'neon';
    const grad = `${LG}135deg,${dark ? (neon ? '#56C4F8,#8E6CEB 50%,#DC5CE0' : '#4285F4,#EB453D 36%,#F5AD0F 68%,#36AD54') : alab ? '#C25934,#D97706 42%,#E11D48 72%,#6366F1' : '#2563EB,#EA4335 36%,#D97706 68%,#059669'})`;
    const base = `position:relative!important;overflow:visible!important;`;
    const tail = `transition:transform .25s ease!important}${sel}:hover{transform:translateY(-1px)!important}${sel}::after{${MASK}inset:-36px;padding:36px;border-radius:52px;background:${grad} content-box;filter:blur(${dark ? 12 : 11}px);opacity:0;transition:opacity .28s ease}${sel}:hover::after{opacity:${dark ? (isPrism ? '.44' : '.54') : isPrism ? '.56' : '.60'}}`;
    if (isPrism) {
      const bfV = perfOff ? 'none' : `blur(14px) saturate(${dark ? 1.15 : 1.25})`;
      const [bgC, rTop, g1, g2, s1, s2, s3] = dark
        ? ['#13151DE8', '#FFFFFF14', '#1C1F2A94', '#0E101685', '#FFFFFF29', '#FFFFFF0A', '8px 20px -8px #000000A6']
        : alab
          ? ['#FFFDF8F0', '#FFFDF8E0', '#FFFCF5C2', '#F5F0E6A3', '#FFFFFFF5', '#0F172A0A', '6px 18px -8px #0F172A24']
          : ['#FFFFFFF0', '#FFFFFFE0', '#FFFFFFBD', '#F6F9FF9E', '#FFFFFFF5', '#0F172A0A', '6px 18px -8px #0F172A24'];
      return `${sel}{${base}background-color:${perfOff ? bgC : '#0000'}!important;background-image:radial-gradient(120% 55% at 50% 0,${rTop},#0000 62%),${LG}168deg,${g1},${g2})!important;-webkit-backdrop-filter:${bfV}!important;backdrop-filter:${bfV}!important;border-color:#0000!important;box-shadow:inset 0 1px 0 ${s1},inset 0 -1px 0 ${s2},0 ${s3}!important;${tail}${sel}::before{${MASK}inset:0;padding:1px;border-radius:inherit;z-index:2;background:${grad};opacity:${dark ? '.62' : '.64'}}`;
    }
    const [bgC, auraStops, bdC, s1, s2] = dark
      ? ['#12141BE0', neon ? '#56C4F833,#8E6CEB30 52%,#DC5CE02B' : '#4285F430,#EB453D24 42%,#F5AD0F21 72%,#36AD542B', '#FFFFFF1C', '#FFFFFF1A', '6px 16px -8px #00000099']
      : alab
        ? ['#FFFCF6D6', '#C2593440,#D9770638 42%,#E11D4830 72%,#6366F138', '#2A20141C', '#FFFFFFEB', '5px 14px -8px #2A201421']
        : ['#FFFFFFD1', '#2563EB40,#EA433536 42%,#D9770636 72%,#0596693D', '#0F172A1A', '#FFFFFFEB', '5px 14px -8px #0F172A21'];
    return `${sel}{${base}background-color:${bgC}!important;background-image:${LG}125deg,${auraStops})!important;border-color:${bdC}!important;box-shadow:inset 0 1px 0 ${s1},0 ${s2}!important;${tail}`;
  }

  function dispose(doc) {
    try { doc?.getElementById?.(STYLE_ID)?.remove?.(); } catch {}
  }

  function sync(doc, dark, modeOrCfg, auraStyle, perfOff) {
    if (!doc) return;
    const isObj = modeOrCfg && typeof modeOrCfg === 'object';
    const mode = isObj ? modeOrCfg.userBubbleStyle : modeOrCfg;
    const aura = isObj ? modeOrCfg.darkAuraStyle : auraStyle;
    const lp = isObj ? modeOrCfg.lightPreset : 'crystal';
    const pOff = isObj ? auraStyle === 'performance' : perfOff;
    if (mode !== 'prism' && mode !== 'aura') { dispose(doc); return; }
    const css = buildCss(!!dark, mode, aura, lp, pOff);
    if (!css) { dispose(doc); return; }
    const host = doc.head || doc.documentElement;
    if (!host) return;
    let st = typeof doc.getElementById === 'function' ? doc.getElementById(STYLE_ID) : null;
    if (!st) {
      st = doc.createElement('style');
      st.id = STYLE_ID;
      try { st.setAttribute?.('data-ag-prism-owned', '1'); } catch {}
      host.appendChild(st);
    }
    if (st.textContent !== css) st.textContent = css;
  }

  return { STYLE_ID, sync, dispose };
});
