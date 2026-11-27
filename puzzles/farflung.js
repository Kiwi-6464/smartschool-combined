/**
 * Smartschool Combined — Farflung for the Arcade: window.sscHubGames.farflung(stage, side, api).
 * An expedition of 5 questions ("Prik een land waar ..."): pin a country on an old paper map without names.
 * Any right country moves the expedition on; the rarer the answer, the further: Gewoon 40, Ongewoon 55, Zeldzaam 70, Schaars 85, Farflung 100 km.
 * A pin on a territory counts for the country that governs it (world.js keeps the sovereign per shape). After five pins you reach camp:
 * every right answer per grade, the passport (best grade per country) and the logbook. Three harder settings each add a star.
 * Own code; the map comes from world-atlas / Natural Earth (puzzles/CREDITS.txt), the topics and grades from puzzles/farflung-data.js.
 */
(function () {
  "use strict";
  window.sscHubGames = window.sscHubGames || {};
  if (window.sscHubGames.farflung) return;
  var P = window.sscPz, h = P.h, btn = P.btn;

  /* ---------------------------------------------------------------- rules */
  var GRADES = [
    { k: "f", n: "Farflung", km: 100, c: "#b5412c", e: "🟥" },
    { k: "e", n: "Schaars", km: 85, c: "#6b3d8a", e: "🟪" },
    { k: "r", n: "Zeldzaam", km: 70, c: "#2f5f8a", e: "🟦" },
    { k: "u", n: "Ongewoon", km: 55, c: "#3d6b3a", e: "🟩" },
    { k: "c", n: "Gewoon", km: 40, c: "#8a7550", e: "🟨" },
  ];
  var MISS = { k: "m", n: "Mis", km: 0, c: "#5a5048", e: "⬛" };
  var ZONES = [[0, "Het Woud", "🌲"], [100, "De Vlakte", "🌾"], [200, "De Bergen", "⛰️"], [320, "Het IJs", "❄️"], [430, "De Rand", "🏔️"]];
  function zone(km) { var z = ZONES[0]; ZONES.forEach(function (x) { if (km >= x[0]) z = x; }); return z; }
  /** The grade of country code `a3` for a topic, or MISS. */
  function grade(topic, a3) {
    if (!a3) return MISS;
    for (var i = 0; i < GRADES.length; i++) if ((" " + (topic[GRADES[i].k] || "") + " ").indexOf(" " + a3 + " ") >= 0) return GRADES[i];
    return MISS;
  }
  /** Pick 5 topics, holding back the ids in `recent`. */
  function pickTopics(all, recent) {
    var fresh = all.filter(function (t) { return recent.indexOf(t.id) < 0; });
    if (fresh.length < 5) fresh = all;
    return P.shuffle(fresh).slice(0, 5);
  }

  /* ---------------------------------------------------------------- map data */
  var MAP = null;
  function loadMap() {
    if (MAP) return MAP;
    var W = window.sscWorld || { q: 50, names: {}, f: [], extra: [] }, q = W.q, feats = [];
    W.f.forEach(function (f) {
      var rings = [], x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, path = new Path2D();
      f[2].forEach(function (s) {
        var a = s.split(","), n = a.length >> 1, r = new Float64Array(n * 2), x = 0, y = 0;
        for (var i = 0; i < n; i++) {
          x += +a[2 * i]; y += +a[2 * i + 1];
          r[2 * i] = x / q; r[2 * i + 1] = y / q;
          if (r[2 * i] < x0) x0 = r[2 * i]; if (r[2 * i] > x1) x1 = r[2 * i];
          if (r[2 * i + 1] < y0) y0 = r[2 * i + 1]; if (r[2 * i + 1] > y1) y1 = r[2 * i + 1];
        }
        if (n < 3) { path.rect(r[0] - 0.05, r[1] - 0.05, 0.1, 0.1); }
        else { path.moveTo(r[0], r[1]); for (var j = 1; j < n; j++) path.lineTo(r[2 * j], r[2 * j + 1]); path.closePath(); }
        rings.push(r);
      });
      feats.push({ sov: f[0], label: f[1], rings: rings, bb: [x0, y0, x1, y1], path: path });
    });
    (W.extra || []).forEach(function (e) {
      var path = new Path2D(); path.rect(e[2] - 0.05, e[3] - 0.05, 0.1, 0.1);
      feats.push({ sov: e[0], label: e[1], rings: [], bb: [e[2] - 0.05, e[3] - 0.05, e[2] + 0.05, e[3] + 0.05], path: path, dot: true });
    });
    return (MAP = { names: W.names, feats: feats });
  }
  function inRing(r, x, y) {
    var inside = false, n = r.length >> 1;
    for (var i = 0, j = n - 1; i < n; j = i++) {
      var xi = r[2 * i], yi = r[2 * i + 1], xj = r[2 * j], yj = r[2 * j + 1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  /** The shape under map point (x, y); tiny islands and microstates also count within `tol` degrees. */
  function hit(x, y, tol) {
    var M = loadMap(), best = null, bd = 1e9;
    for (var i = 0; i < M.feats.length; i++) {
      var f = M.feats[i], b = f.bb;
      if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) {
        var c = 0;
        for (var k = 0; k < f.rings.length; k++) if (f.rings[k].length >= 6 && inRing(f.rings[k], x, y)) c++;
        if (c % 2 === 1) return f;
      }
    }
    for (var j = 0; j < M.feats.length; j++) {
      var g = M.feats[j], bb = g.bb;
      if ((bb[2] - bb[0]) > tol * 3 && (bb[3] - bb[1]) > tol * 3 && !g.dot) {
        // a bigger shape: only its small islands count, by distance to the nearest point
        var dmin = 1e9;
        g.rings.forEach(function (r) {
          for (var p = 0; p < r.length; p += 2) { var dx = r[p] - x, dy = r[p + 1] - y, d2 = dx * dx + dy * dy; if (d2 < dmin) dmin = d2; }
        });
        if (Math.sqrt(dmin) < tol * 0.6 && Math.sqrt(dmin) < bd) { bd = Math.sqrt(dmin); best = g; }
        continue;
      }
      var cx = Math.max(bb[0], Math.min(x, bb[2])), cy = Math.max(bb[1], Math.min(y, bb[3])), dd = Math.hypot(cx - x, cy - y);
      if (dd < tol && dd < bd) { bd = dd; best = g; }
    }
    return best;
  }
  function featName(f) {
    if (!f) return "";
    var M = loadMap(), n = M.names[f.sov] || f.sov;
    if (!f.sov) return f.label || "Betwist gebied";
    return f.label ? f.label + " (" + n + ")" : n;
  }

  /* ---------------------------------------------------------------- look */
  var SERIF = "Georgia, 'Iowan Old Style', 'Palatino Linotype', 'Times New Roman', serif";
  var CSS = [
    ".ff { --paper: #efe3c6; --paper2: #e4d4b0; --ink: #3b2a1a; --mute: #7a6650; --red: #b5412c; --green: #3d6b3a; --pzm-bg: #efe3c6; --pzm-ink: #3b2a1a;",
    "  position: relative; flex: 1; display: grid; grid-template-columns: minmax(0, 1fr) 330px; min-height: max(560px, calc(100vh - 190px)); border-radius: 14px; overflow: hidden;",
    "  background: var(--paper); color: var(--ink); font: 400 14px/1.4 " + SERIF + "; }",
    ".ff *, .ff *::before, .ff *::after { box-sizing: border-box; } .ff [hidden] { display: none !important; }",
    ".ff-map { position: relative; min-height: 320px; margin: 10px; border: 2px solid #6b5236; box-shadow: inset 0 0 0 6px var(--paper2), inset 0 0 0 7px #8a6f4e; background: #aebfbb; overflow: hidden; touch-action: none; cursor: crosshair; }",
    ".ff-map canvas { position: absolute; inset: 0; width: 100%; height: 100%; }",
    ".ff-map::after { content: ''; position: absolute; inset: 0; pointer-events: none; background: radial-gradient(ellipse at center, transparent 55%, rgb(90 60 20 / .28) 100%); }",
    ".ff-map[data-drag] { cursor: grabbing; }",
    ".ff-zoom { position: absolute; left: 14px; bottom: 14px; z-index: 2; display: flex; flex-direction: column; gap: 4px; }",
    ".ff-zoom button, .ff-ic { width: 34px; height: 34px; border: 1.5px solid #6b5236; background: var(--paper); color: var(--ink); font: 700 18px/1 " + SERIF + "; cursor: pointer; border-radius: 4px; }",
    ".ff-zoom button:hover, .ff-ic:hover { background: #f7eed8; }",
    ".ff-compass { position: absolute; right: 16px; top: 16px; z-index: 2; width: 62px; height: 62px; pointer-events: none; opacity: .85; }",
    ".ff-read { position: absolute; left: 50%; bottom: 14px; z-index: 2; transform: translateX(-50%); padding: 6px 14px; background: var(--paper); border: 1.5px solid #6b5236; border-radius: 4px;",
    "  font: 700 13px/1.2 " + SERIF + "; letter-spacing: .08em; text-transform: uppercase; white-space: nowrap; max-width: calc(100% - 120px); overflow: hidden; text-overflow: ellipsis; }",
    ".ff-read small { color: var(--mute); margin-right: 8px; }",
    /* side panel */
    ".ff-side { display: flex; flex-direction: column; gap: 10px; padding: 14px 14px 14px 4px; min-height: 0; overflow: auto; }",
    ".ff-top { display: flex; align-items: center; gap: 8px; } .ff-top b { flex: 1; font: 700 22px/1 " + SERIF + "; letter-spacing: .04em; font-variant: small-caps; }",
    ".ff-dist { padding: 10px 12px; border: 1.5px solid #6b5236; border-radius: 4px; background: #f6edd6; display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }",
    ".ff-dist small { display: block; font-size: 10.5px; letter-spacing: .16em; color: var(--mute); text-transform: uppercase; } .ff-dist b { font-size: 26px; font-variant-numeric: tabular-nums; }",
    ".ff-dist em { font-style: normal; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; font-size: 12px; color: var(--green); text-align: right; }",
    ".ff-qk { font-size: 10.5px; letter-spacing: .18em; color: var(--red); text-transform: uppercase; font-weight: 700; } .ff-q { font-size: 19px; line-height: 1.25; font-weight: 700; text-wrap: balance; }",
    ".ff-trail { flex: 1; min-height: 170px; max-height: 300px; } .ff-trail svg { width: 100%; height: 100%; display: block; }",
    ".ff-hint { font-size: 11px; letter-spacing: .12em; color: var(--mute); text-transform: uppercase; text-align: center; }",
    ".ff-drop { height: 52px; border: 0; border-radius: 4px; background: var(--red); color: #fff7e8; font: 700 17px/1 " + SERIF + "; letter-spacing: .14em; text-transform: uppercase; cursor: pointer;",
    "  box-shadow: inset 0 -3px 0 rgb(0 0 0 / .2), 0 3px 0 #6b2416; }",
    ".ff-drop:disabled { background: #a89880; box-shadow: none; cursor: default; } .ff-drop:not(:disabled):active { transform: translateY(2px); box-shadow: inset 0 -2px 0 rgb(0 0 0 / .2); }",
    ".ff-drop:focus-visible, .ff-b:focus-visible, .ff-ic:focus-visible, .ff-zoom button:focus-visible { outline: 3px solid #d9a21b; outline-offset: 2px; }",
    ".ff-clock { font: 700 13px/1 " + SERIF + "; letter-spacing: .1em; text-align: center; color: var(--red); }",
    /* ticket */
    ".ff-ticket { position: absolute; left: 50%; top: 18px; z-index: 3; transform: translateX(-50%); width: min(380px, calc(100% - 28px)); padding: 14px 16px 12px; background: #f7eed8;",
    "  border: 1.5px dashed #6b5236; box-shadow: 0 10px 24px rgb(60 40 10 / .35); animation: ff-in .35s cubic-bezier(.2, .9, .3, 1.2) both; }",
    "@keyframes ff-in { from { transform: translate(-50%, -16px) rotate(-2deg); opacity: 0; } }",
    ".ff-ticket small { font-size: 10.5px; letter-spacing: .16em; color: var(--mute); text-transform: uppercase; } .ff-ticket h3 { margin: 4px 0 2px; font-size: 22px; }",
    ".ff-ticket p { margin: 2px 0 10px; color: var(--mute); }",
    ".ff-stamp { position: absolute; right: 14px; top: 12px; padding: 4px 9px; border: 3px solid var(--c); color: var(--c); border-radius: 6px; font: 700 15px/1 " + SERIF + "; letter-spacing: .12em;",
    "  text-transform: uppercase; transform: rotate(8deg); opacity: .9; animation: ff-stamp .4s .15s cubic-bezier(.3, 1.6, .5, 1) both; }",
    ".ff-stamp--new { top: 52px; right: 16px; transform: rotate(-7deg); font-size: 11px; --c: var(--green); animation-delay: .35s; }",
    "@keyframes ff-stamp { from { transform: scale(2.2) rotate(8deg); opacity: 0; } }",
    ".ff-km { font: 700 20px/1 " + SERIF + "; color: var(--c); }",
    ".ff-b { height: 40px; padding: 0 18px; border: 1.5px solid #6b5236; border-radius: 4px; background: var(--paper); color: var(--ink); font: 700 14px/1 " + SERIF + "; letter-spacing: .08em; cursor: pointer; }",
    ".ff-b--go { background: var(--red); border-color: var(--red); color: #fff7e8; } .ff-b:hover { filter: brightness(1.04); }",
    ".ff-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }",
    /* start / camp overlay */
    ".ff-over { position: absolute; inset: 0; z-index: 10; display: grid; place-items: center; padding: 16px; background: rgb(60 40 15 / .35); }",
    ".ff-sheet { width: min(640px, 100%); max-height: 100%; overflow: auto; padding: 22px 24px; background: var(--paper); border: 2px solid #6b5236; box-shadow: inset 0 0 0 5px var(--paper2), inset 0 0 0 6px #8a6f4e, 0 18px 40px rgb(40 25 5 / .4); }",
    ".ff-title { font: 700 clamp(34px, 6vw, 54px)/1 " + SERIF + "; letter-spacing: .04em; font-variant: small-caps; text-align: center; }",
    ".ff-tag { text-align: center; font-style: italic; color: var(--mute); margin: 4px 0 14px; }",
    ".ff-facts { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 12px 0 16px; text-align: center; } .ff-facts b { display: block; font-size: 22px; } .ff-facts small { font-size: 11px; color: var(--mute); }",
    ".ff-gt { display: grid; grid-template-columns: auto 1fr auto; gap: 4px 12px; margin: 10px 0; } .ff-gt span { color: var(--c); font-weight: 700; }",
    ".ff-camp h4 { margin: 14px 0 6px; font-size: 12px; letter-spacing: .16em; text-transform: uppercase; color: var(--mute); }",
    ".ff-res { border: 1.5px solid #c9b48a; border-radius: 4px; margin-bottom: 6px; background: #f6edd6; }",
    ".ff-res summary { display: grid; grid-template-columns: 1fr auto; gap: 8px; padding: 8px 10px; cursor: pointer; list-style: none; } .ff-res summary::-webkit-details-marker { display: none; }",
    ".ff-res summary small { display: block; color: var(--mute); font-size: 12px; } .ff-res summary em { font-style: normal; font-weight: 700; color: var(--c); white-space: nowrap; }",
    ".ff-ans { padding: 0 10px 10px; } .ff-ans div { margin: 4px 0; } .ff-ans b { color: var(--c); font-size: 12px; letter-spacing: .08em; text-transform: uppercase; margin-right: 6px; }",
    ".ff-ans span[data-you] { text-decoration: underline 2px; font-weight: 700; }",
    ".ff-pass { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 6px; } .ff-pass div { padding: 6px 8px; border: 2px solid var(--c); border-radius: 4px; color: var(--c); font-weight: 700; font-size: 12.5px; transform: rotate(var(--r)); background: #f7eed8; }",
    ".ff-pass small { display: block; font-size: 10px; letter-spacing: .1em; text-transform: uppercase; }",
    ".ff-log div { display: flex; justify-content: space-between; gap: 10px; padding: 6px 0; border-bottom: 1px dashed #c9b48a; }",
    ".ff-set { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 0; border-bottom: 1px dashed #c9b48a; } .ff-set small { display: block; color: var(--mute); }",
    ".ff-seg { display: flex; gap: 4px; } .ff-seg button { height: 32px; padding: 0 10px; border: 1.5px solid #6b5236; border-radius: 4px; background: var(--paper); color: var(--ink); font: 700 13px/1 " + SERIF + "; cursor: pointer; }",
    ".ff-seg button[aria-pressed=true] { background: var(--ink); color: var(--paper); }",
    ".ff .pzm-box { border-radius: 4px; border: 2px solid #6b5236; font-family: " + SERIF + "; } .ff .pz-toast { top: 22px; left: calc(50% - 165px); background: #3b2a1a; color: #f7eed8; font-family: " + SERIF + "; }",
    "@media (max-width: 760px) { .ff { grid-template-columns: 1fr; grid-template-rows: minmax(300px, 56vh) auto; } .ff-side { padding: 0 12px 12px; } .ff-trail { min-height: 120px; max-height: 160px; } .ff .pz-toast { left: 50%; } }",
    "@media (prefers-reduced-motion: reduce) { .ff-ticket, .ff-stamp { animation: none; } }",
  ].join("\n");

  var COMPASS = '<svg class="ff-compass" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" fill="#efe3c6" stroke="#6b5236" stroke-width="1.5"/>' +
    '<circle cx="32" cy="32" r="22" fill="none" stroke="#6b5236" stroke-width=".7" stroke-dasharray="2 2"/>' +
    '<path d="M32 6 L37 32 L32 58 L27 32 Z" fill="#3b2a1a"/><path d="M32 6 L37 32 L27 32 Z" fill="#b5412c"/><path d="M6 32 L32 27 L58 32 L32 37 Z" fill="#8a6f4e" opacity=".8"/>' +
    '<text x="32" y="5" font-size="7" text-anchor="middle" font-family="Georgia" font-weight="700" fill="#3b2a1a">N</text></svg>';

  /* ---------------------------------------------------------------- game */
  function farflung(stage, side, api) {
    if (side) side.hidden = true;
    var L = P.lifecycle(api), TOPICS = window.sscFarflungTopics || [], M = loadMap();
    P.style(stage, P.BASE + "\n" + CSS);
    var root = h("div", "ff"), mapEl = h("div", "ff-map"), cv = h("canvas"), g = cv.getContext("2d"), sideEl = h("div", "ff-side");
    mapEl.appendChild(cv);
    mapEl.insertAdjacentHTML("beforeend", COMPASS);
    var zoomBox = h("div", "ff-zoom"), zin = btn(null, "+"), zout = btn(null, "−"), read = h("div", "ff-read");
    zin.setAttribute("aria-label", "Inzoomen"); zout.setAttribute("aria-label", "Uitzoomen");
    zoomBox.append(zin, zout);
    mapEl.append(zoomBox, read);
    root.append(mapEl, sideEl);
    stage.appendChild(root);

    var mem = {}, save = function () {};
    var view = { cx: 10, cy: 25, k: 3 }, MW = 0, MH = 0, dpr = 1, dirty = true;
    var state = "start", topics = [], qi = 0, km = 0, pins = [], pin = null, pinFeat = null, focus = null, clockLeft = 0, stars = 0;

    /* ---------- map view ---------- */
    function fitWorld() {
      MW = mapEl.clientWidth; MH = mapEl.clientHeight;
      view = { cx: 10, cy: 30, k: minK() };
      clampView();
    }
    function minK() { return Math.max(MW / 360, 0.5); }   // the whole width of the world fits
    function clampView() {
      view.k = Math.max(minK(), Math.min(420, view.k));
      var hw = MW / 2 / view.k, hh = MH / 2 / view.k;
      view.cx = Math.max(-180 + hw, Math.min(180 - hw, view.cx));
      if (hw * 2 >= 360) view.cx = 0;
      view.cy = Math.max(-75 + hh, Math.min(170 - hh, view.cy));
      if (hh * 2 >= 245) view.cy = 47;
      dirty = true;
    }
    function toMap(sx, sy) { return [view.cx + (sx - MW / 2) / view.k, view.cy - (sy - MH / 2) / view.k]; }
    function toScreen(x, y) { return [MW / 2 + (x - view.cx) * view.k, MH / 2 - (y - view.cy) * view.k]; }
    function resize() {
      var w = mapEl.clientWidth, hh = mapEl.clientHeight;
      if (!w || !hh) return;
      var first = !MW;
      MW = w; MH = hh; dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(MW * dpr); cv.height = Math.round(MH * dpr);
      if (first) fitWorld(); else clampView();
      dirty = true;
    }
    try { var ro = new ResizeObserver(resize); ro.observe(mapEl); L.off(function () { ro.disconnect(); }); } catch (e) { L.on(window, "resize", resize); }

    function draw() {
      if (dirty && MW) { dirty = false; paint(); }
      L.frame(draw);
    }
    function paint() {
      var k = view.k, hideB = !!mem.hideBorders;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = "#aebfbb";
      g.fillRect(0, 0, MW, MH);
      g.setTransform(dpr * k, 0, 0, -dpr * k, dpr * (MW / 2 - view.cx * k), dpr * (MH / 2 + view.cy * k));
      g.lineJoin = "round";
      // ripple lines along the coasts: wide light strokes, then sea strokes on top
      [14, 9, 5].forEach(function (w) {
        g.strokeStyle = "rgba(232,236,226,.55)"; g.lineWidth = (w + 1.1) / k;
        M.feats.forEach(function (f) { g.stroke(f.path); });
        g.strokeStyle = "#aebfbb"; g.lineWidth = w / k;
        M.feats.forEach(function (f) { g.stroke(f.path); });
      });
      // graticule
      g.strokeStyle = "rgba(107,82,54,.28)"; g.lineWidth = 0.8 / k; g.setLineDash([4 / k, 4 / k]);
      g.beginPath();
      for (var lon = -180; lon <= 180; lon += 30) { g.moveTo(lon, -80); g.lineTo(lon, 180); }
      [-60, -30, 0, 30, 60].forEach(function (lat) { var y = mercY(lat); g.moveTo(-180, y); g.lineTo(180, y); });
      g.stroke(); g.setLineDash([]);
      // land
      M.feats.forEach(function (f) {
        g.fillStyle = focus && focus.f === f ? (focus.good ? "#cfe0b4" : "#e7b9a8") : "#e9dcbc";
        g.fill(f.path, "evenodd");
      });
      if (!hideB) { g.strokeStyle = "rgba(107,82,54,.75)"; g.lineWidth = 0.7 / k; M.feats.forEach(function (f) { g.stroke(f.path); }); }
      else { g.strokeStyle = "rgba(107,82,54,.45)"; g.lineWidth = 0.6 / k; }
      if (focus) { g.strokeStyle = focus.good ? "#2f7a3a" : "#b5412c"; g.lineWidth = 2.4 / k; g.stroke(focus.f.path); }
      // small islands and microstates get a ring, so they can be found
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      M.feats.forEach(function (f) {
        var b = f.bb;
        if ((b[2] - b[0]) * k > 5 || (b[3] - b[1]) * k > 5) return;
        var s = toScreen((b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
        if (s[0] < -10 || s[0] > MW + 10 || s[1] < -10 || s[1] > MH + 10) return;
        g.beginPath(); g.arc(s[0], s[1], 3.2, 0, Math.PI * 2);
        g.fillStyle = focus && focus.f === f ? (focus.good ? "#cfe0b4" : "#e7b9a8") : "#e9dcbc"; g.fill();
        g.strokeStyle = focus && focus.f === f ? (focus.good ? "#2f7a3a" : "#b5412c") : "rgba(107,82,54,.8)"; g.lineWidth = focus && focus.f === f ? 2 : 1; g.stroke();
      });
      // graticule labels in the frame
      g.fillStyle = "rgba(75,55,30,.75)"; g.font = "italic 11px Georgia, serif"; g.textAlign = "center";
      for (var lo = -150; lo <= 150; lo += 30) { var sx = toScreen(lo, 0)[0]; if (sx > 20 && sx < MW - 20) g.fillText(Math.abs(lo) + "°" + (lo < 0 ? "W" : lo > 0 ? "O" : ""), sx, 20); }
      g.textAlign = "left";
      [-60, -30, 0, 30, 60].forEach(function (lat) { var sy = toScreen(0, mercY(lat))[1]; if (sy > 30 && sy < MH - 10) g.fillText(Math.abs(lat) + "°" + (lat < 0 ? "Z" : lat > 0 ? "N" : ""), 12, sy - 3); });
      // pins of this expedition and the current pin
      pins.forEach(function (p) { if (p.x != null) drawPin(p.x, p.y, p.g.c, 0.75); });
      if (pin) drawPin(pin[0], pin[1], "#b5412c", 1);
    }
    function mercY(lat) { return 180 / Math.PI * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); }
    function drawPin(x, y, color, a) {
      var s = toScreen(x, y);
      g.globalAlpha = a;
      g.fillStyle = "rgba(40,25,10,.3)"; g.beginPath(); g.ellipse(s[0] + 3, s[1], 5, 2, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#3b2a1a"; g.lineWidth = 2; g.beginPath(); g.moveTo(s[0], s[1]); g.lineTo(s[0], s[1] - 18); g.stroke();
      g.fillStyle = color; g.beginPath(); g.arc(s[0], s[1] - 21, 6, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#3b2a1a"; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = "rgba(255,255,255,.6)"; g.beginPath(); g.arc(s[0] - 2, s[1] - 23, 2, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
    }
    function animateTo(cx, cy, k, ms) {
      var a = { cx: view.cx, cy: view.cy, k: view.k }, t0 = performance.now();
      if (P.calm()) ms = 1;
      (function step() {
        var t = Math.min(1, (performance.now() - t0) / ms), e = 1 - Math.pow(1 - t, 3);
        view.cx = a.cx + (cx - a.cx) * e; view.cy = a.cy + (cy - a.cy) * e;
        view.k = Math.exp(Math.log(a.k) + (Math.log(k) - Math.log(a.k)) * e);
        clampView();
        if (t < 1) L.frame(step);
      })();
    }
    function zoomAt(sx, sy, factor) {
      var before = toMap(sx, sy);
      view.k *= factor; clampView();
      var after = toMap(sx, sy);
      view.cx += before[0] - after[0]; view.cy += before[1] - after[1];
      clampView();
    }
    zin.addEventListener("click", function () { zoomAt(MW / 2, MH / 2, 1.6); });
    zout.addEventListener("click", function () { zoomAt(MW / 2, MH / 2, 1 / 1.6); });
    L.on(mapEl, "wheel", function (e) {
      e.preventDefault();
      var r = mapEl.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });
    // drag to pan, tap to pin, two fingers to pinch
    var ptrs = {}, drag = null, pinch = null;
    L.on(mapEl, "pointerdown", function (e) {
      if (e.target.closest && e.target.closest("button")) return;
      mapEl.setPointerCapture(e.pointerId);
      ptrs[e.pointerId] = [e.clientX, e.clientY];
      var ids = Object.keys(ptrs);
      if (ids.length === 2) {
        var a = ptrs[ids[0]], b = ptrs[ids[1]];
        pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), k: view.k };
        drag = null;
      } else drag = { x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy, moved: false };
    });
    L.on(mapEl, "pointermove", function (e) {
      if (!ptrs[e.pointerId]) return;
      ptrs[e.pointerId] = [e.clientX, e.clientY];
      if (pinch) {
        var ids = Object.keys(ptrs); if (ids.length < 2) return;
        var a = ptrs[ids[0]], b = ptrs[ids[1]], r = mapEl.getBoundingClientRect();
        var d = Math.hypot(a[0] - b[0], a[1] - b[1]), want = pinch.k * d / pinch.d;
        zoomAt((a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top, want / view.k);
        return;
      }
      if (!drag) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 6) { drag.moved = true; mapEl.setAttribute("data-drag", ""); }
      if (drag.moved) { view.cx = drag.cx - dx / view.k; view.cy = drag.cy + dy / view.k; clampView(); }
    });
    function up(e) {
      if (!ptrs[e.pointerId]) return;
      delete ptrs[e.pointerId];
      mapEl.removeAttribute("data-drag");
      if (pinch) { if (Object.keys(ptrs).length < 2) pinch = null; drag = null; return; }
      if (drag && !drag.moved && e.type === "pointerup") {
        var r = mapEl.getBoundingClientRect();
        place(e.clientX - r.left, e.clientY - r.top);
      }
      drag = null;
    }
    L.on(mapEl, "pointerup", up);
    L.on(mapEl, "pointercancel", up);

    function place(sx, sy) {
      if (state !== "ask") return;
      var m = toMap(sx, sy);
      pin = m;
      pinFeat = hit(m[0], m[1], 9 / view.k);
      paintRead();
      dirty = true;
    }
    function paintRead() {
      read.textContent = "";
      read.appendChild(h("small", null, "PIN"));
      if (!pin) { read.append("tik op een land"); return; }
      if (!pinFeat) { read.append("— zee —"); return; }
      read.append(mem.hideNames ? "???" : featName(pinFeat));
    }

    /* ---------- side panel ---------- */
    var top = h("div", "ff-top"), bMenu = btn("ff-ic", "☰"), bHelp = btn("ff-ic", "?");
    bMenu.title = "Instellingen"; bMenu.setAttribute("aria-label", "Instellingen"); bHelp.title = "Hoe speel je?"; bHelp.setAttribute("aria-label", "Hoe speel je?");
    top.append(h("b", null, "Farflung"), bHelp, bMenu);
    var dist = h("div", "ff-dist"), distL = h("div"), distKm = h("b", null, "0 km"), distZone = h("em");
    distL.append(h("small", null, "Afstand"), distKm);
    dist.append(distL, distZone);
    var qk = h("div", "ff-qk"), qt = h("div", "ff-q"), trail = h("div", "ff-trail"), hint = h("div", "ff-hint"), clock = h("div", "ff-clock"), drop = btn("ff-drop", "Pin zetten");
    sideEl.append(top, dist, qk, qt, trail, clock, hint, drop);
    bMenu.addEventListener("click", settings);
    bHelp.addEventListener("click", howTo);
    drop.addEventListener("click", dropPin);

    function trailSvg() {
      var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg");
      s.setAttribute("viewBox", "0 0 200 300");
      s.setAttribute("preserveAspectRatio", "xMidYMid meet");
      var d = "M100 288 C 40 270, 40 240, 95 228 S 170 200, 120 176 S 30 150, 80 122 S 175 100, 128 74 S 50 48, 100 14";
      var path = document.createElementNS(NS, "path");
      path.setAttribute("d", d); path.setAttribute("fill", "none"); path.setAttribute("stroke", "#8a6f4e"); path.setAttribute("stroke-width", "2.2"); path.setAttribute("stroke-dasharray", "1 6"); path.setAttribute("stroke-linecap", "round");
      s.appendChild(path);
      var done = document.createElementNS(NS, "path");
      done.setAttribute("d", d); done.setAttribute("fill", "none"); done.setAttribute("stroke", "#b5412c"); done.setAttribute("stroke-width", "3"); done.setAttribute("stroke-linecap", "round");
      s.appendChild(done);
      trail.textContent = "";
      trail.appendChild(s);
      var len = path.getTotalLength ? path.getTotalLength() : 0;
      done.setAttribute("stroke-dasharray", len + " " + len);
      done.setAttribute("stroke-dashoffset", String(len * (1 - Math.min(1, km / 500))));
      done.style.transition = P.calm() ? "none" : "stroke-dashoffset 1s ease";
      function txt(x, y, t2, size, weight, anchor, fill) {
        var e = document.createElementNS(NS, "text");
        e.setAttribute("x", x); e.setAttribute("y", y); e.setAttribute("font-size", size); e.setAttribute("font-family", "Georgia, serif");
        e.setAttribute("font-weight", weight || 400); e.setAttribute("fill", fill || "#3b2a1a"); if (anchor) e.setAttribute("text-anchor", anchor);
        e.textContent = t2; s.appendChild(e); return e;
      }
      if (len) {
        ZONES.concat([[500, "Doel", "🚩"]]).forEach(function (z) {
          var p = path.getPointAtLength(len * z[0] / 500), right = p.x < 100;
          txt(p.x + (right ? 14 : -14), p.y + 4, z[2] + " " + z[1] + (z[0] ? " · " + z[0] : ""), 10.5, km >= z[0] ? 700 : 400, right ? "start" : "end", km >= z[0] ? "#3b2a1a" : "#8a7a62");
          var c = document.createElementNS(NS, "circle"); c.setAttribute("cx", p.x); c.setAttribute("cy", p.y); c.setAttribute("r", 3.5);
          c.setAttribute("fill", km >= z[0] ? "#b5412c" : "#efe3c6"); c.setAttribute("stroke", "#6b5236"); s.appendChild(c);
        });
        var me = path.getPointAtLength(len * Math.min(1, km / 500));
        txt(me.x, me.y - 6, "⛺", 16, 400, "middle");
      }
    }
    function paintSide() {
      distKm.textContent = km + " km" + (stars ? " " + "★".repeat(stars) : "");
      distZone.textContent = zone(km)[2] + " " + zone(km)[1];
      trailSvg();
    }

    /* ---------- the expedition ---------- */
    function countStars() { return (mem.hideNames ? 1 : 0) + (mem.hideBorders ? 1 : 0) + (mem.clock ? 1 : 0); }
    function startScreen() {
      state = "start"; pin = null; pinFeat = null; focus = null; pins = []; km = 0; stars = countStars();
      fitWorld(); paintSide(); paintRead();
      qk.textContent = ""; qt.textContent = "Een expeditie van 5 vragen."; hint.textContent = ""; clock.textContent = ""; drop.disabled = true;
      var over = h("div", "ff-over"), sh = h("div", "ff-sheet"), go = btn("ff-b ff-b--go", "Vertrek"), hw = btn("ff-b", "Hoe speel je?"), pp = btn("ff-b", "Paspoort"), lb = btn("ff-b", "Logboek");
      var log = mem.log || [], best = log.reduce(function (a, b) { return Math.max(a, b.km); }, 0);
      var facts = h("div", "ff-facts");
      [[log.length, "expedities"], [best + " km", "verste"], [Object.keys(mem.pass || {}).length, "gestempeld"], [stars ? "★".repeat(stars) : "—", "sterren"]].forEach(function (x) { var d = h("div"); d.append(h("b", null, x[0]), h("small", null, x[1])); facts.appendChild(d); });
      var row = h("div", "ff-row");
      row.style.justifyContent = "center";
      row.append(hw, pp, lb, go);
      sh.append(h("div", "ff-title", "Farflung"), h("div", "ff-tag", "Prik landen op een oude kaart. Hoe zeldzamer je antwoord, hoe verder je reist."), facts, row);
      over.appendChild(sh);
      root.appendChild(over);
      go.addEventListener("click", function () { over.remove(); begin(); });
      hw.addEventListener("click", howTo);
      pp.addEventListener("click", passport);
      lb.addEventListener("click", logbook);
      go.focus({ preventScroll: true });
    }
    function begin() {
      topics = pickTopics(TOPICS, mem.recent || []);
      mem.recent = topics.map(function (t) { return t.id; }).concat(mem.recent || []).slice(0, 10);   // the last two expeditions are held back
      save();
      qi = 0; km = 0; pins = []; stars = countStars();
      ask();
    }
    function ask() {
      state = "ask"; pin = null; pinFeat = null; focus = null;
      var t = topics[qi];
      qk.textContent = "Vraag " + (qi + 1) + " van 5 · " + t.t;
      qt.textContent = "Prik een land " + t.q + ".";
      hint.textContent = "Tik op de kaart · spatie of enter = pin in het midden";
      drop.disabled = false; drop.textContent = "Pin zetten";
      root.querySelectorAll(".ff-ticket").forEach(function (e) { e.remove(); });
      paintSide(); paintRead();
      animateTo(view.cx, view.cy, Math.max(minK(), Math.min(view.k, minK() * 1.4)), 500);
      dirty = true;
      clock.textContent = mem.clock ? "" : "Geen klok · neem je tijd";
      if (mem.clock) {
        var t0 = performance.now(), my = qi;
        (function tick() {
          if (state !== "ask" || qi !== my) return;
          clockLeft = Math.max(0, mem.clock - (performance.now() - t0) / 1000);
          clock.textContent = "⏳ " + Math.ceil(clockLeft) + " s";
          if (clockLeft <= 0) { pin = null; pinFeat = null; judge(); return; }
          L.later(tick, 200);
        })();
      }
    }
    function dropPin() {
      if (state !== "ask") return;
      if (!pin) { place(MW / 2, MH / 2); }
      if (!pinFeat) { P.toast(root, pin ? "Je pin moet op land staan" : "Tik eerst op een land"); return; }
      judge();
    }
    function judge() {
      state = "result";
      drop.disabled = true;
      var t = topics[qi], f = pinFeat, gr = grade(t, f && f.sov);
      km += gr.km;
      pins.push({ x: pin ? pin[0] : null, y: pin ? pin[1] : null, g: gr, a3: f ? f.sov : "", name: f ? featName(f) : "" });
      var isNew = false;
      if (gr !== MISS) {
        mem.pass = mem.pass || {};
        var rank = GRADES.indexOf(gr), old = mem.pass[f.sov];
        isNew = old == null;
        if (old == null || rank < old) mem.pass[f.sov] = rank;
        save();
      }
      if (f) {
        focus = { f: f, good: gr !== MISS };
        var b = f.bb, w = Math.max(b[2] - b[0], 0.6), hh = Math.max(b[3] - b[1], 0.6);
        var k = Math.min(MW / (w * 2.2), MH / (hh * 2.4), 60);
        animateTo((b[0] + b[2]) / 2, (b[1] + b[3]) / 2 - hh * 0.25, Math.max(minK(), k), 700);
      }
      paintSide();
      var tk = h("div", "ff-ticket"), st = h("div", "ff-stamp", gr.n), next = btn("ff-b ff-b--go", qi === 4 ? "Naar het kamp" : "Volgende vraag");
      tk.style.setProperty("--c", gr.c);
      tk.append(h("small", null, "Pin " + (qi + 1) + " van 5"), h("h3", null, f ? (mem.hideNames && gr === MISS ? featName(f) : featName(f)) : "Geen pin"), h("p", null, gr === MISS ? (f && !f.sov ? "Betwist gebied: telt niet." : f ? "Dat land past niet bij deze vraag." : "De tijd was op.") : "Juist!"));
      var row = h("div", "ff-row"), kmEl = h("span", "ff-km", "+" + gr.km + " km");
      row.append(kmEl, h("span", "ff-sp"));
      row.lastChild.style.flex = "1";
      row.appendChild(next);
      tk.append(st, row);
      if (isNew) tk.appendChild(h("div", "ff-stamp ff-stamp--new", "Nieuwe locatie"));
      mapEl.appendChild(tk);
      next.addEventListener("click", function () { qi++; if (qi >= 5) camp(); else ask(); });
      next.focus({ preventScroll: true });
      dirty = true;
    }
    function camp() {
      state = "camp";
      root.querySelectorAll(".ff-ticket").forEach(function (e) { e.remove(); });
      var z = zone(km);
      mem.log = [{ d: new Date().toISOString().slice(0, 10), km: km, stars: stars, z: z[1] }].concat(mem.log || []).slice(0, 50);
      save();
      var coins = P.pay(api, km, km / 12);
      var over = h("div", "ff-over"), sh = h("div", "ff-sheet ff-camp");
      sh.append(h("div", "ff-title", z[2] + " " + z[1]), h("div", "ff-tag", "Je expeditie kwam " + km + " km ver" + (stars ? " " + "★".repeat(stars) : "") + (coins ? " · +" + coins + " munten" : "")));
      sh.appendChild(h("h4", null, "Alle juiste antwoorden"));
      topics.forEach(function (t, i) {
        var p = pins[i], det = h("details", "ff-res"), sum = h("summary"), left = h("span", null, "Prik een land " + t.q);
        det.style.setProperty("--c", p.g.c);
        left.appendChild(h("small", null, "Jij: " + (p.name || "geen pin")));
        sum.append(left, h("em", null, p.g.n + " · " + p.g.km + " km"));
        det.appendChild(sum);
        var ans = h("div", "ff-ans");
        GRADES.slice().reverse().forEach(function (gr) {
          var list = (t[gr.k] || "").split(" ").filter(Boolean);
          if (!list.length) return;
          var line = h("div"), lab = h("b", null, gr.n);
          lab.style.color = gr.c;
          line.appendChild(lab);
          list.forEach(function (a3, j) {
            var s = h("span", null, (M.names[a3] || a3) + (j < list.length - 1 ? ", " : ""));
            if (a3 === p.a3) s.setAttribute("data-you", "");
            line.appendChild(s);
          });
          ans.appendChild(line);
        });
        det.appendChild(ans);
        sh.appendChild(det);
      });
      var row = h("div", "ff-row"), cp = btn("ff-b", "Kopieer resultaat"), pp = btn("ff-b", "Paspoort"), lb = btn("ff-b", "Logboek"), again = btn("ff-b ff-b--go", "Nieuwe expeditie");
      row.style.marginTop = "14px"; row.style.justifyContent = "center";
      row.append(cp, pp, lb, again);
      sh.appendChild(row);
      over.appendChild(sh);
      root.appendChild(over);
      cp.addEventListener("click", function () {
        var txt = "Farflung · " + km + " km" + (stars ? " " + "★".repeat(stars) : "") + " · " + z[1] + "\n" + pins.map(function (p) { return p.g.e; }).join("");
        P.copy(txt, function (ok) { cp.textContent = ok ? "Gekopieerd!" : "Lukte niet"; L.later(function () { cp.textContent = "Kopieer resultaat"; }, 1500); });
      });
      pp.addEventListener("click", passport);
      lb.addEventListener("click", logbook);
      again.addEventListener("click", function () { over.remove(); startScreen(); });
      again.focus({ preventScroll: true });
    }

    /* ---------- dialogs ---------- */
    function howTo() {
      var d = P.modal(root, "Hoe speel je?"), b = d.box;
      b.append(h("p", null, "Een expeditie heeft 5 vragen, zoals \"Prik een land waar Duits een officiële taal is\". Tik op de kaart om je pin te zetten: de kaart heeft geen namen, maar onderaan zie je in welk land je pin staat. Tik opnieuw om hem te verplaatsen, en druk op Pin zetten."),
        h("p", null, "Slepen = verschuiven, scrollen of knijpen = zoomen. Een pin op een overzees gebied telt voor het land dat het bestuurt: Groenland telt als Denemarken, Curaçao als Nederland."));
      var gt = h("div", "ff-gt");
      GRADES.concat([MISS]).forEach(function (gr) { var s = h("span", null, gr.n); s.style.setProperty("--c", gr.c); gt.append(s, h("i", null, gr === MISS ? "fout land of geen pin" : ({ f: "de parel waar bijna niemand aan denkt", e: "heel weinig mensen noemen dit", r: "een goed, minder voor de hand liggend antwoord", u: "juist, maar niet het eerste dat men zegt", c: "het antwoord dat de meesten geven" })[gr.k]), h("b", null, gr.km + " km")); });
      b.appendChild(gt);
      b.appendChild(h("p", null, "Je totaal bepaalt waar je eindigt: Het Woud (onder 100 km), De Vlakte (100), De Bergen (200), Het IJs (320) of De Rand (430). Vijf Farflung-antwoorden zijn 500 km."));
      b.appendChild(h("p", null, "De graden zijn onze eigen schatting van hoe vaak mensen een land noemen; de lijsten zelf zijn feiten (nagekeken in november 2026)."));
    }
    function settings() {
      var d = P.modal(root, "Instellingen"), b = d.box;
      b.appendChild(h("p", null, "Elke moeilijkere instelling geeft een ster naast de afstand van je volgende expeditie."));
      function row(label, sub, ctl) { var r = h("div", "ff-set"), t = h("div"); t.append(h("b", null, label), h("small", null, sub)); r.append(t, ctl); b.appendChild(r); }
      function seg(key, opts) {
        var s = h("div", "ff-seg");
        opts.forEach(function (o) {
          var x = btn(null, o[1]);
          x.setAttribute("aria-pressed", String((mem[key] || 0) === o[0] || (!mem[key] && !o[0])));
          x.addEventListener("click", function () {
            mem[key] = o[0]; save();
            s.querySelectorAll("button").forEach(function (y) { y.setAttribute("aria-pressed", String(y === x)); });
            if (key === "hideBorders") dirty = true;
            if (key === "hideNames") paintRead();
          });
          s.appendChild(x);
        });
        return s;
      }
      row("Landnamen", "Verberg welk land onder je pin ligt", seg("hideNames", [[false, "Tonen"], [true, "Verbergen ★"]]));
      row("Grenzen", "Verberg de grenzen op de kaart", seg("hideBorders", [[false, "Tonen"], [true, "Verbergen ★"]]));
      row("Klok", "Tijd per vraag; op = Mis", seg("clock", [[0, "Uit"], [60, "60 s ★"], [30, "30 s ★"]]));
      b.appendChild(h("p", null, "Wijzigingen tellen vanaf de volgende expeditie (de sterren) of meteen (de kaart)."));
    }
    function passport() {
      var d = P.modal(root, "Paspoort"), b = d.box, pass = mem.pass || {}, codes = Object.keys(pass);
      b.appendChild(h("p", null, codes.length + " landen gestempeld, elk met de zeldzaamste graad die je er haalde."));
      var grid = h("div", "ff-pass");
      codes.sort(function (a, c) { return pass[a] - pass[c] || (M.names[a] || a).localeCompare(M.names[c] || c); }).forEach(function (a3, i) {
        var gr = GRADES[pass[a3]] || GRADES[4], s = h("div", null, M.names[a3] || a3);
        s.style.setProperty("--c", gr.c); s.style.setProperty("--r", ((i * 37) % 7 - 3) + "deg");
        s.appendChild(h("small", null, gr.n));
        grid.appendChild(s);
      });
      if (!codes.length) b.appendChild(h("p", null, "Nog leeg: zet je eerste juiste pin."));
      b.appendChild(grid);
    }
    function logbook() {
      var d = P.modal(root, "Logboek"), b = d.box, log = mem.log || [], box = h("div", "ff-log");
      if (!log.length) b.appendChild(h("p", null, "Nog geen expedities."));
      log.forEach(function (e) { var r = h("div"); r.append(h("span", null, e.d + " · " + e.z), h("b", null, e.km + " km" + (e.stars ? " " + "★".repeat(e.stars) : ""))); box.appendChild(r); });
      b.appendChild(box);
    }

    L.on(document, "keydown", function (e) {
      if (!root.isConnected || root.querySelector(".pzm") || e.ctrlKey || e.metaKey || e.altKey) return;
      var tgt = e.composedPath ? e.composedPath()[0] : e.target;
      if (tgt && (tgt.tagName === "INPUT" || tgt.tagName === "BUTTON" || tgt.tagName === "SUMMARY")) return;
      if ((e.key === " " || e.key === "Enter") && state === "ask") { e.preventDefault(); dropPin(); }
      else if ((e.key === " " || e.key === "Enter") && state === "result") { e.preventDefault(); var n = root.querySelector(".ff-ticket .ff-b--go"); if (n) n.click(); }
      else if (e.key === "+" || e.key === "=") zoomAt(MW / 2, MH / 2, 1.4);
      else if (e.key === "-") zoomAt(MW / 2, MH / 2, 1 / 1.4);
    });

    P.store("farflung", function (m, s) {
      if (L.dead()) return;
      mem = m; save = s;
      resize();
      L.frame(draw);
      startScreen();
    });
  }

  window.sscHubGames.farflung = farflung;
  window.sscHubGames.farflungTest = { grade: grade, zone: zone, pickTopics: pickTopics, hit: hit, featName: featName, GRADES: GRADES };
})();
