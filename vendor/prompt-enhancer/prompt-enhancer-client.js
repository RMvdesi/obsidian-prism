// Modified by Yaniuan on 2026-11-28: add the downstream Prompt Enhancer module.
// Obsidian Prism - Channel 22 Prompt Enhancer client runtime.
// The module is inert until the user enables it in Beta settings.
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const BINDING_NAME = '__agPrismPromptEnhancerCall';
  const STYLE_ID = 'ag-prism-prompt-enhancer-css';
  const BUTTON_TESTID = 'prism-prompt-enhancer-trigger';
  const RESTORE_TESTID = 'prism-prompt-enhancer-restore';
  const BUTTON_HOST_TESTID = 'prism-prompt-enhancer-host';
  const PANEL_TESTID = 'prism-prompt-enhancer-panel';
  const DEFAULT_TIMEOUT = 65000;
  const MAX_REQUEST_CHARS = 10000;

  const CSS = [
    '._-host{display:flex;align-items:center;justify-content:flex-end;gap:6px;min-width:0;max-width:100%;flex:0 0 auto;pointer-events:auto;}',
    '._-host[data-fallback="1"]{position:absolute;right:8px;bottom:8px;z-index:3;}',
    '._-btn{position:static;z-index:auto;display:inline-flex;align-items:center;gap:6px;min-height:30px;max-width:100%;margin:0;padding:0 10px;border:1px solid var(--ag-cs-border-1,rgba(128,128,145,.3));border-radius:7px;background:var(--secondary,rgba(128,128,145,.1));color:var(--foreground,inherit);font:inherit;font-size:12px;cursor:pointer;transition:background-color .14s ease,border-color .14s ease,opacity .14s ease;white-space:nowrap;}',
    '._-btn:hover{background:var(--ag-cs-pill-bg,rgba(128,128,145,.2));border-color:var(--ag-cs-border-2,rgba(128,128,145,.5));}',
    '._-btn:disabled{opacity:.56;cursor:wait;}',
    '._-icon{width:15px;height:15px;flex:none;}',
    '._-panel{position:fixed;z-index:2147483000;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;flex-direction:column;gap:10px;width:min(680px,calc(100vw - 28px));max-height:min(680px,calc(100vh - 28px));padding:14px;border:1px solid var(--ag-cs-border-2,var(--ag-cs-border-1,rgba(128,128,145,.38)));border-radius:10px;background:var(--ag-cs-panel-bg,var(--background,#18181c));color:var(--foreground,#f5f5f5);box-shadow:var(--_gs,0 16px 42px rgba(0,0,0,.32));}',
    'html[data-ag-cs-theme="light"] ._-panel,body.light ._-panel{background:var(--ag-cs-panel-bg,#fff);color:var(--foreground,#0f172a);}',
    '._-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px;font-weight:600;color:var(--foreground,inherit);}',
    '._-tabs,._-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}',
    '._-tab,._-action{border:1px solid var(--ag-cs-border-1,rgba(128,128,145,.28));border-radius:6px;padding:5px 9px;background:var(--ag-cs-pill-bg,transparent);color:var(--foreground,inherit);font:inherit;font-size:12px;cursor:pointer;}',
    '._-tab[data-active="1"],._-action[data-primary="1"]{background:var(--primary,#2563eb);color:var(--primary-foreground,#fff);border-color:transparent;}',
    '._-close{border:0;background:transparent;color:var(--foreground,inherit);opacity:.8;font-size:18px;line-height:1;cursor:pointer;}',
    '._-body,._-editor{padding:11px;border:1px solid var(--ag-cs-border-1,rgba(128,128,145,.28));border-radius:6px;background:var(--ag-cs-pill-bg,var(--secondary,rgba(128,128,145,.12)));color:var(--foreground,inherit);font:inherit;font-size:13px;line-height:1.55;}',
    '._-body{min-height:150px;max-height:410px;overflow:auto;white-space:pre-wrap;word-break:break-word;}',
    '._-editor{width:100%;min-height:180px;resize:vertical;box-sizing:border-box;}',
    '._-status{min-height:18px;color:var(--foreground,inherit);opacity:.88;font-size:12px;font-weight:500;}',
    '@media(max-width:700px){._-btn{min-height:28px;padding:0 8px;font-size:11px;}._-host[data-fallback="1"]{right:6px;bottom:6px;}}',
  ].join('\n').replace(/\._-/g, '.ag-prism-prompt-enhancer-');

  const FALLBACK_TEXT = {
    en: { button: 'Enhance Prompt', title: 'Prompt Enhancer', close: 'Close', original: 'Original', result: 'Enhanced', copy: 'Copy', edit: 'Edit result', retry: 'Enhance again', replace: 'Replace input', cancel: 'Cancel request', restore: 'Restore', restored: 'Original draft restored', working: 'Enhancing prompt…', done: 'Review before replacing', copied: 'Copied', copyFailed: 'Copy failed', editHint: 'Edit the enhanced prompt', replaced: 'Prompt replaced automatically', contextAttached: ' (with context)', contextUnavailable: ' (no context)', contextHint: ' (tip: enable context in settings)', replaceFailed: 'Could not replace input; copy manually', replaceUnverified: 'Replacement attempted but unverified; check input before pasting.', replaceConflict: 'Input changed; draft preserved. Review or copy manually.', emptyResult: 'The enhanced result is empty. Nothing replaced.', emptyInput: 'Enter text to enhance.', targetMissing: 'The original input is unavailable. Nothing replaced.', cancelled: 'Request cancelled. Original kept.', failed: 'Enhancement failed. Original kept. Retry: ', tooLong: 'Exceeds 10,000 char limit', tokensChanged: 'Protected code, paths, URLs, or identifiers changed. Original kept.', languagePrefaceIssue: 'Model returned meta note. Original kept.', languageMismatchIssue: 'Output language differs from draft. Original kept.', truncated: 'Truncated by token limit; shorten input.', refused: 'Model refused request.', analysisOutput: 'Model returned analysis tags; switch models.' },
  };

  function currentLang(doc) {
    return String(doc?.documentElement?.getAttribute?.('data-ag-cs-lang') || doc?.documentElement?.lang || 'en');
  }

  function strings(doc) {
    const i18n = G.__agPrismPromptEnhancerI18n;
    if (typeof i18n?.getClientText === 'function') return i18n.getClientText(currentLang(doc));
    return FALLBACK_TEXT.en;
  }

  function createBridge(win) {
    let seq = 0, disposed = false;
    const pending = new Map();
    const settle = (id, val) => {
      const e = pending.get(Number(id));
      if (!e) return false;
      pending.delete(Number(id));
      clearTimeout(e.timer);
      e.resolve(val);
      return true;
    };
    const callCancelable = (action, payload = {}, timeoutMs = DEFAULT_TIMEOUT) => {
      if (disposed) return { id: 0, promise: Promise.resolve({ ok: false, reason: 'bridge-disposed' }), cancel: () => false };
      const binding = win?.[BINDING_NAME] || G[BINDING_NAME];
      if (typeof binding !== 'function') return { id: 0, promise: Promise.resolve({ ok: false, reason: 'bridge-offline' }), cancel: () => false };
      const id = ++seq;
      const promise = new Promise((res) => {
        const timer = setTimeout(() => { pending.delete(id); res({ ok: false, reason: 'rpc-timeout' }); }, timeoutMs);
        pending.set(id, { resolve: res, timer });
        try { binding(JSON.stringify({ id, action, payload })); }
        catch (err) { clearTimeout(timer); pending.delete(id); res({ ok: false, reason: 'rpc-throw', error: String(err?.message || err) }); }
      });
      return { id, promise, cancel: (v = { ok: false, cancelled: true, reason: 'cancelled' }) => settle(id, v) };
    };
    return {
      call: (a, p = {}, t = DEFAULT_TIMEOUT) => callCancelable(a, p, t).promise,
      callCancelable,
      resolve: settle,
      dispose() {
        disposed = true;
        for (const e of pending.values()) { clearTimeout(e.timer); e.resolve({ ok: false, reason: 'bridge-disposed' }); }
        pending.clear();
      },
    };
  }

  function textOf(node) {
    return String(node?.textContent || '').replace(/\s+/g, ' ').trim();
  }

  const EXCLUDED_PANE_SEL = [
    '[data-side-panel-focus-scope="true"]',
    '[data-testid="side-question-panel"]',
    '[data-testid="subagent-tab-conversation"]',
  ].join(', ');

  const BLOCKING_BASE = [
    '#ag-prism-periodic-picker-root[data-open="1"]',
    '[data-testid="model-selector-panel"]', '.ag-omni-menu', '.ag-cs-ctx-menu',
    '.ag-prism-sidebar-modal', '[role="dialog"]', '#ag-cs-settings-sec',
    '[data-testid="slash-command-menu"]', '[data-testid="interaction-takeover-card"]',
  ];
  const BLOCKING_UI_SEL = [...BLOCKING_BASE, '[id^="typeahead-item-"][role="option"]', 'html[data-ag-pp-open="1"]', 'html[data-ag-cs-model-menu]'].join(', ');
  const BLOCKING_CONTAINER_SEL = BLOCKING_BASE.join(', ');

  function isVisibleNode(node) {
    if (!node || node.hidden === true || node.isConnected === false) return false;
    const style = node.ownerDocument?.defaultView?.getComputedStyle?.(node);
    if (style && (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0')) return false;
    if (typeof node.closest === 'function' && node.closest('[hidden], .hidden, [inert]')) return false;
    if (typeof node.checkVisibility === 'function') {
      try { if (!node.checkVisibility()) return false; } catch {}
    }
    return true;
  }

  function isExcludedPaneNode(node) {
    return Boolean(node && typeof node.closest === 'function' && node.closest(EXCLUDED_PANE_SEL));
  }

  function isBlockingNode(node) {
    return Boolean(node && typeof node.closest === 'function' && node.closest(BLOCKING_CONTAINER_SEL));
  }

  function hasVisibleBlockingUi(doc) {
    const nodes = Array.from(doc?.querySelectorAll?.(BLOCKING_UI_SEL) || []);
    return nodes.some(isVisibleNode);
  }

  const COMPOSER_EDITOR_SEL = '.surface-composer [data-lexical-editor="true"], .surface-composer [contenteditable="true"], .surface-composer-card [data-lexical-editor="true"], .surface-composer-card [contenteditable="true"], .agy-composer [contenteditable="true"], [data-testid="agent-input-box"] [contenteditable="true"], [data-testid="composer-editor"], .surface-composer textarea, .surface-composer-card textarea';

  function getComposerCandidates(doc) {
    if (!doc || hasVisibleBlockingUi(doc)) return [];
    const views = Array.from(doc.querySelectorAll?.('[data-testid="conversation-view"]') || []);
    const scopes = views.length > 0
      ? views.filter((node) => isVisibleNode(node) && !isExcludedPaneNode(node) && !isBlockingNode(node))
      : [doc.body || doc.documentElement];
    const seen = new Set();
    const candidates = [];
    for (const view of scopes) {
      const editors = Array.from(view?.querySelectorAll?.(COMPOSER_EDITOR_SEL) || [])
        .filter((node) => isVisibleNode(node) && !isExcludedPaneNode(node) && !isBlockingNode(node));
      for (const editor of editors) {
        const root = editor?.closest?.('.surface-composer, .surface-composer-card, .agy-composer, [data-testid="agent-input-box"], [data-testid="composer-editor"]') || null;
        if (!root || seen.has(root) || isExcludedPaneNode(root) || isBlockingNode(root)) continue;
        seen.add(root);
        const owner = view?.closest?.('[data-cascade-id]') || editor?.closest?.('[data-cascade-id]');
        candidates.push({ view, root, editor, cascadeId: String(owner?.getAttribute?.('data-cascade-id') || 'default-main') });
      }
    }
    return candidates;
  }

  function getActiveComposer(doc) {
    return getComposerCandidates(doc)[0] || { view: null, root: null, editor: null, cascadeId: '' };
  }

  function findComposerFooter(root, editor) {
    if (!root?.querySelector) return null;
    const sels = ['.agy-composer-footer', '[data-testid="input-box-bottom-toolbar"]', '.composer-footer', '[data-testid="composer-footer"]', '[data-testid="agent-input-footer"]', '[data-composer-footer]', '[data-testid="agent-input-box-footer"]'];
    const footer = sels.map((s) => root.querySelector(s)).find(Boolean) || Array.from(root.children || []).find((n) => /(?:^|\s)(?:agy-)?composer-footer(?:\s|$)/.test(String(n?.className || '')) || ['input-box-bottom-toolbar', 'composer-footer', 'agent-input-footer', 'agent-input-box-footer'].includes(String(n?.getAttribute?.('data-testid') || '')) || n?.hasAttribute?.('data-composer-footer')) || null;
    return !footer || footer === editor || !isVisibleNode(footer) || footer.closest?.('[hidden],[inert]') ? null : footer;
  }

  function readEditor(editor) {
    if (!editor) return '';
    if (typeof editor.value === 'string') return editor.value;
    if (typeof editor.innerText === 'string') return editor.innerText.replace(/\u00a0/g, ' ');
    return String(editor.textContent || '').replace(/\u00a0/g, '');
  }

  function normalizeEditorText(value) {
    return String(value ?? '').replace(/\u00a0/g, ' ').replace(/\r\n?/g, '\n');
  }

  function sameEditorText(left, right) {
    return normalizeEditorText(left).replace(/\s+$/g, '') === normalizeEditorText(right).replace(/\s+$/g, '');
  }

  function sanitizeEnhancedText(value) {
    const p = [];
    const text = String(value ?? '')
      .replace(/```[\s\S]*?```|`[^`\n]*`|https?:\/\/[^\s<>"'`\u3000-\u303F\uFF00-\uFFEF\u4E00-\u9FFF]+|\*{1,2}\/[^\s]+/g, (m) => `\u0000${p.push(m) - 1}\u0000`)
      .replace(/(^|[^\w*])\*\*(\S(?:[^*\n]*?\S)?)\*\*(?=$|[^\w*])/g, '$1$2')
      .replace(/(^|[^\w*])\*(\S(?:[^*\n]*?\S)?)\*(?=$|[^\w*])/g, '$1$2');
    return text.replace(/\u0000(\d+)\u0000/g, (_, i) => p[Number(i)] || '');
  }

  function dispatchEditorEvent(doc, editor, type, init = {}) {
    try {
      const EventCtor = type === 'input'
        ? (doc.defaultView?.InputEvent || doc.defaultView?.Event || Event)
        : (doc.defaultView?.Event || Event);
      editor.dispatchEvent?.(new EventCtor(type, { bubbles: true, ...init }));
    } catch {}
  }

  async function waitEditorSync(doc, editor, expected) {
    if (sameEditorText(readEditor(editor), expected)) return true;
    await Promise.resolve();
    if (sameEditorText(readEditor(editor), expected)) return true;
    const raf = doc?.defaultView?.requestAnimationFrame;
    const waitTick = () => new Promise((r) => (typeof raf === 'function' ? raf(r) : setTimeout(r, 16)));
    for (let i = 0; i < 2; i++) {
      await waitTick();
      if (sameEditorText(readEditor(editor), expected)) return true;
    }
    return false;
  }

  async function finishWrite(doc, editor, text, opts = {}) {
    if (opts.emitEvents !== false) {
      dispatchEditorEvent(doc, editor, 'input', { inputType: 'insertReplacementText', data: text });
      dispatchEditorEvent(doc, editor, 'change');
    }
    const matched = opts.asyncWait ? await waitEditorSync(doc, editor, text) : sameEditorText(readEditor(editor), text);
    const actual = readEditor(editor);
    return matched ? { status: 'applied', actual } : { status: 'unverified', actual };
  }

  async function writeEditor(doc, editor, value) {
    if (!editor || editor.isConnected === false) return { status: 'blocked', reason: 'target-missing' };
    const text = String(value ?? '');
    if (!text.trim()) return { status: 'empty' };
    if (sameEditorText(readEditor(editor), text)) return { status: 'applied', actual: readEditor(editor) };
    let attempted = false;
    try { editor.focus?.({ preventScroll: true }); } catch { try { editor.focus?.(); } catch {} }
    if (typeof editor.value === 'string') {
      try {
        const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(editor), 'value')?.set;
        if (setter) setter.call(editor, text); else editor.value = text;
        attempted = true;
      } catch { try { editor.value = text; attempted = true; } catch {} }
      try { editor.selectionStart = editor.selectionEnd = text.length; } catch {}
      if (attempted) return finishWrite(doc, editor, text);
      const actual = readEditor(editor);
      return sameEditorText(actual, text) ? { status: 'applied', actual } : { status: 'failed', actual };
    }
    const selAll = () => { const r = doc.createRange?.(), s = doc.defaultView?.getSelection?.(); if (r && s) { r.selectNodeContents(editor); s.removeAllRanges?.(); s.addRange?.(r); } };
    try {
      const lexical = editor.__lexicalEditor;
      if (lexical?._commands && typeof lexical.dispatchCommand === 'function') {
        try { lexical.focus?.(); } catch {}
        let sCmd, rCmd, iCmd;
        for (const cmd of lexical._commands.keys()) {
          if (cmd?.type === 'SELECT_ALL_COMMAND') sCmd = cmd;
          else if (cmd?.type === 'REMOVE_TEXT_COMMAND') rCmd = cmd;
          else if (cmd?.type === 'CONTROLLED_TEXT_INSERTION_COMMAND') iCmd = cmd;
        }
        if (iCmd) {
          selAll();
          const run = () => { if (sCmd) lexical.dispatchCommand(sCmd, undefined); if (rCmd) lexical.dispatchCommand(rCmd, undefined); lexical.dispatchCommand(iCmd, text); };
          if (typeof lexical.update === 'function') lexical.update(run, { discrete: true }); else run();
          attempted = true;
          return finishWrite(doc, editor, text, { emitEvents: false, asyncWait: true });
        }
      }
    } catch {}
    try {
      selAll();
      doc.execCommand?.('selectAll', false);
      if (doc.execCommand?.('insertText', false, text)) { attempted = true; return finishWrite(doc, editor, text, { emitEvents: false, asyncWait: true }); }
    } catch {}
    try { editor.textContent = text; attempted = true; return finishWrite(doc, editor, text); } catch {}
    return { status: attempted ? 'unverified' : 'failed' };
  }

  const CONTEXT_EXCLUDE_SEL = '[data-message-type="reasoning"],[data-testid*="reasoning"],[data-testid*="tool"],[hidden],[inert]';
  const CONTEXT_STREAM_SEL = '[aria-busy="true"],[data-is-streaming="true"],[data-streaming="true"],[data-message-status="in_progress"],[data-status="streaming"]';
  const trimContext = (s, max = 3000) => s.length <= max ? s : `${s.slice(0, 1100)}\n...\n${s.slice(-(max - 1105))}`;
  const hasBackRef = (s) => /(?:按刚才|方案[一二三四1-4]|继续(?:修复|排查|实现|处理|改)|这个(?:问题|错误|bug|方案|改动)|\b(?:continue|above|previous|that fix|option\s*[1-4])\b)/i.test(String(s || ''));

  function extractContext(view, maxRounds = 1) {
    if (!view) return [];
    const nodes = Array.from(view.querySelectorAll?.('[data-testid="user-message-content"], [data-testid="user-message-bubble"], [data-testid="agent-response"], [data-testid="planner-response-text"]') || []);
    const rounds = [];
    let uBuf = [], aLast = '';
    const flush = () => { if (uBuf.length && aLast) rounds.push({ u: uBuf.join('\n'), a: aLast }); uBuf = []; aLast = ''; };
    for (const node of nodes.slice(-24)) {
      if (node.closest?.(CONTEXT_EXCLUDE_SEL) || node.matches?.(CONTEXT_STREAM_SEL) || node.querySelector?.(CONTEXT_STREAM_SEL)) continue;
      const txt = textOf(node);
      if (!txt) continue;
      const isUser = Boolean(node.closest?.('[data-testid="user-message"], [data-message-role="user"], [data-role="user"]')) || /user-message/i.test(String(node.getAttribute?.('data-testid') || ''));
      if (isUser) { if (aLast) flush(); uBuf.push(txt); }
      else if (uBuf.length) aLast = txt;
    }
    flush();
    const limit = [1, 2, 3, 4].includes(Number(maxRounds)) ? Number(maxRounds) : 1;
    return rounds.slice(-limit).flatMap((r) => [{ role: 'user', text: trimContext(r.u) }, { role: 'assistant', text: trimContext(r.a) }]);
  }

  const sa = (el, k, v) => { if (el.getAttribute?.(k) !== String(v)) el.setAttribute(k, v); };
  function injectStyle(doc) {
    if (doc.getElementById?.(STYLE_ID)) return;
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    doc.head?.appendChild(style);
  }

  function createRestoreButton(doc, labels) {
    const b = doc.createElement('button');
    b.type = 'button'; b.className = 'ag-prism-prompt-enhancer-btn';
    sa(b, 'data-testid', RESTORE_TESTID); sa(b, 'aria-label', labels.restore);
    b.textContent = labels.restore; b.hidden = true; return b;
  }

  function createButton(doc, labels) {
    const b = doc.createElement('button'), ic = doc.createElementNS('http://www.w3.org/2000/svg', 'svg'), lb = doc.createElement('span');
    b.type = 'button'; b.className = 'ag-prism-prompt-enhancer-btn'; sa(b, 'data-testid', BUTTON_TESTID); sa(b, 'aria-label', labels.button);
    for (const [k, v] of [['class', 'ag-prism-prompt-enhancer-icon lucide lucide-sparkles'], ['aria-hidden', 'true'], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.8'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round']]) sa(ic, k, v);
    for (const d of ['m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z', 'm19 14 1.1 3.1L23 18l-2.9 1L19 22l-1-3-3-1 3-1 1-3Z', 'm5 2 .8 2.2L8 5l-2.2.8L5 8l-.8-2.2L2 5l2.2-.8L5 2Z']) { const p = doc.createElementNS('http://www.w3.org/2000/svg', 'path'); sa(p, 'd', d); ic.appendChild(p); }
    lb.textContent = labels.button; b.__agPrismPromptEnhancerLabel = lb; b.append(ic, lb); return b;
  }

  function createPanel(doc, state, labels) {
    const P = 'ag-prism-prompt-enhancer-';
    const mk = (tag, cls, txt) => { const e = doc.createElement(tag); if (cls) e.className = P + cls; if (txt !== undefined) e.textContent = txt; return e; };
    const p = mk('section', 'panel');
    sa(p, 'data-testid', PANEL_TESTID); sa(p, 'role', 'dialog'); sa(p, 'aria-label', labels.title);
    const hd = mk('div', 'head'), cl = mk('button', 'close', '×');
    cl.type = 'button'; sa(cl, 'aria-label', labels.close);
    const ti = doc.createElement('span'); ti.textContent = labels.title;
    hd.append(ti, cl);
    const tb = mk('div', 'tabs'), bd = mk('div', 'body'), ed = mk('textarea', 'editor'), st = mk('div', 'status'), ac = mk('div', 'actions');
    ed.hidden = true;
    const ma = (l, pri = false) => { const b = mk('button', 'action', l); b.type = 'button'; if (pri) sa(b, 'data-primary', '1'); return b; };
    const cp = ma(labels.copy), et = ma(labels.edit), rt = ma(labels.retry), rp = ma(labels.replace, true), cn = ma(labels.cancel);
    cn.hidden = true; ac.append(cp, et, rt, rp, cn); p.append(hd, tb, bd, ed, st, ac); doc.body?.appendChild(p);
    const setTab = (name) => {
      while (tb.firstChild) tb.firstChild.remove();
      for (const [l, v] of [[labels.original, 'original'], [labels.result, 'enhanced']]) {
        const b = mk('button', 'tab', l); b.type = 'button'; sa(b, 'data-active', name === v ? '1' : '0');
        if (v === 'enhanced') b.disabled = !state.enhanced;
        b.addEventListener('click', () => setTab(v)); tb.appendChild(b);
      }
      bd.textContent = name === 'original' ? state.original : state.enhanced; bd.hidden = false; ed.hidden = true; state.tab = name;
    };
    cl.addEventListener('click', () => { state.cancel?.(); p.remove(); });
    cp.addEventListener('click', async () => {
      const v = !ed.hidden ? ed.value : state.tab === 'original' ? state.original : state.enhanced;
      try { await doc.defaultView?.navigator?.clipboard?.writeText?.(v); st.textContent = labels.copied; } catch { st.textContent = labels.copyFailed; }
    });
    et.addEventListener('click', () => { ed.value = state.enhanced; bd.hidden = true; ed.hidden = false; ed.focus?.(); st.textContent = labels.editHint; });
    let rep = false;
    rp.addEventListener('click', async () => {
      if (rep) return; rep = true;
      try {
        const v = ed.hidden ? state.enhanced : ed.value;
        const r = (await state.replace?.(v)) || { status: 'failed' };
        if (r.status === 'applied') { st.textContent = labels.replaced; p.remove(); state.onApplied?.(v); }
        else if (r.status === 'empty') st.textContent = labels.emptyResult;
        else if (r.reason === 'target-missing') st.textContent = labels.targetMissing;
        else if (r.reason === 'target-changed') st.textContent = labels.replaceConflict;
        else if (r.status === 'unverified') st.textContent = labels.replaceUnverified;
        else st.textContent = labels.replaceFailed;
      } finally { rep = false; }
    });
    rt.addEventListener('click', () => state.retry?.());
    cn.addEventListener('click', () => state.cancel?.());
    setTab('original');
    return { panel: p, body: bd, editor: ed, status: st, cancel: cn, setTab };
  }

  function createRuntime(env = {}) {
    const win = env.window || G;
    const doc = env.document || win?.document;
    if (!doc) return null;
    const bridge = createBridge(win);
    try { win.__agPrismPromptEnhancerBridge = bridge; G.__agPrismPromptEnhancerBridge = bridge; } catch {}
    const resolvePromptEnhancer = (id, value) => bridge.resolve(id, value);
    try { win.__agPrismPromptEnhancerResolve = resolvePromptEnhancer; G.__agPrismPromptEnhancerResolve = resolvePromptEnhancer; } catch {}
    let destroyed = false, active = false, loading = false, initialized = false, observer = null, langObserver = null;
    let config = { enabled: false, includeRecentContext: false, recentContextCount: 1 };
    let panelState = null, panelView = null, reqId = '', reqCancel = null, reqBtn = null, msgTimer = null;
    const entries = new Map();
    let undoMap = new WeakMap();
    let labelsLang = currentLang(doc), labels = strings(doc), mounting = false;
    const getUndo = (ed) => {
      const u = ed && undoMap.get(ed);
      return u && sameEditorText(readEditor(ed), u.enhanced) ? u : null;
    };
    const updateButton = (busy, activeBtn = null) => {
      for (const e of entries.values()) {
        const b = e.button;
        if (!b) continue;
        const act = Boolean(busy && activeBtn && b === activeBtn), txt = act ? labels.cancel : labels.button;
        b.disabled = Boolean(busy && !act); sa(b, 'aria-busy', act ? 'true' : 'false'); sa(b, 'aria-label', txt);
        if (act) sa(b, 'title', labels.cancel); else b.removeAttribute?.('title');
        if (b.__agPrismPromptEnhancerLabel && b.__agPrismPromptEnhancerLabel.textContent !== txt) b.__agPrismPromptEnhancerLabel.textContent = txt;
        if (e.restoreBtn) e.restoreBtn.disabled = Boolean(busy);
      }
    };
    const syncLabels = () => {
      const lk = currentLang(doc), nx = strings(doc);
      if (nx === labels || (lk === labelsLang && nx.button === labels.button && nx.restore === labels.restore && nx.cancel === labels.cancel)) { labelsLang = lk; labels = nx; return; }
      labelsLang = lk; labels = nx;
      for (const e of entries.values()) if (e.restoreBtn) { sa(e.restoreBtn, 'aria-label', nx.restore); if (e.restoreBtn.textContent !== nx.restore) e.restoreBtn.textContent = nx.restore; }
      updateButton(loading, reqBtn);
    };
    const showButtonMessage = (message, target = null) => {
      clearTimeout(msgTimer);
      updateButton(false);
      const btn = target?.button || entries.get(target?.root)?.button || doc.querySelector?.(`[data-testid="${BUTTON_TESTID}"]`);
      if (!btn) return;
      sa(btn, 'aria-label', message);
      sa(btn, 'title', message);
      sa(btn, 'data-status', message);
      if (btn.__agPrismPromptEnhancerLabel) btn.__agPrismPromptEnhancerLabel.textContent = labels.button;
      msgTimer = setTimeout(() => {
        if (!loading) { btn.removeAttribute?.('data-status'); btn.removeAttribute?.('title'); updateButton(false); }
      }, 2200);
    };
    const unbindEditorInput = (e) => {
      if (e?.boundEditor && e.onInput) e.boundEditor.removeEventListener?.('input', e.onInput);
      if (e) e.boundEditor = e.onInput = null;
    };
    const bindEditorInput = (entry) => {
      if (!entry?.editor || entry.boundEditor === entry.editor) return;
      unbindEditorInput(entry);
      entry.boundEditor = entry.editor;
      entry.onInput = () => {
        if (entry.writing || !entry.editor) return;
        undoMap.delete(entry.editor);
        if (entry.restoreBtn) entry.restoreBtn.hidden = true;
      };
      entry.editor.addEventListener?.('input', entry.onInput);
    };
    const restoreDraft = async (entry) => {
      const u = entry?.editor && entry.editor.isConnected !== false && !loading ? undoMap.get(entry.editor) : null;
      if (!u) return;
      if (!sameEditorText(readEditor(entry.editor), u.enhanced)) {
        undoMap.delete(entry.editor);
        if (entry.restoreBtn) entry.restoreBtn.hidden = true;
        showButtonMessage(labels.replaceConflict, entry);
        return;
      }
      entry.writing = true;
      let res;
      try { res = await writeEditor(doc, entry.editor, u.original); } finally { entry.writing = false; }
      if (res?.status === 'applied') {
        undoMap.delete(entry.editor);
        if (entry.restoreBtn) entry.restoreBtn.hidden = true;
        showButtonMessage(labels.restored, entry);
      } else showButtonMessage(res?.status === 'unverified' ? labels.replaceUnverified : labels.replaceFailed, entry);
    };
    const showPreviewPanel = (reqState, message) => {
      panelView?.panel?.remove?.();
      const owner = entries.get(reqState.root);
      reqState.retry = () => { panelView?.panel?.remove?.(); panelView = null; triggerEnhancement(reqState); };
      reqState.cancel = () => { panelView = null; };
      reqState.onApplied = (applied) => {
        panelView = null;
        if (reqState.editor) undoMap.set(reqState.editor, { original: reqState.editorSnapshot, enhanced: applied });
        if (owner?.restoreBtn) owner.restoreBtn.hidden = false;
        showButtonMessage(labels.replaced, reqState);
      };
      panelView = createPanel(doc, reqState, labels);
      panelView.setTab('enhanced');
      panelView.status.textContent = message;
    };
    const cancelActiveRequest = (removePanel = false) => {
      const id = reqId, cancelRpc = reqCancel;
      reqId = ''; reqCancel = null; reqBtn = null; loading = false;
      clearTimeout(msgTimer); msgTimer = null;
      updateButton(false);
      if (panelView) {
        panelView.cancel.hidden = true;
        panelView.status.textContent = labels.cancelled;
        panelState?.setTab?.('original');
        if (removePanel) { panelView.panel.remove(); panelView = null; }
      }
      panelState = null;
      cancelRpc?.({ ok: false, cancelled: true, reason: 'cancelled' });
      if (id) void bridge.call('cancel', { requestId: id }, 5000);
    };
    const removeMountedEntry = (entry) => {
      if (!entry) return;
      unbindEditorInput(entry);
      entry.host?.remove?.();
      if (entry.root && entry.rootPosition !== null && entry.root.style) entry.root.style.position = entry.rootPosition;
      if (entry.root) entries.delete(entry.root);
    };
    const removeMountedButton = () => {
      for (const entry of entries.values()) removeMountedEntry(entry);
      doc.querySelectorAll?.(`[data-testid="${BUTTON_TESTID}"]`)?.forEach?.((node) => {
        if (!node.closest?.(`[data-testid="${BUTTON_HOST_TESTID}"]`)) node.remove?.();
      });
    };
    const mountInner = () => {
      syncLabels();
      const candidates = getComposerCandidates(doc);
      if (candidates.length === 0) { removeMountedButton(); return; }
      injectStyle(doc);
      const activeRoots = new Set(candidates.map((c) => c.root));
      for (const [root, entry] of entries.entries()) if (!activeRoots.has(root)) removeMountedEntry(entry);
      for (const c of candidates) {
        const footer = findComposerFooter(c.root, c.editor), parent = footer || c.root;
        let entry = entries.get(c.root);
        if (!entry || entry.host?.parentNode !== parent) {
          if (entry) removeMountedEntry(entry);
          let rootPosition = null;
          if (!footer && c.root.style) {
            rootPosition = c.root.style.position || '';
            const pos = doc.defaultView?.getComputedStyle?.(c.root)?.position;
            if (!pos || pos === 'static') c.root.style.position = 'relative';
          }
          const host = doc.createElement('div'), button = createButton(doc, labels), restoreBtn = createRestoreButton(doc, labels);
          host.className = 'ag-prism-prompt-enhancer-host'; sa(host, 'data-testid', BUTTON_HOST_TESTID);
          if (!footer) sa(host, 'data-fallback', '1');
          entry = { ...c, footer, parent, host, button, restoreBtn, rootPosition, writing: false, boundEditor: null };
          button.addEventListener('click', () => triggerEnhancement(entry));
          restoreBtn.addEventListener('click', () => restoreDraft(entry));
          host.append(button, restoreBtn); parent.appendChild(host); entries.set(c.root, entry);
        } else {
          entry.view = c.view; entry.editor = c.editor; entry.cascadeId = c.cascadeId; entry.footer = footer; entry.parent = parent;
          if (footer) entry.host.removeAttribute?.('data-fallback');
        }
        bindEditorInput(entry);
        entry.button.hidden = false;
        if (entry.restoreBtn) entry.restoreBtn.hidden = !getUndo(entry.editor);
        if (footer && entry.host.parentNode !== footer) footer.prepend?.(entry.host);
      }
    };
    const mount = () => {
      if (destroyed || !config.enabled || mounting) return;
      mounting = true;
      try { mountInner(); } finally { mounting = false; }
    };
    const triggerEnhancement = async (target = null) => {
      if (destroyed || !config.enabled) return;
      syncLabels();
      if (loading) { if (target?.button && target.button === reqBtn) cancelActiveRequest(true); return; }
      const snap = target?.root && target?.editor?.isConnected !== false ? target : getActiveComposer(doc);
      if (!snap.editor) return;
      const editorSnapshot = readEditor(snap.editor), original = editorSnapshot.trim();
      if (!original) { showButtonMessage(labels.emptyInput, snap); return; }
      loading = true;
      const entry = entries.get(snap.root) || null;
      const button = target?.button || entry?.button || null;
      undoMap.delete(snap.editor);
      if (entry?.restoreBtn) entry.restoreBtn.hidden = true;
      reqBtn = button;
      updateButton(true, button);
      const id = `pe_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      reqId = id;
      const context = config.includeRecentContext ? extractContext(snap.view, config.recentContextCount) : [];
      panelState = { original, editorSnapshot, enhanced: '', editor: snap.editor, root: snap.root, cascadeId: snap.cascadeId, button };
      const rep = panelState;
      panelState.replace = async (value) => {
        if (!rep.editor || rep.editor.isConnected === false) return { status: 'blocked', reason: 'target-missing' };
        if (rep.root !== panelState?.root && rep !== panelState) return { status: 'blocked', reason: 'target-changed' };
        const currentText = readEditor(rep.editor);
        if (sameEditorText(currentText, value)) return { status: 'applied', actual: currentText };
        if (!sameEditorText(currentText, rep.editorSnapshot)) return { status: 'blocked', reason: 'target-changed' };
        const owner = entries.get(rep.root);
        if (owner) owner.writing = true;
        try { return await writeEditor(doc, rep.editor, value); } finally { if (owner) owner.writing = false; }
      };
      if (original.length > MAX_REQUEST_CHARS) {
        loading = false; reqId = ''; reqBtn = null; updateButton(false); showButtonMessage(labels.tooLong, snap); return;
      }
      const reqState = panelState;
      let msg = '';
      try {
        const request = bridge.callCancelable('enhance', {
          original, context, includeRecentContext: config.includeRecentContext, recentContextCount: config.recentContextCount, profileId: config.profileId, model: config.model, requestId: id,
        }, DEFAULT_TIMEOUT);
        reqCancel = request.cancel;
        const result = await request.promise;
        if (destroyed || !config.enabled || reqId !== id || panelState !== reqState) return;
        const enhanced = sanitizeEnhancedText(result?.enhanced).trim();
        if (result?.ok && enhanced.trim()) {
          reqState.enhanced = enhanced;
          const issueMsg = result.outputIssue === 'preface' ? labels.languagePrefaceIssue
            : result.outputIssue === 'language-mismatch' ? labels.languageMismatchIssue
            : result.tokensPreserved === false ? labels.tokensChanged : '';
          if (issueMsg) { showPreviewPanel(reqState, issueMsg); return; }
          const replacement = await reqState.replace(enhanced);
          if (replacement.status === 'applied') {
            if (snap.editor) undoMap.set(snap.editor, { original: editorSnapshot, enhanced });
            if (entry?.restoreBtn) entry.restoreBtn.hidden = false;
            const suffix = config.includeRecentContext ? (result.usedContext ? labels.contextAttached : labels.contextUnavailable) : (hasBackRef(original) ? labels.contextHint : '');
            msg = labels.replaced + suffix;
          } else if (replacement.reason === 'target-missing') msg = labels.targetMissing;
          else if (replacement.reason === 'target-changed') showPreviewPanel(reqState, labels.replaceConflict);
          else if (replacement.status === 'empty') msg = labels.emptyResult;
          else if (replacement.status === 'unverified') showPreviewPanel(reqState, labels.replaceUnverified);
          else showPreviewPanel(reqState, labels.replaceFailed);
        } else if (result?.ok) {
          reqState.enhanced = ''; msg = labels.emptyResult;
        } else {
          msg = result?.reason === 'truncated' ? labels.truncated
            : result?.reason === 'refused' ? labels.refused
            : result?.reason === 'analysis-output' ? labels.analysisOutput : labels.failed;
        }
      } catch {
        if (panelState === reqState) msg = labels.failed;
      } finally {
        if (reqId === id) {
          reqId = ''; reqCancel = null; reqBtn = null; loading = false;
          if (msg) showButtonMessage(msg, reqState); else updateButton(false);
        }
      }
    };
    const activate = () => {
      if (active || destroyed || !config.enabled) return;
      active = true;
      injectStyle(doc);
      mount();
      win.addEventListener?.('resize', mount, { passive: true });
      win.addEventListener?.('scroll', mount, { passive: true, capture: true });
      observer = typeof win.MutationObserver === 'function' ? new win.MutationObserver((records) => {
        if (Array.isArray(records) && records.length > 0 && records.every((r) => r?.target?.closest?.(`[data-testid="${BUTTON_HOST_TESTID}"], [data-testid="${PANEL_TESTID}"]`))) return;
        mount();
      }) : null;
      observer?.observe?.(doc.body || doc.documentElement, { childList: true, subtree: true });
      langObserver = typeof win.MutationObserver === 'function' ? new win.MutationObserver(() => syncLabels()) : null;
      if (doc.documentElement) langObserver?.observe?.(doc.documentElement, { attributes: true, attributeFilter: ['data-ag-cs-lang', 'lang'] });
    };
    const deactivate = () => {
      active = false;
      clearTimeout(msgTimer); msgTimer = null;
      observer?.disconnect?.(); observer = null;
      langObserver?.disconnect?.(); langObserver = null;
      win.removeEventListener?.('resize', mount);
      win.removeEventListener?.('scroll', mount, true);
      cancelActiveRequest(true);
      doc.querySelectorAll?.(`[data-testid="${BUTTON_TESTID}"], [data-testid="${PANEL_TESTID}"]`)?.forEach?.((node) => node.remove());
      removeMountedButton();
      undoMap = new WeakMap();
      panelView = null; panelState = null;
      doc.getElementById?.(STYLE_ID)?.remove?.();
    };
    const applyConfig = (next = {}) => {
      initialized = true;
      syncLabels();
      const enabled = next && Object.prototype.hasOwnProperty.call(next, 'enabled')
        ? Boolean(next.enabled)
        : next?.promptEnhancer === 'on';
      const count = Number(next.recentContextCount);
      config = {
        enabled,
        profileId: String(next.profileId || ''),
        model: String(next.model || ''),
        includeRecentContext: Boolean(next.includeRecentContext),
        recentContextCount: [1, 2, 3, 4].includes(count) ? count : 1,
      };
      if (config.enabled) activate(); else deactivate();
    };
    const refresh = async () => {
      const result = await bridge.call('get-config', {}, 8000);
      if (result?.ok) applyConfig(result.config);
      return result;
    };
    const destroy = () => {
      if (destroyed) return;
      destroyed = true;
      deactivate();
      bridge.dispose();
      try { delete win.__agPrismPromptEnhancerBridge; delete G.__agPrismPromptEnhancerBridge; delete win.__agPrismPromptEnhancerResolve; delete G.__agPrismPromptEnhancerResolve; } catch {}
    };
    if (env.initialConfig && typeof env.initialConfig === 'object') applyConfig(env.initialConfig);
    else void refresh();
    return { applyConfig, refresh, triggerEnhancement, getDebugState: () => ({ destroyed, active, loading, enabled: config.enabled, initialized }), destroy };
  }

  G.__agPrismPromptEnhancerFactory = createRuntime;
  if (typeof window !== 'undefined' && window) window.__agPrismPromptEnhancerFactory = createRuntime;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
