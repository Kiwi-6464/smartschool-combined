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
    var W = window.sscWorld || { q: 50, names: {}, f: [], extra: [] }, q = W.q, feats = [], all = new Path2D();
    W.f.forEach(function (f) {
      var rings = [], x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, path = new Path2D();
      f[2].forEach(function (s) {
        var a = s.split(","), n = a.length >> 1, r = new Float64Array(n * 2), x = 0, y = 0, wrap = 0;
        for (var i = 0; i < n; i++) {
          x += +a[2 * i]; y += +a[2 * i + 1];
          // a ring that crosses the date line (Russia, Fiji) jumps 360 degrees: keep it in one piece, past 180 if need be
          if (i && x / q + wrap - r[2 * i - 2] > 180) wrap -= 360; else if (i && x / q + wrap - r[2 * i - 2] < -180) wrap += 360;
          r[2 * i] = x / q + wrap; r[2 * i + 1] = y / q;
          if (r[2 * i] < x0) x0 = r[2 * i]; if (r[2 * i] > x1) x1 = r[2 * i];
          if (r[2 * i + 1] < y0) y0 = r[2 * i + 1]; if (r[2 * i + 1] > y1) y1 = r[2 * i + 1];
        }
        if (n < 3) { path.rect(r[0] - 0.05, r[1] - 0.05, 0.1, 0.1); }
        else {
          // the part past the date line is drawn again on the other side of the map
          [0, 360, -360].forEach(function (sh) {
            var lo = 1e9, hi = -1e9;
            for (var m = 0; m < n; m++) { lo = Math.min(lo, r[2 * m] + sh); hi = Math.max(hi, r[2 * m] + sh); }
            if (sh && (hi < -180 || lo > 180)) return;
            if (sh && lo >= -180 && hi <= 180) return;
            path.moveTo(r[0] + sh, r[1]); for (var j = 1; j < n; j++) path.lineTo(r[2 * j] + sh, r[2 * j + 1]); path.closePath();
          });
        }
        rings.push(r);
      });
      feats.push({ sov: f[0], label: f[1], rings: rings, bb: [x0, y0, x1, y1], path: path });
      all.addPath(path);
    });
    (W.extra || []).forEach(function (e) {
      var path = new Path2D(); path.rect(e[2] - 0.05, e[3] - 0.05, 0.1, 0.1);
      feats.push({ sov: e[0], label: e[1], rings: [], bb: [e[2] - 0.05, e[3] - 0.05, e[2] + 0.05, e[3] + 0.05], path: path, dot: true });
    });
    // one path for all land: the base layer is a handful of draw calls instead of ~8 per country
    return (MAP = { names: W.names, feats: feats, all: all });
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
      for (var w = -360; w <= 360; w += 360) {
        var xx = x + w;
        if (xx >= b[0] && xx <= b[2] && y >= b[1] && y <= b[3]) {
          var c = 0;
          for (var k = 0; k < f.rings.length; k++) if (f.rings[k].length >= 6 && inRing(f.rings[k], xx, y)) c++;
          if (c % 2 === 1) return f;
        }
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
  var MONO = "'Cascadia Mono', Consolas, 'Lucida Console', ui-monospace, Menlo, monospace", SERIF = MONO;
  var CSS = [
    ".ff { --paper: #efe3c6; --paper2: #e4d4b0; --ink: #3b2a1a; --mute: #7a6650; --red: #b5412c; --green: #3d6b3a; --pzm-bg: #efe3c6; --pzm-ink: #3b2a1a;",
    "  position: relative; flex: 1; display: grid; grid-template-columns: minmax(0, 1fr) 330px; min-height: max(560px, calc(100vh - 190px)); border-radius: 14px; overflow: hidden;",
    "  background: #5c3a1e repeating-linear-gradient(90deg, rgb(255 255 255 / .04) 0 2px, transparent 2px 9px, rgb(0 0 0 / .06) 9px 11px, transparent 11px 23px);",
    "  color: var(--ink); font: 400 13.5px/1.45 " + SERIF + "; box-shadow: inset 0 0 0 3px #3b2414, inset 0 0 30px rgb(0 0 0 / .35); }",
    ".ff *, .ff *::before, .ff *::after { box-sizing: border-box; } .ff [hidden] { display: none !important; }",
    ".ff-map { position: relative; min-height: 320px; margin: 14px 8px 14px 14px; border: 3px solid #2e1a0c; box-shadow: 0 3px 0 #2e1a0c, 0 8px 18px rgb(0 0 0 / .35); background: #a3bfcb; overflow: hidden; touch-action: none; cursor: crosshair; }",
    ".ff-map canvas { position: absolute; inset: 0; width: 100%; height: 100%; }",
    ".ff-map::after { content: ''; position: absolute; inset: 0; pointer-events: none; background: radial-gradient(ellipse at center, transparent 62%, rgb(90 60 20 / .18) 100%); }",
    ".ff-map[data-drag] { cursor: grabbing; }",
    ".ff-zoom { position: absolute; left: 36px; bottom: 36px; z-index: 2; display: flex; flex-direction: column; gap: 4px; }",
    ".ff-zoom button, .ff-ic { width: 34px; height: 34px; border: 1.5px solid #6b5236; background: var(--paper); color: var(--ink); font: 700 18px/1 " + SERIF + "; cursor: pointer; border-radius: 4px; }",
    ".ff-zoom button:hover, .ff-ic:hover { background: #f7eed8; }",
    ".ff-compass { position: absolute; right: 14px; top: 14px; z-index: 2; width: 62px; height: 62px; pointer-events: none; opacity: .85; }",
    ".ff-read { padding: 8px 10px; border: 1.5px dashed #8a6f4e; font: 700 14px/1.2 " + SERIF + "; letter-spacing: .04em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
    ".ff-read small { color: var(--red); margin-right: 10px; letter-spacing: .14em; }",
    /* side panel */
    ".ff-side { display: flex; flex-direction: column; gap: 10px; margin: 14px 14px 14px 6px; padding: 14px; min-height: 0; overflow: auto; background: var(--paper);",
    "  border: 3px solid #2e1a0c; box-shadow: 0 3px 0 #2e1a0c, 0 8px 18px rgb(0 0 0 / .35); }",
    ".ff-top { display: flex; align-items: center; gap: 8px; } .ff-top b { flex: 1; font: 800 20px/1 " + SERIF + "; letter-spacing: .16em; text-transform: uppercase; }",
    ".ff-dist { padding: 10px 12px; border: 1.5px solid #6b5236; border-radius: 4px; background: #f6edd6; display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }",
    ".ff-dist small { display: block; font-size: 10.5px; letter-spacing: .16em; color: var(--mute); text-transform: uppercase; } .ff-dist b { font-size: 26px; font-variant-numeric: tabular-nums; }",
    ".ff-dist em { font-style: normal; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; font-size: 12px; color: var(--red); text-align: right; }",
    ".ff-qk { font-size: 10.5px; letter-spacing: .18em; color: var(--red); text-transform: uppercase; font-weight: 700; } .ff-q { font-size: 17px; line-height: 1.3; font-weight: 700; text-wrap: balance; }",
    ".ff-trail { flex: 1; min-height: 170px; max-height: 300px; } .ff-trail svg { width: 100%; height: 100%; display: block; }",
    ".ff-hint { font-size: 11px; letter-spacing: .12em; color: var(--mute); text-transform: uppercase; text-align: center; }",
    ".ff-drop { height: 52px; border: 2.5px solid var(--red); border-radius: 0; background: transparent; color: var(--red); font: 800 17px/1 " + SERIF + "; letter-spacing: .18em; text-transform: uppercase; cursor: pointer; transition: background .12s, color .12s; }",
    ".ff-drop[data-armed] { background: var(--red); color: #fff7e8; box-shadow: 0 3px 0 #6b2416; } .ff-drop[data-armed]:active { transform: translateY(2px); box-shadow: none; }",
    ".ff-drop:disabled { border-color: #a89880; color: #a89880; background: transparent; box-shadow: none; cursor: default; }",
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
    ".ff-title { font: 800 clamp(32px, 6vw, 52px)/1 " + SERIF + "; letter-spacing: .14em; text-transform: uppercase; text-align: center; text-shadow: 3px 3px 0 rgb(181 65 44 / .35); }",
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
    mapEl.append(zoomBox);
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
      lastInput = performance.now();
      view.k = Math.max(minK(), Math.min(420, view.k));
      var hw = MW / 2 / view.k, hh = MH / 2 / view.k;
      view.cx = Math.max(-180 + hw, Math.min(180 - hw, view.cx));
      if (hw * 2 >= 360) view.cx = 0;
      // 60 S to 80 N, like the real map: further north Mercator blows up and only stretches Greenland and the Arctic
      view.cy = Math.max(-75 + hh, Math.min(140 - hh, view.cy));
      if (hh * 2 >= 215) view.cy = 32.5;
      dirty = true;
    }
    function toMap(sx, sy) { return [view.cx + (sx - MW / 2) / view.k, view.cy - (sy - MH / 2) / view.k]; }
    function toScreen(x, y) { return [MW / 2 + (x - view.cx) * view.k, MH / 2 - (y - view.cy) * view.k]; }
    function resize() {
      var w = mapEl.clientWidth, hh = mapEl.clientHeight;
      if (w < 50 || hh < 50) return;   // hidden or not laid out yet: a 1 px canvas would be stretched over the map
      var first = !MW;
      bv = null;
      MW = w; MH = hh; dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(MW * dpr); cv.height = Math.round(MH * dpr);
      if (first) fitWorld(); else clampView();
      dirty = true;
    }
    try { var ro = new ResizeObserver(resize); ro.observe(mapEl); L.off(function () { ro.disconnect(); }); } catch (e) { L.on(window, "resize", resize); }

    /*
     * Drawing. The base layer (sea, waves, ripples, coast, land, borders, graticule) is rendered once into an offscreen canvas
     * that is PAD larger than the view on every side. While you drag or zoom it is only shifted and scaled (one drawImage);
     * 140 ms after the last input it is rendered sharp again for the new view. The overlay (pins, focus, crosshair, rulers) is cheap.
     */
    var SEA = "#a3bfcb", LAND = "#efe0b9", COAST = "#4a3420", RULER = 26, PAD = 0.5;
    var base = document.createElement("canvas"), bgc = base.getContext("2d"), bv = null, lastInput = 0;
    function stale() { return !bv || bv.cx !== view.cx || bv.cy !== view.cy || bv.k !== view.k || bv.hideB !== !!mem.hideBorders || bv.w !== MW || bv.h !== MH; }
    function draw() {
      if (MW && bv && stale() && performance.now() - lastInput > 140) dirty = true;
      if (dirty && MW) { dirty = false; paint(); }
      L.frame(draw);
    }
    function gridStep(k) { return k * 10 >= 34 ? 10 : k * 30 >= 34 ? 30 : 60; }
    function renderBase() {
      var k = view.k, bw = MW * (1 + 2 * PAD), bh = MH * (1 + 2 * PAD), c = bgc;
      base.width = Math.round(bw * dpr); base.height = Math.round(bh * dpr);
      bv = { cx: view.cx, cy: view.cy, k: k, hideB: !!mem.hideBorders, w: MW, h: MH };
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = SEA; c.fillRect(0, 0, bw, bh);
      // little wave marks, fixed to the map so they move with it
      var x0 = view.cx - bw / 2 / k, x1 = view.cx + bw / 2 / k, y0 = view.cy - bh / 2 / k, y1 = view.cy + bh / 2 / k;
      var st = Math.pow(2, Math.round(Math.log(64 / k) / Math.LN2));
      c.strokeStyle = "rgba(70,100,115,.32)"; c.lineWidth = 1; c.lineCap = "round";
      c.beginPath();
      for (var gx = Math.floor(x0 / st) * st; gx <= x1; gx += st) for (var gy = Math.floor(y0 / st) * st; gy <= y1; gy += st) {
        var hsh = Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453, fr = hsh - Math.floor(hsh);
        var sx = bw / 2 + (gx + st * fr * 0.8 - view.cx) * k, sy = bh / 2 - (gy + st * ((fr * 7) % 1) * 0.8 - view.cy) * k;
        c.moveTo(sx - 4, sy); c.quadraticCurveTo(sx - 2, sy - 2.5, sx, sy); c.quadraticCurveTo(sx + 2, sy + 2.5, sx + 4, sy);
      }
      c.stroke();
      c.setTransform(dpr * k, 0, 0, -dpr * k, dpr * (bw / 2 - view.cx * k), dpr * (bh / 2 + view.cy * k));
      // graticule every 10 degrees (or 30/60 far out), dashed, under the land
      var step = gridStep(k);
      c.strokeStyle = "rgba(60,80,90,.35)"; c.lineWidth = 0.8 / k; c.setLineDash([3 / k, 4 / k]);
      c.beginPath();
      for (var lon = -180; lon <= 180; lon += step) { c.moveTo(lon, -80); c.lineTo(lon, 180); }
      for (var lat = -60; lat <= 80; lat += step) { var my = mercY(lat); c.moveTo(-180, my); c.lineTo(180, my); }
      c.stroke(); c.setLineDash([]);
      // angular light ripples around every coast: a light line, then sea over its inner part
      c.lineJoin = "miter"; c.miterLimit = 3;
      [11, 6].forEach(function (w) {
        c.strokeStyle = "rgba(226,236,238,.75)"; c.lineWidth = (w + 1.4) / k; c.stroke(M.all);
        c.strokeStyle = SEA; c.lineWidth = w / k; c.stroke(M.all);
      });
      // a thick dark coast: stroked first, then the land fill covers its inner half, so borders between countries vanish
      c.lineJoin = "round";
      c.strokeStyle = COAST; c.lineWidth = 3.4 / k; c.stroke(M.all);
      c.fillStyle = LAND; c.fill(M.all);
      // country borders always (not with "Grenzen verbergen"): a crisp thin line far out, dashed once you zoom in
      if (!bv.hideB) {
        var near = k >= minK() * 2.2;
        c.strokeStyle = near ? "rgba(74,52,32,.6)" : "rgba(74,52,32,.5)"; c.lineWidth = (near ? 0.9 : 0.6) / k;
        if (near) c.setLineDash([3 / k, 2.5 / k]);
        c.stroke(M.all); c.setLineDash([]);
      }
    }
    function paint() {
      if (!bv || (performance.now() - lastInput > 140 && stale())) renderBase();
      var k = view.k, s = k / bv.k, bw = bv.w * (1 + 2 * PAD), bh = bv.h * (1 + 2 * PAD);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = SEA; g.fillRect(0, 0, MW, MH);
      var ox = MW / 2 + (bv.cx - view.cx) * k - bw / 2 * s, oy = MH / 2 - (bv.cy - view.cy) * k - bh / 2 * s;
      if (s === 1) { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(base, Math.round(ox * dpr), Math.round(oy * dpr)); g.setTransform(dpr, 0, 0, dpr, 0, 0); }
      else g.drawImage(base, ox, oy, bw * s, bh * s);
      // the chosen country, green or red
      if (focus) {
        g.setTransform(dpr * k, 0, 0, -dpr * k, dpr * (MW / 2 - view.cx * k), dpr * (MH / 2 + view.cy * k));
        g.fillStyle = focus.good ? "#cfe0a8" : "#eab4a0"; g.fill(focus.f.path, "evenodd");
        g.strokeStyle = focus.good ? "#2f6a2a" : "#a3321f"; g.lineWidth = 2.4 / k; g.stroke(focus.f.path);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      // small islands and microstates get a ring, so they can be found
      M.feats.forEach(function (f) {
        var b = f.bb;
        if ((b[2] - b[0]) * k > 5 || (b[3] - b[1]) * k > 5) return;
        var p = toScreen((b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
        if (p[0] < -10 || p[0] > MW + 10 || p[1] < -10 || p[1] > MH + 10) return;
        var on = focus && focus.f === f;
        g.beginPath(); g.arc(p[0], p[1], 3.2, 0, Math.PI * 2);
        g.fillStyle = on ? (focus.good ? "#cfe0a8" : "#eab4a0") : LAND; g.fill();
        g.strokeStyle = on ? (focus.good ? "#2f6a2a" : "#a3321f") : COAST; g.lineWidth = on ? 2 : 1.2; g.stroke();
      });
      rulers();
      pins.forEach(function (p) { if (p.x != null) drawPin(p.x, p.y, p.g.c, 0.8); });
      if (pin) { crosshair(pin[0], pin[1]); drawPin(pin[0], pin[1], "#c8321e", 1); }
    }
    function mercY(lat) { return 180 / Math.PI * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); }
    function latOf(my) { return (2 * Math.atan(Math.exp(my * Math.PI / 180)) - Math.PI / 2) * 180 / Math.PI; }
    function fmtLat(lat) { return Math.abs(lat).toFixed(1) + "°" + (lat < 0 ? "Z" : "N"); }
    function fmtLon(lon) { return Math.abs(lon).toFixed(1) + "°" + (lon < 0 ? "W" : "O"); }
    /** The ruler frame on the left and at the bottom, with a label per graticule line. */
    function rulers() {
      var step = gridStep(view.k), i, p;
      g.fillStyle = "#eadbb6"; g.fillRect(0, 0, RULER, MH); g.fillRect(0, MH - RULER, MW, RULER);
      g.fillStyle = COAST; g.fillRect(RULER - 1.5, 0, 1.5, MH - RULER); g.fillRect(RULER, MH - RULER, MW - RULER, 1.5);
      g.font = "700 9.5px " + MONO; g.fillStyle = "#5a4630"; g.strokeStyle = "#5a4630"; g.lineWidth = 1;
      g.textAlign = "center"; g.textBaseline = "middle";
      for (i = -180; i <= 180; i += step) {
        p = toScreen(i, 0)[0];
        if (p < RULER + 14 || p > MW - 14) continue;
        g.beginPath(); g.moveTo(p, MH - RULER); g.lineTo(p, MH - RULER + 5); g.stroke();
        g.fillText(Math.abs(i) + "°" + (i < 0 ? "W" : i > 0 ? "O" : ""), p, MH - RULER / 2 + 2);
      }
      for (i = -60; i <= 80; i += step) {
        p = toScreen(0, mercY(i))[1];
        if (p < 12 || p > MH - RULER - 10) continue;
        g.beginPath(); g.moveTo(RULER, p); g.lineTo(RULER - 5, p); g.stroke();
        g.save(); g.translate(RULER / 2 - 1, p); g.rotate(-Math.PI / 2); g.fillText(Math.abs(i) + "°" + (i < 0 ? "Z" : i > 0 ? "N" : ""), 0, 0); g.restore();
      }
      g.fillStyle = "#eadbb6"; g.fillRect(0, MH - RULER, RULER, RULER);
      g.textBaseline = "alphabetic";
    }
    /** Dashed lines from the pin to both rulers, with its latitude and longitude in a tag. */
    function crosshair(x, y) {
      var p = toScreen(x, y);
      g.strokeStyle = "rgba(200,50,30,.8)"; g.lineWidth = 1.2; g.setLineDash([5, 4]);
      g.beginPath(); g.moveTo(RULER, p[1]); g.lineTo(p[0], p[1]); g.moveTo(p[0], p[1]); g.lineTo(p[0], MH - RULER); g.stroke(); g.setLineDash([]);
      g.font = "700 10px " + MONO; g.textBaseline = "middle"; g.textAlign = "center";
      function tag(tx, ty, t, rot) {
        var w = g.measureText(t).width + 10;
        g.save(); g.translate(tx, ty); if (rot) g.rotate(-Math.PI / 2);
        g.fillStyle = "#c8321e"; g.fillRect(-w / 2, -8, w, 16); g.fillStyle = "#fff7e8"; g.fillText(t, 0, 1); g.restore();
      }
      if (p[1] > 10 && p[1] < MH - RULER) tag(RULER / 2, Math.max(36, Math.min(MH - RULER - 36, p[1])), fmtLat(latOf(y)), true);
      if (p[0] > RULER && p[0] < MW) tag(Math.max(RULER + 36, Math.min(MW - 36, p[0])), MH - RULER / 2, fmtLon(x));
      g.textBaseline = "alphabetic";
    }
    /** A map-marker pin; its tip is the exact point. */
    function drawPin(x, y, color, a) {
      var p = toScreen(x, y), px = p[0], py = p[1];
      g.globalAlpha = a;
      g.fillStyle = "rgba(40,25,10,.3)"; g.beginPath(); g.ellipse(px + 2, py, 6, 2.2, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(px, py); g.bezierCurveTo(px - 3, py - 8, px - 10, py - 13, px - 10, py - 21);
      g.arc(px, py - 21, 10, Math.PI, 0); g.bezierCurveTo(px + 10, py - 13, px + 3, py - 8, px, py); g.closePath();
      g.fillStyle = color; g.fill(); g.strokeStyle = "#3b2414"; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = "#fff7e8"; g.beginPath(); g.arc(px, py - 21, 3.6, 0, Math.PI * 2); g.fill();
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
      drop.toggleAttribute("data-armed", !!pinFeat);
      paintRead();
      dirty = true;
    }
    function paintRead() {
      read.textContent = "";
      read.appendChild(h("small", null, "PIN"));
      if (!pin) { read.append("—"); return; }
      if (!pinFeat) { read.append("zee"); return; }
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
    sideEl.append(top, dist, qk, qt, read, trail, clock, hint, drop);
    bMenu.addEventListener("click", settings);
    bHelp.addEventListener("click", howTo);
    drop.addEventListener("click", dropPin);

    function trailSvg() {
      var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), INK = "#4a3420";
      s.setAttribute("viewBox", "0 0 200 300");
      s.setAttribute("preserveAspectRatio", "xMidYMid meet");
      function el(tag, at, parent) { var e = document.createElementNS(NS, tag); for (var k2 in at) e.setAttribute(k2, at[k2]); (parent || s).appendChild(e); return e; }
      el("rect", { x: 3, y: 3, width: 194, height: 294, fill: "#f3e6c4", stroke: INK, "stroke-width": 1.5 });
      el("rect", { x: 8, y: 8, width: 184, height: 284, fill: "none", stroke: INK, "stroke-width": 0.6, "stroke-dasharray": "2 3" });
      // scenery per zone, from the bottom (Het Woud) to the top (De Rand)
      var deco = "";
      [[30, 262], [46, 274], [150, 268], [166, 252], [24, 240]].forEach(function (p) { deco += '<path d="M' + p[0] + " " + (p[1] - 12) + "l6 12h-12z" + '" fill="#6f8a4e" stroke="' + INK + '" stroke-width=".8"/><path d="M' + p[0] + " " + p[1] + "v4" + '" stroke="' + INK + '"/>'; });
      [[150, 208], [164, 214], [30, 196], [44, 204], [160, 190]].forEach(function (p) { deco += '<path d="M' + p[0] + " " + p[1] + "l2 -5m2 5l2 -6m2 6l2 -4" + '" stroke="#8a7a3e" stroke-width="1" fill="none"/>'; });
      [[22, 160, 16], [40, 150, 12], [160, 150, 18], [176, 160, 12], [150, 130, 10]].forEach(function (p) { deco += '<path d="M' + (p[0] - p[2]) + " " + p[1] + "L" + p[0] + " " + (p[1] - p[2] * 1.3) + "L" + (p[0] + p[2]) + " " + p[1] + 'Z" fill="#c9b48a" stroke="' + INK + '" stroke-width="1"/><path d="M' + (p[0] - p[2] * 0.32) + " " + (p[1] - p[2] * 0.88) + "L" + p[0] + " " + (p[1] - p[2] * 1.3) + "L" + (p[0] + p[2] * 0.32) + " " + (p[1] - p[2] * 0.88) + 'Z" fill="#fff"/>'; });
      [[150, 92], [34, 80], [164, 70]].forEach(function (p) { deco += '<path d="M' + p[0] + " " + p[1] + "l8 -6l10 3l-3 6z" + '" fill="#e6f0f2" stroke="' + INK + '" stroke-width=".8"/>'; });
      [[40, 40, 14], [160, 34, 16], [100, 30, 10]].forEach(function (p) { deco += '<path d="M' + (p[0] - p[2]) + " " + p[1] + "L" + p[0] + " " + (p[1] - p[2] * 1.4) + "L" + (p[0] + p[2]) + " " + p[1] + 'Z" fill="#e6f0f2" stroke="' + INK + '" stroke-width="1"/>'; });
      var g2 = el("g", { opacity: ".9" });
      g2.innerHTML = deco;
      var d = "M100 288 C 40 270, 40 240, 95 228 S 170 200, 120 176 S 30 150, 80 122 S 175 100, 128 74 S 50 48, 100 14";
      var path = el("path", { d: d, fill: "none", stroke: INK, "stroke-width": 2, "stroke-dasharray": "1 5", "stroke-linecap": "round" });
      var done = el("path", { d: d, fill: "none", stroke: "#b5412c", "stroke-width": 3, "stroke-linecap": "round" });
      trail.textContent = "";
      trail.appendChild(s);
      var len = path.getTotalLength ? path.getTotalLength() : 0;
      done.setAttribute("stroke-dasharray", len + " " + len);
      done.setAttribute("stroke-dashoffset", String(len * (1 - Math.min(1, km / 500))));
      done.style.transition = P.calm() ? "none" : "stroke-dashoffset 1s ease";
      if (len) {
        ZONES.concat([[500, "Doel"]]).forEach(function (z) {
          var p = path.getPointAtLength(len * z[0] / 500), right = p.x < 100, reached = km >= z[0];
          var t = el("text", { x: p.x + (right ? 9 : -9), y: p.y + 3.5, "font-size": 9, "font-family": MONO, "font-weight": reached ? 800 : 600, "letter-spacing": 1,
            fill: reached ? "#b5412c" : "#7a6650", "text-anchor": right ? "start" : "end" });
          t.textContent = z[1].toUpperCase() + (z[0] ? " " + z[0] : "");
          el("circle", { cx: p.x, cy: p.y, r: 3.2, fill: reached ? "#b5412c" : "#f3e6c4", stroke: INK, "stroke-width": 1.2 });
        });
        var me = path.getPointAtLength(len * Math.min(1, km / 500));
        el("path", { d: "M" + (me.x - 7) + " " + (me.y - 2) + "L" + me.x + " " + (me.y - 12) + "L" + (me.x + 7) + " " + (me.y - 2) + "Z", fill: "#b5412c", stroke: INK, "stroke-width": 1.2 });
      }
    }
    function paintSide() {
      distKm.textContent = km + " km" + (stars ? " " + "★".repeat(stars) : "");
      distZone.textContent = zone(km)[1].toUpperCase();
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
      // a flight route over the sheet: a dashed arc between two pins, a little plane flying it (still when motion is reduced)
      var route = h("div");
      route.innerHTML = '<svg viewBox="0 0 260 58" width="100%" style="display:block;max-width:300px;margin:0 auto -4px" aria-hidden="true">' +
        '<path id="ffRoute" d="M16 48 Q130 -12 244 42" fill="none" stroke="#9a2f22" stroke-width="1.6" stroke-dasharray="4 4" opacity=".75"/>' +
        '<g fill="#9a2f22"><circle cx="16" cy="44" r="4"/><path d="M12.5 45.5L16 53l3.5-7.5z"/><circle cx="244" cy="38" r="4"/><path d="M240.5 39.5L244 47l3.5-7.5z"/></g>' +
        '<g fill="#4a3420"><path d="M-8 0L6-1.6 10 0 6 1.6ZM-1-1.2-5-8h3l5 6.8ZM-1 1.2-5 8h3l5-6.8ZM-6-.6-9-4h1.5l3 3.2ZM-6 .6-9 4h1.5l3-3.2Z"/>' +
        (P.calm() ? '<animateMotion dur="1s" fill="freeze" keyPoints=".35;.35" keyTimes="0;1" rotate="auto"><mpath href="#ffRoute"/></animateMotion>'
          : '<animateMotion dur="6s" repeatCount="indefinite" rotate="auto"><mpath href="#ffRoute"/></animateMotion>') + "</g></svg>";
      sh.append(route, h("div", "ff-title", "Farflung"), h("div", "ff-tag", "— de eindeloze expeditie —"), h("p", null, "Prik landen op een oude kaart zonder namen. Hoe zeldzamer je antwoord, hoe verder je reist."), facts, row);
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
      hint.textContent = "tik = pin · spatie / enter = zetten";
      drop.disabled = false; drop.removeAttribute("data-armed"); drop.textContent = "Pin zetten";
      root.querySelectorAll(".ff-ticket").forEach(function (e) { e.remove(); });
      paintSide(); paintRead();
      animateTo(view.cx, view.cy, Math.max(minK(), Math.min(view.k, minK() * 1.4)), 500);
      dirty = true;
      clock.textContent = mem.clock ? "" : "GEEN KLOK · NEEM JE TIJD";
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
      drop.disabled = true; drop.removeAttribute("data-armed");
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
