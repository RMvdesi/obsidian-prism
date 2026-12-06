// Obsidian Prism — Orchestrator Executor Picker (L2 model family / L3 thinking depth)
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module && typeof module.exports === "object") module.exports = api;
  if (root && typeof root === "object") root.__agOrchExecutorPicker = api;
  if (typeof globalThis === "object" && globalThis) globalThis.__agOrchExecutorPicker = api;
  if (typeof window === "object" && window) window.__agOrchExecutorPicker = api;
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function () {
  "use strict";
  var SID = "ag-orch-executor-styles";
  var CSS = ".ces-ag-exec-wrap{display:flex;flex-direction:column;padding:1px 6px 3px 22px;position:relative}\n.ces-ag-exec-bar{display:flex;align-items:center;gap:6px;min-height:26px;padding:3px 8px;border-radius:8px;font-size:12.5px;cursor:pointer;color:var(--secondary-foreground);background:color-mix(in srgb,var(--foreground) 5%,transparent);border:1px solid transparent}\n.ces-ag-exec-bar:hover,.ces-ag-exec-wrap.is-open .ces-ag-exec-bar{border-color:color-mix(in srgb,var(--foreground) 20%,transparent);background:color-mix(in srgb,var(--foreground) 9%,transparent)}\n.ces-ag-exec-branch,.ces-ag-exec-lbl,.ces-ag-exec-caret{flex-shrink:0;opacity:.55}\n.ces-ag-exec-val{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:right;font-weight:500;color:var(--foreground)}\n.ces-ag-exec-flyout{position:fixed;z-index:2147483000;display:none;flex-direction:column;gap:2px;min-width:216px;max-width:288px;max-height:300px;overflow-y:auto;padding:5px;border-radius:13px;background:var(--ag-cs-menu-bg,rgba(13,14,18,.96));box-shadow:0 18px 40px -12px #0008;color:var(--foreground)}\n.ces-ag-exec-flyout.is-open{display:flex}\n.ces-ag-exec-flyout.is-l3{min-width:150px;max-width:200px}\n[data-ag-cs-theme=light] .ces-ag-exec-flyout{background:var(--ag-cs-menu-bg-l,#FCFDFFFA);border-color:#0F172A1A;box-shadow:0 18px 38px -12px #0F172A24}\n.ces-ag-exec-head{padding:3px 8px 4px;font-size:10.5px;font-weight:600;opacity:.45;flex-shrink:0}\n.ces-ag-exec-opt{display:flex;align-items:center;gap:8px;min-height:28px;padding:4px 9px;border-radius:8px;font-size:13px;cursor:pointer;color:var(--secondary-foreground)}\n.ces-ag-exec-opt:hover,.ces-ag-exec-opt.is-sub-open{background:color-mix(in srgb,var(--foreground) 7%,transparent);color:var(--foreground)}\n.ces-ag-exec-opt.is-active{background:color-mix(in srgb,var(--primary,#669DF6) 16%,transparent);color:var(--foreground);font-weight:500}\n.ces-ag-exec-opt-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.ces-ag-exec-opt-sub,.ces-ag-exec-opt-arr{flex-shrink:0;font-size:11.5px;opacity:.62}\n.ces-ag-exec-opt-dot{flex-shrink:0;width:6px;height:6px;border-radius:999px;background:var(--primary,#669DF6);opacity:0}\n.ces-ag-exec-opt.is-active .ces-ag-exec-opt-dot{opacity:1}";
  var FB = { execLbl: "Executor", execDefault: "Default (Auto)" };
  var LV = ["pointerdown", "mousedown", "pointerup", "mouseup", "contextmenu"];
  function ekey(e) { return "eff" + e.charAt(0).toUpperCase() + e.slice(1); }
  function createController(dp) {
    var d = dp || {}, doc = d.doc, win = d.win || (doc && doc.defaultView) || null;
    if (!doc || !doc.createElement) return { sync: function () {}, unmount: function () {}, destroy: function () {} };
    var pml = d.parseModelLabel, ord = d.effortOrder || [], elb = d.effortLabels || {}, mnt = d.markNoTranslate || function (e) { return e; };
    var gl = d.getLang || function () { return "en"; }, gi = d.getI18n || function () { return null; };
    var st = null, stAt = 0, pk = null, pkLang = "", wr = null, f2 = null, f3 = null, hTm = null, hdTm = null, l3Tm = null, fam = null;
    function E(t, c, x) { var e = doc.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return mnt(e); }
    function A(p, a) { for (var i = 0; i < a.length; i += 1) p.appendChild(a[i]); return p; }
    function stopEv(ev) { if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation(); }
    function nb(el) { for (var i = 0; i < LV.length; i += 1) el.addEventListener(LV[i], stopEv, true); }
    function T(k) { return (pk && pk[k]) || FB[k] || k; }
    function dfl() { return T("execDefault"); }
    function load() {
      var lk = "en"; try { lk = String(gl() || "en"); } catch (e) {}
      if (pk && pkLang === lk) return pk;
      var n = null; try { n = gi(lk); } catch (e) {}
      pk = n && typeof n === "object" ? n : null; pkLang = lk; return pk;
    }
    function eTxt(e, fb) {
      var k = e ? ekey(e) : "", v = k && pk && pk[k];
      if (v) return String(v);
      return fb || String(elb[e] || e || "");
    }
    function css() {
      try {
        var h = doc.head || doc.documentElement; if (!h) return null;
        var s = doc.getElementById ? doc.getElementById(SID) : null;
        if (!s) { s = doc.createElement("style"); s.id = SID; s.setAttribute("data-ag-prism-own", "1"); h.appendChild(s); }
        if (s.textContent !== CSS) s.textContent = CSS;
        return s;
      } catch (e) { return null; }
    }
    function store() {
      var n = Date.now(); if (st && n - stAt < 4000) return st; stAt = n; st = null;
      try {
        var r = (doc.getElementById && doc.getElementById("root")) || (doc.body && doc.body.firstElementChild); if (!r) return null;
        var ks = Object.keys(r), fk = null;
        for (var x = 0; x < ks.length; x += 1) if (ks[x].indexOf("__reactFiber$") === 0 || ks[x].indexOf("__reactContainer$") === 0) { fk = ks[x]; break; }
        if (!fk) return null;
        var q = [r[fk]], seen = typeof WeakSet === "function" ? new WeakSet() : null, i = 0;
        while (q.length && i < 4500) {
          var f = q.shift(); if (!f || (seen && seen.has(f))) continue; if (seen) seen.add(f); i += 1;
          var v = f.memoizedProps && f.memoizedProps.value;
          if (v && typeof v.getState === "function") {
            var s = null; try { s = v.getState(); } catch (e) {}
            if (s && typeof s.getPrefValue === "function" && typeof s.setPrefValue === "function") { st = s; return s; }
          }
          if (f.child) q.push(f.child);
          if (f.sibling) q.push(f.sibling);
        }
      } catch (e) {}
      return null;
    }
    function opts(ctx) {
      var src = (ctx && (ctx.modelOptions || ctx.options || ctx.allOptions)) || [], out = [], used = {};
      for (var i = 0; i < src.length; i += 1) {
        var m = src[i]; if (!m || m.disabled === true || !m.label) continue;
        var v = m.value; if (typeof v !== "number" || v <= 0 || used[v]) continue;
        var lb = String(m.label).trim(); if (!lb) continue;
        if (/orchestrator/i.test(String(m.modelId || "")) || /^orchestrator\b/i.test(lb)) continue;
        used[v] = 1; out.push({ value: v, label: lb });
      }
      return out;
    }
    function orchRow(p) {
      if (!p || !p.querySelectorAll) return null;
      var rs = p.querySelectorAll('[role^="menuitem"]');
      for (var i = 0; i < rs.length; i += 1) {
        var r = rs[i]; if (!r || !r.tagName) continue;
        if (r.getAttribute("data-testid") === "orchestrator-picker-row") continue;
        if (r.closest && r.closest(".ces-ag-section,.ces-ag-exec-wrap")) continue;
        if (/^(Orchestrator|编排器)/i.test(String(r.textContent || "").replace(/\s+/g, " ").trim())) return r;
      }
      return null;
    }
    function group(os) {
      var out = [{ kind: "single", key: "__default__", label: dfl(), value: 0 }], by = Object.create(null);
      for (var i = 0; i < os.length; i += 1) {
        var o = os[i], pi = pml ? pml(o.label) : null;
        if (pi && pi.base && pi.effort) {
          var k = pi.base.toLowerCase(), g = by[k];
          if (!g) { g = by[k] = { kind: "family", key: k, base: pi.base, efforts: [] }; out.push(g); }
          g.efforts.push({ value: o.value, effort: pi.effort, label: pi.effortLabel || elb[pi.effort] || pi.effort, modelLabel: o.label });
        } else out.push({ kind: "single", key: "v:" + o.value, label: o.label, value: o.value });
      }
      var fin = [], it, j;
      for (j = 0; j < out.length; j += 1) {
        it = out[j];
        if (it.kind !== "family") { fin.push(it); continue; }
        if (it.efforts.length < 2) { var e0 = it.efforts[0]; fin.push({ kind: "single", key: "v:" + e0.value, label: e0.modelLabel, value: e0.value }); }
        else { it.efforts.sort(function (x, y) { return ord.indexOf(x.effort) - ord.indexOf(y.effort); }); fin.push(it); }
      }
      return fin;
    }
    function findFam(k) {
      var gs = (wr && wr._g) || [];
      for (var i = 0; i < gs.length; i += 1) if (gs[i].kind === "family" && gs[i].key === k) return gs[i];
      return null;
    }
    function timers() { if (hTm) { clearTimeout(hTm); hTm = null; } if (hdTm) { clearTimeout(hdTm); hdTm = null; } if (l3Tm) { clearTimeout(l3Tm); l3Tm = null; } }
    function noHide() { if (hdTm) { clearTimeout(hdTm); hdTm = null; } }
    function schedHide() { noHide(); hdTm = setTimeout(function () { hdTm = null; closeL3(); closeL2(); }, 220); }
    function place(ar, fly, gap) {
      if (!ar || !fly) return;
      try {
        var fw = fly.offsetWidth || 220, fh = fly.offsetHeight || 240, vw = (win && win.innerWidth) || 1280, vh = (win && win.innerHeight) || 800;
        var l = ar.right + (gap || 6); if (l + fw > vw - 8) l = Math.max(8, ar.left - fw - (gap || 6));
        var t = ar.top - 4; if (t + fh > vh - 8) t = Math.max(8, vh - fh - 8);
        fly.style.left = Math.round(l) + "px"; fly.style.top = Math.round(t) + "px";
      } catch (e) {}
    }
    function closeL3() {
      if (l3Tm) { clearTimeout(l3Tm); l3Tm = null; }
      if (f3) f3.classList.remove("is-open");
      if (f2) { var rs = f2.querySelectorAll(".ces-ag-exec-opt.is-sub-open"); for (var i = 0; i < rs.length; i += 1) rs[i].classList.remove("is-sub-open"); }
      fam = null;
    }
    function closeL2() { noHide(); if (f2) f2.classList.remove("is-open"); if (wr) wr.classList.remove("is-open"); }
    function fly(l3) {
      var cur = l3 ? f3 : f2; if (cur && cur.parentNode) return cur;
      var f = E("div", l3 ? "ces-ag-exec-flyout is-l3" : "ces-ag-exec-flyout");
      f.setAttribute("data-ag-prism-own", "1"); f.setAttribute("role", "presentation");
      f.setAttribute(l3 ? "data-ag-exec-l3" : "data-ag-exec-l2", "1");
      nb(f);
      f.addEventListener("pointerover", function (ev) {
        noHide();
        if (l3) return;
        var t = ev && ev.target; if (!t || typeof t.closest !== "function") return;
        var o = t.closest(".ces-ag-exec-opt"); if (!o) return;
        if (f3 && f3.contains && f3.contains(t)) return;
        if (o.getAttribute("data-ces-exec-kind") !== "family") { closeL3(); return; }
        var k = o.getAttribute("data-ces-exec-key"); if (fam && fam.key === k) return;
        if (l3Tm) { clearTimeout(l3Tm); l3Tm = null; }
        var g = findFam(k); if (!g) return;
        l3Tm = setTimeout(function () { l3Tm = null; openL3(g, o); }, 80);
      }, true);
      f.addEventListener("pointerout", function (ev) {
        var r = ev && ev.relatedTarget;
        if (r && ((wr && wr.contains && wr.contains(r)) || (f2 && f2.contains && f2.contains(r)) || (f3 && f3.contains && f3.contains(r)))) return;
        schedHide();
      }, true);
      f.addEventListener("click", function (ev) {
        stopEv(ev);
        var t = ev && ev.target; if (!t || typeof t.closest !== "function") return;
        var o = t.closest(".ces-ag-exec-opt"); if (!o) return;
        if (o.getAttribute("data-ces-exec-kind") === "family") {
          var g = findFam(o.getAttribute("data-ces-exec-key")); if (g) openL3(g, o);
          return;
        }
        var v = Number(o.getAttribute("data-ces-exec-val"));
        if (isFinite(v)) apply(v);
      }, true);
      if (doc.body) doc.body.appendChild(f);
      if (l3) f3 = f; else f2 = f;
      return f;
    }
    function openL3(g, row) {
      if (!g || !row || !f3) return;
      fam = g;
      if (f3._k !== g.key) {
        f3._k = g.key; f3.textContent = "";
        A(f3, [E("div", "ces-ag-exec-head", g.base)]);
        for (var i = 0; i < g.efforts.length; i += 1) {
          var e = g.efforts[i], r = E("div", "ces-ag-exec-opt");
          r.setAttribute("data-ces-exec-val", String(e.value)); r.setAttribute("role", "menuitemradio");
          A(r, [E("span", "ces-ag-exec-opt-dot"), E("span", "ces-ag-exec-opt-name", eTxt(e.effort, e.label))]);
          f3.appendChild(r);
        }
      }
      var cv = wr && wr._v, its = f3.querySelectorAll(".ces-ag-exec-opt");
      for (var k = 0; k < its.length; k += 1) its[k].classList.toggle("is-active", Number(its[k].getAttribute("data-ces-exec-val")) === cv);
      f3.classList.add("is-open");
      var l2r = f2 ? f2.getBoundingClientRect() : null, rr = row.getBoundingClientRect();
      place({ left: l2r ? l2r.left : rr.left, right: l2r ? l2r.right : rr.right, top: rr.top }, f3, 6);
      if (f2) {
        var rs = f2.querySelectorAll(".ces-ag-exec-opt");
        for (var m = 0; m < rs.length; m += 1) {
          var on = rs[m].getAttribute("data-ces-exec-key") === g.key;
          if (on !== rs[m].classList.contains("is-sub-open")) rs[m].classList.toggle("is-sub-open", on);
        }
      }
    }
    function openL2(p, bar) {
      if (!f2 || !bar) return;
      timers(); f2.classList.add("is-open"); if (wr) wr.classList.add("is-open");
      try {
        var pr = p.getBoundingClientRect(), br = bar.getBoundingClientRect();
        place({ left: pr.left, right: pr.right, top: br.top }, f2, 6);
      } catch (e) {}
    }
    function apply(v) {
      if (!wr || !isFinite(v)) return;
      var s = store(); if (!s || typeof s.setPrefValue !== "function") return;
      try { s.setPrefValue("orchestratorExecutorModel", v); } catch (e) { return; }
      var gs = wr._g || []; wr._v = v;
      render(wr, gs, v); closeL3(); closeL2();
    }
    function bld() {
      var w = E("div", "ces-ag-exec-wrap");
      w.setAttribute("data-ag-exec-row", "1"); w.setAttribute("data-ag-prism-own", "1"); w.setAttribute("role", "presentation");
      var bar = E("div", "ces-ag-exec-bar"); bar.setAttribute("data-ces-part", "exec-bar");
      A(bar, [E("span", "ces-ag-exec-branch", "\u2514"), E("span", "ces-ag-exec-lbl", T("execLbl")), E("span", "ces-ag-exec-val", dfl()), E("span", "ces-ag-exec-caret", "\u203a")]);
      w.appendChild(bar);
      nb(w);
      w.addEventListener("click", function (ev) {
        stopEv(ev);
        var t = ev && ev.target; if (!t || typeof t.closest !== "function" || !t.closest(".ces-ag-exec-bar")) return;
        if (f2 && f2.classList.contains("is-open")) { closeL3(); closeL2(); }
        else openL2(w._p, w.querySelector(".ces-ag-exec-bar"));
      }, true);
      w.addEventListener("pointerover", function (ev) {
        var t = ev && ev.target; if (!t || typeof t.closest !== "function" || !t.closest(".ces-ag-exec-bar")) return;
        noHide(); if (hTm || (f2 && f2.classList.contains("is-open"))) return;
        hTm = setTimeout(function () { hTm = null; openL2(w._p, w.querySelector(".ces-ag-exec-bar")); }, 120);
      }, true);
      w.addEventListener("pointerout", function (ev) {
        var t = ev && ev.target; if (!t || typeof t.closest !== "function" || !t.closest(".ces-ag-exec-bar")) return;
        var r = ev && ev.relatedTarget; if (r && f2 && f2.contains && f2.contains(r)) return;
        if (hTm) { clearTimeout(hTm); hTm = null; }
        schedHide();
      }, true);
      return w;
    }
    function render(w, gs, cv) {
      var l2 = f2; if (!w || !l2) return;
      w._g = gs; w._v = cv;
      var le = w.querySelector(".ces-ag-exec-lbl"), lt = T("execLbl");
      if (le && le.textContent !== lt) le.textContent = lt;
      var bar = w.querySelector(".ces-ag-exec-bar");
      if (bar && bar.getAttribute("aria-label") !== lt) bar.setAttribute("aria-label", lt);
      var sig = "", i, j;
      for (i = 0; i < gs.length; i += 1) {
        var g = gs[i];
        sig += g.kind === "single" ? "s:" + g.value + ":" + g.label + "," : "f:" + g.key + ":" + g.efforts.map(function (e) { return e.value; }).join(".") + ",";
      }
      if (l2._s !== sig) {
        l2._s = sig; l2.textContent = "";
        for (i = 0; i < gs.length; i += 1) {
          var it = gs[i], r = E("div", "ces-ag-exec-opt");
          r.setAttribute("role", "menuitemradio");
          var nm = E("span", "ces-ag-exec-opt-name", it.kind === "single" ? it.label : it.base);
          A(r, [E("span", "ces-ag-exec-opt-dot"), nm]);
          if (it.kind === "single") { r.setAttribute("data-ces-exec-kind", "single"); r.setAttribute("data-ces-exec-val", String(it.value)); }
          else {
            r.setAttribute("data-ces-exec-kind", "family"); r.setAttribute("data-ces-exec-key", it.key);
            A(r, [E("span", "ces-ag-exec-opt-sub"), E("span", "ces-ag-exec-opt-arr", "\u203a")]);
          }
          l2.appendChild(r);
        }
      }
      var rs = l2.querySelectorAll(".ces-ag-exec-opt"), cur = dfl();
      for (j = 0; j < rs.length; j += 1) {
        var row = rs[j], on = false, sub = "";
        if (row.getAttribute("data-ces-exec-kind") === "family") {
          var g2 = findFam(row.getAttribute("data-ces-exec-key"));
          if (g2) {
            for (i = 0; i < g2.efforts.length; i += 1) if (g2.efforts[i].value === cv) { on = true; sub = eTxt(g2.efforts[i].effort, g2.efforts[i].label); cur = g2.efforts[i].modelLabel; }
            var se = row.querySelector(".ces-ag-exec-opt-sub");
            if (se && se.textContent !== sub) se.textContent = sub;
          }
        } else {
          on = Number(row.getAttribute("data-ces-exec-val")) === cv;
          if (on) cur = String(row.querySelector(".ces-ag-exec-opt-name").textContent || "");
        }
        if (on !== row.classList.contains("is-active")) row.classList.toggle("is-active", on);
      }
      var ve = w.querySelector(".ces-ag-exec-val");
      if (ve && ve.textContent !== cur) ve.textContent = cur;
    }
    function unmount() {
      timers(); closeL3(); closeL2();
      if (wr && wr.parentNode) wr.parentNode.removeChild(wr); wr = null;
      if (f2 && f2.parentNode) f2.parentNode.removeChild(f2); f2 = null;
      if (f3 && f3.parentNode) f3.parentNode.removeChild(f3); f3 = null;
      fam = null;
    }
    function sync(p, ctx) {
      try {
        load();
        if (!p || !p.querySelector) { unmount(); return; }
        var row = orchRow(p), s = row ? store() : null, os = row && s ? opts(ctx) : null;
        if (!row || !s || !os || !os.length) { unmount(); return; }
        var cv = 0; try { cv = s.getPrefValue("orchestratorExecutorModel"); } catch (e) { cv = 0; }
        if (typeof cv !== "number") cv = 0;
        css();
        var gs = group(os);
        if (!wr) wr = bld();
        wr._p = p;
        var host = row.parentNode || p;
        if (wr.parentNode !== host || wr.previousSibling !== row) {
          if (wr.parentNode) wr.parentNode.removeChild(wr);
          host.insertBefore(wr, row.nextSibling);
        }
        fly(false); fly(true); render(wr, gs, cv);
      } catch (e) {}
    }
    function destroy() {
      unmount();
      try { var s = doc.getElementById ? doc.getElementById(SID) : null; if (s && s.parentNode) s.parentNode.removeChild(s); } catch (e) {}
      st = null; stAt = 0; pk = null; pkLang = "";
    }
    return { sync: sync, unmount: unmount, destroy: destroy };
  }
  return Object.freeze({ STYLE_ID: SID, EXEC_CSS: CSS, createController: createController });
});