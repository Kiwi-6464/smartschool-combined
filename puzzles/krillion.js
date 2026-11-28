/**
 * Smartschool Combined — Krillion for the Arcade: window.sscHubGames.krillion(stage, side, api).
 * A pixel-art ocean dive: 7 prompts, 25 seconds each; every accepted answer sinks the krill deeper, rarer answers sink further
 * (1 point = 10 m). Answers are checked against closed lists per prompt (puzzles/krillion-data.js):
 *   an answer that is not on the list gets "geen echo" and you keep typing; a near miss is swapped for the right spelling and must be
 *   sent again to count; when the clock runs out before an answer landed, the prompt scores 0 ("Niets geland").
 * Endless mode: prompts keep coming, three air tanks, Plankton / Te slim / nothing landed costs a tank.
 * Own code, own Dutch prompts and pixel art; the rules and the look follow the original game.
 */
(function () {
  "use strict";
  window.sscHubGames = window.sscHubGames || {};
  if (window.sscHubGames.krillion) return;
  var P = window.sscPz, h = P.h, btn = P.btn;

  /* ---------------------------------------------------------------- rules */
  var TIERS = {
    p: { n: "Plankton", pts: 10, c: "#a9bfd6", e: "⬜", f: "Het antwoord dat iedereen eerst roept." },
    x: { n: "Te slim", pts: 15, c: "#ff6b6b", e: "🟥", f: "Je herhaalde gewoon het woord uit de vraag." },
    u: { n: "Onontgonnen", pts: 25, c: "#b48cff", e: "🟪", f: "Geldig, maar hier is nog niemand gaan kijken." },
    s: { n: "Schoolvis", pts: 30, c: "#4fc3f7", e: "🟦", f: "Je zwemt netjes mee met de school." },
    r: { n: "Zeldzaam", pts: 60, c: "#5ef0a0", e: "🟩", f: "Weinig mensen denken hieraan." },
    d: { n: "Diepzee", pts: 90, c: "#ffd54f", e: "🟨", f: "Bijna niemand komt zo diep." },
    k: { n: "Eén op een Krillion", pts: 120, c: "#ff5fd2", e: "🌟", f: "Een parel uit de diepste trog." },
    m: { n: "Niets geland", pts: 0, c: "#6b7a90", e: "⬛", f: "De tijd was op voor er een antwoord landde." },
  };
  var LINES = ["p", "x", "u", "s", "r", "d", "k"];   // the tier lines under every prompt, from shallow to deep
  var STOP = ["de", "het", "een", "the", "a", "an", "van", "of"];
  function key(s) { return P.norm(s).replace(/ /g, ""); }
  /** Lookup per prompt: map key -> { t, name }, the keys, and the "too clever" words. */
  function index(p) {
    if (p._i) return p._i;
    var map = {}, list = [], x = {};
    ["p", "s", "r", "d", "k", "u"].forEach(function (t) {
      String(p[t] || "").split(",").forEach(function (entry) {
        var names = entry.split("/").map(function (s) { return s.trim(); }).filter(Boolean);
        names.forEach(function (nm) { var k = key(nm); if (k && !map[k]) { map[k] = { t: t, name: names[0] }; list.push(k); } });
      });
    });
    String(p.x || "").split(",").forEach(function (w) { var k = key(w); if (k) x[k] = 1; });
    return (p._i = { map: map, list: list, x: x });
  }
  /** The forms we also try: plurals and doubled consonants ("appels", "aardbeien", "katten"). */
  function forms(k) {
    var f = [k];
    if (k.length > 4 && /en$/.test(k)) f.push(k.slice(0, -2));
    if (k.length > 5 && /(.)\1en$/.test(k)) f.push(k.slice(0, -3));
    if (k.length > 3 && /s$/.test(k)) f.push(k.slice(0, -1));
    if (k.length > 5 && /eren$/.test(k)) f.push(k.slice(0, -4));
    return f;
  }
  /** Edit distance with swapped neighbours counted as one edit. */
  function dist(a, b) {
    var m = a.length, n = b.length, d = [], i, j;
    for (i = 0; i <= m; i++) { d[i] = [i]; }
    for (j = 0; j <= n; j++) d[0][j] = j;
    for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) {
      var c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[m][n];
  }
  /**
   * Judge one answer: { kind: "hit", t, name } | { kind: "typo", t, name } (the right spelling, to be confirmed) | { kind: "none" } | { kind: "empty" }.
   * Extra words from the prompt are ignored ("goudakaas" no, but "gouda kaas" -> gouda). The prompt word itself is "Te slim".
   */
  function judge(p, text) {
    var I = index(p), n = P.norm(text);
    if (!n) return { kind: "empty" };
    var words = n.split(" "), cands = [n];
    var kept = words.filter(function (w) { return !I.x[key(w)] && STOP.indexOf(w) < 0; });
    if (kept.length && kept.length < words.length) cands.push(kept.join(" "));
    for (var c = 0; c < cands.length; c++) {
      var fs = forms(key(cands[c]));
      for (var f = 0; f < fs.length; f++) if (I.map[fs[f]]) return { kind: "hit", t: I.map[fs[f]].t, name: I.map[fs[f]].name };
    }
    var whole = forms(key(n));
    for (var w = 0; w < whole.length; w++) if (I.x[whole[w]]) return { kind: "hit", t: "x", name: text.trim() };
    if (!kept.length) return words.some(function (w) { return I.x[key(w)]; }) ? { kind: "hit", t: "x", name: text.trim() } : { kind: "none" };
    var k = key(cands[cands.length - 1]), lim = k.length >= 8 ? 2 : k.length >= 4 ? 1 : 0, best = null, bd = 9;
    if (lim) I.list.forEach(function (o) {
      if (Math.abs(o.length - k.length) > lim) return;
      var dd = dist(k, o);
      if (dd <= lim && dd < bd) { bd = dd; best = o; }
    });
    if (best) return { kind: "typo", t: I.map[best].t, name: I.map[best].name };
    return { kind: "none" };
  }
  function cap(s) { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); }
  function rating(score) { return score >= 450 ? "k" : score >= 351 ? "d" : score >= 251 ? "r" : score >= 151 ? "s" : "p"; }

  /* ---------------------------------------------------------------- pixel art */
  var PXM = 2;            // css pixels per metre in the scene
  var S = 4;              // css pixels per art pixel
  var EYE = 0.42;         // the krill's height on screen (share of the height)
  var SPR = {
    // the small one rides on the boat; under water the big one swims (two leg frames)
    krillBoat: ["....rrrr...", "..rrrrrrrr.", ".rrrrrrrrkr", "rrRrrrrrrrr", "r..r.r.r.r.", "..r.r.r.r.."],
    krill: ["......................AA", "...................AAA..", "........RRRRRRRR..A.....", "......RRrrrrrrrrRA......", "....RRrrrrrrrrrrrrRAAAA.", "...RrrrrrrrrrrrrrrrWk...", "..RrrDrrrDrrrDrrrrrkkr..", ".DrrrrDrrrDrrrDrrrrrr...", "DD.DDDDDDDDDDDDDDDD.....", "D...L.L.L.L.L.L.L.LL....", "...L.L.L.L.L.L.L........"],
    krill2: ["......................AA", "...................AAA..", "........RRRRRRRR..A.....", "......RRrrrrrrrrRA......", "....RRrrrrrrrrrrrrRAAAA.", "...RrrrrrrrrrrrrrrrWk...", "..RrrDrrrDrrrDrrrrrkkr..", ".DrrrrDrrrDrrrDrrrrrr...", "DD.DDDDDDDDDDDDDDDD.....", "D..L.L.L.L.L.L.L.L.L....", "....L.L.L.L.L.L.L......."],
    boat: ["..........m.............", "..........mff...........", "..........mfff..........", "..........mffff.........", "..........m.............",
      "bbbbbbbbbbbbbbbbbbbbbbbb", ".bwwwwwwwwwwwwwwwwwwwwb.", "..bbbbbbbbbbbbbbbbbbbb..", "...bbbbbbbbbbbbbbbbbb..."],
    fish: ["o..oooo..", "ooooooooo", "ooooooooko", "ooooooooo", "o..oooo.."],
    tiny: [".oo.o", "ooooo", ".oo.o"],
    jelly: [".jjjjj.", "jjJjjjj", "jjjjjjj", "j.j.j.j", "j.j.j.j", ".j...j."],
    angler: ["......l...", ".....a....", "..aaaaa...", ".aaaaaaaa.", "aaaaaaaaka", ".aawawaaa.", "..aaaaa..."],
    cloud: ["...wwww....", ".wwwwwwww..", "wwwwwwwwwww", ".wwwwwwwww."],
    // a whale far off in the twilight zone and a squid in the deep (own sprites, facing right like the fish)
    whale: [".......vvvvvvvvv..........", "....vvvvvvvvvvvvvvvv......", "..vvvvvvvvvvvvvvvvvvvvv...", "vvvvvvvvvvvvvvvvvvvvkvvvv.",
      ".vvvvvvvvvvvvvvvvvvvvvvvvv", "..vvvvvvvvvggggggggggggggg.", "..vv.vvvv....gggggggggg...", ".vv...vv.................."],
    squid: ["..sss..", ".sssss.", ".sssss.", ".sksks.", ".sssss.", "s.s.s.s", "s.s.s.s", ".s...s.", "s.....s"],
  };
  var PAL = { r: "#e8434b", R: "#ff8a8f", k: "#111", m: "#6b4a2b", f: "#e8434b", b: "#5a3a22", w: "#f4f4f4", o: "#f2b134", j: "#ff8fd6", J: "#ffd1f0",
    a: "#3b4a6b", l: "#fff27a", v: "#22406a", g: "#5d84b3", s: "#c2416b",
    D: "#a8283a", A: "#ff9aa2", L: "#ff7f8a", W: "#fff" };
  function sprite(g, rows, x, y, flip, pal) {
    pal = pal || PAL;
    for (var r = 0; r < rows.length; r++) for (var c = 0; c < rows[r].length; c++) {
      var ch = rows[r][c];
      if (ch === "." || ch === " ") continue;
      g.fillStyle = pal[ch] || ch;
      g.fillRect(Math.round(x + (flip ? rows[r].length - 1 - c : c)), Math.round(y + r), 1, 1);
    }
  }
  var STOPS = [[0, [58, 150, 214]], [150, [30, 96, 170]], [600, [18, 52, 110]], [1500, [10, 28, 70]], [4000, [6, 13, 38]], [8500, [2, 3, 12]]];
  function waterColor(d) {
    for (var i = 1; i < STOPS.length; i++) if (d <= STOPS[i][0]) {
      var a = STOPS[i - 1], b = STOPS[i], k = (d - a[0]) / (b[0] - a[0]);
      return "rgb(" + [0, 1, 2].map(function (j) { return Math.round(a[1][j] + (b[1][j] - a[1][j]) * k); }).join(",") + ")";
    }
    return "rgb(2,3,12)";
  }
  var ZONES = [[0, "oppervlak"], [70, "het licht begint te vervagen"], [150, "diepste koraalriffen"], [200, "hier stopt het meeste zonlicht"],
    [1000, "de schemerzone eindigt: geen zonlicht meer"], [3800, "gemiddelde diepte van de oceaan"], [4000, "de abyssale vlakte"], [6000, "de trog"], [8000, "dieper dan de meeste duikboten"]];

  /* ---------------------------------------------------------------- look */
  var PX = "'Cascadia Mono', Consolas, 'Lucida Console', ui-monospace, Menlo, monospace";
  var CSS = [
    ".kr { --pink: #ff4f8b; --navy: #0d1838; --ink: #eaf4ff; --pzm-bg: #0d1838; --pzm-ink: #eaf4ff; position: relative; flex: 1; min-height: max(560px, calc(100vh - 190px));",
    "  overflow: hidden; border-radius: 14px; background: #0b1534; color: var(--ink); font: 700 14px/1.35 " + PX + "; user-select: none; isolation: isolate; }",
    ".kr *, .kr *::before, .kr *::after { box-sizing: border-box; } .kr [hidden] { display: none !important; }",
    ".kr::after { content: ''; position: absolute; inset: 0; z-index: 3; pointer-events: none; background: radial-gradient(ellipse 75% 70% at 50% 45%, transparent 55%, rgb(0 4 20 / .45)); }",
    ".kr-cv { position: absolute; inset: 0; width: 100%; height: 100%; image-rendering: pixelated; z-index: 0; }",
    ".kr-world { position: absolute; left: 0; right: 0; top: " + EYE * 100 + "%; height: 0; z-index: 1; pointer-events: none; will-change: transform; }",
    ".kr-mk { position: absolute; right: 0; display: flex; align-items: center; gap: 6px; transform: translateY(-50%); font-size: 11px; color: rgb(234 244 255 / .55); }",
    ".kr-mk::after { content: ''; width: 10px; height: 2px; background: currentColor; } .kr-mk--z { right: 18px; font-size: 10.5px; color: rgb(234 244 255 / .4); text-transform: uppercase; letter-spacing: .06em; }",
    ".kr-mk--z::after { display: none; }",
    ".kr-tl { position: absolute; left: 0; right: 60px; height: 0; border-top: 2px dashed var(--c); opacity: .75; transition: opacity .3s; }",
    ".kr-tl span { position: absolute; left: 10px; top: -20px; font-size: 11px; color: var(--c); letter-spacing: .08em; text-transform: uppercase; text-shadow: 0 2px 0 rgb(0 0 0 / .5); }",
    ".kr-tl[data-hit] { opacity: 1; border-top-style: solid; } .kr-tl[data-hit] span { font-size: 13px; }",
    ".kr-you { position: absolute; right: 64px; top: " + EYE * 100 + "%; z-index: 2; transform: translateY(-50%); font-size: 11px; color: var(--pink); pointer-events: none; }",
    /* top HUD */
    ".kr-hud { position: absolute; left: 12px; right: 12px; top: 12px; z-index: 5; display: grid; grid-template-columns: auto 1fr auto; align-items: start; gap: 10px; }",
    ".kr-box { min-width: 96px; padding: 6px 10px 7px; background: rgb(8 14 36 / .82); box-shadow: inset 0 3px 0 rgb(255 255 255 / .08), 0 0 0 3px #1c2d5c, 4px 4px 0 3px rgb(0 0 0 / .35); }",
    ".kr-box small { display: block; font-size: 10px; letter-spacing: .14em; color: rgb(234 244 255 / .6); } .kr-box b { font-size: 20px; font-variant-numeric: tabular-nums; }",
    ".kr-mid { justify-self: center; text-align: center; padding-top: 4px; } .kr-mid small { display: block; font-size: 10px; letter-spacing: .14em; color: rgb(234 244 255 / .7); margin-top: 6px; }",
    ".kr-sq { display: flex; gap: 6px; justify-content: center; } .kr-sq i { width: 16px; height: 16px; background: rgb(8 14 36 / .7); box-shadow: 0 0 0 2px #2a3d70; }",
    ".kr-sq i[data-now] { box-shadow: 0 0 0 2px var(--pink); animation: kr-blink 1s steps(2) infinite; } @keyframes kr-blink { 50% { box-shadow: 0 0 0 2px #2a3d70; } }",
    ".kr-tanks { display: flex; gap: 6px; justify-content: center; font-size: 18px; } .kr-tanks i { font-style: normal; } .kr-tanks i[data-off] { opacity: .2; filter: grayscale(1); }",
    /* panels */
    ".kr-center { position: absolute; inset: 0; z-index: 4; display: grid; place-items: center; padding: 84px 14px 96px; pointer-events: none; }",
    ".kr-center > * { pointer-events: auto; } .kr-card--q { align-self: start; } .kr-card--land { align-self: end; }",
    ".kr-card { width: min(560px, 100%); padding: 18px 20px 20px; background: linear-gradient(rgb(22 38 84 / .96), rgb(11 20 48 / .96)); box-shadow: inset 0 3px 0 rgb(255 255 255 / .1), inset 0 -3px 0 rgb(0 0 0 / .25), 0 0 0 3px #22366b, 0 0 0 6px #0a1230, 8px 8px 0 4px rgb(0 0 0 / .35); text-align: center; animation: kr-in .25s steps(5) both; }",
    "@keyframes kr-in { from { transform: translateY(14px); opacity: 0; } }",
    ".kr-kick { font-size: 12px; letter-spacing: .16em; color: var(--pink); } .kr-q { margin: 10px 0 12px; font-size: clamp(20px, 3.4vw, 30px); line-height: 1.15; text-wrap: balance; text-shadow: 3px 3px 0 rgb(0 0 0 / .45); }",
    ".kr-hint { font-size: 11px; letter-spacing: .12em; color: rgb(234 244 255 / .55); }",
    ".kr-count { margin-top: 12px; font-size: 13px; letter-spacing: .1em; color: rgb(234 244 255 / .75); } .kr-count b { color: var(--pink); font-size: 18px; }",
    ".kr-tier { font-size: clamp(24px, 4.4vw, 38px); letter-spacing: .06em; color: var(--c); text-shadow: 3px 3px 0 rgb(0 0 0 / .45); text-transform: uppercase; }",
    ".kr-ans { margin: 6px 0 4px; font-size: 20px; } .kr-pts { font-size: 13px; letter-spacing: .1em; color: var(--c); } .kr-fl { margin: 10px 0 14px; font-weight: 400; color: rgb(234 244 255 / .75); }",
    ".kr-b { height: 46px; padding: 0 22px; border: 0; background: var(--pink); color: #fff; font: 700 15px/1 " + PX + "; letter-spacing: .1em; text-transform: uppercase; cursor: pointer;",
    "  box-shadow: inset -3px -3px 0 rgb(0 0 0 / .25), 3px 3px 0 rgb(0 0 0 / .45); }",
    ".kr-b:hover { filter: brightness(1.08); } .kr-b:active { transform: translate(2px, 2px); box-shadow: inset -3px -3px 0 rgb(0 0 0 / .25); }",
    ".kr-b--alt { background: #1f3b7a; } .kr-b--ghost { background: rgb(8 14 36 / .7); box-shadow: 0 0 0 2px #2a3d70; }",
    ".kr-b:focus-visible, .kr-ic:focus-visible, .kr-in:focus-visible, .kr-seg button:focus-visible { outline: 3px solid #ffd54f; outline-offset: 2px; }",
    /* bottom answer bar */
    ".kr-bar { position: absolute; left: 50%; bottom: 14px; z-index: 6; width: min(620px, calc(100% - 24px)); transform: translateX(-50%); display: flex; gap: 10px; align-items: center;",
    "  padding: 10px; background: rgb(8 14 36 / .9); box-shadow: 0 0 0 3px #22366b, 5px 5px 0 3px rgb(0 0 0 / .4); }",
    ".kr-ring { position: relative; flex: none; width: 46px; height: 46px; } .kr-ring svg { width: 100%; height: 100%; transform: rotate(-90deg); }",
    ".kr-ring b { position: absolute; inset: 0; display: grid; place-items: center; font-size: 15px; } .kr-ring[data-low] b { color: #ff6b6b; }",
    ".kr-in { flex: 1; min-width: 0; height: 46px; padding: 0 12px; border: 0; background: #0a1230; color: var(--ink); font: 700 17px/1 " + PX + "; box-shadow: inset 0 0 0 2px #2a3d70; }",
    ".kr-in::placeholder { color: rgb(234 244 255 / .4); } .kr-in:focus { outline: none; box-shadow: inset 0 0 0 2px var(--pink); } .kr-in:disabled { opacity: .55; }",
    ".kr-in[data-bad] { animation: kr-shake .35s steps(6); box-shadow: inset 0 0 0 2px #ff6b6b; } @keyframes kr-shake { 25% { transform: translateX(-5px); } 75% { transform: translateX(5px); } }",
    ".kr-msg { position: absolute; left: 50%; bottom: 92px; z-index: 6; transform: translateX(-50%); padding: 7px 12px; background: rgb(8 14 36 / .92); box-shadow: 0 0 0 2px #2a3d70;",
    "  font-size: 13px; white-space: nowrap; max-width: calc(100% - 24px); overflow: hidden; text-overflow: ellipsis; }",
    ".kr-msg[data-k=none] { color: #ff9a9a; } .kr-msg[data-k=typo] { color: #ffd54f; }",
    ".kr-float { position: absolute; left: 50%; top: " + EYE * 100 + "%; z-index: 3; transform: translate(-50%, -150%); padding: 4px 10px; background: rgb(8 14 36 / .85); box-shadow: 0 0 0 2px var(--c);",
    "  color: var(--c); font-size: 14px; white-space: nowrap; pointer-events: none; }",
    /* start screen */
    ".kr-title { font-size: clamp(40px, 8vw, 74px); line-height: 1; letter-spacing: .06em; color: #fff; text-shadow: -4px 0 0 rgb(255 60 90 / .85), 4px 0 0 rgb(40 220 255 / .85), 0 6px 0 rgb(0 0 0 / .35); }",
    ".kr-start { text-align: center; display: flex; flex-direction: column; align-items: center; gap: 10px; margin-top: -150px; }",
    ".kr-tag { font-size: 13px; letter-spacing: .3em; color: #1c3d73; } .kr-sub { font-size: 13px; color: #1c3d73; font-weight: 700; max-width: 440px; }",
    ".kr-btns { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; margin-top: 6px; }",
    ".kr-chips { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; } .kr-chips span { padding: 4px 9px; background: rgb(255 255 255 / .55); color: #1c3d73; font-size: 11px; letter-spacing: .1em; box-shadow: 0 0 0 2px #1c3d73; }",
    ".kr-icons { position: absolute; top: 12px; right: 12px; z-index: 7; display: flex; gap: 8px; }",
    ".kr-ic { width: 40px; height: 40px; border: 0; display: grid; place-items: center; background: rgb(8 14 36 / .75); color: var(--ink); font: 700 18px/1 " + PX + "; cursor: pointer; box-shadow: 0 0 0 2px #2a3d70; }",
    ".kr-ic[data-sky] { background: rgb(255 255 255 / .6); color: #1c3d73; box-shadow: 0 0 0 2px #1c3d73; }",
    ".kr-up { position: absolute; left: 12px; bottom: 96px; z-index: 6; }",
    /* results */
    ".kr-res { width: min(640px, 100%); max-height: 100%; overflow: auto; text-align: left; scrollbar-width: thin; scrollbar-color: #2a3d70 transparent; }",
    ".kr-res .kr-title { font-size: clamp(28px, 5vw, 44px); text-align: center; }",
    ".kr-big { display: flex; justify-content: center; gap: 22px; margin: 10px 0 4px; text-align: center; } .kr-big b { display: block; font-size: 40px; line-height: 1; } .kr-big small { font-size: 10px; letter-spacing: .14em; color: rgb(234 244 255 / .6); }",
    ".kr-rate { text-align: center; color: var(--c); letter-spacing: .1em; text-transform: uppercase; margin-bottom: 12px; }",
    ".kr-log { display: grid; gap: 4px; margin: 10px 0; } .kr-log div { display: grid; grid-template-columns: 1fr auto auto; gap: 10px; align-items: baseline; padding: 6px 8px; background: rgb(255 255 255 / .04); border-left: 4px solid var(--c); }",
    ".kr-log small { display: block; font-weight: 400; font-size: 11px; color: rgb(234 244 255 / .55); } .kr-log em { font-style: normal; color: var(--c); font-size: 12px; } .kr-log i { font-style: normal; font-size: 12px; color: rgb(234 244 255 / .6); }",
    ".kr-h { font-size: 11px; letter-spacing: .16em; color: rgb(234 244 255 / .6); margin: 14px 0 6px; }",
    ".kr-chart { width: 100%; height: 90px; display: block; background: rgb(255 255 255 / .03); }",
    ".kr-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; text-align: center; margin-top: 10px; } .kr-stats b { display: block; font-size: 22px; } .kr-stats small { font-size: 10px; letter-spacing: .12em; color: rgb(234 244 255 / .6); }",
    ".kr-cmp { text-align: center; font-weight: 400; color: rgb(234 244 255 / .75); margin-top: 6px; }",
    /* dialogs */
    ".kr .pzm-box { border-radius: 0; box-shadow: 0 0 0 3px #22366b, 6px 6px 0 3px rgb(0 0 0 / .45); font-family: " + PX + "; }",
    ".kr .pzm-box p { font-weight: 400; margin: 6px 0; } .kr-tt { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; margin: 10px 0; } .kr-tt span { color: var(--c); }",
    ".kr-set { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 0; border-bottom: 2px solid #1c2d5c; }",
    ".kr-seg { display: flex; gap: 4px; } .kr-seg button { height: 34px; padding: 0 10px; border: 0; background: #0a1230; color: var(--ink); font: 700 13px/1 " + PX + "; cursor: pointer; box-shadow: 0 0 0 2px #2a3d70; }",
    ".kr-seg button[aria-pressed=true] { background: var(--pink); box-shadow: 0 0 0 2px var(--pink); }",
    ".kr[data-calm] .kr-card, .kr[data-calm] .kr-sq i[data-now] { animation: none; }",
    "@media (max-width: 560px) { .kr-box { min-width: 0; padding: 5px 7px; } .kr-box b { font-size: 16px; } .kr-sq i { width: 11px; height: 11px; } .kr-sq { gap: 4px; } .kr-start { margin-top: -110px; } .kr-mk--z { display: none; } }",
  ].join("\n");

  /* ---------------------------------------------------------------- game */
  function krillion(stage, side, api) {
    if (side) side.hidden = true;
    var L = P.lifecycle(api), PROMPTS = window.sscKrillionPrompts || [];
    P.style(stage, P.BASE + "\n" + CSS);
    var root = h("div", "kr"), cv = h("canvas", "kr-cv"), g = cv.getContext("2d");
    var world = h("div", "kr-world"), you = h("div", "kr-you", "JIJ ◀"), hud = h("div", "kr-hud"), center = h("div", "kr-center"), icons = h("div", "kr-icons");
    root.append(cv, world, you, hud, center, icons);
    stage.appendChild(root);

    var mem = {}, save = function () {};
    var state = "intro", endless = false, tanks = 3, round = 0, score = 0, log = [], prompt = null, base = 0;
    var cam = -60, camGoal = -60, lastCam = cam, timeLeft = 0, clockOn = false, pending = null, sinking = null;

    /* depth ruler + zone labels, built once */
    for (var d = 100; d <= 9000; d += 100) { var mk = h("div", "kr-mk", d + " m"); mk.style.top = d * PXM + "px"; world.appendChild(mk); }
    ZONES.forEach(function (z) { if (!z[0]) return; var mz = h("div", "kr-mk kr-mk--z", z[1]); mz.style.top = (z[0] * PXM + 18) + "px"; world.appendChild(mz); });
    var tierLines = h("div");
    world.appendChild(tierLines);

    /* HUD */
    var depthBox = h("div", "kr-box"), depthVal = h("b", null, "0 m"), scoreBox = h("div", "kr-box"), scoreVal = h("b", null, "0"), mid = h("div", "kr-mid");
    depthBox.append(h("small", null, "DIEPTE"), depthVal);
    scoreBox.append(h("small", null, "SCORE"), scoreVal);
    scoreBox.style.textAlign = "right";
    hud.append(depthBox, mid, scoreBox);

    /* bottom bar */
    var bar = h("div", "kr-bar"), ring = h("div", "kr-ring"), ringNum = h("b", null, "25"), input = h("input", "kr-in"), dive = btn("kr-b", "Duik"), msg = h("div", "kr-msg");
    ring.innerHTML = '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="none" stroke="#1c2d5c" stroke-width="5"/><circle class="kr-arc" cx="20" cy="20" r="17" fill="none" stroke="#ff4f8b" stroke-width="5" stroke-dasharray="106.8" stroke-dashoffset="0"/></svg>';
    ring.appendChild(ringNum);
    var arc = ring.querySelector(".kr-arc");
    input.placeholder = "typ één antwoord…";
    input.autocomplete = "off"; input.spellcheck = false; input.setAttribute("aria-label", "Je antwoord");
    input.maxLength = 60;
    bar.append(ring, input, dive);
    var upBtn = btn("kr-b kr-b--ghost kr-up", "▲ Naar boven");
    root.append(bar, msg, upBtn);

    dive.addEventListener("click", submit);
    input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); submit(); } });
    upBtn.addEventListener("click", function () { if (endless && (state === "answer" || state === "card" || state === "count")) surface(); });

    /* sound */
    function snd(kind) {
      if (!mem.sound) return;
      if (kind === "tick") P.beep(660, 70, 0.08, "square");
      else if (kind === "go") P.beep(990, 120, 0.1, "square");
      else if (kind === "no") { P.beep(180, 160, 0.1, "square"); }
      else if (kind === "typo") P.beep(520, 90, 0.08, "triangle");
      else if (kind === "land") { var n = LINES.indexOf(sinking ? sinking.t : "p"); for (var i = 0; i <= Math.max(0, n); i++) P.beep(392 * Math.pow(1.122, i * 2), 120, 0.08, "triangle", i * 0.07); }
      else if (kind === "miss") P.beep(140, 300, 0.1, "sawtooth");
      else if (kind === "up") { for (var j = 0; j < 5; j++) P.beep(300 + j * 120, 90, 0.07, "square", j * 0.08); }
    }

    /* ---------- canvas scene ---------- */
    var W = 0, H = 0, CW = 0, CH = 0, snow = [], glow = [], bubbles = [], fish = [], t0 = performance.now();
    function resize() {
      CW = root.clientWidth; CH = root.clientHeight;
      W = Math.max(1, Math.ceil(CW / S)); H = Math.max(1, Math.ceil(CH / S));
      cv.width = W; cv.height = H;
      g.imageSmoothingEnabled = false;
      snow = [];
      for (var i = 0; i < Math.round(W * H / 260); i++) snow.push({ x: Math.random() * W, y: Math.random() * H, s: Math.random() < 0.2 ? 2 : 1 });
      glow = [];
      for (i = 0; i < Math.round(W * H / 700); i++) glow.push({ x: Math.random() * W, y: Math.random() * H, p: Math.random() * 7, c: Math.random() < 0.6 ? "127,247,224" : "168,184,255" });
    }
    try { var ro = new ResizeObserver(resize); ro.observe(root); L.off(function () { ro.disconnect(); }); } catch (e) { L.on(window, "resize", resize); }
    resize();
    function disc(cx, cy, r, c) { g.fillStyle = c; for (var dy = -r; dy <= r; dy++) { var hw = Math.round(Math.sqrt(r * r - dy * dy)); g.fillRect(Math.round(cx - hw), Math.round(cy + dy), hw * 2, 1); } }
    function rowDepth(y) { return (y * S - CH * EYE) / PXM + cam; }
    function draw(ts) {
      var t = (ts - t0) / 1000, calm = mem.calm || P.calm();
      lastCam = cam;
      cam += calm ? (camGoal - cam) : (camGoal - cam) * 0.055;
      if (Math.abs(camGoal - cam) < 0.3) cam = camGoal;
      var dv = (cam - lastCam) * PXM / S;   // how far the scene moved this frame, in art pixels
      // water and sky, row by row
      for (var y = 0; y < H; y++) {
        var dd = rowDepth(y);
        if (dd < 0) { var k = y / Math.max(1, H * EYE); g.fillStyle = "rgb(" + Math.round(118 + 90 * k) + "," + Math.round(196 + 40 * k) + "," + 255 + ")"; }
        else g.fillStyle = waterColor(dd);
        g.fillRect(0, y, W, 1);
      }
      var sy = (CH * EYE - cam * PXM) / S;   // the surface, in art pixels
      if (sy > -20) {
        // sun and clouds
        disc(W - 28, sy - 58, 11, "rgba(255,243,176,.25)"); disc(W - 28, sy - 58, 8, "#fff3b0"); disc(W - 28, sy - 58, 6, "#ffe27a");
        // far islands on the horizon and a few gulls
        g.fillStyle = "#7fb6d9";
        [[0.1, 26, 5], [0.2, 14, 3], [0.82, 20, 4]].forEach(function (is) { var ix = Math.round(is[0] * W); for (var q = 0; q < is[2]; q++) { var e = is[2] - 1 - q; g.fillRect(ix + e * 2, Math.round(sy) - is[2] + q, is[1] - e * 4, 1); } });
        g.fillStyle = "#2b4a6b";
        [[0.3, 30, 0.9], [0.62, 44, 0.6], [0.7, 38, 0.75]].forEach(function (b, n) {
          var gx = ((b[0] * W + t * b[2] * 3) % (W + 20)) - 10, gy = sy - b[1] + Math.sin(t * 2 + n) * 1.5, up = Math.sin(t * 6 + n * 2) > 0 ? 1 : 0;
          g.fillRect(gx | 0, gy | 0, 1, 1); g.fillRect((gx | 0) + 1, (gy | 0) + 1 - up, 1, 1); g.fillRect((gx | 0) + 2, gy | 0, 1, 1); g.fillRect((gx | 0) + 3, (gy | 0) - 1 + up, 1, 1); g.fillRect((gx | 0) - 1, (gy | 0) - 1 + up, 1, 1);
        });
        [[0.12, 46, 0.6], [0.45, 60, 0.35], [0.78, 38, 0.5]].forEach(function (c) {
          var cx = ((c[0] * W + t * c[2] * 2) % (W + 30)) - 15;
          sprite(g, SPR.cloud, cx, sy - c[1], false);
        });
        // light rays under the surface
        if (cam < 400) {
          g.globalAlpha = 0.07;
          g.fillStyle = "#cfefff";
          for (var r = 0; r < 5; r++) {
            var rx = (r * W / 4 + Math.sin(t * 0.3 + r) * 6) | 0;
            g.beginPath(); g.moveTo(rx, sy); g.lineTo(rx + 10, sy); g.lineTo(rx + 40, sy + 120); g.lineTo(rx + 22, sy + 120); g.fill();
          }
          g.globalAlpha = 1;
        }
        // waves
        g.fillStyle = "#bfe6ff";
        for (var x = 0; x < W; x++) {
          var wy = Math.round(sy + Math.sin(x * 0.35 + t * 2) * 0.8);
          g.fillRect(x, wy, 1, 1);
          if (Math.sin(x * 0.9 + t * 1.3) > 0.82) { g.fillStyle = "#fff"; g.fillRect(x, wy - 1, 1, 1); g.fillStyle = "#bfe6ff"; }
        }
        g.fillStyle = "rgba(191,230,255,.35)"; g.fillRect(0, Math.round(sy) + 2, W, 1);
        // the boat (and the krill on deck before the dive)
        var bx = Math.round(W * 0.5 - 12), by = Math.round(sy - 7 + Math.sin(t * 1.6) * 0.6);
        sprite(g, SPR.boat, bx, by, false);
        if (state === "intro") sprite(g, SPR.krillBoat, bx + 5, by + 0, false);
      }
      // marine snow drifts with the dive
      g.fillStyle = "rgba(220,236,255,.35)";
      snow.forEach(function (p) {
        p.y -= dv - 0.02; p.x += Math.sin(t + p.y) * 0.02;
        if (p.y < 0) p.y += H; if (p.y >= H) p.y -= H;
        if (rowDepth(p.y) > 4) g.fillRect(p.x | 0, p.y | 0, p.s, p.s);
      });
      // below the twilight zone living things light up: little sparks that pulse and drift with the dive
      if (cam > 500) {
        var gk = Math.min(1, (cam - 500) / 1500);
        glow.forEach(function (p) {
          p.y -= dv; if (p.y < 0) p.y += H; if (p.y >= H) p.y -= H;
          if (rowDepth(p.y) < 700) return;
          var a = gk * Math.max(0, Math.sin(t * 1.7 + p.p)) * 0.85;
          if (a < 0.05) return;
          g.fillStyle = "rgba(" + p.c + "," + (a * 0.25).toFixed(2) + ")"; g.fillRect((p.x | 0) - 1, (p.y | 0) - 1, 3, 3);
          g.fillStyle = "rgba(" + p.c + "," + a.toFixed(2) + ")"; g.fillRect(p.x | 0, p.y | 0, 1, 1);
        });
      }
      // sea life, by depth: schools near the surface, a whale now and then in the twilight, squid and anglers in the dark
      if (!calm && Math.random() < 0.025 && fish.length < 8 && cam > 0) {
        var fd = cam + (Math.random() - 0.5) * CH / PXM, left = Math.random() < 0.5, rr = Math.random(), type;
        if (fd < 250) type = rr < 0.4 ? "fish" : rr < 0.75 ? "school" : "tiny";
        else if (fd < 1200) type = rr < 0.35 ? "tiny" : rr < 0.7 ? "jelly" : rr < 0.85 && !fish.some(function (f) { return f.type === "whale"; }) ? "whale" : "squid";
        else type = rr < 0.35 ? "angler" : rr < 0.65 ? "jelly" : "squid";
        var n = type === "school" ? 5 : type === "tiny" ? 3 : 1, sp = type === "whale" ? 0.07 + Math.random() * 0.05 : 0.15 + Math.random() * 0.25;
        if (type === "school") type = "tiny";
        if (fd > 5) fish.push({ d: fd, x: left ? -30 : W + 2, vx: (left ? 1 : -1) * sp, type: type, n: n });
      }
      fish = fish.filter(function (f) {
        f.x += f.vx;
        var fy = (CH * EYE + (f.d - cam) * PXM) / S, pal = f.d > 600 && f.type !== "jelly" && f.type !== "angler" ? { o: "#9fb4c8", k: "#111" } : null;
        for (var i = 0; i < f.n; i++) sprite(g, SPR[f.type], f.x - i * 7 * Math.sign(f.vx), fy + i * 4 + Math.sin(t * 2 + i) * 0.5, f.vx < 0, pal ? Object.assign({}, PAL, pal) : PAL);
        return f.x > -30 && f.x < W + 30 && fy > -40 && fy < H + 40;
      });
      // the krill and its bubbles
      if (state !== "intro") {
        var kx = Math.round(W * 0.5 - 12), ky = Math.round(CH * EYE / S - 6 + Math.sin(t * 2.4) * 0.8);
        if (!calm && Math.random() < (Math.abs(dv) > 0.2 ? 0.3 : 0.05)) bubbles.push({ x: kx + 20, y: ky + 4, a: Math.random() * 6 });
        bubbles = bubbles.filter(function (b) {
          b.y -= 0.35 + dv; b.x += Math.sin(t * 4 + b.a) * 0.15;
          if (rowDepth(b.y) > 0) { g.fillStyle = "rgba(200,235,255,.6)"; g.fillRect(b.x | 0, b.y | 0, 1, 1); }
          return b.y > -2 && rowDepth(b.y) > -2;
        });
        // in the dark the krill carries its own glow
        if (cam > 500) {
          var gl = g.createRadialGradient(kx + 12, ky + 6, 1, kx + 12, ky + 6, 32);
          gl.addColorStop(0, "rgba(255,140,170," + Math.min(0.32, (cam - 500) / 3000) + ")"); gl.addColorStop(1, "rgba(255,140,170,0)");
          g.fillStyle = gl; g.fillRect(kx - 20, ky - 26, 64, 64);
        }
        // legs paddle faster while it sinks
        sprite(g, Math.floor(t * (Math.abs(dv) > 0.2 ? 10 : 4)) % 2 && !calm ? SPR.krill2 : SPR.krill, kx, ky, false);
      }
      world.style.transform = "translateY(" + (-cam * PXM).toFixed(1) + "px)";
      var shown = Math.max(0, Math.round(cam));
      depthVal.textContent = P.fmt(shown) + " m";
      if (sinking) sinkStep();
      L.frame(draw);
    }
    L.frame(draw);

    /* ---------- screens ---------- */
    function setIcons(sky) {
      icons.textContent = "";
      var sb = btn("kr-ic", mem.sound ? "♪" : "×♪"), st = btn("kr-ic", "⚙");
      sb.title = sb.ariaLabel = mem.sound ? "Geluid uit" : "Geluid aan";
      st.title = st.ariaLabel = "Instellingen";
      if (sky) { sb.setAttribute("data-sky", ""); st.setAttribute("data-sky", ""); }
      sb.addEventListener("click", function () { mem.sound = !mem.sound; save(); setIcons(sky); if (mem.sound) P.beep(880, 80, 0.08, "square"); });
      st.addEventListener("click", settings);
      icons.append(sb, st);
    }
    function showIntro() {
      state = "intro"; endless = false; sinking = null; pending = null;
      camGoal = cam = -Math.round(CH * 0.2 / PXM);
      hud.hidden = true; bar.hidden = true; msg.hidden = true; upBtn.hidden = true; you.hidden = true; world.hidden = true; tierLines.textContent = "";
      center.textContent = "";
      setIcons(true);
      var box = h("div", "kr-start");
      var b1 = btn("kr-b kr-b--ghost", "Hoe speel je?"), b2 = btn("kr-b kr-b--alt", "Eindeloze duik"), b3 = btn("kr-b", "Begin de afdaling");
      b2.title = "Vragen blijven komen; je hebt 3 luchttanks";
      b1.addEventListener("click", howTo);
      b2.addEventListener("click", function () { start(true); });
      b3.addEventListener("click", function () { start(false); });
      var chips = h("div", "kr-chips");
      chips.append(h("span", null, "DUIK #" + ((mem.dives || 0) + 1)), h("span", null, "DUIKEN " + (mem.dives || 0)), h("span", null, "BESTE " + (mem.best || 0)));
      var btns = h("div", "kr-btns");
      btns.append(b1, b2, b3);
      box.append(h("div", "kr-title", "KRILLION"), h("div", "kr-tag", "ONBEPERKT DUIKEN"),
        h("div", "kr-sub", "7 vragen · 25 seconden per vraag · zeldzamere antwoorden zinken dieper"), btns, chips);
      center.appendChild(box);
      b3.focus({ preventScroll: true });
    }
    function start(isEndless) {
      endless = isEndless; tanks = 3; round = 0; score = 0; log = []; base = 0;
      if (P.calm()) cam = 0;
      camGoal = 0;
      hud.hidden = false; you.hidden = false; world.hidden = false; icons.textContent = "";
      upBtn.hidden = !endless;
      scoreVal.textContent = "0";
      paintMid();
      nextPrompt();
    }
    function paintMid() {
      mid.textContent = "";
      if (endless) {
        var tk = h("div", "kr-tanks");
        for (var i = 0; i < 3; i++) { var ti = h("i", null, "🫧"); if (i >= tanks) ti.setAttribute("data-off", ""); tk.appendChild(ti); }
        mid.append(tk, h("small", null, "VRAAG " + Math.max(1, round) + " · " + tanks + " TANK" + (tanks === 1 ? "" : "S")));
        return;
      }
      var sq = h("div", "kr-sq");
      for (var j = 0; j < 7; j++) {
        var s = h("i");
        if (log[j]) s.style.background = TIERS[log[j].t].c;
        else if (j === round - 1) s.setAttribute("data-now", "");
        sq.appendChild(s);
      }
      mid.append(sq, h("small", null, "VRAAG " + Math.max(1, round) + " VAN 7"));
    }
    function takePrompt() {
      if (!Array.isArray(mem.bag) || !mem.bag.length) mem.bag = P.shuffle(PROMPTS.map(function (_, i) { return i; }));
      var i = mem.bag.pop();
      save();
      return PROMPTS[i] || PROMPTS[0];
    }
    function nextPrompt() {
      round++;
      prompt = takePrompt();
      pending = null; sinking = null;
      base = Math.max(0, Math.round(camGoal));
      state = "count";
      paintMid();
      // the tier lines under this prompt
      tierLines.textContent = "";
      LINES.forEach(function (t) {
        var tl = h("div", "kr-tl"), lab = h("span", null, TIERS[t].n + " · " + TIERS[t].pts);
        tl.style.setProperty("--c", TIERS[t].c);
        tl.style.top = (base + TIERS[t].pts * 10) * PXM + "px";
        tl.dataset.t = t;
        tl.appendChild(lab);
        tierLines.appendChild(tl);
      });
      center.textContent = "";
      var card = h("div", "kr-card kr-card--q"), cnt = h("div", "kr-count");
      card.append(h("div", "kr-kick", endless ? "VRAAG " + round : "VRAAG " + round + " VAN 7"), h("div", "kr-q", prompt.q), h("div", "kr-hint", "▼ zeldzamere antwoorden zinken dieper ▼"), cnt);
      center.appendChild(card);
      bar.hidden = false; msg.hidden = true;
      input.value = ""; input.disabled = true; dive.disabled = true;
      var limit = mem.timer === 0 ? 0 : (mem.timer || 25);
      ringNum.textContent = limit ? String(limit) : "∞"; arc.style.strokeDashoffset = "0"; ring.removeAttribute("data-low");
      var n = 3;
      function tickDown() {
        if (state !== "count") return;
        if (n > 0) {
          cnt.textContent = "";
          cnt.append("afdalen · de klok start over ", h("b", null, String(n)));
          snd("tick");
          n--;
          L.later(tickDown, 750);
          return;
        }
        cnt.textContent = "";
        snd("go");
        openInput(limit);
      }
      tickDown();
    }
    function openInput(limit) {
      state = "answer";
      input.disabled = false; dive.disabled = false;
      input.focus({ preventScroll: true });
      if (!limit) { clockOn = false; return; }
      clockOn = true; timeLeft = limit;
      var t0c = performance.now(), myRound = round;
      (function tick() {
        if (state !== "answer" || round !== myRound) return;
        timeLeft = Math.max(0, limit - (performance.now() - t0c) / 1000);
        ringNum.textContent = String(Math.ceil(timeLeft));
        arc.style.strokeDashoffset = String(106.8 * (1 - timeLeft / limit));
        if (timeLeft <= 5) ring.setAttribute("data-low", ""); else ring.removeAttribute("data-low");
        if (timeLeft <= 0) { land({ t: "m", name: pending ? pending.name : "" }); return; }
        L.later(tick, 100);
      })();
    }
    function say(text, kind) {
      msg.hidden = false; msg.textContent = text; msg.setAttribute("data-k", kind || "");
    }
    function submit() {
      if (state !== "answer") return;
      var text = input.value.trim();
      if (!text) { input.focus(); return; }
      var r = judge(prompt, text);
      if (r.kind === "hit") { r.name = cap(r.name); land(r); return; }
      if (r.kind === "typo") {
        r.name = cap(r.name);
        pending = r;
        input.value = r.name;
        say("Bedoelde je " + r.name + "? Druk nog eens op DUIK om te bevestigen.", "typo");
        snd("typo");
        input.select();
        return;
      }
      // not on the list for this prompt: rejected, keep typing while the clock runs
      pending = null;
      say("geen echo · \"" + text + "\" telt niet, probeer iets anders", "none");
      snd("no");
      input.removeAttribute("data-bad"); void input.offsetWidth; input.setAttribute("data-bad", "");
      input.select();
    }
    function land(r) {
      state = "sink";
      clockOn = false;
      input.disabled = true; dive.disabled = true;
      msg.hidden = true;
      var tier = TIERS[r.t];
      log.push({ q: prompt.q, a: r.name || "", t: r.t, pts: tier.pts, depth: base + tier.pts * 10 });
      score += tier.pts;
      scoreVal.textContent = String(score);
      if (endless && (r.t === "p" || r.t === "x" || r.t === "m")) tanks--;
      paintMid();
      center.textContent = "";
      sinking = { t: r.t, goal: base + tier.pts * 10, name: r.name };
      camGoal = sinking.goal;
      if (r.t === "m") snd("miss");
      var fl = h("div", "kr-float", r.t === "m" ? "· · ·" : (r.name || "").toUpperCase());
      fl.style.setProperty("--c", tier.c);
      root.appendChild(fl);
      sinking.el = fl;
      if (mem.calm || P.calm()) { cam = camGoal; }
    }
    function sinkStep() {
      // light up the tier lines the answer passes; show the card once it has settled
      var passed = Math.round(cam);
      tierLines.querySelectorAll(".kr-tl").forEach(function (tl) {
        var dep = base + TIERS[tl.dataset.t].pts * 10;
        if (passed >= dep - 1 && tl.dataset.t === sinking.t) tl.setAttribute("data-hit", "");
      });
      if (Math.abs(cam - sinking.goal) < 0.5 && state === "sink") {
        state = "card";
        var s = sinking;
        if (s.t !== "m") snd("land");
        if (s.el) s.el.remove();
        showCard(s);
      }
    }
    function showCard(s) {
      var tier = TIERS[s.t], card = h("div", "kr-card kr-card--land"), next = btn("kr-b", "Afdalen ▾");
      card.style.setProperty("--c", tier.c);
      card.append(h("div", "kr-tier", tier.n));
      if (s.t !== "m") card.appendChild(h("div", "kr-ans", s.name));
      card.append(h("div", "kr-pts", "+" + tier.pts + " PTN · zinkt " + tier.pts * 10 + " m"), h("div", "kr-fl", tier.f));
      var last = !endless ? round >= 7 : tanks <= 0;
      if (last) next.textContent = "Naar de oppervlakte ▴";
      if (endless && tanks <= 0) card.insertBefore(h("div", "kr-fl", "Je lucht is op."), next);
      card.appendChild(next);
      center.textContent = "";
      center.appendChild(card);
      sinking = null;
      bar.hidden = true;
      next.addEventListener("click", function () { if (last) surface(); else nextPrompt(); });
      next.focus({ preventScroll: true });
    }
    function surface() {
      state = "up";
      sinking = null; clockOn = false;
      bar.hidden = true; msg.hidden = true; upBtn.hidden = true;
      center.textContent = "";
      tierLines.textContent = "";
      root.querySelectorAll(".kr-float").forEach(function (e) { e.remove(); });
      snd("up");
      camGoal = -Math.round(CH * 0.08 / PXM);
      var finalDepth = log.length ? log[log.length - 1].depth : 0;
      // save the dive
      mem.dives = (mem.dives || 0) + 1;
      mem.total = (mem.total || 0) + score;
      var prevBest = mem.best || 0;
      if (!endless) {
        mem.best = Math.max(prevBest, score);
        mem.hist = (Array.isArray(mem.hist) ? mem.hist : []).concat([score]).slice(-30);
      } else mem.bestEndless = Math.max(mem.bestEndless || 0, score);
      save();
      var coins = P.pay(api, score, score / 20);
      L.later(function () { results(finalDepth, prevBest, coins); }, mem.calm || P.calm() ? 50 : 1800);
    }
    function results(finalDepth, prevBest, coins) {
      state = "results";
      hud.hidden = true; you.hidden = true; world.hidden = true;
      var t = rating(score), card = h("div", "kr-card kr-res");
      card.style.setProperty("--c", TIERS[t].c);
      var big = h("div", "kr-big"), b1 = h("div"), b2 = h("div");
      b1.append(h("b", null, score), h("small", null, "PUNTEN"));
      b2.append(h("b", null, P.fmt(finalDepth) + " m"), h("small", null, "DIEPSTE PUNT"));
      big.append(b1, b2);
      card.append(h("div", "kr-title", "BOVEN!"), big, h("div", "kr-rate", (endless ? "Eindeloze duik · " : "") + TIERS[t].n + (coins ? " · +" + coins + " munten" : "")));
      if (!endless && score > prevBest && prevBest > 0) card.appendChild(h("div", "kr-cmp", "Nieuw record! Vorige beste: " + prevBest));
      card.appendChild(h("div", "kr-h", "DUIKLOG"));
      var lg = h("div", "kr-log");
      log.forEach(function (e) {
        var row = h("div"), a = h("span", null, e.t === "m" ? "—" : e.a), tr = TIERS[e.t];
        row.style.setProperty("--c", tr.c);
        a.appendChild(h("small", null, e.q));
        row.append(a, h("em", null, tr.n + " +" + e.pts), h("i", null, P.fmt(e.depth) + " m"));
        lg.appendChild(row);
      });
      card.appendChild(lg);
      if (!endless) {
        var hist = mem.hist || [], avg = hist.length ? Math.round(hist.reduce(function (a, b) { return a + b; }, 0) / hist.length) : 0;
        card.appendChild(h("div", "kr-h", "JOUW DUIKEN"));
        card.appendChild(chart(hist));
        card.appendChild(h("div", "kr-cmp", hist.length < 2 ? "Je eerste duik: dit is je maatstaf." : score > avg ? "Dieper dan je gemiddelde (" + avg + ")." : score === avg ? "Precies je gemiddelde." : "Onder je gemiddelde (" + avg + ")."));
        var sts = h("div", "kr-stats");
        [[mem.best || 0, "BESTE"], [avg, "GEMIDDELD"], [mem.dives || 0, "DUIKEN"]].forEach(function (x) { var d = h("div"); d.append(h("b", null, x[0]), h("small", null, x[1])); sts.appendChild(d); });
        card.appendChild(sts);
      }
      var btns = h("div", "kr-btns"), cp = btn("kr-b kr-b--ghost", "Kopieer resultaat"), again = btn("kr-b", "Nieuwe duik"), menu = btn("kr-b kr-b--alt", "Menu");
      cp.addEventListener("click", function () {
        var txt = "Krillion" + (endless ? " eindeloos" : "") + " #" + mem.dives + "\n" + log.map(function (e) { return TIERS[e.t].e; }).join("") + "\n" + score + " punten · " + P.fmt(finalDepth) + " m · " + TIERS[t].n;
        P.copy(txt, function (ok) { cp.textContent = ok ? "Gekopieerd!" : "Lukte niet"; L.later(function () { cp.textContent = "Kopieer resultaat"; }, 1500); });
      });
      again.addEventListener("click", function () { start(endless); });
      menu.addEventListener("click", showIntro);
      btns.append(cp, menu, again);
      card.appendChild(btns);
      center.textContent = "";
      center.appendChild(card);
      again.focus({ preventScroll: true });
    }
    function chart(hist) {
      var NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), w = 300, hh = 90;
      svg.setAttribute("viewBox", "0 0 " + w + " " + hh);
      svg.setAttribute("class", "kr-chart");
      svg.setAttribute("preserveAspectRatio", "none");
      var max = Math.max(450, Math.max.apply(null, hist.concat([1]))), n = hist.length;
      [150, 250, 350, 450].forEach(function (v) {
        var y = hh - v / max * (hh - 8) - 4, l = document.createElementNS(NS, "line");
        l.setAttribute("x1", 0); l.setAttribute("x2", w); l.setAttribute("y1", y); l.setAttribute("y2", y);
        l.setAttribute("stroke", "rgba(234,244,255,.12)"); l.setAttribute("stroke-dasharray", "3 3");
        svg.appendChild(l);
      });
      if (n) {
        var pts = hist.map(function (v, i) { return [(n === 1 ? w / 2 : i / (n - 1) * (w - 12) + 6), hh - v / max * (hh - 8) - 4]; });
        var pl = document.createElementNS(NS, "polyline");
        pl.setAttribute("points", pts.map(function (p) { return p.join(","); }).join(" "));
        pl.setAttribute("fill", "none"); pl.setAttribute("stroke", "#4fc3f7"); pl.setAttribute("stroke-width", "2");
        svg.appendChild(pl);
        var last = pts[n - 1], c = document.createElementNS(NS, "rect");
        c.setAttribute("x", last[0] - 4); c.setAttribute("y", last[1] - 4); c.setAttribute("width", 8); c.setAttribute("height", 8); c.setAttribute("fill", "#ff4f8b");
        svg.appendChild(c);
      }
      return svg;
    }

    /* ---------- dialogs ---------- */
    function howTo() {
      var d = P.modal(root, "Hoe speel je?"), b = d.box;
      b.append(h("p", null, "Je krijgt 7 vragen zoals \"Noem een kaassoort\". Typ één antwoord en druk op DUIK. Je hebt 25 seconden per vraag."),
        h("p", null, "Elk goed antwoord laat je krill zinken. Hoe minder mensen aan jouw antwoord denken, hoe dieper het zinkt: 1 punt is 10 meter."),
        h("p", null, "Kent de zee je antwoord niet, of past het niet bij de vraag? Dan hoor je geen echo: het telt niet en je typt gewoon iets anders. Een kleine tikfout wordt verbeterd; druk dan nog eens op DUIK om te bevestigen. Is de tijd op voor er iets geland is, dan krijg je 0."));
      var tt = h("div", "kr-tt");
      LINES.forEach(function (t) { var s = h("span", null, TIERS[t].n); s.style.setProperty("--c", TIERS[t].c); tt.append(s, h("b", null, TIERS[t].pts + " ptn")); });
      b.appendChild(tt);
      b.appendChild(h("p", null, "Te slim: het woord uit de vraag zelf herhalen (\"kaas\" bij een kaasvraag). Onontgonnen: een geldig antwoord dat (nog) geen zeldzaamheid heeft."));
      b.appendChild(h("p", null, "Eindeloze duik: de vragen blijven komen. Je hebt 3 luchttanks; Plankton, Te slim of niets geland kost een tank. Je mag altijd naar boven."));
    }
    function settings() {
      var d = P.modal(root, "Instellingen"), b = d.box;
      function row(label, ctl) { var r = h("div", "kr-set"); r.append(h("span", null, label), ctl); b.appendChild(r); }
      var seg = h("div", "kr-seg");
      [[25, "25 s"], [40, "40 s"], [0, "Uit"]].forEach(function (o) {
        var sb = btn(null, o[1]);
        var cur = mem.timer == null ? 25 : mem.timer;
        sb.setAttribute("aria-pressed", String(cur === o[0]));
        sb.addEventListener("click", function () { mem.timer = o[0]; save(); seg.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === sb)); }); });
        seg.appendChild(sb);
      });
      row("Klok per vraag", seg);
      function toggle(k, label) {
        var s2 = h("div", "kr-seg"), on = btn(null, "Aan"), off = btn(null, "Uit");
        function paint() { on.setAttribute("aria-pressed", String(!!mem[k])); off.setAttribute("aria-pressed", String(!mem[k])); }
        on.addEventListener("click", function () { mem[k] = true; save(); paint(); if (state === "intro") setIcons(true); applyCalm(); });
        off.addEventListener("click", function () { mem[k] = false; save(); paint(); if (state === "intro") setIcons(true); applyCalm(); });
        paint(); s2.append(on, off); row(label, s2);
      }
      toggle("sound", "Geluid");
      toggle("calm", "Minder beweging");
      var reset = btn("kr-b kr-b--ghost", "Wissen"), armed = false;
      reset.addEventListener("click", function () {
        if (!armed) { armed = true; reset.textContent = "Zeker?"; return; }
        ["dives", "total", "best", "bestEndless", "hist"].forEach(function (k) { delete mem[k]; });
        save(); reset.textContent = "Gewist"; reset.disabled = true;
      });
      row("Statistieken wissen", reset);
    }
    function applyCalm() { if (mem.calm) root.setAttribute("data-calm", ""); else root.removeAttribute("data-calm"); }

    L.on(document, "keydown", function (e) {
      if (!root.isConnected || root.querySelector(".pzm") || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.key === " " || e.key === "Enter") && state === "card") {
        var tgt = e.composedPath ? e.composedPath()[0] : e.target;
        if (tgt && tgt.tagName === "BUTTON") return;
        e.preventDefault();
        var b = center.querySelector(".kr-b");
        if (b) b.click();
      }
    });

    P.store("krillion", function (m, s) {
      if (L.dead()) return;
      mem = m; save = s;
      if (mem.sound == null) mem.sound = true;
      applyCalm();
      showIntro();
    });
  }

  window.sscHubGames.krillion = krillion;
  window.sscHubGames.krillionTest = { judge: judge, rating: rating, index: index, TIERS: TIERS, dist: dist };
})();
