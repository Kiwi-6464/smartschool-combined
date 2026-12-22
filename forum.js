/**
 * Smartschool Combined — student forum (class 5D-TWE), loaded on demand (lazy.js module "forum").
 *
 *   Levels   levels students built in the Cube Dash editor: play, vote up or down, delete your own
 *   Thema's  complete themes (name, five colours, optional wallpaper): vote, use, upload; the owner approves them
 *
 * Everything goes through background.js (ssc:forum* messages, Firebase paths forum/...). The window lives in its own shadow
 * root so the page theme cannot make it unreadable. Who may post is checked there and here (class "TWE", like the league);
 * who may approve or delete other people's posts is decided by the database rules (/admins/{uid}), not by this file.
 *
 *   window.sscForumOpen({ tab: "levels" | "themes", onPlayLevel: function (data, title) {}, onBuild: function () {}, onRemix: function (data, title) {} })
 *   window.sscForumPostLevel(title, data)  ->  Promise<{ ok, msg }>   (called by the Cube Dash editor)
 */
(function () {
  "use strict";

  if (window.sscForumOpen) return;

  var CSS = [
    ":host { all: initial; }",
    "* { box-sizing: border-box; }",
    ".dim { position: fixed; inset: 0; background: rgba(8,10,16,.62); display: grid; place-items: center; padding: 3vh 3vw; font: 14px/1.45 system-ui, -apple-system, 'Segoe UI', sans-serif; color: var(--ssc-text, #1a1a2e); }",
    ".win { width: min(860px, 100%); height: min(760px, 100%); display: flex; flex-direction: column; border-radius: 14px; overflow: hidden;",
    "  background: var(--ssc-base00, #f6f7fb); box-shadow: 0 24px 60px -24px rgba(0,0,0,.5), 0 0 0 1px rgba(128,128,128,.28); }",
    ".top { display: flex; align-items: center; gap: 10px; padding: 16px 20px 8px; flex-wrap: wrap; }",
    ".top h1 { margin: 0; font-size: 24px; flex: 1; letter-spacing: -.01em; }",
    ".x { width: 32px; height: 32px; border-radius: 8px; border: 0; cursor: pointer; display: grid; place-items: center; color: inherit; background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 9%, transparent); }",
    ".seg { display: inline-flex; border-radius: 8px; overflow: hidden; border: 1px solid rgba(128,128,128,.4); }",
    ".seg button { font: inherit; border: 0; padding: 7px 14px; cursor: pointer; color: inherit; background: transparent; }",
    ".seg button[aria-pressed='true'] { background: var(--ssc-accent, #2b6cb0); color: var(--on-accent, #fff); font-weight: 600; }",
    ".status { padding: 0 20px 8px; min-height: 26px; font-size: 13px; opacity: .85; }",
    ".status[data-kind='ok'] { color: #1f8f55; opacity: 1; } .status[data-kind='err'] { color: #c0392b; opacity: 1; font-weight: 600; }",
    ".body { flex: 1; overflow: auto; padding: 4px 20px 20px; display: flex; flex-direction: column; gap: 8px; }",
    ".row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 10px 12px; border-radius: 10px; background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 5%, var(--ssc-base00, #fff)); box-shadow: 0 0 0 1px rgba(128,128,128,.16) inset; }",
    ".row .t { flex: 1; min-width: 160px; } .row .t b { display: block; font-size: 15px; overflow-wrap: anywhere; } .row .t span { font-size: 12px; opacity: .65; }",
    ".pend { font-size: 12px; font-weight: 700; color: #b7791f; }",
    ".btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; font: inherit; font-weight: 600; color: var(--on-accent, #fff); background: var(--ssc-accent, #2b6cb0); border: 0; border-radius: 8px; padding: 7px 12px; cursor: pointer; }",
    ".btn:disabled { opacity: .5; cursor: default; } .btn.ghost { color: inherit; background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 9%, transparent); }",
    ".btn.warn { background: #c0392b; color: #fff; } .btn.sm { padding: 5px 9px; font-size: 13px; }",
    ".vote[aria-pressed='true'] { background: var(--ssc-accent, #2b6cb0); color: var(--on-accent, #fff); }",
    ".sw { display: flex; border-radius: 10px; overflow: hidden; box-shadow: 0 0 0 1px rgba(128,128,128,.4); width: 112px; height: 38px; flex: none; }",
    ".sw i { flex: 1; }",
    "form { display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: 14px; box-shadow: 0 0 0 1px rgba(128,128,128,.3) inset; }",
    "form[hidden] { display: none; }",
    ".cols { display: flex; flex-wrap: wrap; gap: 12px; } .cols label { display: flex; flex-direction: column; gap: 3px; font-size: 12px; align-items: flex-start; }",
    "input[type=text] { font: inherit; color: inherit; background: var(--ssc-base00, #fff); border: 1px solid rgba(128,128,128,.4); border-radius: 10px; padding: 7px 10px; width: 100%; }",
    "input[type=color] { width: 54px; height: 34px; padding: 0; border: 0; background: none; cursor: pointer; }",
    ".hint { font-size: 12px; opacity: .7; } .empty { padding: 30px; text-align: center; opacity: .65; }",
    ".intro { padding: 12px 14px; border-radius: 10px; background: color-mix(in srgb, var(--ssc-accent, #2b6cb0) 12%, transparent); font-size: 14px; }",
    ".thumb { display: block; width: 220px; height: 70px; border-radius: 10px; box-shadow: 0 0 0 1px rgba(128,128,128,.4); flex: none; max-width: 100%; }",
    ".mock { position: relative; width: 150px; height: 70px; border-radius: 10px; overflow: hidden; box-shadow: 0 0 0 1px rgba(128,128,128,.4); flex: none; }",
    ".mock i { position: absolute; display: block; } .mock .card { left: 10px; top: 10px; width: 80px; height: 36px; border-radius: 6px; border: 1px solid; } .mock .tx { left: 18px; top: 20px; width: 50px; height: 5px; border-radius: 3px; } .mock .btn2 { left: 18px; top: 32px; width: 28px; height: 8px; border-radius: 4px; }",
    ".row.big { padding: 12px 14px; gap: 14px; } .btn.big { padding: 10px 16px; font-size: 15px; }",
    ".btn.vote { min-width: 64px; padding: 9px 12px; font-size: 15px; }",
    ".tools { position: sticky; top: 0; z-index: 1; background: var(--ssc-base00, #f6f7fb); }",
    ".q { flex: 1; min-width: 160px; width: auto; }",
    ".tags { display: flex; flex-wrap: wrap; gap: 5px; margin: 3px 0; }",
    ".badge { font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 99px; background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 11%, transparent); }",
    ".badge.gold { background: #f5c542; color: #3b2b00; } .badge.new { background: #1f8f55; color: #fff; } .badge.pending { background: #b7791f; color: #fff; }",
    ".badge.diff { background: color-mix(in srgb, var(--ssc-accent, #2b6cb0) 22%, transparent); }",
    ".badge.feat { background: transparent; box-shadow: 0 0 0 1px rgba(128,128,128,.35) inset; font-weight: 600; }",
    ".seg.diffs button { padding: 6px 10px; font-size: 13px; }",
    ".post.top1 { box-shadow: 0 0 0 2px #f5c542 inset; }",
    ".list { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; align-items: start; }",
    ".list .empty { grid-column: 1 / -1; }",
    ".post { display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: 12px; background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 5%, var(--ssc-base00, #fff)); box-shadow: 0 0 0 1px rgba(128,128,128,.2) inset; }",
    ".post .thumb { width: 100%; height: auto; aspect-ratio: 320 / 100; }",
    ".post .mock { width: 100%; height: 96px; }",
    ".post .t { min-width: 0; } .post .t b { font-size: 16px; } .post .t span { display: block; }",
    ".acts { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }",
    ".acts .play { margin-left: auto; }",
    ".btn.ghost[aria-pressed='true'] { background: var(--ssc-accent, #2b6cb0); color: var(--on-accent, #fff); }",
    ".btn:focus-visible, input:focus-visible, .x:focus-visible { outline: 3px solid var(--ssc-accent, #2b6cb0); outline-offset: 2px; }",
  ].join("\n");

  /* Line icons (24 px grid, 1.8 px round stroke, drawn in the text colour) so no window depends on the emoji font of the visitor's system. */
  var ICON_PATHS = {
    x: "M6.5 6.5l11 11M17.5 6.5l-11 11",
    check: "M5 12.5l4.5 4.5L19 7.5",
    refresh: "M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4",
    play: "M8.5 5.5v13l10-6.5z",
    thumb: "M8 10.5V20H4.5v-9.5zM8 10.5l3.6-6.4a1.7 1.7 0 0 1 3.1 1.3L14 9.5h5a1.8 1.8 0 0 1 1.8 2.1l-1.2 6.2A2.4 2.4 0 0 1 17.2 20H8",
    trophy: "M8 4.5h8V10a4 4 0 0 1-8 0zM8 6.5H5.2c0 2.2 1 3.6 3 4M16 6.5h2.8c0 2.2-1 3.6-3 4M12 14v3.5M8.5 20h7M9.5 17.5h5",
    chat: "M5 5.5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-4.5 3.5v-3.5H5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z",
    bell: "M6.5 16.5v-5a5.5 5.5 0 0 1 11 0v5l1.5 2h-14zM10 20.5a2 2 0 0 0 4 0",
    coin: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM14.6 9.4c-.5-.8-1.5-1.2-2.6-1.2-1.5 0-2.6.8-2.6 2 0 2.8 5.4 1.4 5.4 4.1 0 1.2-1.2 2-2.8 2-1.2 0-2.2-.5-2.7-1.3M12 6.5v1.7M12 15.8v1.7",
    calendar: "M5 6.5h14v13H5zM5 10.5h14M8.5 4v4M15.5 4v4",
    info: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 11v5M12 8h.01"
  };
  function icon(name, size) {
    var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", size || 18); s.setAttribute("height", size || 18); s.setAttribute("aria-hidden", "true");
    s.setAttribute("fill", name === "play" ? "currentColor" : "none"); s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "1.8");
    s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round"); s.style.flex = "none";
    p.setAttribute("d", ICON_PATHS[name === "thumbDown" ? "thumb" : name] || "");
    if (name === "thumbDown") p.setAttribute("transform", "rotate(180 12 12)");
    s.appendChild(p);
    return s;
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = String(text);
    return n;
  }

  function ask(msg) {
    return new Promise(function (resolve) {
      try {
        chrome.runtime.sendMessage(msg, function (res) { resolve(chrome.runtime.lastError ? null : res); });
      } catch (e) { resolve(null); }
    });
  }

  function errText(r) {
    if (!r) return "Geen verbinding met de extensie. Herlaad de pagina.";
    switch (r.error) {
      case "not_allowed": return "Het forum is alleen voor klas 5D-TWE.";
      case "denied": return "De database weigert dit. De forum-regels moeten eerst in Firebase gezet zijn (database.rules.json), en alleen de beheerder mag goedkeuren.";
      case "network": return "Geen verbinding met de server. Probeer het later opnieuw." + (r.detail ? " (aanmelden: " + r.detail + ")" : "");
      case "bad_level": return "Dit level is niet geldig.";
      case "bad_image": return "De afbeelding is niet geldig of te groot.";
      case "bad_theme": return "De kleuren van dit thema zijn niet geldig.";
      case "bad_request": return "Ongeldige invoer.";
      default: return "Mislukt (" + (r.error || "onbekend") + (r.status ? " " + r.status : "") + ").";
    }
  }

  /** Who is asking: Smartschool user id, class (the most frequent one in the cached grades), display name, owner or not. */
  function ctx() {
    var uidP = typeof window.sscGetUserId === "function" ? Promise.resolve(window.sscGetUserId()) : Promise.resolve(null);
    return uidP.then(function (uid) {
      var cp = typeof window.sscClassAccess === "function" ? Promise.resolve(window.sscClassAccess()).then(function (a) { return (a && a.className) || ""; }, function () { return ""; }) : Promise.resolve("");
      var gp = typeof window.sscGetGradesCache === "function" ? Promise.resolve(window.sscGetGradesCache()) : Promise.resolve(null);
      return Promise.all([cp, gp.then(function (entry) { return entry; }, function () { return null; })]).then(function (r) { return [uid, r[1], r[0]]; });
    }).then(function (out) {
      var uid = out[0], count = {}, best = out[2] || "";
      if (best) out[1] = null;
      ((out[1] && out[1].grades) || []).forEach(function (g) {
        var k = g && typeof g.klas === "string" ? g.klas.trim() : "";
        if (!k) return;
        count[k] = (count[k] || 0) + 1;
        if (!best || count[k] > count[best]) best = k;
      });
      var node = document.querySelector(".js-btn-profile .hlp-vert-box span");
      var name = ((node && (node.getAttribute("data-ssc-orig-name") || node.textContent)) || "").trim().slice(0, 40);
      var admin = typeof window.sscIsAdminUi === "function" && !!window.sscIsAdminUi(uid);
      return { userId: uid && uid !== "anoniem" ? String(uid) : "", className: best || (admin ? "5D-TWE" : ""), name: name || "Leerling", admin: admin };
    });
  }

  function accessProblem(c) {
    if (!c.userId) return "Je Smartschool-gebruiker is niet gevonden. Herlaad de pagina.";
    if (!c.className) return "Open eerst één keer je Cijfers-pagina, dan weet de extensie in welke klas je zit.";
    if (!/(^|[^a-z])twe([^a-z]|$)/i.test(c.className)) return "Het forum is alleen voor klas 5D-TWE.";
    return "";
  }

  window.sscForumPostLevel = function (title, data) {
    return ctx().then(function (c) {
      var bad = accessProblem(c);
      if (bad) return { ok: false, msg: bad };
      return ask({ type: "ssc:forumPost", kind: "levels", userId: c.userId, className: c.className, name: c.name, title: title, data: data })
        .then(function (r) { return r && r.ok ? { ok: true, msg: "Geüpload! Je level staat nu op het forum." } : { ok: false, msg: errText(r) }; });
    });
  };

  function ago(t) {
    var m = Math.max(0, Math.round((Date.now() - t) / 60000));
    if (m < 60) return m <= 1 ? "zonet" : m + " min geleden";
    if (m < 1440) return Math.round(m / 60) + " uur geleden";
    return Math.round(m / 1440) + " dagen geleden";
  }

  /** A wallpaper picked by the student -> a small JPEG data URL (the database takes at most 140 000 characters of it). */
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("image")); };
      img.onload = function () {
        URL.revokeObjectURL(url);
        var tries = [[800, 0.6], [640, 0.5], [480, 0.45], [360, 0.4]];
        for (var i = 0; i < tries.length; i++) {
          var w = Math.min(tries[i][0], img.naturalWidth), hgt = Math.round(img.naturalHeight * w / img.naturalWidth);
          var cv = document.createElement("canvas"); cv.width = w; cv.height = hgt;
          cv.getContext("2d").drawImage(img, 0, 0, w, hgt);
          var out = cv.toDataURL("image/jpeg", tries[i][1]);
          if (out.length <= 130000) { resolve(out); return; }
        }
        reject(new Error("big"));
      };
      img.src = url;
    });
  }

  function open(opts) {
    opts = opts || {};
    if (document.getElementById("ssc-forum")) return;

    var host = el("div");
    host.id = "ssc-forum";
    host.style.cssText = "position:fixed;inset:0;z-index:2147483200";
    var shadow = host.attachShadow({ mode: "open" });
    var dim = el("div", "dim"), win = el("div", "win"), top = el("div", "top");
    var closeBtn = el("button", "x"); closeBtn.appendChild(icon("x", 18)); closeBtn.title = "Sluiten"; closeBtn.setAttribute("aria-label", "Sluiten");
    var tabs = el("div", "seg");
    var tabLv = el("button", "", "Levels"), tabTh = el("button", "", "Thema's");
    tabs.appendChild(tabLv); tabs.appendChild(tabTh);
    top.appendChild(el("h1", "", "Forum 5D-TWE")); top.appendChild(tabs); top.appendChild(closeBtn);
    var statusEl = el("div", "status"), body = el("div", "body");
    win.appendChild(top); win.appendChild(statusEl); win.appendChild(body); dim.appendChild(win);
    shadow.appendChild(el("style", "", CSS)); shadow.appendChild(dim);
    document.documentElement.appendChild(host);
    // text on the accent colour: dark on a light accent, white on a dark one
    var probe = el("span"); probe.style.color = "var(--ssc-accent, #2b6cb0)"; shadow.appendChild(probe);
    var rgb = (getComputedStyle(probe).color.match(/[\d.]+/g) || [43, 108, 176]).map(Number); probe.remove();
    win.style.setProperty("--on-accent", (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255 > 0.58 ? "#111" : "#fff");

    var me = null, tab = opts.tab === "themes" ? "themes" : "levels", sort = "best", formOpen = false, query = "", onlyMine = false, diffWant = "";
    var items = { levels: null, themes: null }, failed = { levels: "", themes: "" };

    function say(t, kind) { statusEl.textContent = t || ""; statusEl.setAttribute("data-kind", kind || ""); }
    function onKey(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
    function close() { document.removeEventListener("keydown", onKey, true); host.remove(); }
    document.addEventListener("keydown", onKey, true);
    closeBtn.addEventListener("click", close);
    dim.addEventListener("mousedown", function (e) { if (e.target === dim) close(); });

    function score(it) { return it.up - it.down; }

    function load(kind) {
      say("Laden…");
      // the level pictures come from the Cube Dash module
      var pre = kind === "levels" && typeof window.sscLoadModule === "function" && !(window.sscHubGames && window.sscHubGames.geometryPreview)
        ? window.sscLoadModule("arcade2").then(function () {}, function () {}) : Promise.resolve();
      return pre.then(function () { return ask({ type: "ssc:forumList", kind: kind }); }).then(function (r) {
        if (!r || !r.ok) { failed[kind] = errText(r); say(failed[kind], "err"); return; }
        failed[kind] = ""; items[kind] = r.items; say("");
      });
    }

    /** After a failed load: the reason and a button to try again, instead of "Laden…" forever. */
    function retryBox(kind) {
      var d = el("div", "empty"), b = el("button", "btn", "Opnieuw proberen");
      d.appendChild(el("div", "", failed[kind]));
      b.style.marginTop = "10px";
      b.addEventListener("click", function () { failed[kind] = ""; show(); load(kind).then(show); });
      d.appendChild(b);
      return d;
    }

    function switchTo(k) {
      tab = k; show();
      if (me && !items[k]) load(k).then(show);
    }
    tabLv.addEventListener("click", function () { switchTo("levels"); });
    tabTh.addEventListener("click", function () { switchTo("themes"); });

    function vote(kind, it, v) {
      var next = it.mine === v ? 0 : v;
      ask({ type: "ssc:forumVote", kind: kind, id: it.id, v: next }).then(function (r) {
        if (!r || !r.ok) { say(errText(r), "err"); return; }
        if (it.mine === 1) it.up--; else if (it.mine === -1) it.down--;
        if (next === 1) it.up++; else if (next === -1) it.down++;
        it.mine = next; show();
      });
    }

    function remove(kind, it) {
      if (!window.confirm("“" + it.title + "” verwijderen?")) return;
      ask({ type: "ssc:forumDelete", kind: kind, id: it.id }).then(function (r) {
        if (!r || !r.ok) { say(errText(r), "err"); return; }
        items[kind] = items[kind].filter(function (x) { return x.id !== it.id; }); say("Verwijderd.", "ok"); show();
      });
    }

    function voteBtns(kind, it, row) {
      [[1, it.up], [-1, it.down]].forEach(function (d) {
        var b = el("button", "btn ghost sm vote"); b.appendChild(icon(d[0] === 1 ? "thumb" : "thumbDown", 16)); b.appendChild(el("span", "", String(d[1])));
        b.setAttribute("aria-pressed", it.mine === d[0] ? "true" : "false");
        b.title = d[0] === 1 ? "Goed" : "Niet goed"; b.setAttribute("aria-label", b.title);
        b.addEventListener("click", function () { vote(kind, it, d[0]); });
        row.appendChild(b);
      });
    }

    function sorted(list) {
      return list.slice().sort(function (a, b) { return sort === "new" ? b.createdAt - a.createdAt : score(b) - score(a) || b.createdAt - a.createdAt; });
    }

    function sortSeg() {
      var seg = el("div", "seg");
      [["best", "Beste"], ["new", "Nieuwste"]].forEach(function (o) {
        var b = el("button", "", o[1]); b.setAttribute("aria-pressed", sort === o[0] ? "true" : "false");
        b.addEventListener("click", function () { sort = o[0]; show(); }); seg.appendChild(b);
      });
      return seg;
    }

    function openGame(pending) {
      if (typeof window.sscHubOpenGame !== "function") return false;
      if (pending.level) window.sscPendingLevel = pending.level;
      if (pending.editor) window.sscPendingEditor = true;
      if (pending.remix) window.sscPendingRemix = pending.remix;
      close(); window.sscHubOpenGame("geometry");
      return true;
    }

    function build() {
      if (typeof opts.onBuild === "function") { close(); opts.onBuild(); return; }
      if (!openGame({ editor: true })) say("Open Cube Dash in de Arcade en kies “Eigen level bouwen”.", "err");
    }

    /** search + sort + "only mine" + refresh, shared by both tabs; `fill` repaints only the list so the search box keeps its focus */
    function toolbar(kind, fill) {
      var bar = el("div", "row tools");
      var q = el("input"); q.type = "text"; q.className = "q"; q.placeholder = "Zoeken op titel of naam…"; q.value = query; q.setAttribute("aria-label", "Zoeken");
      q.addEventListener("input", function () { query = q.value; fill(); });
      bar.appendChild(q); bar.appendChild(sortSeg());
      var mineBtn = el("button", "btn ghost sm", "Alleen van mij"); mineBtn.setAttribute("aria-pressed", onlyMine ? "true" : "false");
      mineBtn.addEventListener("click", function () { onlyMine = !onlyMine; mineBtn.setAttribute("aria-pressed", onlyMine ? "true" : "false"); fill(); });
      var re = el("button", "btn ghost sm"); re.appendChild(icon("refresh", 15)); re.appendChild(document.createTextNode("Vernieuwen")); re.title = "Lijst opnieuw ophalen";
      re.addEventListener("click", function () { load(kind).then(show); });
      bar.appendChild(mineBtn); bar.appendChild(re);
      return bar;
    }

    /** The level picture and facts, worked out once per item (the list repaints on every key in the search box). */
    function preview(it) {
      if (it._pv !== undefined) return it._pv;
      var d = null;
      try { d = JSON.parse(it.data); } catch (e) { d = null; }
      it._d = d;
      it._pv = d && window.sscHubGames && typeof window.sscHubGames.geometryPreview === "function" ? window.sscHubGames.geometryPreview(d, 320, 100) : null;
      return it._pv;
    }
    function matches(it) {
      if (onlyMine && !it.own) return false;
      if (diffWant && it.data) { var pv0 = preview(it); if (!pv0 || difficulty(pv0) !== diffWant) return false; }
      var q = query.trim().toLowerCase();
      return !q || (it.title + " " + it.name).toLowerCase().indexOf(q) !== -1;
    }

    function badge(text, cls, ico) { var b = el("span", "badge " + (cls || "")); if (ico) b.appendChild(icon(ico, 12)); b.appendChild(document.createTextNode(text)); return b; }
    function isNew(it) { return Date.now() - it.createdAt < 864e5; }

    function difficulty(pv) {
      var density = pv.objects / Math.max(1, pv.seconds);
      return density < 1.1 ? "Makkelijk" : density < 1.8 ? "Normaal" : density < 2.7 ? "Moeilijk" : "Extreem";
    }

    function paintLevels() {
      body.appendChild(el("div", "intro", "Levels die klasgenoten in Cube Dash gebouwd hebben. Speel ze en stem op de goede. Met Remix open je een level in de editor en maak je er je eigen versie van. Zelf iets maken? “Nieuw level bouwen”: blokken, spikes, pads, orbs, portalen en versiering op een raster, of begin met een willekeurig level."));
      var top = el("div", "row"), mk = el("button", "btn big", "Nieuw level bouwen"); mk.addEventListener("click", build);
      top.appendChild(mk); top.appendChild(el("span", "hint", items.levels ? items.levels.length + (items.levels.length === 1 ? " level" : " levels") + " op het forum" : failed.levels ? "" : "Laden…"));
      body.appendChild(top);
      var box = el("div", "list");
      function fill() {
        box.textContent = "";
        var all = sorted(items.levels || []), list = all.filter(matches), best = all.length && sort === "best" && score(all[0]) > 0 ? all[0].id : null;
        if (!items.levels) { box.appendChild(failed.levels ? retryBox("levels") : el("div", "empty", "Laden…")); return; }
        if (!all.length) { box.appendChild(el("div", "empty", "Nog geen levels. Wees de eerste: bouw er een met “Nieuw level bouwen”!")); return; }
        if (!list.length) { box.appendChild(el("div", "empty", "Geen levels gevonden voor deze zoekopdracht.")); return; }
        list.forEach(function (it) {
          var row = el("div", "post" + (it.id === best ? " top1" : "")), t = el("div", "t"), acts = el("div", "acts");
          var pv = preview(it), d = it._d;
          if (pv) { pv.canvas.className = "thumb"; pv.canvas.setAttribute("role", "img"); pv.canvas.setAttribute("aria-label", "Voorbeeld van " + it.title); row.appendChild(pv.canvas); }
          var title = el("b", "", it.title);
          t.appendChild(title);
          var tags = el("div", "tags");
          if (it.id === best) tags.appendChild(badge("Beste level", "gold", "trophy"));
          if (isNew(it)) tags.appendChild(badge("Nieuw", "new"));
          if (it.own) tags.appendChild(badge("Van jou"));
          if (pv) tags.appendChild(badge(difficulty(pv), "diff"));
          if (pv && pv.feats) pv.feats.forEach(function (f) { tags.appendChild(badge(f, "feat")); });
          if (tags.childNodes.length) t.appendChild(tags);
          t.appendChild(el("span", "", "door " + it.name + " · " + ago(it.createdAt)));
          t.appendChild(el("span", "", (pv ? "± " + pv.seconds + " s · " + pv.objects + " obstakels · " : "") + "score " + score(it)));
          row.appendChild(t); row.appendChild(acts); voteBtns("levels", it, acts);
          var play = el("button", "btn big play"); play.appendChild(icon("play", 14)); play.appendChild(document.createTextNode("Speel"));
          play.addEventListener("click", function () {
            if (typeof opts.onPlayLevel === "function") { close(); opts.onPlayLevel(d, it.title); }
            else if (!openGame({ level: { d: d, t: it.title } })) say("Open Cube Dash in de Arcade om te spelen.", "err");
          });
          if (it.own || me.admin) { var del = el("button", "btn warn sm", "Verwijder"); del.addEventListener("click", function () { remove("levels", it); }); acts.appendChild(del); }
          var mix = el("button", "btn ghost sm", "Remix"); mix.title = "Open dit level in de editor en maak er je eigen versie van";
          mix.addEventListener("click", function () {
            if (typeof opts.onRemix === "function") { close(); opts.onRemix(d, it.title); }
            else if (!openGame({ remix: { d: d, t: it.title } })) say("Open Cube Dash in de Arcade om te remixen.", "err");
          });
          if (d) acts.appendChild(mix);
          acts.appendChild(play);
          box.appendChild(row);
        });
      }
      var bar = toolbar("levels", fill), dseg = el("div", "seg diffs");
      [["", "Alle"], ["Makkelijk", "Makkelijk"], ["Normaal", "Normaal"], ["Moeilijk", "Moeilijk"], ["Extreem", "Extreem"]].forEach(function (o) {
        var b = el("button", "", o[1]); b.setAttribute("aria-pressed", diffWant === o[0] ? "true" : "false");
        b.addEventListener("click", function () { diffWant = o[0]; Array.prototype.forEach.call(dseg.children, function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); fill(); });
        dseg.appendChild(b);
      });
      bar.appendChild(dseg);
      body.appendChild(bar); body.appendChild(box); fill();
    }

    function useTheme(it) {
      say("Thema ophalen…");
      var img = it.hasImage ? ask({ type: "ssc:forumImage", id: it.id }) : Promise.resolve({ ok: true, image: "" });
      img.then(function (r) {
        if (!r || !r.ok) throw new Error("img");
        var id = "forum-" + it.id;
        return window.sscGet().then(function (cur) {
          var list = (cur.customThemes || []).filter(function (t) { return t.id !== id; });
          list.push({ id: id, name: it.title, bg: it.bg, card: it.card, text: it.text, accent: it.accent, border: it.border });
          return window.sscSet({ customThemes: list, theme: "custom", customThemeId: id, backgroundUrl: r.image || "" });
        });
      }).then(function () { say("Thema “" + it.title + "” staat aan. Je vindt het ook onder Eigen thema’s.", "ok"); },
        function () { say("Het thema kon niet worden gezet.", "err"); });
    }

    function paintForm() {
      var form = el("form"); form.hidden = !formOpen;
      var name = el("input"); name.type = "text"; name.maxLength = 40; name.placeholder = "Naam van je thema";
      var cols = el("div", "cols"), inputs = {};
      var defaults = { bg: "#f4f6fb", card: "#ffffff", text: "#1a1a2e", accent: "#2b6cb0", border: "#d0d7e5" };
      [["bg", "Achtergrond"], ["card", "Kaarten"], ["text", "Tekst"], ["accent", "Accent"], ["border", "Rand"]].forEach(function (c) {
        var lab = el("label", "", c[1]), inp = el("input"); inp.type = "color"; inp.value = defaults[c[0]];
        lab.appendChild(inp); cols.appendChild(lab); inputs[c[0]] = inp;
      });
      var file = el("input"); file.type = "file"; file.accept = "image/*";
      var go = el("button", "btn", "Uploaden"); go.type = "submit";
      form.appendChild(name); form.appendChild(cols);
      form.appendChild(el("span", "hint", "Achtergrondafbeelding (mag leeg blijven, wordt verkleind). Een beheerder keurt je thema goed voordat anderen het zien."));
      form.appendChild(file); form.appendChild(go);
      // start from the theme that is on now, when it is a custom one
      if (typeof window.sscGet === "function") window.sscGet().then(function (cur) {
        var t = (cur.customThemes || []).filter(function (x) { return x.id === cur.customThemeId; })[0];
        if (t) Object.keys(inputs).forEach(function (k) { if (/^#[0-9a-fA-F]{6}$/.test(t[k] || "")) inputs[k].value = t[k]; });
      }, function () {});
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        if (name.value.trim().length < 3) { say("Geef je thema een naam (minstens 3 letters).", "err"); return; }
        go.disabled = true; say("Uploaden…");
        var img = file.files && file.files[0] ? shrink(file.files[0]) : Promise.resolve("");
        img.then(function (data) {
          var colors = {}; Object.keys(inputs).forEach(function (k) { colors[k] = inputs[k].value; });
          return ask({ type: "ssc:forumPost", kind: "themes", userId: me.userId, className: me.className, name: me.name, title: name.value.trim(), colors: colors, image: data });
        }).then(function (r) {
          go.disabled = false;
          if (!r || !r.ok) { say(errText(r), "err"); return; }
          formOpen = false; say("Geüpload. Een beheerder moet je thema nog goedkeuren.", "ok");
          return load("themes").then(show);
        }, function () { go.disabled = false; say("Die afbeelding kan niet worden gebruikt (te groot of geen afbeelding).", "err"); });
      });
      return form;
    }

    function paintThemes() {
      var top = el("div", "row"), up = el("button", "btn big", formOpen ? "Formulier sluiten" : "Thema uploaden");
      up.addEventListener("click", function () { formOpen = !formOpen; show(); });
      top.appendChild(up); top.appendChild(el("span", "hint", items.themes ? items.themes.filter(function (x) { return x.approved; }).length + " goedgekeurde thema’s" : failed.themes ? "" : "Laden…"));
      body.appendChild(el("div", "intro", "Complete thema’s van klasgenoten: kleuren en eventueel een achtergrond. Stem op de mooiste en druk op “Gebruik”. Nieuwe thema’s verschijnen pas nadat de beheerder ze goedkeurt."));
      body.appendChild(top);
      body.appendChild(paintForm());
      var box = el("div", "list");
      function fill() {
        box.textContent = "";
        if (!items.themes) { box.appendChild(failed.themes ? retryBox("themes") : el("div", "empty", "Laden…")); return; }
        var shown = items.themes.filter(function (it) { return it.approved || it.own || me.admin; });
        var list = sorted(shown).filter(matches);
        list.sort(function (a, b) { return (a.approved ? 1 : 0) - (b.approved ? 1 : 0); }); // waiting ones on top: the owner sees them first
        if (!shown.length) { box.appendChild(el("div", "empty", "Nog geen thema’s. Upload het eerste met “Thema uploaden”!")); return; }
        if (!list.length) { box.appendChild(el("div", "empty", "Geen thema’s gevonden voor deze zoekopdracht.")); return; }
        list.forEach(function (it) {
          var row = el("div", "post"), acts = el("div", "acts"), sw = el("div", "mock");
          sw.style.background = it.bg; sw.setAttribute("role", "img"); sw.setAttribute("aria-label", "Voorbeeld van thema " + it.title);
          var mc = el("i", "card"); mc.style.background = it.card; mc.style.borderColor = it.border;
          var mt = el("i", "tx"); mt.style.background = it.text; var mb = el("i", "btn2"); mb.style.background = it.accent;
          mc.appendChild(el("span")); sw.appendChild(mc); sw.appendChild(mt); sw.appendChild(mb);
          var t = el("div", "t");
          t.appendChild(el("b", "", it.title));
          var tags = el("div", "tags");
          if (isNew(it)) tags.appendChild(badge("Nieuw", "new"));
          if (it.own) tags.appendChild(badge("Van jou"));
          if (it.hasImage) tags.appendChild(badge("Met achtergrond"));
          if (!it.approved) tags.appendChild(badge("Wacht op goedkeuring", "pending"));
          if (tags.childNodes.length) t.appendChild(tags);
          t.appendChild(el("span", "", "door " + it.name + " · " + ago(it.createdAt)));
          t.appendChild(el("span", "", "score " + score(it)));
          row.appendChild(sw); row.appendChild(t); row.appendChild(acts);
          if (it.approved) voteBtns("themes", it, acts);
          var use = el("button", "btn big play", "Gebruik"); use.addEventListener("click", function () { useTheme(it); });
          if (!it.approved && me.admin) {
            var ok = el("button", "btn sm", "Goedkeuren");
            ok.addEventListener("click", function () {
              ask({ type: "ssc:forumApprove", id: it.id }).then(function (r) {
                if (!r || !r.ok) { say(errText(r), "err"); return; }
                it.approved = true; say("Goedgekeurd.", "ok"); show();
              });
            });
            acts.appendChild(ok);
          }
          if (it.own || me.admin) {
            var del = el("button", "btn warn sm", it.approved || it.own ? "Verwijder" : "Afwijzen");
            del.addEventListener("click", function () { remove("themes", it); }); acts.appendChild(del);
          }
          acts.appendChild(use);
          box.appendChild(row);
        });
      }
      body.appendChild(toolbar("themes", fill)); body.appendChild(box); fill();
    }

    function show() {
      tabLv.textContent = "Levels" + (items.levels ? " (" + items.levels.length + ")" : "");
      tabTh.textContent = "Thema’s" + (items.themes ? " (" + items.themes.filter(function (x) { return x.approved || x.own || (me && me.admin); }).length + ")" : "");
      tabLv.setAttribute("aria-pressed", tab === "levels" ? "true" : "false");
      tabTh.setAttribute("aria-pressed", tab === "themes" ? "true" : "false");
      body.textContent = "";
      if (!me) return;
      if (tab === "levels") paintLevels(); else paintThemes();
    }

    show();
    ctx().then(function (c) {
      me = c;
      var bad = c.admin ? "" : accessProblem(c);
      if (bad) { say(bad, "err"); return; }
      show();
      return load(tab).then(show);
    });
  }

  window.sscForumOpen = open;
})();
