// Mascot Bond & Codex Swiss Optical v3 Theme, 0fps Pixel Portrait Painter & 11-Locale Micro-Copy (0 innerHTML)
(function (root, factory) {
  const api = factory(root);
  if (root && typeof root === 'object') root.__agPrismMascotCodexTheme = api;
  if (typeof window !== 'undefined' && window && window !== root) window.__agPrismMascotCodexTheme = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function (G) {
  'use strict';

  const LOCALES = Object.freeze(['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']);
  const LOCALE_INDEX = Object.freeze(Object.fromEntries(LOCALES.map((l, i) => [l, i])));
  const unpackTable = (specObj) => {
    const out = {};
    for (const [k, rowStr] of Object.entries(specObj)) {
      const parts = rowStr.split('|');
      out[k] = Object.freeze(parts.length === 1 ? Array(11).fill(parts[0]) : parts);
    }
    return Object.freeze(out);
  };

  // 11-locale compact UI micro-copy: [zh-CN|zh-TW|en|ja|ko|es|fr|de|tr|vi|pt-BR]
  const UI_STRINGS = unpackTable({
    statusAll: '全部|全部|All|すべて|전체|Todos|Tout|Alle|Tümü|Tất cả|Todos',
    statusTodo: '未点亮|未點亮|Locked|未解放|미해금|Pendientes|À découvrir|Offen|Açılmamış|Chưa mở|Pendentes',
    statusDone: '已点亮|已點亮|Unlocked|解放済|해금됨|Logrados|Débloqués|Entdeckt|Açılan|Đã mở|Desbloqueados',
    rosterActive: '在场|在場|On Stage|出陣中|무대 위|En escena|En scène|Aktiv|Sahnede|Trên sân|Em cena',
    rosterRest: '休整|休整|Resting|待機中|휴식 중|Descanso|Au repos|Ruhend|Dinleniyor|Nghỉ ngơi|Descansando',
    short_clawd: '火蟹|火蟹|Crab|炎ガニ|크랩|Cangrejo|Crabe|Krabbe|Yengeç|Cua|Carang.',
    short_cat: '暗影猫|暗影貓|Cat|猫|캣|Gato|Chat|Katze|Kedi|Mèo|Gato',
    short_dragon: '星尘龙|星塵龍|Dragon|竜|드래곤|Dragón|Dragon|Drache|Ejder|Rồng|Dragão',
    short_whale: '深海鲸|深海鯨|Whale|クジラ|고래|Ballena|Baleine|Wal|Balina|Cá voi|Baleia',
  });

  // Concise <kbd> trigger keycaps for all 18 catalog IDs across 11 locales (0 Hanzi in non-CJK locales)
  const TRIGGER_TAGS = unpackTable({
    poke: '左键单击|左鍵單擊|Click|左クリック|좌클릭|Clic izq.|Clic G|Linksklick|Sol Tık|Nhấp trái|Clique esq.',
    pet: '长按 0.4s|長按 0.4s|Hold 0.4s|長押し 0.4s|0.4초 길게|Mantener 0.4s|Appui 0,4s|Halten 0,4s|0,4sn Basılı|Giữ 0,4s|Segurar 0,4s',
    feed_donut: '右键投喂|右鍵投餵|Right-Click|右クリック|우클릭|Clic der.|Clic D|Rechtsklick|Sağ Tık|Nhấp phải|Clique dir.',
    feed_coffee: 'Alt+左键|Alt+左鍵|Alt+Click|Alt+クリック|Alt+클릭|Alt+Clic|Alt+Clic|Alt+Klick|Alt+Tık|Alt+Nhấp|Alt+Clique',
    sleep_wake: '点击唤醒|點擊喚醒|Click Zzz|居眠りクリック|졸음 클릭|Clic Zzz|Clic Zzz|Zzz-Klick|Zzz Tık|Nhấp Zzz|Clique Zzz',
    tower_stack: '拖拽叠塔|拖曳疊塔|Drag Stack|ドラッグ重ね|드래그 탑|Apilar|Empiler|Stapeln|Üste Sürükle|Kéo xếp|Empilhar',
    toss_angry: '连抛 x3|連拋 x3|Fling x3|連続投げ x3|던지기 x3|Lanzar x3|Lancer x3|Wurf x3|Fırlat x3|Tung x3|Lançar x3',
    chroma_cat: '叠塔四连击|疊塔四連擊|Tower 4xClick|タワー4連打|탑 4연타|Torre 4xClic|Tour 4xClic|Turm 4xKlick|Kule 4xTık|Tháp 4xNhấp|Torre 4xClique',
    typing_punct: '末尾 ? / !|末尾 ? / !|Type ? / !|末尾 ? / !|? / ! 입력|Fin ? / !|Fin ? / !|Ende ? / !|? / ! Yaz|Gõ ? / !|Fim ? / !',
    send_salute: 'Enter 发送|Enter 發送|Enter Send|Enter 送信|Enter 전송|Enter Envío|Enter Envoi|Enter Senden|Enter Gönder|Enter Gửi|Enter Enviar',
    slash_theater: '/boost /plan',
    camp_handoff: '切模型/档位|切模型/檔位|Model / Tier|モデル切替|모델·강도|Modelo/Nivel|Modèle/Palier|Modell/Stufe|Model/Seviye|Đổi mô hình|Modelo/Nível',
    code_copied: '复制代码|複製代碼|Copy Code|コードコピー|코드 복사|Copiar código|Copier code|Code kopieren|Kod Kopyala|Chép mã|Copiar código',
    ripple_gaze: '点空白首页|點空白首頁|Home Click|ホーム背景|홈 배경 클릭|Clic inicio|Clic accueil|Start-Klick|Ana Sayfa Tık|Nhấp trang chủ|Clique início',
    task_complete: '回复完成|回覆完成|Stream Done|応答完了|응답 완료|Fin tarea|Fin réponse|KI fertig|Yanıt Bitti|Xong tác vụ|Resposta pronta',
    files_changed: '文件写入|文件寫入|File Edit|ファイル変更|파일 변경|Edición arq.|Fichier édité|Datei-Edit|Dosya Yazımı|Sửa tệp|Edição arq.',
    drag_social: '拖拽碰头|拖拽碰頭|Drag Meet|近づけ挨拶|드래그 인사|Acercar|Rapprocher|Annähern|Yaklaştır|Kéo gặp|Aproximar',
    mini_crabs: '点迷你蟹|點迷你蟹|Tap Mini|ミニ蟹タップ|미니 탭|Tocar mini|Tap mini|Mini-Tipp|Mini Dokun|Chạm cua nhỏ|Tocar mini',
  });

  function normalizeLocale(lang) {
    const shared = G?.__agPrismMascotBondI18n?.normalizeLocale;
    if (typeof shared === 'function') return shared(lang);
    const raw = typeof lang === 'string' ? lang.trim().toLowerCase().replace(/_/g, '-') : '';
    if (!raw || raw === 'auto') return 'en';
    if (raw === 'zh-tw' || raw === 'zh-hk' || raw === 'zh-mo' || raw.startsWith('zh-hant')) return 'zh-TW';
    if (raw.startsWith('zh') || raw.startsWith('yue')) return 'zh-CN';
    for (const code of ['ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi']) if (raw === code || raw.startsWith(code + '-')) return code;
    return raw === 'pt' || raw.startsWith('pt-') ? 'pt-BR' : 'en';
  }

  const tTheme = (lang, key, fallback = '') => {
    const row = UI_STRINGS[key];
    return row ? (row[LOCALE_INDEX[normalizeLocale(lang)] ?? 2] ?? row[2]) : (fallback || String(key || ''));
  };
  const getTriggerTag = (lang, entryId) => {
    const row = TRIGGER_TAGS[entryId];
    return row ? (row[LOCALE_INDEX[normalizeLocale(lang)] ?? 2] ?? row[2]) : '';
  };

  const PRESET_ROSTERS = Object.freeze({
    off: { clawd: false, cat: false, dragon: false, whale: false },
    crab: { clawd: true, cat: true, dragon: false, whale: false },
    dual: { clawd: true, cat: true, dragon: false, whale: false },
    minis: { clawd: true, cat: true, dragon: false, whale: false },
    quad: { clawd: true, cat: true, dragon: true, whale: true },
    'quad-minis': { clawd: true, cat: true, dragon: true, whale: true },
  });

  function parseActiveRoster(rawMascot, featuresMascot = true) {
    if (featuresMascot === false || rawMascot === false || rawMascot === 'off') return { ...PRESET_ROSTERS.off };
    const key = typeof rawMascot === 'string' && rawMascot.trim() ? rawMascot.trim() : 'crab';
    if (PRESET_ROSTERS[key]) return { ...PRESET_ROSTERS[key] };
    const match = /^r:(?:([ckdw][0-4](?:,[ckdw][0-4])*))?/.exec(key);
    if (!match) return { ...PRESET_ROSTERS.crab };
    const out = { clawd: false, cat: false, dragon: false, whale: false };
    const mapKey = { c: 'clawd', k: 'cat', d: 'dragon', w: 'whale' };
    if (match[1]) for (const tok of match[1].split(',')) { const sp = mapKey[tok[0]]; if (sp && +tok.slice(1) > 0) out[sp] = true; }
    return out;
  }

  // Built-in crisp 4-species static pixel fallback on 22x16 grid (px=2 -> 44x32, 0 rAF, 0px clipping)
  const FALLBACK_PALETTES = Object.freeze({
    clawd: { '#': '#d97757', s: '#bf684c', o: '#141413', u: '#f1cbbb', t: '#e8a88e' },
    cat: { '#': '#947fd6', s: '#735eb5', o: '#141413', u: '#d9cff6', t: '#b6a7e6' },
    dragon: { '#': '#d7dfef', s: '#95a1c2', o: '#1e1936', u: '#edf1fc', t: '#818ab2' },
    whale: { '#': '#4e6fff', s: '#3450cf', o: '#141413', u: '#e5f0ff', t: '#a8cbff' },
  });

  const getFallbackSprite = (kind, happy) => {
    if (kind === 'cat') return [3, 3, ['..#..........#..', '..##........##..', '..############..', happy ? '..#.o######o.#..' : '..##o######o##..', happy ? '..#o.o####o.o#.s' : '..##o######o##.s', '..############.#', '..####ssss####.#', '..##############', '..ssssssssssss..', '...#.#....#.#...', '...#.#....#.#...']];
    if (kind === 'dragon') return [2, 3, ['..t..........t....', '..tt########tt....', '..############....', happy ? 't.#.o######o.#.t..' : 't.##o######o##.t..', happy ? 'tt#o.o####o.o#tt.t' : 'tt##o######o##tt.t', '.t###uuuuuu###t.t#', '..###uuuuuu###..##', '..###ssssss####s..', '...##......##.....', '...##......##.....']];
    if (kind === 'whale') return [2, 4, ['...##########..#.#', '..############.###', happy ? '..#.o######o.#..##' : '..##o######o##..##', happy ? '..#o.o####o.o#.###' : '..##o######o##.###', '.s############.##.', 'ss##uuuuuuuu####s.', '..#uuuuuuuuuu#....', '...#uuuuuuuu#.....', '....tttttttt......']];
    return [3, 4, [happy ? '##.##########.##' : '..############..', happy ? '#.############.#' : '..############..', happy ? '..#.o######o.#..' : '..##o######o##..', happy ? '..#o.o####o.o#..' : '..##o######o##..', '..############..', happy ? '..####ssss####..' : '################', happy ? '..############..' : '######ssss######', '..ssssssssssss..', '...#.#....#.#...', '...#.#....#.#...']];
  };

  function drawPetPortrait(canvas, win, kind, lv = 1) {
    if (!canvas || typeof canvas.getContext !== 'function') return false;
    let ctx = null;
    try { ctx = canvas.getContext('2d'); } catch { return false; }
    if (!ctx || typeof ctx.fillRect !== 'function') return false;
    try { ctx.imageSmoothingEnabled = false; } catch {}
    if (typeof ctx.clearRect === 'function') ctx.clearRect(0, 0, Number(canvas.width) || 44, Number(canvas.height) || 32);

    const happy = Number(lv) >= 5;
    const art = win?.__agPrismMascotArt || G?.__agPrismMascotArt || null;
    if (art && typeof art.drawMainActor === 'function') {
      try { if (art.drawMainActor(ctx, kind, happy ? 'happy' : 'idle', happy ? 1 : 0, 3, 4, 2, { noShadow: true }) > 0) return true; } catch {}
    }

    const pal = FALLBACK_PALETTES[kind] || FALLBACK_PALETTES.clawd;
    const [ox, oy, rows] = getFallbackSprite(kind, happy);
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch !== '.' && pal[ch]) { ctx.fillStyle = pal[ch]; ctx.fillRect((ox + c) * 2, (oy + r) * 2, 2, 2); }
      }
    }
    return true;
  }

  // Swiss Optical v3 4-polarity CSS: 100% ASCII, zero parent-selector pseudo-class, zero universal selector, all custom props >= 5 chars
  const CODEX_CSS = `
html .ag-cs-codex-panel,html .ag-cs-codex-view,html .ag-cs-codex-dialog{--dock-solid:var(--ag-prism-bg-popover,#14151a);--sw-surf:rgba(255,255,255,.03);--sw-surf-bd:rgba(255,255,255,.08);--sw-surf-in:rgba(255,255,255,.02);--sw-sep:rgba(255,255,255,.058);--sw-trk:rgba(255,255,255,.038);--sw-trk-bd:rgba(255,255,255,.078);--sw-thmb:rgba(255,255,255,.12);--sw-thmb-bd:rgba(255,255,255,.15);--ink-primary:var(--ag-prism-text-primary,#eef0f4);--ink-secondary:var(--ag-prism-text-secondary,#bcc2cf);--ink-muted:var(--ag-prism-text-muted,#868b96);--hairline-strong:var(--ag-prism-border-default,rgba(255,255,255,.14));}
html:not([data-ag-cs-theme="light"])[data-ag-cs-palette="warm"] .ag-cs-codex-panel,html:not([data-ag-cs-theme="light"])[data-ag-cs-palette="warm"] .ag-cs-codex-dialog{--dock-solid:#1b1714;--sw-surf:rgba(244,232,214,.034);--sw-surf-bd:rgba(244,232,214,.086);--sw-surf-in:rgba(244,232,214,.022);--sw-sep:rgba(244,232,214,.064);--sw-trk:rgba(244,232,214,.044);--sw-trk-bd:rgba(244,232,214,.088);--sw-thmb:rgba(244,232,214,.128);--sw-thmb-bd:rgba(244,232,214,.165);--ink-primary:#f4eee5;--ink-secondary:#cdc2b4;--ink-muted:#8e8377;--hairline-strong:rgba(244,232,214,.16);}
html:not([data-ag-cs-theme="light"])[data-ag-cs-palette="host"] .ag-cs-codex-panel,html:not([data-ag-cs-theme="light"])[data-ag-cs-palette="host"] .ag-cs-codex-dialog{--dock-solid:var(--ag-prism-bg-popover,var(--ag-prism-bg-card,#14151a));--sw-surf:color-mix(in srgb,var(--ag-prism-text-primary,#eef0f4) 3.2%,transparent);--sw-surf-bd:var(--ag-prism-border-subtle,rgba(255,255,255,.08));--sw-surf-in:color-mix(in srgb,var(--ag-prism-text-primary,#eef0f4) 2%,transparent);--sw-trk:color-mix(in srgb,var(--ag-prism-text-primary,#eef0f4) 4%,transparent);--sw-thmb:color-mix(in srgb,var(--ag-prism-text-primary,#eef0f4) 11.5%,transparent);}
html[data-ag-cs-theme="light"] .ag-cs-codex-panel,html[data-ag-cs-theme="light"] .ag-cs-codex-view,html[data-ag-cs-theme="light"] .ag-cs-codex-dialog{--dock-solid:#f4f1ea;--sw-surf:rgba(255,253,248,.62);--sw-surf-bd:rgba(24,24,22,.095);--sw-surf-in:rgba(24,24,22,.026);--sw-sep:rgba(24,24,22,.072);--sw-trk:rgba(24,24,22,.046);--sw-trk-bd:rgba(24,24,22,.09);--sw-thmb:#faf8f3;--sw-thmb-bd:rgba(24,24,22,.11);--ink-primary:#181816;--ink-secondary:#3a3731;--ink-muted:#6d6960;--hairline-strong:rgba(24,24,22,.19);}
.ag-cs-codex-panel,.ag-cs-codex-view,.ag-cs-codex-dialog{--codex-emerald:#10b981;--codex-emerald-bg:rgba(16,185,129,.08);--codex-emerald-bd:rgba(16,185,129,.34);--codex-secret-fg:#c4b5fd;--codex-secret-bg:rgba(148,127,214,.09);--codex-secret-bd:rgba(148,127,214,.32);color:var(--ink-primary,#eef0f4);font-family:var(--font-sans,system-ui,-apple-system,sans-serif);}
:host([data-theme="light"]) .ag-cs-codex-panel,:host([data-theme="light"]) .ag-cs-codex-view,html[data-ag-cs-theme="light"] .ag-cs-codex-panel,html[data-ag-cs-theme="light"] .ag-cs-codex-view,html[data-ag-cs-theme="light"] .ag-cs-codex-dialog{--codex-emerald:#15803d;--codex-emerald-bg:rgba(21,128,61,.075);--codex-emerald-bd:rgba(21,128,61,.28);--codex-secret-fg:#6d28d9;--codex-secret-bg:rgba(109,40,217,.07);--codex-secret-bd:rgba(109,40,217,.25);}
.dock-modal-card[data-ag-codex-shell="1"],.ag-cs-codex-dialog,.ag-cs-codex-panel,.ag-cs-codex-view,.ag-cs-codex-modal-body,.ag-cs-codex-pets,.ag-cs-codex-pet,.ag-cs-codex-pet-stage,.ag-cs-codex-bar,.ag-cs-codex-toolbar,.ag-cs-codex-filter-btn,.ag-cs-codex-seg,.ag-cs-codex-seg-btn,.ag-cs-codex-summary-pill,.ag-cs-codex-cats,.ag-cs-codex-cat-bar,.ag-cs-codex-grid,.ag-cs-codex-entry,.ag-cs-codex-entry-kbd,.ag-cs-codex-entry-pill,.ag-cs-codex-sp-pill,.ag-cs-codex-quick-close,.ag-cs-codex-close-btn,.ag-cs-codex-backdrop{box-sizing:border-box;}
.ag-cs-codex-pet-lv,.ag-cs-codex-pet-xp,.ag-cs-codex-pet-cnt,.ag-cs-codex-summary-pill,.ag-cs-codex-cat-idx,.ag-cs-codex-cat-cnt,.ag-cs-codex-entry-kbd,.ag-cs-codex-entry-pill{font-family:var(--font-mono,ui-monospace,monospace);font-variant-numeric:tabular-nums;}
.ag-cs-codex-pet-name,.ag-cs-codex-pet-tier-label,.ag-cs-codex-cat-title,.ag-cs-codex-entry-title,.ag-cs-codex-entry-kbd{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.ag-cs-codex-pet,.ag-cs-codex-filter-btn,.ag-cs-codex-seg-btn,.ag-cs-codex-quick-close,.ag-cs-codex-close-btn{transition:background-color 140ms ease,color 140ms ease,border-color 140ms ease;}
:host([data-theme="light"]) .dock-modal-card[data-ag-codex-shell="1"]{box-shadow:0 22px 54px rgba(24,24,22,.16);}
.dock-modal-card[data-ag-codex-shell="1"],.ag-cs-codex-dialog{width:min(660px,calc(100vw - 32px));max-width:min(660px,calc(100vw - 32px));max-height:min(84vh,720px);display:flex;flex-direction:column;overflow:hidden;position:relative;}
.dock-modal-card[data-ag-codex-shell="1"] .dock-modal-title{padding-right:36px;flex-shrink:0;}
.dock-modal-card[data-ag-codex-shell="1"] .dock-modal-actions{flex-shrink:0;margin-top:2px;padding-top:8px;border-top:1px solid var(--sw-sep,rgba(255,255,255,.06));}
.dock-modal-card[data-ag-codex-shell="1"] .ag-cs-codex-modal-body,.dock-modal-card[data-ag-codex-shell="1"] .ag-cs-codex-panel,.ag-cs-codex-dialog .ag-cs-codex-dialog-body,.ag-cs-codex-dialog .ag-cs-codex-panel{flex:1 1 auto;min-height:0;min-width:0;display:flex;flex-direction:column;overflow:hidden;}
.ag-cs-codex-quick-close,.ag-cs-codex-close-btn{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;padding:0;margin:0;border-radius:6px;border:1px solid var(--sw-surf-bd);background:var(--sw-surf-in);color:var(--ink-secondary);font-size:15px;font-weight:500;line-height:1;cursor:pointer;}
.ag-cs-codex-quick-close{position:absolute;top:14px;right:14px;z-index:2;}
.ag-cs-codex-quick-close:hover,.ag-cs-codex-close-btn:hover{background:var(--sw-thmb);color:var(--ink-primary);border-color:var(--sw-thmb-bd);}
.ag-cs-codex-toggle{display:inline-flex;align-items:center;gap:5px;padding:2px 9px;border-radius:999px;font-size:11px;font-weight:600;border:1px solid var(--sw-surf-bd,rgba(148,163,184,.24));background:var(--sw-surf,rgba(148,163,184,.08));color:inherit;cursor:pointer;font-variant-numeric:tabular-nums;}
.ag-cs-codex-toggle[data-active="1"]{border-color:var(--sw-thmb-bd,rgba(148,127,214,.55));background:var(--sw-thmb,rgba(148,127,214,.16));}
.ag-cs-bond-lv-pill{padding:0 6px;border-radius:999px;font-size:9.5px;font-weight:700;line-height:1.45;border:1px solid var(--sw-surf-bd,rgba(148,163,184,.24));background:var(--sw-surf-in,rgba(148,163,184,.08));font-variant-numeric:tabular-nums;}
.ag-cs-codex-view{display:none;flex-direction:column;gap:10px;width:100%;min-width:0;}
.ag-cs-codex-panel{display:flex;flex-direction:column;gap:10px;width:100%;min-width:0;container-type:inline-size;container-name:codex-panel;}
.ag-cs-codex-hint{font-size:11.5px;line-height:1.45;color:var(--ink-muted);margin:0;flex-shrink:0;}
.ag-cs-codex-pets{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;flex-shrink:0;min-width:0;}
.ag-cs-codex-pet{display:flex;flex-direction:column;gap:5px;padding:8px 9px;border-radius:9px;border:1px solid var(--sw-surf-bd);background:var(--sw-surf);color:var(--ink-primary);cursor:pointer;text-align:left;min-width:0;max-width:100%;overflow:hidden;}
.ag-cs-codex-pet:hover{background:var(--sw-trk);border-color:var(--sw-thmb-bd);}
.ag-cs-codex-pet[data-selected="1"]{background:var(--sw-thmb);border-color:var(--codex-pet-hex,var(--hairline-strong));box-shadow:inset 0 0 0 .5px var(--codex-pet-hex,var(--hairline-strong));}
.ag-cs-codex-pet-top{display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%;min-width:0;}
.ag-cs-codex-pet-stage{display:inline-flex;align-items:center;justify-content:center;width:48px;height:34px;border-radius:6px;background:var(--sw-surf-in);border:1px solid var(--sw-surf-bd);flex-shrink:0;overflow:hidden;}
.ag-cs-codex-pet-cv{width:44px;height:32px;display:block;image-rendering:pixelated;flex-shrink:0;}
.ag-cs-codex-pet-badges{display:flex;flex-direction:column;align-items:flex-end;gap:4px;min-width:0;flex-shrink:0;}
.ag-cs-codex-pet-lv{padding:1px 6px;border-radius:5px;font-size:10.5px;font-weight:700;line-height:1.35;background:var(--sw-trk);border:1px solid var(--sw-trk-bd);color:var(--ink-primary);white-space:nowrap;}
.ag-cs-codex-pet-roster{display:inline-flex;align-items:center;gap:4px;font-size:10px;line-height:1.2;color:var(--ink-muted);white-space:nowrap;}
.ag-cs-codex-pet-dot{width:6px;height:6px;border-radius:999px;background:var(--ink-muted);opacity:.45;flex-shrink:0;}
.ag-cs-codex-pet-dot[data-active="1"]{background:var(--codex-emerald);opacity:1;}
.ag-cs-codex-pet-name-row{display:flex;align-items:center;gap:5px;min-width:0;width:100%;}
.ag-cs-codex-pet-pip{width:6px;height:6px;border-radius:2px;flex-shrink:0;}
.ag-cs-codex-pet-name{font-size:12px;font-weight:650;line-height:1.3;color:var(--ink-primary);}
.ag-cs-codex-pet-tier{display:flex;align-items:baseline;justify-content:space-between;gap:8px;width:100%;min-width:0;font-size:10.5px;line-height:1.3;color:var(--ink-secondary);font-variant-numeric:tabular-nums;}
.ag-cs-codex-pet-xp,.ag-cs-codex-pet-cnt{font-size:10px;line-height:1.2;color:var(--ink-muted);white-space:nowrap;flex-shrink:0;}
.ag-cs-codex-pet-prog{display:flex;align-items:center;gap:6px;width:100%;min-width:0;}
.ag-cs-codex-bar{height:5px;flex:1 1 auto;min-width:0;border-radius:999px;background:var(--sw-trk);border:1px solid var(--sw-trk-bd);overflow:hidden;}
.ag-cs-codex-bar-fill{height:100%;border-radius:999px;transition:width 180ms ease;}
.ag-cs-codex-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:6px 0;border-top:1px solid var(--sw-sep);border-bottom:1px solid var(--sw-sep);flex-shrink:0;min-width:0;}
.ag-cs-codex-toolbar-left{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;}
.ag-cs-codex-toolbar-right{display:inline-flex;align-items:center;gap:6px;flex-shrink:0;}
.ag-cs-codex-filter-btn{height:26px;padding:0 10px;border-radius:6px;font-size:11.5px;font-weight:600;border:1px solid var(--sw-trk-bd);background:var(--sw-trk);color:var(--ink-secondary);cursor:pointer;white-space:nowrap;}
.ag-cs-codex-filter-btn:hover,.ag-cs-codex-seg-btn:hover{color:var(--ink-primary);}
.ag-cs-codex-filter-btn[aria-pressed="true"],.ag-cs-codex-seg-btn[aria-pressed="true"]{background:var(--sw-thmb);border-color:var(--sw-thmb-bd);color:var(--ink-primary);}
.ag-cs-codex-seg{display:inline-flex;align-items:center;padding:2px;border-radius:7px;background:var(--sw-trk);border:1px solid var(--sw-trk-bd);gap:2px;}
.ag-cs-codex-seg-btn{height:22px;padding:0 9px;border:1px solid transparent;border-radius:5px;background:transparent;color:var(--ink-muted);font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap;}
.ag-cs-codex-summary-pill{display:inline-flex;align-items:center;height:24px;padding:0 9px;border-radius:6px;font-size:11px;font-weight:650;background:var(--sw-surf);border:1px solid var(--sw-surf-bd);color:var(--ink-secondary);white-space:nowrap;}
.ag-cs-codex-cats{display:flex;flex-direction:column;gap:11px;min-width:0;}
.dock-modal-card[data-ag-codex-shell="1"] .ag-cs-codex-cats,.ag-cs-codex-dialog .ag-cs-codex-cats{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;padding-right:3px;scrollbar-width:thin;scrollbar-color:var(--sw-thmb) transparent;}
.ag-cs-codex-cats::-webkit-scrollbar{width:5px;height:5px;}
.ag-cs-codex-cats::-webkit-scrollbar-track{background:transparent;}
.ag-cs-codex-cats::-webkit-scrollbar-thumb{background:var(--sw-thmb);border-radius:999px;}
.ag-cs-codex-cat{display:flex;flex-direction:column;gap:6px;min-width:0;}
.ag-cs-codex-cat-hdr{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0;font-size:11.5px;font-weight:650;color:var(--ink-secondary);}
.ag-cs-codex-cat-left{display:flex;align-items:center;gap:6px;min-width:0;}
.ag-cs-codex-cat-idx{font-size:10.5px;font-weight:700;color:var(--ink-muted);letter-spacing:.04em;flex-shrink:0;}
.ag-cs-codex-cat-right{display:inline-flex;align-items:center;gap:6px;flex-shrink:0;}
.ag-cs-codex-cat-bar{width:44px;height:4px;border-radius:999px;background:var(--sw-trk);border:1px solid var(--sw-trk-bd);overflow:hidden;}
.ag-cs-codex-cat-bar-fill{display:block;height:100%;border-radius:999px;background:var(--ink-secondary);transition:width 180ms ease;}
.ag-cs-codex-cat-cnt{font-size:10.5px;color:var(--ink-muted);}
.ag-cs-codex-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;min-width:0;}
.ag-cs-codex-entry{display:flex;flex-direction:column;gap:5px;padding:8px 10px;border-radius:8px;border:1px solid var(--sw-surf-bd);background:var(--sw-surf);min-width:0;max-width:100%;overflow:hidden;}
.ag-cs-codex-entry[data-state="todo"]{background:var(--sw-surf-in);}
.ag-cs-codex-entry[data-state="done"]{border-color:var(--codex-emerald-bd);background:var(--codex-emerald-bg);}
.ag-cs-codex-entry[data-state="secret"]{border-style:dashed;border-color:var(--codex-secret-bd);background:var(--codex-secret-bg);}
.ag-cs-codex-entry-top{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0;}
.ag-cs-codex-entry-left{display:flex;align-items:center;gap:5px;flex:1 1 0%;min-width:0;overflow:hidden;}
.ag-cs-codex-entry-mark{font-size:11.5px;font-weight:700;line-height:1;flex-shrink:0;color:var(--ink-muted);}
.ag-cs-codex-entry[data-state="done"] .ag-cs-codex-entry-mark{color:var(--codex-emerald);}
.ag-cs-codex-entry[data-state="secret"] .ag-cs-codex-entry-mark,.ag-cs-codex-entry[data-state="secret"] .ag-cs-codex-entry-title{color:var(--codex-secret-fg);}
.ag-cs-codex-entry-title{font-size:12px;font-weight:650;line-height:1.3;color:var(--ink-primary);}
.ag-cs-codex-entry-kbd{display:inline-flex;align-items:center;height:18px;padding:0 5px;border-radius:4px;border:1px solid var(--sw-trk-bd);background:var(--sw-trk);color:var(--ink-secondary);font-size:9.5px;font-weight:600;line-height:1;max-width:46%;flex-shrink:1;}
.ag-cs-codex-entry-pill{display:inline-flex;align-items:center;height:19px;padding:0 6px;border-radius:999px;border:1px solid var(--sw-surf-bd);background:var(--sw-surf-in);color:var(--ink-secondary);font-size:10px;font-weight:650;white-space:nowrap;flex-shrink:0;}
.ag-cs-codex-entry[data-state="done"] .ag-cs-codex-entry-pill{border-color:var(--codex-emerald-bd);color:var(--codex-emerald);}
.ag-cs-codex-entry-desc{font-size:11px;line-height:1.42;color:var(--ink-muted);min-width:0;overflow-wrap:anywhere;}
.ag-cs-codex-entry[data-state="done"] .ag-cs-codex-entry-desc{color:var(--ink-secondary);}
.ag-cs-codex-entry-sps{display:flex;align-items:center;flex-wrap:wrap;gap:4px;margin-top:auto;padding-top:2px;min-width:0;}
.ag-cs-codex-sp-pill{display:inline-flex;align-items:center;gap:3.5px;height:18px;padding:0 5.5px;border-radius:4px;border:1px solid var(--sw-surf-bd);background:var(--sw-surf-in);color:var(--ink-muted);font-size:9.5px;font-weight:600;line-height:1;opacity:.52;white-space:nowrap;}
.ag-cs-codex-sp-pill[data-unlocked="1"]{opacity:1;color:var(--ink-primary);border-color:var(--sw-thmb-bd);background:var(--sw-trk);}
.ag-cs-codex-sp-dot{width:5.5px;height:5.5px;border-radius:2px;flex-shrink:0;}
.ag-cs-codex-empty{padding:14px 12px;border-radius:8px;border:1px dashed var(--sw-surf-bd);background:var(--sw-surf-in);color:var(--ink-muted);font-size:11.5px;text-align:center;}
@container codex-panel (max-width: 520px){.ag-cs-codex-pets{grid-template-columns:repeat(2,minmax(0,1fr));}.ag-cs-codex-grid{grid-template-columns:minmax(0,1fr);}}
@media (max-width: 600px){.ag-cs-codex-pets{grid-template-columns:repeat(2,minmax(0,1fr));}.ag-cs-codex-grid{grid-template-columns:minmax(0,1fr);}}
.ag-cs-codex-backdrop{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(9,11,18,.62);}
.ag-cs-codex-dialog{border-radius:14px;border:1px solid var(--hairline-strong);background:var(--dock-solid,#14151a);box-shadow:0 24px 60px rgba(0,0,0,.48);}
.ag-cs-codex-dialog-hdr{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:13px 16px;border-bottom:1px solid var(--sw-sep);flex-shrink:0;}
.ag-cs-codex-dialog-title{font-size:14.5px;font-weight:650;margin:0;color:var(--ink-primary);}
.ag-cs-codex-dialog-body{padding:13px 16px 15px;}
.ag-cs-codex-modal-body{min-width:0;}
`.trim();

  return { LOCALES, UI_STRINGS, TRIGGER_TAGS, CODEX_CSS, normalizeLocale, tTheme, getTriggerTag, parseActiveRoster, drawPetPortrait };
});
