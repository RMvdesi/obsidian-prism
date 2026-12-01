'use strict';
(function (root, factory) {
  const mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.__agPrismUserBubbleStyle = mod;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  const STYLE_ID = 'ag-prism-user-bubble-css';
  const MASK = 'content:"";position:absolute;pointer-events:none;-webkit-mask:linear-gradient(#FFF 0 0) content-box,linear-gradient(#FFF 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#FFF 0 0) content-box,linear-gradient(#FFF 0 0);mask-composite:exclude;';

  function buildCss(dark, mode, auraStyle, lightPreset, perfOff) {
    if (mode !== 'prism' && mode !== 'aura') return '';
    const sel = `html:root[data-ag-cs-style="1"][data-ag-cs-theme="${dark ? 'dark' : 'light'}"] :is([data-testid="user-message-bubble"],.agy-user-bubble)`;
    const bfOff = '-webkit-backdrop-filter:none!important;backdrop-filter:none!important;';
    if (dark) {
      const neon = auraStyle === 'neon';
      const grad = neon
        ? 'linear-gradient(135deg,#56C4F8,#8E6CEB 50%,#DC5CE0)'
        : 'linear-gradient(135deg,#4285F4,#EB453D 36%,#F5AD0F 68%,#36AD54)';
      const halo = `${sel}::after{${MASK}inset:-36px;padding:36px;border-radius:52px;background:${grad} content-box;filter:blur(12px);opacity:0;transition:opacity .28s ease}${sel}:hover::after{opacity:${mode === 'prism' ? '.44' : '.54'}}`;
      if (mode === 'prism') {
        const bf = perfOff ? bfOff : '-webkit-backdrop-filter:blur(14px) saturate(1.15)!important;backdrop-filter:blur(14px) saturate(1.15)!important;';
        return (
          `${sel}{position:relative!important;overflow:visible!important;background-color:${perfOff ? '#13151DE8' : '#0000'}!important;background-image:radial-gradient(120% 55% at 50% 0,#FFFFFF14,#0000 62%),linear-gradient(168deg,#1C1F2A94,#0E101685)!important;${bf}border-color:#0000!important;box-shadow:inset 0 1px 0 #FFFFFF29,inset 0 -1px 0 #FFFFFF0A,0 8px 20px -8px #000000A6!important;transition:transform .25s ease!important}` +
          `${sel}:hover{transform:translateY(-1px)!important}` +
          `${sel}::before{${MASK}inset:0;padding:1px;border-radius:inherit;z-index:2;background:${grad};opacity:.62}` +
          halo
        );
      }
      const auraBg = neon
        ? 'linear-gradient(125deg,#56C4F833,#8E6CEB30 52%,#DC5CE02B)'
        : 'linear-gradient(125deg,#4285F430,#EB453D24 42%,#F5AD0F21 72%,#36AD542B)';
      return (
        `${sel}{position:relative!important;overflow:visible!important;background-color:#12141BE0!important;background-image:${auraBg}!important;border-color:#FFFFFF1C!important;box-shadow:inset 0 1px 0 #FFFFFF1A,0 6px 16px -8px #00000099!important;transition:transform .25s ease!important}` +
        `${sel}:hover{transform:translateY(-1px)!important}` +
        halo
      );
    }
    const alab = lightPreset === 'alabaster';
    const grad = alab
      ? 'linear-gradient(135deg,#C25934,#D97706 42%,#E11D48 72%,#6366F1)'
      : 'linear-gradient(135deg,#2563EB,#EA4335 36%,#D97706 68%,#059669)';
    const halo = `${sel}::after{${MASK}inset:-36px;padding:36px;border-radius:52px;background:${grad} content-box;filter:blur(11px);opacity:0;transition:opacity .28s ease}${sel}:hover::after{opacity:${mode === 'prism' ? '.56' : '.60'}}`;
    if (mode === 'prism') {
      const bf = perfOff ? bfOff : '-webkit-backdrop-filter:blur(14px) saturate(1.25)!important;backdrop-filter:blur(14px) saturate(1.25)!important;';
      const bgImg = alab
        ? 'radial-gradient(120% 55% at 50% 0,#FFFDF8E0,#0000 62%),linear-gradient(168deg,#FFFCF5C2,#F5F0E6A3)'
        : 'radial-gradient(120% 55% at 50% 0,#FFFFFFE0,#0000 62%),linear-gradient(168deg,#FFFFFFBD,#F6F9FF9E)';
      return (
        `${sel}{position:relative!important;overflow:visible!important;background-color:${perfOff ? (alab ? '#FFFDF8F0' : '#FFFFFFF0') : '#0000'}!important;background-image:${bgImg}!important;${bf}border-color:#0000!important;box-shadow:inset 0 1px 0 #FFFFFFF5,inset 0 -1px 0 #0F172A0A,0 6px 18px -8px #0F172A24!important;transition:transform .25s ease!important}` +
        `${sel}:hover{transform:translateY(-1px)!important}` +
        `${sel}::before{${MASK}inset:0;padding:1px;border-radius:inherit;z-index:2;background:${grad};opacity:.64}` +
        halo
      );
    }
    const auraBg = alab
      ? 'linear-gradient(125deg,#C2593440,#D9770638 42%,#E11D4830 72%,#6366F138)'
      : 'linear-gradient(125deg,#2563EB40,#EA433536 42%,#D9770636 72%,#0596693D)';
    return (
      `${sel}{position:relative!important;overflow:visible!important;background-color:${alab ? '#FFFCF6D6' : '#FFFFFFD1'}!important;background-image:${auraBg}!important;border-color:${alab ? '#2A20141C' : '#0F172A1A'}!important;box-shadow:inset 0 1px 0 #FFFFFFEB,0 5px 14px -8px ${alab ? '#2A201421' : '#0F172A21'}!important;transition:transform .25s ease!important}` +
      `${sel}:hover{transform:translateY(-1px)!important}` +
      halo
    );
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
