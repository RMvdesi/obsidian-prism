// Obsidian Prism - Project Partitions Conversation Row Actions, Menus & Inline Rename
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const CONV_ACTIONS_CSS = [
    '.ag-pp-cw{position:relative;display:flex;align-items:center;width:100%;}',
    '.ag-pp-cw:is(:hover,[data-menu-open="1"]) .ag-prism-part-conv-row:not([data-selected="true"]){background:var(--_sr,var(--sidebar-muted,rgba(255,255,255,.05)));color:var(--foreground);}',
    '.ag-pp-ca{position:absolute;right:4px;top:0;bottom:0;display:inline-flex;align-items:center;gap:1px;z-index:2;opacity:0;pointer-events:none;transition:opacity .12s;}',
    '.ag-pp-cw:is(:hover,:focus-within,[data-menu-open="1"]) .ag-pp-ca{opacity:1;pointer-events:auto;}',
    '.ag-pp-cw:is(:hover,:focus-within,[data-menu-open="1"]) .ag-prism-part-conv-meta{display:none;}',
    '.ag-pp-cw:is(:hover,:focus-within,[data-menu-open="1"]) .ag-prism-part-conv-title{mask-image:linear-gradient(90deg,#000 calc(100% - 82px),transparent calc(100% - 58px));}',
    '.ag-pp-cw[data-editing="1"] :is(.ag-prism-part-conv-row,.ag-pp-ca){display:none;}',
    '.ag-pp-ce,.ag-pp-ci{box-sizing:border-box;}',
    '.ag-pp-ce{flex:1 1 auto;min-width:0;min-height:29px;padding:3px 8px 3px 30px;display:flex;align-items:center;}',
    '.ag-pp-ci{width:100%;height:23px;padding:0 6px;border-radius:6px;border:1px solid var(--primary);background:var(--ag-cs-tonal-0,rgba(0,0,0,.2));color:var(--foreground);font:inherit;font-size:12.5px;outline:none;}',
    '.ag-pp-ud{width:6px;height:6px;border-radius:999px;background:var(--primary);flex-shrink:0;}',
    '.ag-pp-cw[data-unread="1"] .ag-prism-part-conv-title{font-weight:600;color:var(--foreground);}',
    '.ag-pp-dm{font-size:12.5px;color:var(--secondary-foreground);word-break:break-word;}',
    '.ag-pp-del{border-color:transparent;background:#DC2626;color:#FFF;}',
    '.ag-pp-del:hover{background:#EF4444;}',
    'html[data-ag-cs-style][data-ag-cs-sidebar="on"][data-ag-cs-sidebar-compact="on"] .ag-pp-ce{min-height:25px;padding-top:2px;padding-bottom:2px;}',
  ].join('\n');

  const CONV_KEYS = [
    'rename', 'pin', 'unpin', 'markUnread', 'markRead', 'copy', 'copyName', 'copyId', 'copyProj',
    'split', 'splitRight', 'splitDown', 'replaceNew', 'stop', 'archive', 'del', 'more',
    'delTitle', 'delMsg', 'failed', 'splitErr',
  ];
  const CONV_PACKS = {
    'zh-CN': '重命名|置顶|取消置顶|标为未读|标为已读|复制|对话名称|对话 ID|项目名称|分屏|向右分屏|向下分屏|新建并替换|停止|归档|删除|更多选项|删除对话|永久删除「{0}」？|操作失败|请先打开对话再分屏',
    'zh-TW': '重新命名|置頂|取消置頂|標為未讀|標為已讀|複製|對話名稱|對話 ID|專案名稱|分割|向右分割|向下分割|以新對話取代|停止|封存|刪除|更多選項|刪除對話|永久刪除「{0}」？|操作失敗|請先開啟對話再分割',
    en: 'Rename|Pin|Unpin|Mark Unread|Mark as Read|Copy|Conversation Name|Conversation ID|Project Name|Split|Split Right|Split Down|Replace with New|Stop|Archive|Delete|More|Delete Conversation|Delete "{0}" permanently?|Action failed|Open conversation to split',
    ja: '名前変更|ピン留め|解除|未読にする|既読にする|コピー|会話名|会話 ID|プロジェクト名|分割|右に分割|下に分割|新規置換|停止|アーカイブ|削除|詳細|会話削除|「{0}」を削除？|失敗|会話を開いて分割',
    ko: '이름 변경|고정|해제|읽지 않음|읽음|복사|대화 이름|대화 ID|프로젝트 이름|분할|오른쪽 분할|아래 분할|새로 바꾸기|중지|보관|삭제|더보기|대화 삭제|"{0}" 삭제?|실패|먼저 대화를 여세요',
    es: 'Renombrar|Fijar|Desfijar|No leído|Leído|Copiar|Nombre|ID|Proyecto|Dividir|Div. derecha|Div. abajo|Reemplazar|Detener|Archivar|Eliminar|Más|Eliminar|¿Eliminar "{0}"?|Error|Abre el chat primero',
    fr: 'Renommer|Épingler|Désépingler|Non lu|Lu|Copier|Nom|ID|Projet|Fractionner|À droite|En bas|Remplacer|Arrêter|Archiver|Supprimer|Plus|Supprimer|Supprimer « {0} » ?|Échec|Ouvrez d\'abord',
    de: 'Umbenennen|Anheften|Lösen|Ungelesen|Gelesen|Kopieren|Name|ID|Projekt|Teilen|Rechts|Unten|Ersetzen|Stoppen|Archivieren|Löschen|Mehr|Löschen|"{0}" löschen?|Fehler|Erst öffnen',
    tr: 'Adlandır|Sabitle|Kaldır|Okunmadı|Okundu|Kopyala|Ad|Kimlik|Proje|Böl|Sağa Böl|Aşağı Böl|Değiştir|Durdur|Arşivle|Sil|Diğer|Sil|"{0}" silinsin mi?|Başarısız|Önce sohbeti açın',
  };
  const UIRef = G.__agPrismProjectPartitionsUi || (typeof require === 'function' ? require('./partitions-ui.js') : null);
  const CONV_I18N = UIRef?.unpackI18n ? UIRef.unpackI18n(CONV_KEYS, CONV_PACKS) : {};

  function mkBtn(doc, UI, name, label, onClick, tid) {
    const b = UI.makeIconBtn(doc, name, 14, label, onClick);
    b.setAttribute('data-testid', tid);
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    return b;
  }

  function startInlineRename(doc, UI, { conv, wrap, onEditStart, onEditEnd, onCommit }) {
    if (!doc || !wrap || wrap.getAttribute('data-editing') === '1') return;
    const titleEl = wrap.querySelector('.ag-prism-part-conv-title');
    if (!titleEl) return;
    wrap.setAttribute('data-editing', '1');
    onEditStart?.(conv.cascadeId);
    const box = UI.el(doc, 'div', 'ag-pp-ce');
    const inp = UI.el(doc, 'input', 'ag-pp-ci');
    inp.type = 'text'; inp.maxLength = 200; inp.value = conv.title || '';
    box.appendChild(inp);
    wrap.appendChild(box);
    let done = false;
    const finish = (commit) => {
      if (done) return;
      done = true;
      const next = String(inp.value || '').trim().slice(0, 200);
      UI.safe(() => box.remove());
      wrap.removeAttribute('data-editing');
      onEditEnd?.(conv.cascadeId);
      if (commit && next && next !== conv.title) {
        titleEl.textContent = next;
        titleEl.setAttribute('title', next);
        onCommit?.(conv.cascadeId, next);
      }
    };
    const stop = (e) => e.stopPropagation();
    for (const ev of ['click', 'dblclick', 'pointerdown']) inp.addEventListener(ev, stop);
    inp.addEventListener('keydown', (e) => { stop(e); if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.preventDefault(); finish(false); } });
    inp.addEventListener('blur', () => finish(true));
    setTimeout(() => { inp.focus?.(); inp.select?.(); }, 0);
  }

  function openDeleteConfirmDialog(doc, UI, { conv, labels, baseLabels, onConfirm, onClose }) {
    const overlay = UI.markOwned(UI.el(doc, 'div', 'ag-prism-part-dialog-backdrop', null, { role: 'dialog', 'aria-modal': 'true' }));
    const card = UI.markOwned(UI.el(doc, 'div', 'ag-prism-part-dialog'));
    const acts = UI.el(doc, 'div', 'ag-prism-part-dialog-actions');
    const cancelBtn = UI.el(doc, 'button', 'ag-prism-part-btn', baseLabels.cancel);
    const delBtn = UI.el(doc, 'button', 'ag-prism-part-btn ag-pp-del', labels.del);
    cancelBtn.addEventListener('click', onClose);
    delBtn.addEventListener('click', () => { delBtn.disabled = true; onClose(); onConfirm(); });
    overlay.addEventListener('pointerdown', (e) => { if (e.target === overlay) onClose(); });
    acts.appendChild(cancelBtn); acts.appendChild(delBtn);
    card.appendChild(UI.el(doc, 'div', 'ag-prism-part-dialog-title', labels.delTitle));
    card.appendChild(UI.el(doc, 'div', 'ag-pp-dm', UI.fmt(labels.delMsg, conv.title || '')));
    card.appendChild(acts);
    overlay.appendChild(card);
    doc.body.appendChild(overlay);
    setTimeout(() => delBtn.focus?.(), 16);
    return overlay;
  }

  function createConvHandlers(ctx) {
    const { doc, win, UI, host, getBaseLabels, getConvLabels, showToast, scheduleRender, setEditingCid, setPopup, setDialog, closeAll, openSub, scheduleCloseSub, closeSub } = ctx;
    const defRect = { left: 100, right: 120, top: 100, bottom: 120 };
    const run = (p, okMsg) => Promise.resolve(p).then((r) => {
      if (r?.ok) { if (okMsg && !r.silent) showToast(okMsg); scheduleRender(false); }
      else showToast(getConvLabels().failed);
    });
    const doArchive = (c) => run(host.archiveConversation(c.cascadeId), getConvLabels().archive);
    const doPin = (c) => { const l = getConvLabels(); return run(host.togglePinConversation(c.cascadeId, !c.pinned, c.conversationGroupId), c.pinned ? l.unpin : l.pin); };
    const doRename = (c, wrap) => startInlineRename(doc, UI, {
      conv: c, wrap,
      onEditStart: (cid) => setEditingCid(cid),
      onEditEnd: () => { setEditingCid(''); scheduleRender(false); },
      onCommit: (cid, next) => run(host.renameConversation(cid, next), getConvLabels().rename),
    });
    const openMenu = (c, proj, wrap, rect) => {
      closeAll();
      const l = getConvLabels(), bl = getBaseLabels();
      const act = (fn) => () => { closeAll(); fn(); };
      const sub = (icon, label, subItems) => ({ icon, label, hasSub: true, onPointerEnter: (b) => openSub(b, subItems), onPointerLeave: scheduleCloseSub, onClick: (b) => openSub(b, subItems) });
      const cp = (t) => act(() => { if (host.copyText(t)) showToast(bl.copied); });
      const sp = (m) => act(() => { const r = host.splitConversation(c.cascadeId, m, proj.id); if (!r?.ok && r?.unsupported) showToast(l.splitErr); });
      const copySubs = [['copyName', c.title], ['copyId', c.cascadeId], ['copyProj', proj?.name]].map(([k, v]) => ({ icon: 'copy', label: l[k], stopPointerDown: true, onClick: cp(v || '') }));
      const splitSubs = [{ icon: 'split', label: l.splitRight, stopPointerDown: true, onClick: sp('right') }, { icon: 'splitDown', label: l.splitDown, stopPointerDown: true, onClick: sp('down') }];
      if (host.isConversationOpenInPane(c.cascadeId)) splitSubs.push({ icon: 'plus', label: l.replaceNew, stopPointerDown: true, onClick: sp('replace') });
      const it = (icon, label, fn, extra) => Object.assign({ icon, label, stopPointerDown: true, onPointerEnter: closeSub, onClick: act(fn) }, extra);
      const items = [
        it('edit', l.rename, () => doRename(c, wrap)),
        it(c.pinned ? 'unpin' : 'pin', c.pinned ? l.unpin : l.pin, () => doPin(c)),
        it('unread', c.unread ? l.markRead : l.markUnread, () => run(host.setConversationUnread(c.cascadeId, !c.unread), c.unread ? l.markRead : l.markUnread)),
        { sep: true }, sub('copy', l.copy, copySubs), sub('split', l.split, splitSubs), { sep: true },
      ];
      if (c.running) items.push(it('stop', l.stop, () => run(host.stopConversation(c.cascadeId), l.stop)));
      items.push(
        it('archive', l.archive, () => doArchive(c)),
        it('trash', l.del, () => { closeAll(); setDialog((onClose) => openDeleteConfirmDialog(doc, UI, { conv: c, labels: l, baseLabels: bl, onConfirm: () => run(host.deleteConversation(c.cascadeId), l.del), onClose })); }, { danger: true })
      );
      const menu = UI.buildPopupMenu(doc, { className: 'ag-prism-part-popup ag-pp-cm', items });
      doc.body.appendChild(menu);
      UI.positionPopup(win, menu, rect, 'below');
      wrap?.setAttribute?.('data-menu-open', '1');
      setPopup(menu, wrap);
    };
    const buildRow = (c, proj, activeCid) => {
      const l = getConvLabels(), bl = getBaseLabels(), sel = activeCid && c.cascadeId === activeCid ? 'true' : null;
      const wrap = UI.el(doc, 'div', 'ag-pp-cw', null, { 'data-cascade-id': c.cascadeId, 'data-selected': sel, 'data-pinned': c.pinned ? 'true' : 'false', 'data-unread': c.unread ? '1' : null });
      const btn = UI.el(doc, 'button', 'ag-prism-part-conv-row agy-sidebar-row', null, { 'data-cascade-id': c.cascadeId, 'data-selected': sel, 'data-ag-cs-row-running': c.running ? '1' : null });
      btn.appendChild(UI.el(doc, 'span', 'ag-prism-part-conv-title truncate', c.title, { title: c.title }));
      const meta = UI.el(doc, 'span', 'ag-prism-part-conv-meta');
      if (c.running) { meta.appendChild(UI.buildRunningDots(doc)); }
      else {
        if (c.unread) meta.appendChild(UI.el(doc, 'span', 'ag-pp-ud', null, { 'aria-hidden': 'true' }));
        if (c.pinned) { const p = UI.el(doc, 'span', 'ag-prism-part-pin'); p.appendChild(UI.makeIcon(doc, 'pin', 11)); meta.appendChild(p); }
        const ts = UI.formatRelativeTime(c.updatedAt, bl.now);
        if (ts) meta.appendChild(UI.el(doc, 'span', 'ag-prism-part-conv-time', ts));
      }
      btn.appendChild(meta);
      btn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); host.navigateToConversation(c.cascadeId); setTimeout(() => scheduleRender(false), 60); });
      btn.addEventListener('dblclick', (e) => { e.preventDefault(); e.stopPropagation(); doRename(c, wrap); });
      const acts = UI.el(doc, 'div', 'ag-pp-ca');
      acts.appendChild(mkBtn(doc, UI, 'archive', l.archive, () => doArchive(c), 'part-conv-archive'));
      acts.appendChild(mkBtn(doc, UI, c.pinned ? 'unpin' : 'pin', c.pinned ? l.unpin : l.pin, () => doPin(c), 'part-conv-pin'));
      acts.appendChild(mkBtn(doc, UI, 'moreVert', l.more, (b) => openMenu(c, proj, wrap, b.getBoundingClientRect?.() || defRect), 'part-conv-more'));
      wrap.appendChild(btn); wrap.appendChild(acts);
      wrap.addEventListener('contextmenu', (e) => {
        if (wrap.getAttribute('data-editing') === '1') return;
        e.preventDefault(); e.stopPropagation();
        const x = Number(e.clientX) || 120, y = Number(e.clientY) || 120;
        openMenu(c, proj, wrap, { left: x, right: x, top: y, bottom: y });
      });
      return wrap;
    };
    return { buildRow };
  }

  const api = { CONV_ACTIONS_CSS, CONV_I18N, createConvHandlers };
  G.__agPrismProjectPartitionsConvActions = api;
  if (typeof window !== 'undefined') window.__agPrismProjectPartitionsConvActions = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
