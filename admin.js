/**
 * Smartschool Combined — admin board (owner only), loaded on demand (lazy.js module "admin").
 *
 * Looks like the settings window: a sidebar with the pages and the content next to it.
 *   Leerlingen   coins of every student of the class, typed straight into a box
 *   Wedstrijden  league results, scores typed straight into boxes
 *   Straffen     tampered balances: outsiders go to 0 coins, classmates get a visible league point penalty (you press the button)
 *   Meldingen    popup messages to everyone or to chosen students, plus the ones already sent
 *   Info         the Firebase uid to put under /admins and what the database rules decide
 *
 * The button that opens this (content.js) is only shown to the owner, but that is only the interface: every
 * write is allowed or refused by the database rules (/admins/{uid}). It lives in its own shadow root so the
 * page and the theme cannot make it see-through.
 */
(function () {
  "use strict";

  if (window.sscAdminOpen) return;

  var CSS = [
    ":host { all: initial; }",
    "* { box-sizing: border-box; }",
    ".dim { position: fixed; inset: 0; background: rgba(8,10,16,.62); display: grid; place-items: center; padding: 3vh 3vw; font: 14px/1.45 system-ui, -apple-system, 'Segoe UI', sans-serif; color: var(--ssc-text, #1a1a2e); }",
    ".win { width: min(1180px, 100%); height: min(780px, 100%); display: flex; border-radius: 14px; overflow: hidden;",
    "  background: var(--ssc-base00, #f6f7fb); box-shadow: 0 24px 60px -24px rgba(0,0,0,.5), 0 0 0 1px rgba(128,128,128,.28); }",
    ".side { flex: none; width: 250px; padding: 14px; display: flex; flex-direction: column; gap: 10px; overflow: auto;",
    "  background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 5%, var(--ssc-base00, #f6f7fb)); border-right: 1px solid rgba(128,128,128,.22); }",
    ".card { padding: 12px 14px; border-radius: 10px; background: var(--ssc-base00, #fff); box-shadow: 0 0 0 1px rgba(128,128,128,.22) inset; }",
    ".card b { display: block; font-size: 15px; } .card span { font-size: 12px; opacity: .7; }",
    ".nav { display: flex; align-items: center; gap: 11px; padding: 9px 10px; border-radius: 10px; border: 0; background: transparent; cursor: pointer; font: inherit; font-weight: 600; color: inherit; text-align: left; width: 100%; transition: background .15s; }",
    ".nav:hover { background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 7%, transparent); }",
    ".nav[aria-current='page'] { background: color-mix(in srgb, var(--ssc-accent, #2b6cb0) 14%, transparent); color: var(--ssc-accent, #2b6cb0); }",
    ".ico { flex: none; width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 8%, transparent); color: inherit; }",
    ".nav[aria-current='page'] .ico { background: color-mix(in srgb, var(--ssc-accent, #2b6cb0) 18%, transparent); }",
    ".main { flex: 1; min-width: 0; display: flex; flex-direction: column; }",
    ".top { display: flex; align-items: center; gap: 10px; padding: 18px 24px 8px; }",
    ".top h1 { margin: 0; font-size: 26px; flex: 1; letter-spacing: -.01em; }",
    ".x { width: 32px; height: 32px; border-radius: 8px; border: 0; cursor: pointer; display: grid; place-items: center; color: inherit; background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 9%, transparent); }",
    ".x:hover { background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 16%, transparent); }",
    ".status { padding: 0 24px 8px; min-height: 26px; font-size: 13px; opacity: .85; }",
    ".status[data-kind='ok'] { color: #1f8f55; opacity: 1; } .status[data-kind='err'] { color: #c0392b; opacity: 1; font-weight: 600; }",
    ".body { flex: 1; overflow: auto; padding: 4px 24px 24px; }",
    "h2 { font-size: 16px; margin: 18px 0 8px; }",
    ".panel { border-radius: 10px; background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 4%, var(--ssc-base00, #fff)); padding: 6px 4px; box-shadow: 0 0 0 1px rgba(128,128,128,.16) inset; }",
    "table { border-collapse: collapse; width: 100%; } th { text-align: left; font-size: 12px; text-transform: uppercase; letter-spacing: .05em; opacity: .65; padding: 8px 12px; white-space: nowrap; }",
    "td { padding: 7px 12px; border-top: 1px solid rgba(128,128,128,.16); vertical-align: middle; } td.mut { opacity: .6; font-size: 12px; }",
    "select, input[type=text], input[type=number], input[type=search], textarea { font: inherit; color: inherit; background: var(--ssc-base00, #fff); border: 1px solid rgba(128,128,128,.4); border-radius: 8px; padding: 7px 10px; min-width: 0; }",
    "input:focus, textarea:focus { outline: 2px solid var(--ssc-accent, #2b6cb0); outline-offset: 1px; }",
    "input[type=number] { width: 96px; text-align: right; } textarea { width: 100%; min-height: 120px; resize: vertical; }",
    ".btn { font: inherit; font-weight: 600; color: var(--on-accent, #fff); background: var(--ssc-accent, #2b6cb0); border: 0; border-radius: 8px; padding: 8px 14px; cursor: pointer; }",
    ".btn:hover:not(:disabled) { filter: brightness(1.08); } .btn:disabled { opacity: .5; cursor: default; }",
    ".btn.ghost { color: inherit; background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 9%, transparent); }",
    ".btn.warn { background: #c0392b; color: #fff; } .btn.sm { padding: 5px 10px; font-size: 13px; }",
    ".row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; } .row + .row { margin-top: 10px; }",
    ".field { display: flex; flex-direction: column; gap: 5px; margin-bottom: 14px; } .field > label { font-weight: 700; font-size: 13px; }",
    ".hint { font-size: 12px; opacity: .65; } .count { font-size: 12px; opacity: .65; text-align: right; }",
    ".pick { max-height: 240px; overflow: auto; border-radius: 12px; border: 1px solid rgba(128,128,128,.3); padding: 4px 8px; background: var(--ssc-base00, #fff); }",
    ".pick label { display: flex; align-items: center; gap: 9px; padding: 5px 2px; cursor: pointer; }",
    ".seg { display: inline-flex; border-radius: 8px; overflow: hidden; border: 1px solid rgba(128,128,128,.4); align-self: flex-start; }",
    ".seg button { font: inherit; border: 0; padding: 8px 16px; cursor: pointer; color: inherit; background: transparent; }",
    ".seg button[aria-pressed='true'] { background: var(--ssc-accent, #2b6cb0); color: var(--on-accent, #fff); font-weight: 600; }",
    ".match { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-top: 1px solid rgba(128,128,128,.16); }",
    ".match .nm { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
    ".match input[type=number] { width: 64px; text-align: center; }",
    ".sent { display: flex; align-items: flex-start; gap: 12px; padding: 10px 12px; border-top: 1px solid rgba(128,128,128,.16); } .sent .t { flex: 1; min-width: 0; } .sent .t b { display: block; }",
    ".sent .t span { font-size: 12px; opacity: .65; } .sent p { margin: 3px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; }",
    "code { background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 10%, transparent); padding: 2px 6px; border-radius: 6px; user-select: all; overflow-wrap: anywhere; }",
    "ol { padding-left: 20px; } li { margin: 6px 0; }",
    "@media (max-width: 760px) { .win { flex-direction: column; } .side { width: auto; flex-direction: row; overflow-x: auto; } .card { display: none; } .nav span.lbl { display: none; } }",
  ].join("\n");

  var PAGES = [
    { id: "students", label: "Leerlingen", icon: "coin" },
    { id: "matches", label: "Wedstrijden", icon: "calendar" },
    { id: "penalties", label: "Straffen", icon: "trophy" },
    { id: "notify", label: "Meldingen", icon: "bell" },
    { id: "info", label: "Info", icon: "info" },
  ];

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
        chrome.runtime.sendMessage(msg, function (res) {
          resolve(chrome.runtime.lastError ? null : res);
        });
      } catch (e) {
        resolve(null);
      }
    });
  }

  function why(r) {
    if (!r) return "Geen verbinding met de extensie.";
    if (r.error === "http") return "De database weigert dit (staat je uid onder /admins en zijn de rules gedeployed?)";
    if (r.error === "bad_request") return "Ongeldige invoer.";
    return "Mislukt (" + (r.error || "onbekend") + ").";
  }

  function open() {
    if (document.getElementById("ssc-admin")) return;

    var host = el("div");
    host.id = "ssc-admin";
    host.style.cssText = "position:fixed;inset:0;z-index:2147483000";
    var shadow = host.attachShadow({ mode: "open" });
    var dim = el("div", "dim");
    var win = el("div", "win");
    var side = el("div", "side");
    var main = el("div", "main");
    var top = el("div", "top");
    var title = el("h1", "", "");
    var closeBtn = el("button", "x"); closeBtn.appendChild(icon("x", 18)); closeBtn.setAttribute("aria-label", "Sluiten");
    closeBtn.title = "Sluiten";
    var statusEl = el("div", "status");
    var body = el("div", "body");
    top.appendChild(title); top.appendChild(closeBtn);
    main.appendChild(top); main.appendChild(statusEl); main.appendChild(body);
    win.appendChild(side); win.appendChild(main); dim.appendChild(win);
    shadow.appendChild(el("style", "", CSS)); shadow.appendChild(dim);
    document.documentElement.appendChild(host);
    // Text on the accent colour: dark on a light accent, white on a dark one (a fixed white was unreadable on light themes).
    var probe = el("span"); probe.style.color = "var(--ssc-accent, #2b6cb0)"; shadow.appendChild(probe);
    var rgb = (getComputedStyle(probe).color.match(/[\d.]+/g) || [43, 108, 176]).map(Number); probe.remove();
    var lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
    win.style.setProperty("--on-accent", lum > 0.58 ? "#111" : "#fff");

    function onKey(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
    function close() {
      document.removeEventListener("keydown", onKey, true);
      host.remove();
    }
    closeBtn.addEventListener("click", close);
    dim.addEventListener("mousedown", function (e) { if (e.target === dim) close(); });
    document.addEventListener("keydown", onKey, true);

    function say(text, kind) { statusEl.textContent = text || ""; statusEl.setAttribute("data-kind", kind || ""); }

    /* ---------- sidebar ---------- */
    // every class, most relevant first (your own, then the same year and letter, the same year, the same course); .value works like the old text box
    var classIn = el("select"); classIn.setAttribute("aria-label", "Klas"); classIn.style.cssText = "min-width:0;flex:1;max-width:100%";
    var myClass = "5D-TWE";
    var who = el("div", "card");
    who.appendChild(el("b", "", "Beheer"));
    who.appendChild(el("span", "", "alleen voor de eigenaar"));
    var classRow = el("div", "row"); classRow.style.marginTop = "8px";
    var reload = el("button", "btn sm", "Laden"); reload.type = "button";
    classRow.appendChild(classIn); classRow.appendChild(reload); who.appendChild(classRow);
    // every class as a chip, scrollable, the one you look at highlighted: a new class gets its own chip automatically
    var chips = el("div"); chips.setAttribute("role", "group"); chips.setAttribute("aria-label", "Klassen");
    chips.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;max-height:150px;overflow-y:auto";
    who.appendChild(chips);
    var countEl = el("span"); countEl.style.cssText = "display:block;margin-top:6px;font-size:11.5px;opacity:.75";
    who.appendChild(countEl);
    side.appendChild(who);

    var navBtns = {};
    PAGES.forEach(function (p) {
      var b = el("button", "nav"); b.type = "button";
      var ico = el("span", "ico"); ico.appendChild(icon(p.icon, 18));
      b.appendChild(ico); b.appendChild(el("span", "lbl", p.label));
      b.addEventListener("click", function () { go(p.id); });
      navBtns[p.id] = b; side.appendChild(b);
    });

    /* ---------- data ---------- */
    var data = { members: {}, matches: {}, penalties: {}, uid: "", loaded: false };
    var page = "students";

    function memberName(id) { return (data.members[id] && data.members[id].displayName) || id; }
    function sortedIds() {
      return Object.keys(data.members).sort(function (a, b) { return String(memberName(a)).localeCompare(String(memberName(b))); });
    }

    var classInfo = {};
    function parts(n) {
      var m = /^\s*(\d+)\s*([a-z]?)[\s._-]*(.*)$/i.exec(String(n || "")) || [];
      return { year: m[1] || "", letter: (m[2] || "").toUpperCase(), course: (m[3] || "").toUpperCase().replace(/[^A-Z0-9]/g, "") };
    }
    function relevance(n) {
      var a = parts(n), me = parts(myClass);
      if (n.toUpperCase().replace(/[^A-Z0-9]/g, "") === myClass.toUpperCase().replace(/[^A-Z0-9]/g, "")) return 0;
      if (a.year && a.year === me.year && a.letter && a.letter === me.letter) return 1;
      if (a.year && a.year === me.year && a.course && a.course === me.course) return 2;
      if (a.year && a.year === me.year) return 3;
      if (a.course && a.course === me.course) return 4;
      if (n === "Klas onbekend") return 6;
      return 5;
    }
    function fillClasses(list) {
      var keep = classIn.value || myClass;
      classInfo = {};
      list.forEach(function (k) { classInfo[k.name] = k; });
      if (!classInfo[myClass]) classInfo[myClass] = { name: myClass, students: 0, league: true };
      var names = Object.keys(classInfo).sort(function (a, b) {
        return relevance(a) - relevance(b) || classInfo[b].students - classInfo[a].students || a.localeCompare(b, "nl", { numeric: true });
      });
      classIn.textContent = "";
      var group = -1, og = null, LABELS = ["Jouw klas", "Jouw klasgroep", "Zelfde jaar en richting", "Zelfde jaar", "Zelfde richting", "Andere klassen", "Onbekend (andere school of oudere versie)"];
      names.forEach(function (n) {
        var r = relevance(n), k = classInfo[n];
        if (r !== group) { group = r; og = el("optgroup"); og.label = LABELS[r]; classIn.appendChild(og); }
        var o = el("option", "", n + (k.students ? " · " + k.students : "") + (k.league ? " · league" : ""));
        o.value = n; og.appendChild(o);
      });
      classIn.value = classInfo[keep] ? keep : myClass;
      chips.textContent = "";
      names.forEach(function (n) {
        var k = classInfo[n], b = el("button", "btn sm", (n === "Klas onbekend" ? "Onbekend" : n) + (k.students ? " · " + k.students : ""));
        b.type = "button"; b.setAttribute("data-cls", n);
        b.addEventListener("click", function () { classIn.value = n; paintChips(); load(); });
        chips.appendChild(b);
      });
      paintChips();
    }
    function paintChips() {
      Array.prototype.forEach.call(chips.children, function (b) {
        var on = b.getAttribute("data-cls") === classIn.value;
        b.setAttribute("aria-pressed", on ? "true" : "false");
        b.style.fontWeight = on ? "800" : "";
        b.style.boxShadow = on ? "inset 0 0 0 2px currentColor" : "";
      });
    }
    function loadClasses() {
      return ask({ type: "ssc:adminClasses" }).then(function (r) {
        if (r && r.ok) {
          fillClasses(r.classes || []);
          // what the list is built from: every coin record, with or without a class (a class only appears once one of its students saved coins)
          countEl.textContent = typeof r.total === "number" ? r.total + " leerlingen met munten · " + r.withCls + " met klas · " + (r.total - r.withCls) + " zonder klas" : "";
        }
        else { fillClasses([]); say("Klassenlijst niet geladen: " + why(r), "err"); countEl.textContent = "Klassenlijst niet geladen (" + why(r) + "): alleen je eigen klas staat erin."; }
      });
    }

    function load() {
      say("Laden...");
      var cls = classIn.value.trim(), info = classInfo[cls] || {};
      // a league class: members, weekends and penalties from the league; any other class: its students from the economy records
      var league = info.league ? ask({ type: "ssc:leagueGet", className: cls }) : Promise.resolve({ ok: true, members: {}, matches: {}, penalties: {} });
      return Promise.all([league, ask({ type: "ssc:economyList" })]).then(function (r) {
        var L = r[0], E = r[1];
        if (!L || !L.ok) { say("Laden mislukt (" + ((L && L.error) || "geen verbinding") + ").", "err"); return; }
        data.members = L.members || {}; data.matches = L.matches || {}; data.penalties = L.penalties || {}; data.loaded = true; data.league = !!info.league;
        if (E && E.ok) Object.keys(E.items).forEach(function (id) {
          var it = E.items[id];
          if ((it.cls === cls || (cls === "Klas onbekend" && !it.cls)) && !data.members[id]) data.members[id] = { displayName: it.name || id, lastUpdated: it.updatedAt };
        });
        say(cls + ": " + Object.keys(data.members).length + " leerlingen" + (data.league ? ", " + Object.keys(data.matches).length + " weekends" : " (geen league)") + " geladen.", "ok");
        render();
      });
    }
    reload.addEventListener("click", load);
    classIn.addEventListener("change", function () { paintChips(); load(); });
    Promise.resolve(typeof window.sscClassAccess === "function" ? window.sscClassAccess() : null).then(function (a) {
      if (a && a.className) myClass = String(a.className).trim();
    }, function () {}).then(loadClasses);
    ask({ type: "ssc:calcInfo" }).then(function (r) { if (r && r.authUid) { data.uid = r.authUid; if (page === "info") render(); } });

    function go(id) { page = id; render(); }

    function render() {
      PAGES.forEach(function (p) { if (p.id === page) navBtns[p.id].setAttribute("aria-current", "page"); else navBtns[p.id].removeAttribute("aria-current"); });
      title.textContent = PAGES.filter(function (p) { return p.id === page; })[0].label;
      body.textContent = "";
      ({ students: pageStudents, matches: pageMatches, penalties: pagePenalties, notify: pageNotify, info: pageInfo })[page]();
    }

    /** A big number as readable text (1,5 miljoen), or an infinity sign for an unlimited balance. */
    function shown(n, unlimited) {
      n = Number(n) || 0;
      if (unlimited) return "∞";
      if (n >= 1e12) return n.toExponential(1).replace("e+", " × 10^");
      return n.toLocaleString("nl-BE");
    }

    function numberBox(value, max) {
      var i = el("input"); i.type = "number"; i.min = "0"; i.step = "1"; i.value = String(value);
      if (max !== undefined) i.max = String(max);
      return i;
    }

    /* ---------- Leerlingen ---------- */
    function pageStudents() {
      if (!data.loaded) { body.appendChild(el("p", "hint", "Druk op Laden om de klas op te halen.")); return; }
      var filter = el("input"); filter.type = "search"; filter.placeholder = "Zoek een leerling...";
      var row = el("div", "row"); row.appendChild(filter);
      row.appendChild(el("span", "hint", "Typ een nieuw aantal munten (zonder bovengrens, tot 1 biljard) en druk op Enter, of gebruik ∞ voor oneindig."));
      body.appendChild(row);
      var panel = el("div", "panel"); panel.style.marginTop = "12px";
      var table = el("table"), head = el("tr");
      ["Naam", "Id", "Munten", "Piek", "Boerderij", "Laatst gezien", ""].forEach(function (t) { head.appendChild(el("th", "", t)); });
      table.appendChild(head);
      var rows = [];
      sortedIds().forEach(function (id) {
        var m = data.members[id] || {};
        var tr = el("tr");
        var coinsCell = el("td", "", "..."), peakCell = el("td", "", "..."), farmCell = el("td", "", "..."), act = el("td"), actBox = el("div"); actBox.style.cssText = "display:flex;gap:6px;align-items:center"; act.appendChild(actBox);
        tr.appendChild(el("td", "", m.displayName || "Speler")); tr.appendChild(el("td", "mut", id));
        tr.appendChild(coinsCell); tr.appendChild(peakCell); tr.appendChild(farmCell);
        tr.appendChild(el("td", "mut", m.lastUpdated ? new Date(m.lastUpdated).toLocaleDateString("nl-BE") : "-")); tr.appendChild(act);
        table.appendChild(tr); rows.push([tr, String(m.displayName || "").toLowerCase() + " " + id.toLowerCase()]);
        ask({ type: "ssc:stateGet", kind: "economy", userId: id }).then(function (r) {
          var cur = (r && r.ok && r.state) || null;
          peakCell.textContent = cur ? shown(cur.peak, cur.unlimited) : "-";
          if (!cur) { coinsCell.textContent = "geen data"; return; }
          coinsCell.textContent = "";
          var input = numberBox(cur.coins || 0);
          if (cur.unlimited) { input.value = ""; input.placeholder = "∞"; }
          var save = function () { saveCoins(id, input, peakCell, cur); };
          input.addEventListener("change", save);
          coinsCell.appendChild(input);
          var b = el("button", "btn sm", "Opslaan"); b.type = "button"; b.addEventListener("click", save); actBox.appendChild(b);
          var inf = el("button", "btn sm ghost", cur.unlimited ? "∞ uit" : "∞"); inf.type = "button"; inf.style.whiteSpace = "nowrap";
          inf.title = cur.unlimited ? "Zet het aantal munten weer op 1000" : "Geef deze leerling oneindig veel munten";
          inf.addEventListener("click", function () { setUnlimited(id, input, peakCell, cur, inf, !cur.unlimited); });
          actBox.appendChild(inf);
        });
        ask({ type: "ssc:stateGet", kind: "farm", userId: id }).then(function (r) { var f = r && r.ok && r.state; farmCell.textContent = f ? "level " + f.level : "-"; });
      });
      panel.appendChild(table); body.appendChild(panel);
      filter.addEventListener("input", function () {
        var q = filter.value.trim().toLowerCase();
        rows.forEach(function (x) { x[0].style.display = !q || x[1].indexOf(q) !== -1 ? "" : "none"; });
      });
    }

    function saveCoins(id, input, peakCell, cur) {
      var n = Math.floor(Number(input.value));
      if (input.value === "" && cur.unlimited) return;
      if (input.value === "" || !isFinite(n) || n < 0 || n > 1e15) { say("Geen geldig getal (0 tot 1.000.000.000.000.000, of gebruik de knop ∞).", "err"); input.value = cur.unlimited ? "" : String(cur.coins || 0); return; }
      if ((n === (cur.coins || 0) && !cur.unlimited) || input._busy) return;
      input._busy = true;
      var now = Date.now();
      var next = Object.assign({}, cur, { coins: n, peak: Math.max(Number(cur.peak) || 0, n), updatedAt: now, adminSetAt: now, unlimited: 0 });
      say("Opslaan...");
      ask({ type: "ssc:stateSave", kind: "economy", userId: id, state: next, keepOwner: true }).then(function (r) {
        input._busy = false;
        if (r && r.ok) { cur.coins = n; cur.peak = next.peak; cur.adminSetAt = now; cur.unlimited = 0; peakCell.textContent = shown(next.peak, 0); say("Opgeslagen: " + memberName(id) + " heeft nu " + n + " munten.", "ok"); }
        else { input.value = cur.unlimited ? "" : String(cur.coins || 0); say(why(r), "err"); }
      });
    }

    /** Oneindig veel munten aan of uit voor een leerling (de leerling ziet "∞" en geeft niets meer uit). */
    function setUnlimited(id, input, peakCell, cur, button, on) {
      if (input._busy) return;
      input._busy = true;
      var now = Date.now();
      var next = Object.assign({}, cur, on ? { coins: 1e15, peak: 1e15, unlimited: 1 } : { coins: 1000, unlimited: 0 }, { updatedAt: now, adminSetAt: now });
      say("Opslaan...");
      ask({ type: "ssc:stateSave", kind: "economy", userId: id, state: next, keepOwner: true }).then(function (r) {
        input._busy = false;
        if (r && r.ok) {
          cur.coins = next.coins; cur.peak = next.peak; cur.unlimited = next.unlimited; cur.adminSetAt = now; peakCell.textContent = shown(next.peak, next.unlimited);
          input.value = on ? "" : String(next.coins); input.placeholder = on ? "∞" : "";
          button.textContent = on ? "∞ uit" : "∞";
          say(memberName(id) + (on ? " heeft nu oneindig veel munten." : " heeft weer 1000 munten."), "ok");
        } else say(why(r), "err");
      });
    }

    /* ---------- Straffen ---------- */
    /* tamper:start */
    /** Proof of a tampered client: the game itself always keeps the peak at or above the balance (every coin win raises it), so a balance above its own peak cannot come from play. A record without a peak (old versions) and an unlimited balance are never flagged. */
    function tamper(rec) {
      if (!rec || rec.unlimited) return "";
      var c = Number(rec.coins) || 0, p = Number(rec.peak) || 0;
      return p > 0 && c > p ? "saldo " + c + " is hoger dan de piek " + p + ", dat levert het spel zelf nooit op" : "";
    }
    /* tamper:end */

    /* rate:start */
    /** Earning pace in coins per second between two scans of the same player (best of balance growth and new-peak growth), 0 when the baseline is younger than 10 minutes. */
    function pace(prev, cur, now) {
      var secs = prev ? (now - prev.t) / 1000 : 0;
      if (!(secs >= 600)) return 0;
      return Math.max(0, ((Number(cur.coins) || 0) - (prev.coins || 0)) / secs, ((Number(cur.peak) || 0) - (prev.peak || 0)) / secs);
    }
    /* rate:end */

    function pagePenalties() {
      if (!data.loaded) { body.appendChild(el("p", "hint", "Druk op Laden om de klas op te halen.")); return; }
      body.appendChild(el("p", "hint", "Een leerling is alleen gepakt als het saldo hoger is dan de eigen piek: dat kan het spel zelf niet opleveren, een grote echte winst valt hier dus nooit onder. Buiten je klas gaan de munten bij elke scan meteen naar 0. Voor klasgenoten kies je zelf een zichtbare strafpunten-aftrek in het klassement."));
      var row = el("div", "row"), scan = el("button", "btn", "Scan nu"); scan.type = "button"; row.appendChild(scan); body.appendChild(row);
      var out = el("div"); out.style.marginTop = "12px"; body.appendChild(out);

      var pen = Object.keys(data.penalties || {});
      if (pen.length) {
        body.appendChild(el("h2", "", "Huidige strafpunten"));
        var pp = el("div", "panel");
        pen.forEach(function (id) {
          var r = el("div", "row"), v = data.penalties[id] || {};
          r.appendChild(el("span", "", memberName(id) + ": \u2212" + v.points + (v.reason ? " (" + v.reason + ")" : "")));
          var b = el("button", "btn ghost sm", "Intrekken"); b.type = "button";
          b.addEventListener("click", function () {
            ask({ type: "ssc:adminPenalty", className: classIn.value.trim(), userId: id, points: 0 }).then(function (x) {
              if (x && x.ok) { delete data.penalties[id]; say("Straf ingetrokken.", "ok"); render(); } else say(why(x), "err");
            });
          });
          r.appendChild(b); pp.appendChild(r);
        });
        body.appendChild(pp);
      }

      /** Pace per player since the last scan (kept in this browser). Luck and a long session can look fast too, so this only lists: you decide. */
      function showPace(items, ids) {
        var KEY = "sscAdminSnap", now = Date.now(), PACE_LIMIT = 20;
        try {
          chrome.storage.local.get([KEY], function (res) {
            var snap = (res && res[KEY]) || {}, next = {}, fast = [];
            ids.forEach(function (id) {
              var cur = items[id], prev = snap[id], v = pace(prev, cur, now);
              if (v > PACE_LIMIT && !tamper(cur)) fast.push({ id: id, v: v, mins: Math.round((now - prev.t) / 60000) });
              next[id] = !prev || now - prev.t >= 600000 ? { coins: Number(cur.coins) || 0, peak: Number(cur.peak) || 0, t: now } : prev;
            });
            var save = {}; save[KEY] = next; chrome.storage.local.set(save);
            if (!fast.length) { out.appendChild(el("p", "hint", "Tempo: niemand wint structureel sneller dan " + PACE_LIMIT + " munten per seconde sinds de vorige scan (minstens 10 minuten geleden; de eerste scan legt alleen het beginpunt vast).")); return; }
            out.appendChild(el("h2", "", "Hoog tempo (controleer zelf)"));
            var fp = el("div", "panel");
            fast.sort(function (a, b) { return b.v - a.v; }).forEach(function (f) {
              var line = el("div", "row"), inClass = !!data.members[f.id];
              line.appendChild(el("b", "", inClass ? memberName(f.id) : f.id));
              line.appendChild(el("span", "hint", (inClass ? "klas" : "buiten de klas") + ": " + Math.round(f.v) + " munten per seconde, gemiddeld over " + f.mins + " minuten. Een grote echte winst kan dit ook geven; er gebeurt niets automatisch."));
              fp.appendChild(line);
            });
            out.appendChild(fp);
          });
        } catch (e) { /* no storage: skip the pace list */ }
      }

      scan.addEventListener("click", function () {
        if (scan.disabled) return;
        scan.disabled = true; out.textContent = ""; say("Scannen...");
        ask({ type: "ssc:economyList" }).then(function (r) {
          scan.disabled = false;
          if (!r || !r.ok) { say(why(r) + " (alleen de beheerder mag alle saldo's lezen)", "err"); return; }
          var ids = Object.keys(r.items), caught = ids.filter(function (id) { return tamper(r.items[id]); });
          say(ids.length + " saldo's bekeken, " + caught.length + " gepakt.", caught.length ? "err" : "ok");
          showPace(r.items, ids);
          if (!caught.length) { out.appendChild(el("p", "", "Niemand gepakt.")); return; }
          var panel = el("div", "panel"); out.appendChild(panel);
          caught.forEach(function (id) {
            var rec = r.items[id], line = el("div", "row"), inClass = !!data.league && !!data.members[id];
            line.appendChild(el("b", "", inClass ? memberName(id) : id));
            line.appendChild(el("span", "hint", (inClass ? "klas" : "buiten de klas") + ": " + tamper(rec)));
            var tail = el("span", "");
            if (inClass) {
              var pts = numberBox(3, 100), b = el("button", "btn warn sm", "Strafpunten geven"); b.type = "button";
              b.addEventListener("click", function () {
                var n = Math.floor(Number(pts.value));
                if (!(n >= 1 && n <= 100)) { say("Strafpunten: 1 tot 100.", "err"); return; }
                ask({ type: "ssc:adminPenalty", className: classIn.value.trim(), userId: id, points: n, reason: "ongeldig muntensaldo" }).then(function (x) {
                  if (x && x.ok) { data.penalties[id] = { points: n, reason: "ongeldig muntensaldo" }; b.disabled = true; tail.textContent = " \u2212" + n + " in het klassement"; say("Strafpunten gegeven aan " + memberName(id) + ".", "ok"); } else say(why(x), "err");
                });
              });
              line.appendChild(pts); line.appendChild(b);
            } else {
              tail.textContent = "munten worden op 0 gezet...";
              ask({ type: "ssc:stateGet", kind: "economy", userId: id }).then(function (g) {
                var cur = g && g.ok && g.state;
                if (!cur || !tamper(cur)) { tail.textContent = " al in orde (niets gedaan)"; return; }
                var now = Date.now();
                return ask({ type: "ssc:stateSave", kind: "economy", userId: id, state: Object.assign({}, cur, { coins: 0, updatedAt: now, adminSetAt: now, unlimited: 0 }), keepOwner: true }).then(function (x) {
                  tail.textContent = x && x.ok ? " munten op 0 gezet" : " mislukt: " + why(x);
                });
              });
            }
            line.appendChild(tail); panel.appendChild(line);
          });
        });
      });
    }

    /* ---------- Wedstrijden ---------- */
    function pageMatches() {
      if (!data.loaded) { body.appendChild(el("p", "hint", "Druk op Laden om de klas op te halen.")); return; }
      body.appendChild(el("p", "hint", "Typ de nieuwe scores (0 tot 11, samen maximaal 11) en druk op Enter, klik weg of druk op Opslaan."));
      var weeks = Object.keys(data.matches).sort().reverse();
      if (!weeks.length) body.appendChild(el("p", "", "Nog geen uitslagen."));
      weeks.forEach(function (weekId) {
        var wk = data.matches[weekId] || {};
        body.appendChild(el("h2", "", "Weekend " + weekId + (wk.bye ? " (vrij: " + memberName(wk.bye) + ")" : "")));
        var panel = el("div", "panel");
        Object.keys(wk.matches || {}).sort().forEach(function (key) {
          var m = wk.matches[key], r = el("div", "match");
          var in1 = numberBox(m.score1, 11), in2 = numberBox(m.score2, 11);
          var save = function () { saveMatch(weekId, key, m, in1, in2); };
          in1.addEventListener("change", save); in2.addEventListener("change", save);
          var nm1 = el("span", "nm", memberName(m.user1)), nm2 = el("span", "nm", memberName(m.user2));
          nm1.style.textAlign = "right";
          var b = el("button", "btn sm", "Opslaan"); b.type = "button"; b.addEventListener("click", save);
          [nm1, in1, el("span", "", "-"), in2, nm2, b].forEach(function (n) { r.appendChild(n); });
          panel.appendChild(r);
        });
        body.appendChild(panel);
      });
    }

    function saveMatch(weekId, key, m, in1, in2) {
      var a = Math.floor(Number(in1.value)), b = Math.floor(Number(in2.value));
      if (in1.value === "" || in2.value === "" || !isFinite(a) || !isFinite(b) || a < 0 || b < 0 || a > 11 || b > 11 || a + b > 11) {
        say("Ongeldige score (0 tot 11, samen maximaal 11).", "err"); in1.value = String(m.score1); in2.value = String(m.score2); return;
      }
      if ((a === m.score1 && b === m.score2) || in1._busy) return;
      in1._busy = true; say("Opslaan...");
      ask({ type: "ssc:adminSetMatch", className: classIn.value.trim(), weekId: weekId, key: key, score1: a, score2: b }).then(function (r) {
        in1._busy = false;
        if (r && r.ok) { m.score1 = a; m.score2 = b; say("Uitslag opgeslagen.", "ok"); }
        else { in1.value = String(m.score1); in2.value = String(m.score2); say(why(r), "err"); }
      });
    }

    /* ---------- Meldingen ---------- */
    var draft = { title: "", text: "", mode: "all", picked: {} };
    var sent = null;

    function pageNotify() {
      body.appendChild(el("p", "hint", "Een melding verschijnt als popup bij de ontvangers, zodra ze Smartschool openen of verversen. Alleen platte tekst."));
      var f1 = el("div", "field"); f1.appendChild(el("label", "", "Titel"));
      var t = el("input"); t.type = "text"; t.maxLength = 80; t.value = draft.title; t.placeholder = "Bijvoorbeeld: Nieuwe update";
      f1.appendChild(t); body.appendChild(f1);
      var f2 = el("div", "field"); f2.appendChild(el("label", "", "Bericht"));
      var ta = el("textarea"); ta.maxLength = 600; ta.value = draft.text; ta.placeholder = "Schrijf je melding...";
      var cnt = el("div", "count", ta.value.length + " / 600");
      f2.appendChild(ta); f2.appendChild(cnt); body.appendChild(f2);
      t.addEventListener("input", function () { draft.title = t.value; });
      ta.addEventListener("input", function () { draft.text = ta.value; cnt.textContent = ta.value.length + " / 600"; });

      var f3 = el("div", "field"); f3.appendChild(el("label", "", "Ontvangers"));
      var seg = el("div", "seg"), bAll = el("button", "", "Iedereen"), bSel = el("button", "", "Geselecteerde leerlingen");
      bAll.type = bSel.type = "button"; seg.appendChild(bAll); seg.appendChild(bSel); f3.appendChild(seg);
      var pickBox = el("div"); f3.appendChild(pickBox); body.appendChild(f3);
      function paintMode() {
        bAll.setAttribute("aria-pressed", String(draft.mode === "all")); bSel.setAttribute("aria-pressed", String(draft.mode === "sel"));
        pickBox.textContent = "";
        if (draft.mode !== "sel") { pickBox.appendChild(el("p", "hint", "Alle gebruikers van de extensie krijgen de melding.")); return; }
        if (!data.loaded) { pickBox.appendChild(el("p", "hint", "Druk eerst op Laden om de klas op te halen.")); return; }
        var tools = el("div", "row"), search = el("input"); search.type = "search"; search.placeholder = "Zoek...";
        var all = el("button", "btn ghost sm", "Alles"), none = el("button", "btn ghost sm", "Niets"), n = el("span", "hint");
        all.type = none.type = "button";
        [search, all, none, n].forEach(function (x) { tools.appendChild(x); }); pickBox.appendChild(tools);
        var list = el("div", "pick"); list.style.marginTop = "8px"; pickBox.appendChild(list);
        var items = [];
        function count() { n.textContent = Object.keys(draft.picked).length + " geselecteerd"; }
        sortedIds().forEach(function (id) {
          var lab = el("label"), cb = el("input"); cb.type = "checkbox"; cb.checked = !!draft.picked[id];
          cb.addEventListener("change", function () { if (cb.checked) draft.picked[id] = true; else delete draft.picked[id]; count(); });
          lab.appendChild(cb); lab.appendChild(el("span", "", memberName(id))); lab.appendChild(el("span", "hint", id));
          list.appendChild(lab); items.push({ id: id, lab: lab, cb: cb, text: (memberName(id) + " " + id).toLowerCase() });
        });
        search.addEventListener("input", function () { var q = search.value.trim().toLowerCase(); items.forEach(function (x) { x.lab.style.display = !q || x.text.indexOf(q) !== -1 ? "" : "none"; }); });
        all.addEventListener("click", function () { items.forEach(function (x) { if (x.lab.style.display !== "none") { x.cb.checked = true; draft.picked[x.id] = true; } }); count(); });
        none.addEventListener("click", function () { draft.picked = {}; items.forEach(function (x) { x.cb.checked = false; }); count(); });
        count();
      }
      bAll.addEventListener("click", function () { draft.mode = "all"; paintMode(); });
      bSel.addEventListener("click", function () { draft.mode = "sel"; paintMode(); });
      paintMode();

      var actions = el("div", "row");
      var preview = el("button", "btn ghost", "Voorbeeld"), send = el("button", "btn", "Verstuur melding");
      preview.type = send.type = "button";
      actions.appendChild(preview); actions.appendChild(send); body.appendChild(actions);

      preview.addEventListener("click", function () {
        if (!draft.title.trim() || !draft.text.trim()) { say("Vul een titel en een bericht in.", "err"); return; }
        if (typeof window.sscLoadModule !== "function") return;
        window.sscLoadModule("announce").then(function () {
          window.sscAnnounceShow([{ id: "preview", title: draft.title.trim(), body: draft.text.trim(), createdAt: Date.now() }], function () {});
        }, function () { say("De popup kon niet geladen worden.", "err"); });
      });

      var armed = false;
      send.addEventListener("click", function () {
        var ids = Object.keys(draft.picked);
        if (!draft.title.trim() || !draft.text.trim()) { say("Vul een titel en een bericht in.", "err"); return; }
        if (draft.mode === "sel" && !ids.length) { say("Kies minstens één leerling of kies Iedereen.", "err"); return; }
        if (!armed) {
          armed = true;
          send.textContent = draft.mode === "all" ? "Zeker? Naar iedereen versturen" : "Zeker? Naar " + ids.length + " leerling(en) versturen";
          send.classList.add("warn");
          setTimeout(function () { armed = false; send.textContent = "Verstuur melding"; send.classList.remove("warn"); }, 5000);
          return;
        }
        send.disabled = true; say("Versturen...");
        ask({ type: "ssc:announceSend", title: draft.title.trim(), body: draft.text.trim(), toAll: draft.mode === "all", toIds: draft.mode === "all" ? [] : ids }).then(function (r) {
          if (r && r.ok) { draft.title = ""; draft.text = ""; draft.picked = {}; say("Melding verstuurd.", "ok"); sent = null; render(); }
          else { send.disabled = false; armed = false; send.textContent = "Verstuur melding"; send.classList.remove("warn"); say(why(r), "err"); }
        });
      });

      var h2 = el("h2", "", "Verstuurde meldingen "); var refresh = el("button", "btn ghost sm", "Vernieuwen"); refresh.type = "button"; h2.appendChild(refresh); body.appendChild(h2);
      refresh.addEventListener("click", function () { sent = null; paintSent(); loadSent(); });
      var listEl = el("div", "panel"); body.appendChild(listEl);
      function paintSent() {
        listEl.textContent = "";
        if (!sent) { listEl.appendChild(el("p", "hint", "Laden...")); return; }
        if (!sent.length) { listEl.appendChild(el("p", "hint", "Nog niets verstuurd.")); return; }
        sent.forEach(function (it) {
          var r = el("div", "sent"), tx = el("div", "t");
          tx.appendChild(el("b", "", it.title));
          tx.appendChild(el("span", "", new Date(it.createdAt).toLocaleString("nl-BE") + " · " + (it.toAll ? "iedereen" : (it.toIds || []).map(memberName).join(", "))));
          tx.appendChild(el("p", "", it.body));
          var seen = it.seen || {};
          var who = it.toAll ? sortedIds().concat(Object.keys(seen).filter(function (x) { return !data.members[x]; })) : (it.toIds || []);
          var got = who.filter(function (x) { return seen[x]; }).length;
          var det = el("details"); det.style.marginTop = "6px";
          det.appendChild(el("summary", "", "Ontvangen: " + got + (it.toAll ? " (van " + sortedIds().length + " in de klas + anderen)" : " van " + who.length)));
          who.forEach(function (x) {
            var li = el("div", "hint", memberName(x) + (seen[x] ? " — ontvangen " + new Date(seen[x]).toLocaleString("nl-BE") : " — nog niet ontvangen"));
            if (seen[x]) li.style.opacity = "1";
            det.appendChild(li);
          });
          tx.appendChild(det);
          var del = el("button", "btn ghost sm", "Intrekken"); del.type = "button";
          var arm = false;
          del.addEventListener("click", function () {
            if (!arm) { arm = true; del.textContent = "Zeker?"; del.classList.add("warn"); setTimeout(function () { arm = false; del.textContent = "Intrekken"; del.classList.remove("warn"); }, 4000); return; }
            ask({ type: "ssc:announceDelete", id: it.id }).then(function (res) {
              if (res && res.ok) { sent = sent.filter(function (x) { return x.id !== it.id; }); say("Melding ingetrokken.", "ok"); paintSent(); }
              else say(why(res), "err");
            });
          });
          r.appendChild(tx); r.appendChild(del); listEl.appendChild(r);
        });
      }
      function loadSent() {
        ask({ type: "ssc:announceList" }).then(function (r) {
          sent = r && r.ok ? r.items : [];
          if (page === "notify") paintSent();
        });
      }
      paintSent();
      if (!sent) loadSent();
    }

    /* ---------- Info ---------- */
    function pageInfo() {
      body.appendChild(el("h2", "", "Jouw database-id"));
      var p = el("p"); p.appendChild(el("code", "", data.uid || "nog niet beschikbaar"));
      body.appendChild(p);
      body.appendChild(el("h2", "", "Zo mag je aanpassen en versturen"));
      var ol = el("ol");
      ["Open de Firebase-console van het project, onder Realtime Database.",
        "Maak onder het hoofdknooppunt een knooppunt admins en zet daaronder jouw id hierboven met de waarde true.",
        "Deploy de bijgewerkte database.rules.json (die laat alleen admins meldingen versturen en scores aanpassen).",
        "Druk op Laden: aanpassingen worden nu opgeslagen."].forEach(function (s) { ol.appendChild(el("li", "", s)); });
      body.appendChild(ol);
      body.appendChild(el("p", "hint", "Deze knop en dit bord zijn alleen de interface. Of een aanpassing of melding doorgaat, beslist de database."));

      body.appendChild(el("h2", "", "Leerling kan geen munten meer opslaan?"));
      body.appendChild(el("p", "", "Het saldo van een leerling hoort bij de browser waarmee die voor het eerst opsloeg. Wisselt de leerling van browser of installeert de extensie opnieuw, dan kan de nieuwe browser het saldo niet meer wijzigen. Typ hier het Id van de leerling (staat in de tabel bij Leerlingen) en druk op Vrijgeven: de eerstvolgende browser die opslaat, wordt dan weer de eigenaar. De munten blijven gelijk."));
      var row = el("div", "row"), idIn = el("input"); idIn.type = "text"; idIn.placeholder = "Id, bijvoorbeeld 4005_14660_0";
      var go = el("button", "btn", "Vrijgeven"); go.type = "button";
      go.addEventListener("click", function () {
        var id = idIn.value.trim();
        if (!id) { say("Typ eerst een Id.", "err"); return; }
        ask({ type: "ssc:stateGet", kind: "economy", userId: id }).then(function (r) {
          if (!r || !r.ok || !r.state) { say("Geen munten gevonden voor dat Id.", "err"); return; }
          return ask({ type: "ssc:stateSave", kind: "economy", userId: id, state: Object.assign({}, r.state, { authUid: "" }), keepOwner: true }).then(function (r2) {
            if (r2 && r2.ok) say("Vrijgegeven: de volgende browser van " + id + " die opslaat, wordt de eigenaar.", "ok"); else say(why(r2), "err");
          });
        });
      });
      row.appendChild(idIn); row.appendChild(go); body.appendChild(row);
    }

    render();
    load();
  }

  window.sscAdminOpen = open;
})();
