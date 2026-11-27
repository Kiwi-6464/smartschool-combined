/**
 * Smartschool Combined — Perceptle for the Arcade: window.sscHubGames.perceptle(stage, side, api).
 * Five quick perception tests, each 0-100, the final score is the average:
 *   Tellen   20-80 dots flash for 2 s; type how many (a little over 2 points per 1% off)
 *   Baan     a ball is launched from the ground in an arc and vanishes on the way up; click where it lands on the same ground
 *            (the first 3 px are free, then 0.7 points per px)
 *   Hoek     drag a line to a target angle (15-345°, never within 6° of an axis), counterclockwise from the dashed line (10 points per degree)
 *   Tempo    tap along a click track (80-125 BPM); after 4 taps on the beat the sound stops and you keep tapping 8 more times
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
    tempo: function (driftMs, jitterMs, ibi) { return clampScore(100 - 4 * Math.abs(driftMs) / ibi * 100 - 3 * jitterMs / ibi * 100); },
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
  /** Mean drift and jitter (ms) of the silent taps, against the beat interval. */
  function tempoStats(taps, ibi) {
    var iv = [];
    for (var i = 1; i < taps.length; i++) iv.push(taps[i] - taps[i - 1]);
    if (!iv.length) return { drift: ibi, jitter: ibi };
    var mean = iv.reduce(function (a, b) { return a + b; }, 0) / iv.length;
    var sd = Math.sqrt(iv.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / iv.length);
    return { drift: mean - ibi, jitter: sd };
  }

  var TESTS = [
    { id: "count", e: "🔢", n: "Tellen", d: "Stippen flitsen 2 seconden op. Hoeveel waren het er?" },
    { id: "track", e: "🎯", n: "Baan", d: "Een bal vliegt in een boog en verdwijnt. Klik waar hij op de grond landt." },
    { id: "angle", e: "📐", n: "Hoek", d: "Sleep de lijn naar de gevraagde hoek, tegen de klok in vanaf de stippellijn. Loslaten = vastzetten." },
    { id: "tempo", e: "🥁", n: "Tempo", d: "Tik mee op de maat (klik, tik of spatie). Na 4 juiste tikken valt het geluid weg: tik nog 8 keer in hetzelfde tempo." },
    { id: "split", e: "📏", n: "Splitsen", d: "Zet de markering op de gevraagde breuk van de lijn. Let op vanaf welk uiteinde je telt." },
  ];

  /* ---------------------------------------------------------------- look */
  var MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, 'Courier New', monospace";
  var CSS = [
    ".pc { --bg: #0b0c10; --card: #14161d; --ink: #f2f4f8; --mute: #8a93a3; --cy: #22d3ee; --red: #f87171; --green: #4ade80; --pzm-bg: #14161d; --pzm-ink: #f2f4f8;",
    "  position: relative; flex: 1; display: flex; flex-direction: column; min-height: max(560px, calc(100vh - 190px)); border-radius: 14px; overflow: hidden;",
    "  background: var(--bg); color: var(--ink); font: 500 14px/1.45 system-ui, -apple-system, 'Segoe UI', sans-serif; user-select: none; }",
    ".pc *, .pc *::before, .pc *::after { box-sizing: border-box; } .pc [hidden] { display: none !important; }",
    ".pc-head { display: flex; align-items: center; gap: 14px; padding: 14px 18px 10px; }",
    ".pc-logo { font: 800 20px/1 " + MONO + "; letter-spacing: .12em; } .pc-logo small { font-weight: 500; font-size: 11px; letter-spacing: .1em; color: var(--mute); margin-left: 8px; }",
    ".pc-bars { flex: 1; display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; max-width: 360px; margin-left: auto; }",
    ".pc-bars i { height: 6px; border-radius: 3px; background: #262a35; overflow: hidden; } .pc-bars i b { display: block; height: 100%; width: 0; background: var(--cy); transition: width .5s; }",
    ".pc-bars i[data-now] { box-shadow: 0 0 0 1px var(--cy); }",
    ".pc-body { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 10px 16px 22px; text-align: center; }",
    ".pc-kick { font: 700 12px/1 " + MONO + "; letter-spacing: .18em; color: var(--mute); }",
    ".pc-name { font-size: 30px; font-weight: 800; letter-spacing: -.01em; } .pc-emo { font-size: 46px; line-height: 1; }",
    ".pc-desc { max-width: 460px; color: #c3c9d4; font-size: 15px; text-wrap: pretty; }",
    ".pc-b { height: 46px; min-width: 140px; padding: 0 26px; border: 0; border-radius: 10px; background: var(--cy); color: #04232a; font: 800 16px/1 system-ui, sans-serif; cursor: pointer; transition: transform .12s, filter .12s; }",
    ".pc-b:hover { filter: brightness(1.08); } .pc-b:active { transform: scale(.96); } .pc-b--ghost { background: #232733; color: var(--ink); }",
    ".pc-b:focus-visible, .pc-in:focus-visible, .pc-pad:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }",
    ".pc-cd { font: 800 110px/1 " + MONO + "; color: var(--cy); animation: pc-pop .9s ease-out both; } @keyframes pc-pop { from { transform: scale(1.5); opacity: 0; } 30% { opacity: 1; } }",
    ".pc-box { position: relative; width: min(680px, 100%); aspect-ratio: 16 / 10; border-radius: 12px; background: var(--card); box-shadow: inset 0 0 0 1px #262a35; overflow: hidden; touch-action: none; }",
    ".pc-box canvas { position: absolute; inset: 0; width: 100%; height: 100%; }",
    ".pc-box[data-click] { cursor: crosshair; } .pc-box[data-drag] { cursor: grab; }",
    ".pc-task { font: 800 26px/1.1 " + MONO + "; } .pc-task small { display: block; margin-top: 4px; font: 600 13px/1.2 system-ui, sans-serif; color: var(--mute); }",
    ".pc-in { width: 150px; height: 52px; border: 0; border-radius: 10px; background: #232733; color: var(--ink); font: 800 26px/1 " + MONO + "; text-align: center; }",
    ".pc-in::-webkit-outer-spin-button, .pc-in::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; } .pc-in { -moz-appearance: textfield; }",
    ".pc-row { display: flex; gap: 10px; align-items: center; justify-content: center; flex-wrap: wrap; }",
    ".pc-score { font: 800 64px/1 " + MONO + "; } .pc-score small { font-size: 18px; color: var(--mute); } .pc-sub { color: #c3c9d4; font-size: 15px; max-width: 520px; }",
    ".pc-pad { width: min(420px, 100%); height: 200px; border: 0; border-radius: 16px; background: #1a1d26; color: var(--ink); font: 800 18px/1 " + MONO + "; cursor: pointer; display: grid; place-items: center; transition: background .05s; }",
    ".pc-pad[data-beat] { background: #1f3440; } .pc-pad[data-hit] { background: #134e5e; } .pc-pad[data-miss] { background: #4a1f24; }",
    ".pc-dots { display: flex; gap: 6px; justify-content: center; } .pc-dots i { width: 12px; height: 12px; border-radius: 50%; background: #262a35; } .pc-dots i[data-on] { background: var(--cy); } .pc-dots i[data-s] { background: #e5e7eb; }",
    ".pc-res { width: min(640px, 100%); display: grid; grid-template-columns: 220px 1fr; gap: 18px; align-items: center; text-align: left; }",
    ".pc-grade { font: 800 96px/1 " + MONO + "; color: var(--cy); } .pc-total { font: 800 30px/1 " + MONO + "; }",
    ".pc-list div { display: grid; grid-template-columns: 26px 1fr auto 26px; gap: 8px; align-items: center; padding: 7px 0; border-bottom: 1px solid #232733; }",
    ".pc-list b { font-family: " + MONO + "; text-align: right; } .pc-list em { font-style: normal; font-weight: 800; color: var(--cy); font-family: " + MONO + "; text-align: right; }",
    ".pc-stats { display: flex; gap: 18px; justify-content: center; color: var(--mute); font-size: 13px; } .pc-stats b { color: var(--ink); font-family: " + MONO + "; }",
    ".pc-new { color: var(--green); font-weight: 800; letter-spacing: .1em; font-size: 12px; }",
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
    for (var i = 0; i < 5; i++) { var bi = h("i"), bb = h("b"); bi.appendChild(bb); barEls.push(bi); bars.appendChild(bi); }
    head.append(logo, bars);
    root.append(head, body);
    stage.appendChild(root);

    var mem = {}, save = function () {}, idx = 0, scores = [], notes = [], token = 0, keyHandler = null;
    var VW = 640, VH = 400;   // logical size of every test box

    function clear() { token++; keyHandler = null; body.textContent = ""; }
    function paintBars() {
      barEls.forEach(function (b, i) {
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
      clear(); idx = 0; scores = []; notes = []; paintBars();
      var go = btn("pc-b", "Spelen");
      body.append(h("div", "pc-emo", "👁️"), h("div", "pc-name", "Perceptle"), h("div", "pc-desc", "Vijf snelle tests voor je ogen en je gevoel voor tijd: tellen, een baan voorspellen, een hoek, een tempo en een breuk. Elke test geeft 0 tot 100 punten."));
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
      body.append(h("div", "pc-kick", "TEST " + (idx + 1) + " VAN 5"), h("div", "pc-emo", t.e), h("div", "pc-name", t.n), h("div", "pc-desc", t.d), ready);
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
        body.appendChild(h("div", "pc-cd", String(n)));
        n--;
        L.later(tick, 700);
      })();
    }
    function reveal(score, text, extra) {
      scores[idx] = score; notes[idx] = text;
      paintBars();
      var sc = h("div", "pc-score", String(score)), next = btn("pc-b", idx === 4 ? "Uitslag" : "Volgende");
      sc.appendChild(h("small", null, " / 100"));
      var wrap = h("div", "pc-row");
      wrap.style.flexDirection = "column";
      wrap.append(sc, h("div", "pc-sub", text));
      if (extra) wrap.appendChild(extra);
      wrap.appendChild(next);
      body.appendChild(wrap);
      next.addEventListener("click", function () { idx++; if (idx >= 5) results(); else intro(); });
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
        function ball(p, a) { B.g.fillStyle = "rgba(34,211,238," + a + ")"; B.g.beginPath(); B.g.arc(p[0], p[1] - 7, 7, 0, Math.PI * 2); B.g.fill(); }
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
          trail(0, t, false, "rgba(34,211,238,.25)");
          ball(pos(t), 1);
          if (t < tv) L.frame(fly);
          else { scene(); trail(0, tv, false, "rgba(34,211,238,.25)"); B.box.setAttribute("data-click", ""); }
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
            trail(0, tv, false, "rgba(34,211,238,.25)");
            trail(tv, t, true, "#22d3ee");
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
        B.box.addEventListener("pointerdown", function (e) { if (locked || token !== my) return; dragging = true; B.box.setPointerCapture(e.pointerId); cur = at(e); scene(); ray(cur, "#22d3ee", 4); });
        B.box.addEventListener("pointermove", function (e) { if (!dragging || locked) return; cur = at(e); scene(); ray(cur, "#22d3ee", 4); });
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

      tempo: function () {
        clear();
        var my = token, bpm = 80 + P.pick(46), ibi = 60000 / bpm, pad = btn("pc-pad", "TIK"), dots = h("div", "pc-dots"), info = h("div", "pc-task");
        var phase = 1, onBeat = 0, silent = [], t0 = performance.now() + 600, next = 0, lastTap = 0, lat = P.latency();
        info.textContent = "Tik mee op de maat";
        info.appendChild(h("small", null, bpm + " tellen per minuut · klik, tik of spatie"));
        var dotEls = [];
        for (var i = 0; i < 12; i++) { var d = h("i"); dotEls.push(d); dots.appendChild(d); }
        body.append(info, pad, dots);
        pad.focus({ preventScroll: true });
        function beatTime(k) { return t0 + k * ibi; }
        // schedule the clicks ahead with the audio clock; flash the pad on every beat
        (function sched() {
          if (token !== my || phase !== 1) return;
          var now = performance.now();
          while (beatTime(next) < now + 150) {
            var bt = beatTime(next);
            if (bt >= now - 5) {
              P.beep(next % 4 === 0 ? 1320 : 990, 40, 0.18, "square", Math.max(0, (bt - now) / 1000));
              L.later(function () { if (phase === 1) { pad.setAttribute("data-beat", ""); L.later(function () { pad.removeAttribute("data-beat"); }, 90); } }, Math.max(0, bt - now));
            }
            next++;
          }
          L.later(sched, 25);
        })();
        function silentNow(now) {
          for (var j = onBeat; j < 4; j++) dotEls[j].setAttribute("data-on", "");
          onBeat = 4; phase = 2; silent = [now]; lastTap = now;
          info.firstChild.textContent = "Het geluid is weg: tik verder";
        }
        function flash(attr) { pad.removeAttribute("data-hit"); pad.removeAttribute("data-miss"); pad.setAttribute(attr, ""); L.later(function () { pad.removeAttribute(attr); }, 120); }
        function tap() {
          if (token !== my || phase === 3) return;
          var now = performance.now();
          if (phase === 1) {
            var k = Math.round((now - lat - t0) / ibi), off = now - lat - beatTime(k);   // the clicks reach the ear `lat` ms late (Bluetooth: ~200 ms)
            if (k >= 0 && Math.abs(off) < ibi * 0.2) {
              onBeat++; dotEls[onBeat - 1].setAttribute("data-on", ""); flash("data-hit");
              if (onBeat >= 4) { phase = 2; silent = [now]; lastTap = now; info.firstChild.textContent = "Het geluid is weg: tik verder"; }
            } else flash("data-miss");
            if (k >= 16 && onBeat < 4) silentNow(now);   // never get stuck: after 16 beats the sound stops anyway
            return;
          }
          if (now - lastTap < ibi * 0.35) return;   // an accidental double tap
          lastTap = now;
          silent.push(now);
          dotEls[3 + silent.length - 1] && dotEls[3 + silent.length - 1].setAttribute("data-s", "");
          flash("data-hit");
          if (silent.length >= 9) {
            phase = 3; keyHandler = null;
            var s = tempoStats(silent, ibi), drift = Math.round(s.drift), jit = Math.round(s.jitter);
            body.textContent = "";
            reveal(SCORE.tempo(s.drift, s.jitter, ibi), "Drift " + (drift > 0 ? "+" : "") + drift + " ms per tel" + (Math.abs(drift) < 8 ? " (strak)" : drift > 0 ? " (je sleepte)" : " (je haastte)") + " · jitter " + jit + " ms · " + bpm + " BPM.");
          }
        }
        pad.addEventListener("pointerdown", function (e) { e.preventDefault(); tap(); });
        keyHandler = function (e) { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) tap(); } };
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
          B.g.fillStyle = "#22d3ee";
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
        B.box.addEventListener("pointerdown", function (e) { if (locked || token !== my) return; dragging = true; B.box.setPointerCapture(e.pointerId); cur = at(e); scene(); marker(cur, "#22d3ee"); });
        B.box.addEventListener("pointermove", function (e) { if (!dragging || locked) return; cur = at(e); scene(); marker(cur, "#22d3ee"); });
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
      var total = Math.round(scores.reduce(function (a, b) { return a + b; }, 0) / 5), gr = letter(total);
      var prevBest = mem.best || 0;
      mem.rounds = (mem.rounds || 0) + 1; mem.sum = (mem.sum || 0) + total; mem.best = Math.max(prevBest, total);
      mem.hist = (Array.isArray(mem.hist) ? mem.hist : []).concat([total]).slice(-30);
      save();
      var coins = P.pay(api, total, total / 3);
      var res = h("div", "pc-res"), left = h("div"), right = h("div");
      left.append(h("div", "pc-kick", "JOUW SCORE"), h("div", "pc-grade", gr), h("div", "pc-total", total + " / 100"));
      if (total > prevBest && mem.rounds > 1) left.appendChild(h("div", "pc-new", "NIEUW RECORD"));
      if (coins) left.appendChild(h("div", "pc-sub", "+" + coins + " munten"));
      left.appendChild(radar(scores));
      var list = h("div", "pc-list");
      TESTS.forEach(function (t, i) { var r = h("div"); r.append(h("span", null, t.e), h("span", null, t.n), h("b", null, scores[i]), h("em", null, letter(scores[i]))); r.title = notes[i] || ""; list.appendChild(r); });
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
      again.focus({ preventScroll: true });
    }
    function radar(vals) {
      var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), c = 100, R = 72;
      s.setAttribute("viewBox", "0 0 200 200"); s.setAttribute("class", "pc-radar"); s.style.width = "100%"; s.style.maxWidth = "220px"; s.style.marginTop = "10px";
      function pt(i, r) { var a = -Math.PI / 2 + i * 2 * Math.PI / 5; return [c + Math.cos(a) * r, c + Math.sin(a) * r]; }
      [0.25, 0.5, 0.75, 1].forEach(function (k) {
        var pg = document.createElementNS(NS, "polygon");
        pg.setAttribute("points", [0, 1, 2, 3, 4].map(function (i) { return pt(i, R * k).join(","); }).join(" "));
        pg.setAttribute("fill", "none"); pg.setAttribute("stroke", "#262a35"); s.appendChild(pg);
      });
      var me = document.createElementNS(NS, "polygon");
      me.setAttribute("points", vals.map(function (v, i) { return pt(i, R * Math.max(0.04, v / 100)).join(","); }).join(" "));
      me.setAttribute("fill", "rgba(34,211,238,.25)"); me.setAttribute("stroke", "#22d3ee"); me.setAttribute("stroke-width", "2");
      s.appendChild(me);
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
  window.sscHubGames.perceptleTest = { SCORE: SCORE, letter: letter, angDiff: angDiff, targetAngle: targetAngle, fraction: fraction, tempoStats: tempoStats };
})();
