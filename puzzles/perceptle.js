/**
 * Smartschool Combined — Perceptle for the Arcade: window.sscHubGames.perceptle(stage, side, api).
 * Four quick perception tests, each 0-100, the final score is the average (the tempo test was taken out on request):
 *   Tellen   20-80 dots flash for 2 s; type how many (a little over 2 points per 1% off)
 *   Baan     a ball is launched from the ground in an arc and vanishes on the way up; click where it lands on the same ground
 *            (the first 3 px are free, then 0.7 points per px)
 *   Hoek     drag a line to a target angle (15-345°, never within 6° of an axis), counterclockwise from the dashed line (10 points per degree)
 *   Splitsen mark a fraction (thirds to twelfths) of a line, from the left or the right end (3 points per 1% of the line)
 * Grades S 90+, A 80, B 70, C 60, D 40, F below 40. Own code; the tests and scoring follow the original game.
 */
(function () {
  "use strict";
  window.sscHubGames = window.sscHubGames || {};
  if (window.sscHubGames.perceptle) return;
  var P = window.sscPz, h = P.h, btn = P.btn;

  /* ---------------------------------------------------------------- scoring */
  function clampScore(x) { return Math.max(0, Math.min(100, Math.round(x))); }
  var SCORE = {
    count: function (guess, n) { return clampScore(100 - 2.2 * Math.abs(guess - n) / n * 100); },
    track: function (dx) { return clampScore(100 - 0.7 * Math.max(0, Math.abs(dx) - 3)); },
    angle: function (diff) { return clampScore(100 - 10 * Math.abs(diff)); },
    split: function (pctOff) { return clampScore(100 - 3 * Math.abs(pctOff)); },
  };
  function letter(s) { return s >= 90 ? "S" : s >= 80 ? "A" : s >= 70 ? "B" : s >= 60 ? "C" : s >= 40 ? "D" : "F"; }
  /** Smallest difference between two angles in degrees. */
  function angDiff(a, b) { var d = Math.abs(((a - b) % 360 + 540) % 360 - 180); return d; }
  /** A target angle 15..345, never within 6° of 0/90/180/270/360. */
  function targetAngle() {
    for (;;) {
      var a = 15 + P.pick(331);
      if ([0, 90, 180, 270, 360].every(function (x) { return Math.abs(a - x) > 6; })) return a;
    }
  }
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
  function fraction() {
    for (;;) { var d = 3 + P.pick(10), n = 1 + P.pick(d - 1); if (gcd(n, d) === 1) return [n, d]; }
  }
  var TESTS = [
    { id: "count", e: "🔢", n: "Tellen", c: "#22d3ee", s: "Stippen schatten", d: "Stippen flitsen 2 seconden op. Hoeveel waren het er?",
      ic: '<circle cx="7" cy="7" r="2.6"/><circle cx="16" cy="6" r="2.6"/><circle cx="25" cy="9" r="2.6"/><circle cx="9" cy="16" r="2.6"/><circle cx="19" cy="15" r="2.6"/><circle cx="6" cy="25" r="2.6"/><circle cx="15" cy="24" r="2.6"/><circle cx="25" cy="21" r="2.6"/>' },
    { id: "track", e: "🎯", n: "Baan", c: "#fbbf24", s: "Waar landt de bal?", d: "Een bal vliegt in een boog en verdwijnt. Klik waar hij op de grond landt.",
      ic: '<path d="M3 27 Q12 -2 25 27" fill="none" stroke="currentColor" stroke-width="2.4" stroke-dasharray="3 3"/><circle cx="9" cy="12" r="3.4"/><path d="M1 28h30" stroke="currentColor" stroke-width="2.4"/><path d="M25 22v8" stroke="currentColor" stroke-width="2.4"/>' },
    { id: "angle", e: "📐", n: "Hoek", c: "#a78bfa", s: "Draai naar de hoek", d: "Sleep de lijn naar de gevraagde hoek, tegen de klok in vanaf de stippellijn. Loslaten = vastzetten.",
      ic: '<path d="M5 26H29" stroke="currentColor" stroke-width="2.4" stroke-dasharray="3 3"/><path d="M5 26L22 6" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/><path d="M14 26A9 9 0 0 0 11 19" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="5" cy="26" r="2.6"/>' },
    { id: "split", e: "📏", n: "Splitsen", c: "#f472b6", s: "Een breuk van een lijn", d: "Zet de markering op de gevraagde breuk van de lijn. Let op vanaf welk uiteinde je telt.",
      ic: '<path d="M3 20H29" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/><path d="M3 14v12M29 14v12M12 17v6M20 17v6" stroke="currentColor" stroke-width="2.2"/><path d="M12 4l5 0-2.5 5z"/><path d="M14.5 9v8" stroke="currentColor" stroke-width="2.2"/>' },
  ];
  /** A test's icon as an svg element (static markup from TESTS, no user input). */
  function icon(t, size) {
    var w = document.createElement("span");
    w.className = "pc-ic";
    w.style.color = t.c;
    w.innerHTML = '<svg viewBox="0 0 32 32" width="' + size + '" height="' + size + '" fill="currentColor" aria-hidden="true">' + t.ic + "</svg>";
    return w;
  }

  /* ---------------------------------------------------------------- look */
  var MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, 'Courier New', monospace";
  var CSS = [
    ".pc { --bg: #0b0c10; --card: #14161d; --ink: #f2f4f8; --mute: #8a93a3; --cy: #22d3ee; --red: #f87171; --green: #4ade80; --pzm-bg: #14161d; --pzm-ink: #f2f4f8;",
    "  position: relative; flex: 1; display: flex; flex-direction: column; min-height: max(560px, calc(100vh - 190px)); border-radius: 14px; overflow: hidden;",
    "  background: var(--bg); color: var(--ink); font: 500 14px/1.45 system-ui, -apple-system, 'Segoe UI', sans-serif; user-select: none; }",
    ".pc *, .pc *::before, .pc *::after { box-sizing: border-box; } .pc [hidden] { display: none !important; }",
    ".pc-head { display: flex; align-items: center; gap: 14px; padding: 14px 18px 10px; }",
    ".pc-logo { font: 800 20px/1 " + MONO + "; letter-spacing: .12em; } .pc-logo small { font-weight: 500; font-size: 11px; letter-spacing: .1em; color: var(--mute); margin-left: 8px; }",
    ".pc-bars { flex: 1; display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; max-width: 300px; margin-left: auto; }",
    ".pc-bars i { height: 6px; border-radius: 3px; background: #262a35; overflow: hidden; } .pc-bars i b { display: block; height: 100%; width: 0; background: var(--cy); transition: width .5s; }",
    ".pc-bars i[data-now] { box-shadow: 0 0 0 1px var(--cy); }",
    ".pc-body { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 10px 16px 22px; text-align: center; }",
    ".pc-kick { font: 700 12px/1 " + MONO + "; letter-spacing: .18em; color: var(--mute); }",
    ".pc-name { font-size: 30px; font-weight: 800; letter-spacing: -.01em; } .pc-emo { font-size: 46px; line-height: 1; }",
    ".pc-desc { max-width: 460px; color: #c3c9d4; font-size: 15px; text-wrap: pretty; }",
    ".pc-b { height: 46px; min-width: 140px; padding: 0 26px; border: 0; border-radius: 10px; background: var(--cy); color: #04232a; font: 800 16px/1 system-ui, sans-serif; cursor: pointer; transition: transform .12s, filter .12s; }",
    ".pc-b:hover { filter: brightness(1.08); } .pc-b:active { transform: scale(.96); } .pc-b--ghost { background: #232733; color: var(--ink); }",
    ".pc-b:focus-visible, .pc-in:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }",
    ".pc-cd { font: 800 110px/1 " + MONO + "; color: var(--cy); animation: pc-pop .9s ease-out both; } @keyframes pc-pop { from { transform: scale(1.5); opacity: 0; } 30% { opacity: 1; } }",
    ".pc-box { position: relative; width: min(680px, 100%); aspect-ratio: 16 / 10; border-radius: 12px; background: var(--card); box-shadow: inset 0 0 0 1px #262a35; overflow: hidden; touch-action: none; }",
    ".pc-box canvas { position: absolute; inset: 0; width: 100%; height: 100%; }",
    ".pc-box[data-click] { cursor: crosshair; } .pc-box[data-drag] { cursor: grab; }",
    ".pc-task { font: 800 26px/1.1 " + MONO + "; } .pc-task small { display: block; margin-top: 4px; font: 600 13px/1.2 system-ui, sans-serif; color: var(--mute); }",
    ".pc-in { width: 150px; height: 52px; border: 0; border-radius: 10px; background: #232733; color: var(--ink); font: 800 26px/1 " + MONO + "; text-align: center; }",
    ".pc-in::-webkit-outer-spin-button, .pc-in::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; } .pc-in { -moz-appearance: textfield; }",
    ".pc-row { display: flex; gap: 10px; align-items: center; justify-content: center; flex-wrap: wrap; }",
    ".pc-score { font: 800 64px/1 " + MONO + "; } .pc-score small { font-size: 18px; color: var(--mute); } .pc-sub { color: #c3c9d4; font-size: 15px; max-width: 520px; }",
    ".pc-res { width: min(640px, 100%); display: grid; grid-template-columns: 220px 1fr; gap: 18px; align-items: center; text-align: left; }",
    ".pc-grade { font: 800 96px/1 " + MONO + "; color: var(--cy); } .pc-total { font: 800 30px/1 " + MONO + "; }",
    ".pc-list div { display: grid; grid-template-columns: 26px 1fr auto 26px; gap: 8px; align-items: center; padding: 7px 0; border-bottom: 1px solid #232733; }",
    ".pc-list b { font-family: " + MONO + "; text-align: right; } .pc-list em { font-style: normal; font-weight: 800; color: var(--cy); font-family: " + MONO + "; text-align: right; }",
    ".pc-stats { display: flex; gap: 18px; justify-content: center; color: var(--mute); font-size: 13px; } .pc-stats b { color: var(--ink); font-family: " + MONO + "; }",
    ".pc-new { color: var(--green); font-weight: 800; letter-spacing: .1em; font-size: 12px; }",
    ".pc { background: radial-gradient(1200px 500px at 50% -10%, color-mix(in srgb, var(--acc, #22d3ee) 16%, transparent), transparent 60%), radial-gradient(circle at 1px 1px, #1b1f29 1px, transparent 1.5px) 0 0 / 22px 22px, var(--bg); transition: background .5s; }",
    ".pc-b { background: var(--acc, var(--cy)); } .pc-b.pc-b--ghost { background: #232733; color: var(--ink); }",
    ".pc-bars i b { background: var(--bar, var(--cy)); } .pc-bars i[data-now] { box-shadow: 0 0 0 1px var(--bar, var(--cy)); }",
    ".pc-ic { display: inline-flex; filter: drop-shadow(0 0 10px color-mix(in srgb, currentColor 45%, transparent)); }",
    ".pc-eye { width: 92px; height: 92px; } .pc-eye .iris { transition: transform .12s ease-out; }",
    ".pc-hero { display: flex; flex-direction: column; align-items: center; gap: 6px; animation: pc-up .5s ease-out both; }",
    ".pc-big { font: 800 44px/1 " + MONO + "; letter-spacing: .14em; background: linear-gradient(90deg, #22d3ee, #a78bfa, #f472b6, #fbbf24); -webkit-background-clip: text; background-clip: text; color: transparent; }",
    ".pc-cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; width: min(720px, 100%); }",
    ".pc-card { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 14px 8px 12px; border-radius: 12px; background: color-mix(in srgb, var(--card) 88%, transparent);",
    "  box-shadow: inset 0 0 0 1px #262a35; animation: pc-up .5s ease-out both; transition: transform .15s, box-shadow .15s; }",
    ".pc-card:hover { transform: translateY(-3px); box-shadow: inset 0 0 0 1px var(--tc); } .pc-card b { font-size: 15px; } .pc-card span:not(.pc-ic) { color: var(--mute); font-size: 12px; }",
    ".pc-card em { font: 800 12px/1 " + MONO + "; font-style: normal; color: var(--tc); }",
    "@keyframes pc-up { from { opacity: 0; transform: translateY(10px); } }",
    ".pc-score.pc-s-hi { color: var(--green); } .pc-score.pc-s-mid { color: #fbbf24; } .pc-score.pc-s-lo { color: var(--red); }",
    ".pc-chip { display: inline-block; padding: 3px 10px; border-radius: 99px; font: 800 13px/1.3 " + MONO + "; background: color-mix(in srgb, currentColor 16%, transparent); animation: pc-pop .5s ease-out both; }",
    ".pc-ring { position: relative; width: 170px; height: 170px; } .pc-ring svg { width: 100%; height: 100%; transform: rotate(-90deg); }",
    ".pc-ring .arc { transition: stroke-dashoffset 1.2s cubic-bezier(.2,.8,.2,1); } .pc-ring .pc-grade { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }",
    ".pc-list .pc-ic { justify-content: center; }",
    "@media (max-width: 600px) { .pc-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); } }",
    "@media (prefers-reduced-motion: reduce) { .pc-hero, .pc-card, .pc-chip { animation: none; } .pc-ring .arc { transition: none; } }",
    "@media (max-width: 600px) { .pc-res { grid-template-columns: 1fr; text-align: center; } .pc-radar { max-width: 220px; margin: 0 auto; } .pc-head { flex-wrap: wrap; } .pc-bars { max-width: none; flex-basis: 100%; } }",
    "@media (prefers-reduced-motion: reduce) { .pc-cd { animation: none; } }",
  ].join("\n");

  /* ---------------------------------------------------------------- game */
  function perceptle(stage, side, api) {
    if (side) side.hidden = true;
    var L = P.lifecycle(api);
    P.style(stage, P.BASE + "\n" + CSS);
    var root = h("div", "pc"), head = h("div", "pc-head"), logo = h("div", "pc-logo", "PERCEPTLE"), bars = h("div", "pc-bars"), body = h("div", "pc-body");
    logo.appendChild(h("small", null, "onbeperkt"));
    var barEls = [];
    for (var i = 0; i < TESTS.length; i++) { var bi = h("i"), bb = h("b"); bi.appendChild(bb); barEls.push(bi); bars.appendChild(bi); }
    head.append(logo, bars);
    root.append(head, body);
    stage.appendChild(root);

    var mem = {}, save = function () {}, idx = 0, scores = [], notes = [], token = 0, keyHandler = null;
    var VW = 640, VH = 400;   // logical size of every test box

    function clear() { token++; keyHandler = null; body.textContent = ""; }
    function accent(t) { root.style.setProperty("--acc", t ? t.c : "#22d3ee"); }
    var ACC = "#22d3ee";
    function accA(a) { var c = ACC.slice(1); return "rgba(" + parseInt(c.slice(0, 2), 16) + "," + parseInt(c.slice(2, 4), 16) + "," + parseInt(c.slice(4, 6), 16) + "," + a + ")"; }
    function paintBars() {
      barEls.forEach(function (b, i) {
        b.style.setProperty("--bar", TESTS[i].c);
        b.firstChild.style.width = scores[i] != null ? Math.max(4, scores[i]) + "%" : "0";
        if (i === idx && scores[i] == null) b.setAttribute("data-now", ""); else b.removeAttribute("data-now");
      });
    }
    function makeBox() {
      var box = h("div", "pc-box"), cv = h("canvas"), dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = VW * dpr; cv.height = VH * dpr;
      box.appendChild(cv);
      var g = cv.getContext("2d");
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { box: box, g: g, pos: function (e) { var r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * VW, (e.clientY - r.top) / r.height * VH]; } };
    }
    function bg(g) { g.clearRect(0, 0, VW, VH); g.fillStyle = "#14161d"; g.fillRect(0, 0, VW, VH); }

    /* ---------- start, intro, countdown ---------- */
    function home() {
      clear(); idx = 0; scores = []; notes = []; paintBars(); accent(null);
      var go = btn("pc-b", "Spelen"), hero = h("div", "pc-hero"), eye = h("span");
      eye.innerHTML = '<svg class="pc-eye" viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="pcIr" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#a5f3fc"/><stop offset=".55" stop-color="#22d3ee"/><stop offset="1" stop-color="#6d28d9"/></radialGradient></defs>' +
        '<path d="M6 50 Q50 8 94 50 Q50 92 6 50Z" fill="#14161d" stroke="#a78bfa" stroke-width="3"/><g class="iris"><circle cx="50" cy="50" r="19" fill="url(#pcIr)"/><circle cx="50" cy="50" r="8" fill="#05070b"/><circle cx="44" cy="44" r="3.4" fill="#fff"/></g></svg>';
      hero.append(eye, h("div", "pc-big", "PERCEPTLE"), h("div", "pc-desc", "Vier snelle tests voor je ogen: tellen, een baan voorspellen, een hoek en een breuk. Elke test geeft 0 tot 100 punten."));
      body.append(hero);
      var iris = eye.querySelector(".iris");
      L.on(root, "pointermove", function (e) {
        if (!iris.isConnected) return;
        var r = eye.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 300) * 13;
        iris.style.transform = "translate(" + (dx / d * k).toFixed(1) + "px," + (dy / d * k * 0.6).toFixed(1) + "px)";
      });
      var cards = h("div", "pc-cards"), bt = Array.isArray(mem.bt) ? mem.bt : [];
      TESTS.forEach(function (t, i) {
        var c = h("div", "pc-card");
        c.style.setProperty("--tc", t.c); c.style.animationDelay = (0.08 * i + 0.1) + "s";
        c.append(icon(t, 34), h("b", null, t.n), h("span", null, t.s), h("em", null, bt[i] != null ? "beste " + bt[i] : "nog niet gespeeld"));
        cards.appendChild(c);
      });
      body.appendChild(cards);
      var st = h("div", "pc-stats");
      st.append(statEl("Beste", mem.best || 0), statEl("Rondes", mem.rounds || 0), statEl("Gemiddeld", mem.rounds ? Math.round(mem.sum / mem.rounds) : 0));
      body.append(go, st);
      go.addEventListener("click", function () { intro(); });
      go.focus({ preventScroll: true });
    }
    function statEl(label, v) { var s = h("span", null, label + " "); s.appendChild(h("b", null, v)); return s; }
    function intro() {
      clear(); paintBars();
      var t = TESTS[idx], ready = btn("pc-b", "Klaar");
      accent(t); ACC = t.c;
      var ic = icon(t, 64); ic.style.animation = "pc-pop .6s ease-out both";
      body.append(h("div", "pc-kick", "TEST " + (idx + 1) + " VAN " + TESTS.length), ic, h("div", "pc-name", t.n), h("div", "pc-desc", t.d), ready);
      ready.addEventListener("click", function () { countdown(RUN[t.id]); });
      ready.focus({ preventScroll: true });
    }
    function countdown(fn) {
      clear();
      var my = token, n = 3;
      (function tick() {
        if (token !== my) return;
        if (!n) { fn(); return; }
        body.textContent = "";
        var cd = h("div", "pc-cd", String(n)); cd.style.color = ACC;
        body.appendChild(cd);
        n--;
        L.later(tick, 700);
      })();
    }
    function reveal(score, text, extra) {
      scores[idx] = score; notes[idx] = text;
      paintBars();
      var sc = h("div", "pc-score " + (score >= 80 ? "pc-s-hi" : score >= 50 ? "pc-s-mid" : "pc-s-lo")), num = h("span", null, "0"), next = btn("pc-b", idx === TESTS.length - 1 ? "Uitslag" : "Volgende");
      sc.append(num, h("small", null, " / 100"));
      var chip = h("span", "pc-chip", letter(score)), wrap = h("div", "pc-row"), t0 = performance.now(), my = token;
      chip.style.color = score >= 80 ? "#4ade80" : score >= 50 ? "#fbbf24" : "#f87171";
      (function up(ts) {
        if (token !== my) return;
        var k = Math.min(1, ((ts || performance.now()) - t0) / 700);
        num.textContent = String(Math.round(score * (1 - Math.pow(1 - k, 3))));
        if (k < 1) L.frame(up);
      })();
      wrap.style.flexDirection = "column";
      wrap.append(sc, chip, h("div", "pc-sub", text));
      if (extra) wrap.appendChild(extra);
      wrap.appendChild(next);
      body.appendChild(wrap);
      next.addEventListener("click", function () { idx++; if (idx >= TESTS.length) results(); else intro(); });
      L.later(function () { next.focus({ preventScroll: true }); }, 50);
    }

    /* ---------- the five tests ---------- */
    var RUN = {
      count: function () {
        clear();
        var my = token, n = 20 + P.pick(61), B = makeBox(), pts = [];
        for (var tries = 0; pts.length < n && tries < 20000; tries++) {
          var x = 22 + Math.random() * (VW - 44), y = 22 + Math.random() * (VH - 44);
          if (pts.every(function (p) { return (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y) > 15 * 15; })) pts.push([x, y]);
        }
        n = pts.length;
        function dots(alpha) { bg(B.g); B.g.fillStyle = "rgba(255,255,255," + alpha + ")"; pts.forEach(function (p) { B.g.beginPath(); B.g.arc(p[0], p[1], 5, 0, Math.PI * 2); B.g.fill(); }); }
        dots(1);
        body.appendChild(B.box);
        L.later(function () {
          if (token !== my) return;
          bg(B.g);
          var inp = h("input", "pc-in"), ok = btn("pc-b", "OK"), row = h("div", "pc-row");
          inp.type = "number"; inp.inputMode = "numeric"; inp.min = "0"; inp.max = "999"; inp.placeholder = "?"; inp.setAttribute("aria-label", "Aantal stippen");
          row.append(inp, ok);
          body.append(h("div", "pc-task", "Hoeveel stippen?"), row);
          inp.focus({ preventScroll: true });
          function done() {
            var gv = parseInt(inp.value, 10);
            if (!(gv >= 0)) { inp.focus(); return; }
            body.textContent = "";
            dots(0.85);
            body.appendChild(B.box);
            var off = Math.round((gv - n) / n * 100);
            reveal(SCORE.count(gv, n), "Het waren er " + n + ". Jij zei " + gv + (gv === n ? ": precies!" : " (" + Math.abs(off) + "% te " + (gv < n ? "laag" : "hoog") + ")."));
          }
          ok.addEventListener("click", done);
          inp.addEventListener("keydown", function (e) { if (e.key === "Enter") done(); });
        }, 2000);
      },

      track: function () {
        clear();
        var my = token, B = makeBox(), ground = VH - 40;
        var x0 = 50 + Math.random() * 90, x1 = x0 + 300 + Math.random() * (VW - 60 - x0 - 300), H = 150 + Math.random() * 170;
        var tv = 0.28 + Math.random() * 0.14, dur = 1500, guess = null, start = 0;
        function pos(t) { return [x0 + (x1 - x0) * t, ground - 4 * H * t * (1 - t)]; }
        function scene() {
          bg(B.g);
          B.g.fillStyle = "#1d212c"; B.g.fillRect(0, ground, VW, VH - ground);
          B.g.strokeStyle = "#3a4152"; B.g.lineWidth = 2; B.g.beginPath(); B.g.moveTo(0, ground); B.g.lineTo(VW, ground); B.g.stroke();
          // the launcher on the ground
          B.g.fillStyle = "#3a4152"; B.g.fillRect(x0 - 14, ground - 6, 28, 6);
        }
        function ball(p, a) { B.g.fillStyle = accA(a); B.g.beginPath(); B.g.arc(p[0], p[1] - 7, 7, 0, Math.PI * 2); B.g.fill(); }
        function trail(t1, t2, dash, color) {
          B.g.setLineDash(dash ? [5, 6] : []); B.g.strokeStyle = color; B.g.lineWidth = 2; B.g.beginPath();
          for (var t = t1; t <= t2 + 1e-9; t += 0.01) { var p = pos(Math.min(t, t2)); if (t === t1) B.g.moveTo(p[0], p[1] - 7); else B.g.lineTo(p[0], p[1] - 7); }
          B.g.stroke(); B.g.setLineDash([]);
        }
        scene();
        body.append(B.box, h("div", "pc-task", "Klik waar de bal landt"));
        (function fly(ts) {
          if (token !== my) return;
          if (!start) start = ts || performance.now();
          var t = Math.min(tv, ((ts || performance.now()) - start) / dur);
          scene();
          trail(0, t, false, accA(0.25));
          ball(pos(t), 1);
          if (t < tv) L.frame(fly);
          else { scene(); trail(0, tv, false, accA(0.25)); B.box.setAttribute("data-click", ""); }
        })();
        B.box.addEventListener("pointerdown", function (e) {
          if (token !== my || guess != null || !B.box.hasAttribute("data-click")) return;
          guess = Math.max(0, Math.min(VW, B.pos(e)[0]));
          B.box.removeAttribute("data-click");
          var t0 = performance.now();
          (function rest() {
            if (token !== my) return;
            var t = Math.min(1, tv + (performance.now() - t0) / dur);
            scene();
            trail(0, tv, false, accA(0.25));
            trail(tv, t, true, ACC);
            ball(pos(t), 1);
            mark(guess, "#f87171");
            if (t < 1) { L.frame(rest); return; }
            mark(x1, "#4ade80");
            var dx = Math.round(guess - x1);
            body.querySelector(".pc-task").remove();
            reveal(SCORE.track(dx), dx === 0 ? "Precies op de plek!" : Math.abs(dx) + " px te " + (dx < 0 ? "kort" : "ver") + ".");
          })();
        });
        function mark(x, color) {
          B.g.strokeStyle = color; B.g.lineWidth = 3;
          B.g.beginPath(); B.g.moveTo(x, ground - 16); B.g.lineTo(x, ground + 12); B.g.stroke();
        }
      },

      angle: function () {
        clear();
        var my = token, B = makeBox(), cx = VW / 2, cy = VH / 2, R = 150, target = targetAngle(), cur = null, locked = false;
        var decoys = [];
        for (var i = 0; i < 7; i++) decoys.push({ x: 40 + Math.random() * (VW - 80), y: 40 + Math.random() * (VH - 80), w: 40 + Math.random() * 80, a: Math.random() * Math.PI });
        function scene() {
          bg(B.g);
          decoys.forEach(function (d) {
            B.g.save(); B.g.translate(d.x, d.y); B.g.rotate(d.a); B.g.strokeStyle = "rgba(138,147,163,.13)"; B.g.lineWidth = 2;
            B.g.strokeRect(-d.w / 2, -d.w / 6, d.w, d.w / 3); B.g.restore();
          });
          B.g.setLineDash([6, 6]); B.g.strokeStyle = "#5b6374"; B.g.lineWidth = 2;
          B.g.beginPath(); B.g.moveTo(cx, cy); B.g.lineTo(cx + R, cy); B.g.stroke(); B.g.setLineDash([]);
          B.g.fillStyle = "#e5e7eb"; B.g.beginPath(); B.g.arc(cx, cy, 5, 0, Math.PI * 2); B.g.fill();
        }
        function ray(deg, color, w) {
          var r = deg * Math.PI / 180;
          B.g.strokeStyle = color; B.g.lineWidth = w; B.g.lineCap = "round";
          B.g.beginPath(); B.g.moveTo(cx, cy); B.g.lineTo(cx + Math.cos(r) * R, cy - Math.sin(r) * R); B.g.stroke();
        }
        scene();
        B.box.setAttribute("data-drag", "");
        body.append(h("div", "pc-task", target + "°"), B.box);
        body.querySelector(".pc-task").appendChild(h("small", null, "tegen de klok in vanaf de stippellijn · loslaten = vastzetten"));
        function at(e) { var p = B.pos(e), a = Math.atan2(cy - p[1], p[0] - cx) * 180 / Math.PI; return (a + 360) % 360; }
        var dragging = false;
        B.box.addEventListener("pointerdown", function (e) { if (locked || token !== my) return; dragging = true; B.box.setPointerCapture(e.pointerId); cur = at(e); scene(); ray(cur, ACC, 4); });
        B.box.addEventListener("pointermove", function (e) { if (!dragging || locked) return; cur = at(e); scene(); ray(cur, ACC, 4); });
        B.box.addEventListener("pointerup", function () {
          if (!dragging || locked || cur == null) return;
          dragging = false; locked = true; B.box.removeAttribute("data-drag");
          var diff = angDiff(cur, target);
          scene();
          // the target and the arc between
          B.g.fillStyle = "rgba(74,222,128,.12)"; B.g.beginPath(); B.g.moveTo(cx, cy); B.g.arc(cx, cy, R * 0.45, 0, -target * Math.PI / 180, true); B.g.fill();
          ray(target, "#4ade80", 4); ray(cur, "#f87171", 3);
          reveal(SCORE.angle(diff), "Doel " + target + "°, jij " + Math.round(cur) + "°: " + (Math.round(diff * 10) / 10).toString().replace(".", ",") + "° ernaast.");
        });
      },

      split: function () {
        clear();
        var my = token, B = makeBox(), fr = fraction(), fromLeft = Math.random() < 0.5, x0 = 60, x1 = VW - 60, y = VH / 2 + 20, cur = null, locked = false;
        var want = fromLeft ? x0 + (x1 - x0) * fr[0] / fr[1] : x1 - (x1 - x0) * fr[0] / fr[1];
        function scene() {
          bg(B.g);
          B.g.strokeStyle = "#e5e7eb"; B.g.lineWidth = 4; B.g.lineCap = "round";
          B.g.beginPath(); B.g.moveTo(x0, y); B.g.lineTo(x1, y); B.g.stroke();
          [x0, x1].forEach(function (x) { B.g.beginPath(); B.g.moveTo(x, y - 16); B.g.lineTo(x, y + 16); B.g.stroke(); });
          // the end you count from
          B.g.fillStyle = ACC;
          var sx = fromLeft ? x0 : x1;
          B.g.beginPath(); B.g.arc(sx, y, 8, 0, Math.PI * 2); B.g.fill();
          B.g.font = "700 14px system-ui, sans-serif"; B.g.textAlign = "center"; B.g.fillText(fromLeft ? "▶ start" : "start ◀", sx, y + 40);
        }
        function marker(x, color) { B.g.strokeStyle = color; B.g.lineWidth = 3; B.g.beginPath(); B.g.moveTo(x, y - 34); B.g.lineTo(x, y + 26); B.g.stroke(); B.g.fillStyle = color; B.g.beginPath(); B.g.moveTo(x - 8, y - 42); B.g.lineTo(x + 8, y - 42); B.g.lineTo(x, y - 32); B.g.fill(); }
        scene();
        B.box.setAttribute("data-drag", "");
        var task = h("div", "pc-task", fr[0] + "/" + fr[1]);
        task.appendChild(h("small", null, "vanaf " + (fromLeft ? "links" : "rechts") + " · sleep of klik op de lijn, loslaten = vastzetten"));
        body.append(task, B.box);
        var dragging = false;
        function at(e) { return Math.max(x0, Math.min(x1, B.pos(e)[0])); }
        B.box.addEventListener("pointerdown", function (e) { if (locked || token !== my) return; dragging = true; B.box.setPointerCapture(e.pointerId); cur = at(e); scene(); marker(cur, ACC); });
        B.box.addEventListener("pointermove", function (e) { if (!dragging || locked) return; cur = at(e); scene(); marker(cur, ACC); });
        B.box.addEventListener("pointerup", function () {
          if (!dragging || locked || cur == null) return;
          dragging = false; locked = true; B.box.removeAttribute("data-drag");
          scene();
          B.g.strokeStyle = "rgba(138,147,163,.6)"; B.g.lineWidth = 2;
          for (var i = 1; i < fr[1]; i++) { var tx = x0 + (x1 - x0) * i / fr[1]; B.g.beginPath(); B.g.moveTo(tx, y - 8); B.g.lineTo(tx, y + 8); B.g.stroke(); }
          marker(want, "#4ade80"); marker(cur, "#f87171");
          var pct = (cur - want) / (x1 - x0) * 100 * (fromLeft ? 1 : -1);
          reveal(SCORE.split(pct), Math.abs(pct) < 0.5 ? "Spot on!" : (Math.round(Math.abs(pct) * 10) / 10).toString().replace(".", ",") + "% van de lijn te " + (pct < 0 ? "kort" : "ver") + ".");
        });
      },
    };

    /* ---------- results ---------- */
    function results() {
      clear(); paintBars();
      var total = Math.round(scores.reduce(function (a, b) { return a + b; }, 0) / TESTS.length), gr = letter(total);
      var prevBest = mem.best || 0;
      mem.rounds = (mem.rounds || 0) + 1; mem.sum = (mem.sum || 0) + total; mem.best = Math.max(prevBest, total);
      mem.hist = (Array.isArray(mem.hist) ? mem.hist : []).concat([total]).slice(-30);
      mem.bt = TESTS.map(function (t, i) { var b = Array.isArray(mem.bt) ? mem.bt[i] : null; return b == null ? scores[i] : Math.max(b, scores[i]); });
      accent(null); ACC = "#22d3ee";
      save();
      var coins = P.pay(api, total, total / 3);
      var res = h("div", "pc-res"), left = h("div"), right = h("div");
      var ring = h("div", "pc-ring"), gc = total >= 80 ? "#4ade80" : total >= 50 ? "#fbbf24" : "#f87171";
      ring.innerHTML = '<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" fill="none" stroke="#232733" stroke-width="10"/>' +
        '<circle class="arc" cx="60" cy="60" r="52" fill="none" stroke="' + gc + '" stroke-width="10" stroke-linecap="round" stroke-dasharray="326.7" stroke-dashoffset="326.7"/></svg>';
      var gEl = h("div", "pc-grade", gr); gEl.style.color = gc; ring.appendChild(gEl);
      L.later(function () { var arc = ring.querySelector(".arc"); if (arc) arc.style.strokeDashoffset = String(326.7 * (1 - total / 100)); }, 60);
      left.append(h("div", "pc-kick", "JOUW SCORE"), ring, h("div", "pc-total", total + " / 100"));
      if (total > prevBest && mem.rounds > 1) left.appendChild(h("div", "pc-new", "NIEUW RECORD"));
      if (coins) left.appendChild(h("div", "pc-sub", "+" + coins + " munten"));
      left.appendChild(radar(scores));
      var list = h("div", "pc-list");
      TESTS.forEach(function (t, i) { var r = h("div"), em = h("em", null, letter(scores[i])); em.style.color = t.c; r.append(icon(t, 20), h("span", null, t.n), h("b", null, scores[i]), em); r.title = notes[i] || ""; list.appendChild(r); });
      right.appendChild(list);
      var st = h("div", "pc-stats");
      st.style.marginTop = "12px";
      st.append(statEl("Beste", mem.best), statEl("Rondes", mem.rounds), statEl("Gemiddeld", Math.round(mem.sum / mem.rounds)));
      right.appendChild(st);
      var row = h("div", "pc-row"), share = btn("pc-b pc-b--ghost", "Delen"), again = btn("pc-b", "Nieuw spel");
      row.style.marginTop = "14px";
      row.append(share, again);
      right.appendChild(row);
      res.append(left, right);
      body.appendChild(res);
      share.addEventListener("click", function () {
        var txt = "Perceptle " + total + "/100 (" + gr + ")\n" + TESTS.map(function (t, i) { return t.e + " " + scores[i]; }).join("  ");
        P.copy(txt, function (ok) { share.textContent = ok ? "Gekopieerd!" : "Lukte niet"; L.later(function () { share.textContent = "Delen"; }, 1500); });
      });
      again.addEventListener("click", function () { idx = 0; scores = []; notes = []; intro(); });
      var menuB = btn("pc-b pc-b--ghost", "Menu");
      row.insertBefore(menuB, again);
      menuB.addEventListener("click", home);
      again.focus({ preventScroll: true });
    }
    function radar(vals) {
      var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), c = 100, R = 72;
      s.setAttribute("viewBox", "0 0 200 200"); s.setAttribute("class", "pc-radar"); s.style.width = "100%"; s.style.maxWidth = "220px"; s.style.marginTop = "10px";
      function pt(i, r) { var a = -Math.PI / 2 + i * 2 * Math.PI / TESTS.length; return [c + Math.cos(a) * r, c + Math.sin(a) * r]; }
      [0.25, 0.5, 0.75, 1].forEach(function (k) {
        var pg = document.createElementNS(NS, "polygon");
        pg.setAttribute("points", TESTS.map(function (_, i) { return pt(i, R * k).join(","); }).join(" "));
        pg.setAttribute("fill", "none"); pg.setAttribute("stroke", "#262a35"); s.appendChild(pg);
      });
      var me = document.createElementNS(NS, "polygon");
      me.setAttribute("points", vals.map(function (v, i) { return pt(i, R * Math.max(0.04, v / 100)).join(","); }).join(" "));
      me.setAttribute("fill", "rgba(167,139,250,.22)"); me.setAttribute("stroke", "#a78bfa"); me.setAttribute("stroke-width", "2");
      s.appendChild(me);
      TESTS.forEach(function (t, i) {
        var dot = document.createElementNS(NS, "circle"), q = pt(i, R * Math.max(0.04, vals[i] / 100));
        dot.setAttribute("cx", q[0]); dot.setAttribute("cy", q[1]); dot.setAttribute("r", "4.5"); dot.setAttribute("fill", t.c); s.appendChild(dot);
      });
      TESTS.forEach(function (t, i) {
        var p = pt(i, R + 16), tx = document.createElementNS(NS, "text");
        tx.setAttribute("x", p[0]); tx.setAttribute("y", p[1] + 4); tx.setAttribute("text-anchor", "middle"); tx.setAttribute("font-size", "11"); tx.setAttribute("fill", "#8a93a3");
        tx.textContent = t.n; s.appendChild(tx);
      });
      return s;
    }

    L.on(document, "keydown", function (e) {
      if (!root.isConnected || !keyHandler || e.ctrlKey || e.metaKey || e.altKey) return;
      keyHandler(e);
    });

    P.store("perceptle", function (m, s) {
      if (L.dead()) return;
      mem = m; save = s;
      home();
    });
  }

  window.sscHubGames.perceptle = perceptle;
  window.sscHubGames.perceptleTest = { SCORE: SCORE, letter: letter, angDiff: angDiff, targetAngle: targetAngle, fraction: fraction };
})();
