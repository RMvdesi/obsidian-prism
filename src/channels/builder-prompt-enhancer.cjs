// Modified by Yaniuan on 2026-11-29: extract Channel 22 Prompt Enhancer builder to keep builders-addons under Law 2 limits.
'use strict';

const fs = require('fs');
const path = require('path');
const {
  getFileSig,
  sha256Text,
  computeHash,
  serializeJsonForEval,
} = require('../utils/fs-safe.cjs');
const { reconcileConfigAliases } = require('../config/schema.cjs');
const { resolveBundleCachePathOption } = require('../compiler/cache-validate.cjs');
const { minifySingleSource } = require('../compiler/js-string-pool.cjs');
const { CHANNEL_MAIN_FRAME_HOST_GUARD } = require('./host-guard.cjs');

function createPromptEnhancerBuilder({ rootDir, readConfig, bundleCache }) {
  function readCompiledPromptEnhancerAssets(opts = null) {
    const files = [
      'vendor/prompt-enhancer/prompt-enhancer-i18n.js',
      'vendor/prompt-enhancer/prompt-enhancer-client.js',
      'vendor/prompt-enhancer/prompt-enhancer-settings-ui.js',
    ].map((rel) => ({ rel, fullPath: path.join(rootDir, ...rel.split('/')) }));
    if (files.some(({ fullPath }) => !fs.existsSync(fullPath))) return { minRuntime: '', codeHash: '' };
    const sig = files.map(({ fullPath }) => getFileSig(fullPath)).join('|');
    const cachePath = resolveBundleCachePathOption(opts);
    const cached = bundleCache.getChannelMemCache('promptEnhancer');
    if (!cachePath && cached?.sig === sig && cached.codeHash) return cached;
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'promptEnhancer',
      sig,
      fileEntries: files,
      opts,
      compileFn: () => {
        const minRuntime = files.map(({ fullPath }) => minifySingleSource(fs.readFileSync(fullPath, 'utf8'), { allowMemberProps: false })).join(';\n');
        return { minRuntime, codeHash: computeHash(minRuntime) };
      },
      toCacheEntry: (assets, sourceHash) => ({
        sourceHash,
        codeHash: assets.codeHash,
        minRuntime: assets.minRuntime,
        payloadSha256: sha256Text(`${assets.codeHash}\0${assets.minRuntime}`),
        updatedAt: Date.now(),
      }),
      fromCacheEntry: (entry) => ({ minRuntime: entry.minRuntime, codeHash: entry.codeHash }),
    });
  }

  // Channel 22 is compiled and injected only while the schema feature flag is on.
  function buildPromptEnhancerExpression(config = null, opts = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    if (cfg.promptEnhancer !== 'on') return '';
    const { minRuntime, codeHash } = readCompiledPromptEnhancerAssets(opts);
    if (!minRuntime || !codeHash) return '';
    const hashJson = serializeJsonForEval(codeHash);
    return `(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}
    const targetHash = ${hashJson};
    const cleanup = () => {
      try { (window.__agPrismPromptEnhancer || globalThis.__agPrismPromptEnhancer)?.destroy?.(); } catch {}
      try { (window.__agPrismPromptEnhancerBridge || globalThis.__agPrismPromptEnhancerBridge)?.dispose?.(); } catch {}
      for (const key of ['__agPrismPromptEnhancer','__agPrismPromptEnhancerBridge','__agPrismPromptEnhancerResolve','__agPrismPromptEnhancerSettingsUi','__prismMountPromptEnhancerUi','__agPrismPromptEnhancerFactory','__agPrismPromptEnhancerI18n']) { try { delete window[key]; } catch {} try { delete globalThis[key]; } catch {} }
      try { document.getElementById?.('ag-prism-prompt-enhancer-css')?.remove?.(); } catch {}
      try { document.querySelectorAll?.('[data-testid="prism-prompt-enhancer-trigger"],[data-testid="prism-prompt-enhancer-host"],[data-testid="prism-prompt-enhancer-panel"]')?.forEach?.((n) => n.remove()); } catch {}
      try { const slot = document.querySelector?.('[data-testid="prism-prompt-enhancer-slot"]'); if (slot) { slot.__agPrismPeUiHandle?.destroy?.(); slot.__agPrismPeUiHandle = null; while (slot.firstChild) slot.removeChild(slot.firstChild); } } catch {}
    };
    const mountSettings = () => {
      try {
        const sec = document.getElementById?.('ag-cs-settings-sec') || document.getElementById?.('ag-prism-settings-sec');
        sec?.__prismMountPromptEnhancerUi?.();
      } catch {}
    };
    const existing = window.__agPrismPromptEnhancer || globalThis.__agPrismPromptEnhancer;
    if (existing && !existing.getDebugState?.()?.destroyed && existing.__prismCodeHash === targetHash) {
      if (!existing.getDebugState?.()?.initialized) { try { existing.refresh?.(); } catch {} }
      try { mountSettings(); } catch {}
      return { ok: true, reused: true, codeHash: targetHash };
    }
    cleanup();
    ;${minRuntime};
    let mounted = window.__agPrismPromptEnhancer || globalThis.__agPrismPromptEnhancer;
    const factory = window.__agPrismPromptEnhancerFactory || globalThis.__agPrismPromptEnhancerFactory;
    if (!mounted && typeof factory === 'function') { try { mounted = factory({ window, document }); } catch {} }
    if (mounted && typeof mounted === 'object') { mounted.__prismCodeHash = targetHash; try { window.__agPrismPromptEnhancer = mounted; } catch {} try { globalThis.__agPrismPromptEnhancer = mounted; } catch {} }
    mountSettings();
    return { ok: true, status: 'mounted', codeHash: targetHash };
  } catch (err) { return { ok: false, status: 'error', channel: 'promptEnhancer', error: String(err && err.message || err).slice(0, 300), stack: String(err && err.stack || err).slice(0, 600) }; }
  })()`;
  }

  function shouldEnablePromptEnhancer(config = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    return cfg?.promptEnhancer === 'on';
  }

  return {
    buildPromptEnhancerExpression,
    shouldEnablePromptEnhancer,
  };
}

module.exports = {
  createPromptEnhancerBuilder,
};
