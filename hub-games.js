/**
 * Smartschool Combined — the Arcade's own games: Mines, Plinko, Roulette, Blackjack.
 *
 * They play with "munten", a play balance that lives in the Arcade only
 * (hub.js keeps it). There is no real money anywhere: when the balance runs
 * out the player can earn more for free. Each game keeps its record.
 *
 *   window.sscHubGames[id](stage, side, api)
 *
 * stage is where the board goes, side holds the controls. api:
 *   coins()            current balance
 *   take(n)            spend n, false when the balance is too low
 *   give(n)            add a payout
 *   record(n)          report a win; the hub keeps the best one
 *   onDispose(fn)      cleanup when the player leaves the game
 *
 * Shared with the other games (hub-poker.js): window.sscHubFx (sounds,
 * confetti, chip stacks) and window.sscHubCard (the playing cards).
 * All art is drawn here. Play surfaces (felt, wheel, cards) have their own
 * fixed colours; panels and buttons follow the theme (--hb-*).
 *
 * In Plinko and Roulette the result is drawn first, so the odds are exact.
 * Then a real physics run that ends there is searched and played back: the
 * ball is never steered. tests/casino.js checks both.
 *
 * Loaded lazily with hub.js (lazy.js module "hub").
 */
(function () {
  "use strict";

  if (window.sscSkipPage) return;
  if (window.sscHubGames) return;

  function h(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function btn(cls, text) {
    var b = h("button", cls, text);
    b.type = "button";
    return b;
  }

  function fmt(n) {
    return Math.round(n).toLocaleString("nl-BE");
  }
  function times(m) {
    return String(m >= 100 ? Math.round(m) : m).replace(".", ",") + "×";
  }

  /** Uniform integer in [0, n), from the crypto source when there is one. */
  function rand(n) {
    try {
      var a = new Uint32Array(1);
      crypto.getRandomValues(a);
      return a[0] % n;
    } catch (e) {
      return Math.floor(Math.random() * n);
    }
  }
  /** System animations off: no confetti, sparks or streaks. What the game itself does (ball, cards, chips) always moves, or it cannot be followed. */
  function calm() {
    try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; }
  }

  /* ---------- sound, confetti, chips ---------- */

  var FX = (function () {
    var ctx = null, on = true, buttons = [], KEY = "sscArcade3"; // the sound switch is shared with the other arcade games
    try {
      chrome.storage.local.get(KEY, function (r) {
        var v = r && r[KEY];
        if (v && v._sound === false) { on = false; paint(); }
      });
    } catch (e) { /* sound stays on */ }
    function audio() {
      if (!on) return null;
      try {
        if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state === "suspended") ctx.resume();
        return ctx;
      } catch (e) { return null; }
    }
    function tone(f, dur, type, vol, f2, delay) {
      var a = audio();
      if (!a) return;
      var t = a.currentTime + (delay || 0), o = a.createOscillator(), g = a.createGain();
      o.type = type || "sine";
      o.frequency.setValueAtTime(f, t);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.05, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
    }
    function noise(dur, vol, freq, delay, type) {
      var a = audio();
      if (!a) return;
      var n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      var s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      s.buffer = buf; f.type = type || "lowpass"; f.frequency.value = freq || 1200; g.gain.value = vol || 0.08;
      s.connect(f); f.connect(g); g.connect(a.destination); s.start(a.currentTime + (delay || 0));
    }
    function paint() {
      buttons = buttons.filter(function (b) { return b.isConnected || !b._was; });
      buttons.forEach(function (b) {
        if (b.isConnected) b._was = true;
        b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="' + (on ? "M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11" : "M17 9.5l5 5M22 9.5l-5 5") + '"/></svg>';
        b.setAttribute("aria-pressed", String(on));
      });
    }
    return {
      tone: tone,
      noise: noise,
      chip: function () { tone(2100, 0.05, "triangle", 0.05, 1500); tone(3100, 0.035, "triangle", 0.03, 2400, 0.028); },
      card: function () { noise(0.09, 0.12, 2600, 0, "bandpass"); },
      win: function (big) { [523, 659, 784, 1047].concat(big ? [1319, 1568] : []).forEach(function (f, i) { tone(f, 0.28, "triangle", 0.06, 0, i * 0.075); }); },
      lose: function () { tone(220, 0.34, "triangle", 0.06, 110); },
      /** The sound button for a side panel. */
      button: function () {
        var b = btn("hg-snd");
        b.title = "Geluid aan of uit";
        b.setAttribute("aria-label", "Geluid aan of uit");
        b.addEventListener("click", function () {
          on = !on;
          paint();
          try { chrome.storage.local.get(KEY, function (r) { var v = (r && r[KEY]) || {}, w = {}; v._sound = on; w[KEY] = v; chrome.storage.local.set(w); }); } catch (e) { /* only this session */ }
        });
        buttons.push(b);
        paint();
        return b;
      },
      /** Confetti over `host` (a positioned node); removes itself. */
      confetti: function (host, amount) {
        if (calm() || !host.isConnected) return;
        var c = h("canvas", "hg-confetti"), W = host.clientWidth, H = host.clientHeight, x = c.getContext("2d"), P = [], t0 = 0, last = 0;
        c.width = W; c.height = H;
        host.appendChild(c);
        var col = ["#ffd35c", "#ff6b6b", "#4dd4ac", "#6aa8ff", "#c78bff", "#ffffff"];
        for (var i = 0; i < (amount || 90); i++) P.push({ x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.5, vx: (Math.random() - 0.5) * 760, vy: -250 - Math.random() * 520, a: Math.random() * 6, va: (Math.random() - 0.5) * 14, s: 5 + Math.random() * 6, c: col[i % 6] });
        (function f(now) {
          if (!c.isConnected) return;
          now = now || performance.now();
          if (!t0) t0 = last = now;
          var dt = Math.min(0.04, (now - last) / 1000), age = (now - t0) / 1000;
          last = now;
          x.clearRect(0, 0, W, H);
          P.forEach(function (p) {
            p.vy += 900 * dt; p.vx *= 1 - 1.2 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt;
            x.save(); x.globalAlpha = Math.max(0, Math.min(1, 2.2 - age)); x.translate(p.x, p.y); x.rotate(p.a); x.scale(1, Math.cos(p.a * 1.7));
            x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.66); x.restore();
          });
          if (age < 2.2) requestAnimationFrame(f); else c.remove();
        })();
      },
      chips: chipStack,
    };
  })();
  window.sscHubFx = FX;

  var CHIPS = [1, 5, 25, 100, 500];
  /** A stack of chips worth about `amount`: the biggest chips first, eight at most. */
  function chipStack(amount) {
    var box = h("span", "hg-stack"), left = Math.max(1, Math.floor(amount)), list = [];
    for (var i = CHIPS.length - 1; i >= 0; i--) while (left >= CHIPS[i] && list.length < 8) { left -= CHIPS[i]; list.push(CHIPS[i]); }
    list.forEach(function (v, k) {
      var c = h("i", "hg-disc");
      c.setAttribute("data-v", String(v));
      c.style.setProperty("--k", String(k));
      box.appendChild(c);
    });
    box.style.setProperty("--n", String(list.length));
    return box;
  }

  /* ---------- playing cards ---------- */

  var SUIT_PATH = {
    "♥": "M0 11C-3 7-10 3-10-3c0-6 7-8 10-2 3-6 10-4 10 2 0 6-7 10-10 14z",
    "♦": "M0-12C3-7 6-3 9 0 6 3 3 7 0 12-3 7-6 3-9 0-6-3-3-7 0-12z",
    "♠": "M0-12C3-6 10-2 10 4c0 5-6 6-8.6 2.4C1.6 9 2.6 11 4 12h-8c1.4-1 2.4-3 2.6-5.6C-4 10-10 9-10 4-10-2-3-6 0-12z",
    "♣": "M0-12a5.3 5.3 0 0 1 4.3 8.4A5.3 5.3 0 1 1 1.5 4.8C1.7 8 2.6 11 4 12h-8c1.4-1 2.3-4 2.5-7.2A5.3 5.3 0 1 1-4.3-3.6 5.3 5.3 0 0 1 0-12z",
  };
  var PIPS = (function () {
    var L = 32, M = 50, R = 68, q = [29, 56.3, 83.7, 111];
    var four = [[L, 29], [R, 29], [L, 111], [R, 111]], six = four.concat([[L, 70], [R, 70]]), eight = [];
    q.forEach(function (y) { eight.push([L, y], [R, y]); });
    return { 2: [[M, 29], [M, 111]], 3: [[M, 29], [M, 70], [M, 111]], 4: four, 5: four.concat([[M, 70]]), 6: six, 7: six.concat([[M, 49]]), 8: six.concat([[M, 49], [M, 91]]), 9: eight.concat([[M, 70]]), 10: eight.concat([[M, 42.6], [M, 97.4]]) };
  })();
  /** Half a court figure (own drawing); the card shows it twice, turned around. */
  function court(rank, suit, main, second) {
    var skin = "#f5d2ae", gold = "#e9b63f", line = "#2a2230";
    var hair = rank === "Q" ? '<path d="M38 36c-2 14-4 20-2 26h28c2-6 0-12-2-26z" fill="#8a4b25"/>' : rank === "J" ? '<path d="M39 32c-3 8-3 14-1 18h24c2-4 2-10-1-18z" fill="#c98a3a"/>' : '<path d="M39 32c-2 6-2 12 0 17h22c2-5 2-11 0-17z" fill="#6b5a52"/>';
    var beard = rank === "K" ? '<path d="M41 40c0 12 5 17 9 19 4-2 9-7 9-19-4 4-14 4-18 0z" fill="#6b5a52"/><path d="M45 43c3-2 7-2 10 0" stroke="' + line + '" stroke-width="1.4" fill="none"/>' : '<path d="M47 44.5c2 1.6 4 1.6 6 0" stroke="#b3403f" stroke-width="1.6" fill="none" stroke-linecap="round"/>';
    var hat = rank === "K" ? '<path d="M37 28l-2-12 8 6 7-9 7 9 8-6-2 12z" fill="' + gold + '" stroke="' + line + '" stroke-width="1"/><circle cx="50" cy="23.500" r="2.200" fill="' + main + '"/>'
      : rank === "Q" ? '<path d="M38 28c0-5 2-8 4-9l3 4 5-7 5 7 3-4c2 1 4 4 4 9z" fill="' + gold + '" stroke="' + line + '" stroke-width="1"/><circle cx="50" cy="15.500" r="2" fill="' + main + '"/>'
      : '<path d="M36 29c-1-8 6-13 15-13 8 0 14 5 13 13z" fill="' + main + '" stroke="' + line + '" stroke-width="1"/><path d="M60 20c4-6 9-6 12-4-3 2-6 6-10 8z" fill="' + gold + '" stroke="' + line + '" stroke-width=".8"/>';
    return '<path d="M25 70c0-12 10-17 25-17s25 5 25 17z" fill="' + main + '"/><path d="M25 70c0-7 3-11 8-14l8 14zM75 70c0-7-3-11-8-14l-8 14z" fill="' + second + '"/>' +
      '<path d="M41 54l9 16 9-16" fill="' + gold + '" stroke="' + line + '" stroke-width="1"/>' + hair + '<path d="M46 46h8v9l-4 4-4-4z" fill="' + skin + '"/><ellipse cx="50" cy="37" rx="9.500" ry="11.500" fill="' + skin + '" stroke="' + line + '" stroke-width=".9"/>' + beard +
      '<circle cx="46.300" cy="36" r="1.250" fill="' + line + '"/><circle cx="53.700" cy="36" r="1.250" fill="' + line + '"/><path d="M50 37v4" stroke="#d39f78" stroke-width="1.200"/>' + hat +
      '<g transform="translate(33 26) scale(.52)"><path d="' + SUIT_PATH[suit] + '" fill="' + main + '" transform="translate(-4 0)"/></g>';
  }
  /**
   * One playing card. rank "A".."K", suit "♠♥♦♣"; `down` starts it face down (take data-down off to turn it).
   * `simple` shows one big suit in the middle, which stays readable on small cards (poker).
   */
  function cardNode(rank, suit, down, simple) {
    var red = suit === "♥" || suit === "♦", col = red ? "#d0213a" : "#1b2133";
    var node = h("div", "hg-card"), inner = h("div", "hg-card-in"), front = h("div", "hg-card-face"), s = "";
    function pip(x, y, k, turn) { return '<path d="' + SUIT_PATH[suit] + '" fill="' + col + '" transform="translate(' + x + " " + y + ") rotate(" + (turn ? 180 : 0) + ") scale(" + k + ')"/>'; }
    if (rank && suit) {
      var idx = '<text x="' + (simple ? 21 : 13) + '" y="' + (simple ? 37 : 22) + '" font-size="' + (simple ? 40 : 21) + '" text-anchor="middle" fill="' + col + '"' + (rank === "10" ? ' textLength="' + (simple ? 34 : 18) + '" lengthAdjust="spacingAndGlyphs"' : "") + ">" + rank + "</text>" + pip(simple ? 21 : 13, simple ? 55 : 33, simple ? 1.05 : 0.62);
      if (simple) s = idx + pip(62, 98, 2.5);
      else {
        s = idx + '<g transform="rotate(180 50 70)">' + idx + "</g>";
        if (rank === "A") s += pip(50, 70, suit === "♠" ? 2.7 : 2.2);
        else if (PIPS[rank]) PIPS[rank].forEach(function (p) { s += pip(p[0], p[1], 0.92, p[1] > 70); });
        else {
          var half = court(rank, suit, red ? "#c4213a" : "#23315c", red ? "#2c3d6e" : "#b5283d");
          s += '<rect x="24" y="12" width="52" height="116" rx="4" fill="#fff8e6" stroke="' + col + '" stroke-opacity=".5"/>' + half + '<g transform="rotate(180 50 70)">' + half + '</g><path d="M25 70h50" stroke="#2a2230" stroke-width="1"/>';
        }
      }
      front.innerHTML = '<svg viewBox="0 0 100 140" role="img" aria-label="' + rank + " " + ({ "♠": "schoppen", "♥": "harten", "♦": "ruiten", "♣": "klaveren" })[suit] + '">' + s + "</svg>";
    }
    inner.appendChild(front);
    inner.appendChild(h("div", "hg-card-back"));
    node.appendChild(inner);
    if (down) node.setAttribute("data-down", "1");
    return node;
  }
  window.sscHubCard = cardNode;

  /* ---------- shared controls ---------- */

  /** Bet field with ½, 2× and Max; clamps to [1, balance]. */
  function betControl(api, start, onChange) {
    var wrap = h("div", "hg-field");
    wrap.appendChild(h("span", "hg-label", "Inzet"));
    var row = h("div", "hg-bet");
    var input = h("input", "hg-bet-input");
    input.type = "number";
    input.min = "1";
    input.step = "1";
    input.inputMode = "numeric";
    input.value = String(start || 10);
    input.setAttribute("aria-label", "Inzet in munten");
    row.appendChild(h("span", "hg-coin"));
    row.appendChild(input);
    wrap.appendChild(row);
    var quick = h("div", "hg-quick");
    function value() {
      var v = Math.floor(Number(input.value) || 0);
      return Math.max(1, Math.min(v, Math.max(1, api.coins())));
    }
    function set(v) {
      input.value = String(Math.max(1, Math.min(Math.floor(v), Math.max(1, api.coins()))));
      if (onChange) onChange(value());
    }
    input.addEventListener("change", function () { set(value()); });
    var all = [input].concat([["½", function () { return value() / 2; }], ["2×", function () { return value() * 2; }], ["+25", function () { return value() + 25; }], ["+100", function () { return value() + 100; }], ["Max", function () { return api.coins(); }]].map(function (q) {
      var b = btn("hg-mini", q[0]);
      b.addEventListener("click", function () { FX.chip(); set(q[1]()); });
      quick.appendChild(b);
      return b;
    }));
    wrap.appendChild(quick);
    return {
      node: wrap,
      value: value,
      disable: function (off) { all.forEach(function (n) { n.disabled = !!off; }); },
    };
  }

  function segmented(label, options, initial, onPick) {
    var wrap = h("div", "hg-field");
    wrap.appendChild(h("span", "hg-label", label));
    var row = h("div", "hg-seg");
    var buttons = options.map(function (o) {
      var b = btn("hg-seg-btn", o[1]);
      b.setAttribute("data-on", o[0] === initial ? "1" : "0");
      b.addEventListener("click", function () {
        buttons.forEach(function (x) { x.setAttribute("data-on", x === b ? "1" : "0"); });
        onPick(o[0]);
      });
      row.appendChild(b);
      return b;
    });
    wrap.appendChild(row);
    return {
      node: wrap,
      disable: function (off) { buttons.forEach(function (b) { b.disabled = !!off; }); },
      clear: function (v) { buttons.forEach(function (x, i) { x.setAttribute("data-on", options[i][0] === v ? "1" : "0"); }); },
    };
  }

  function statLine(label) {
    var row = h("div", "hg-stat");
    row.appendChild(h("span", null, label));
    var v = h("b", null, "–");
    row.appendChild(v);
    return { node: row, set: function (t) { v.textContent = t; } };
  }

  /** The last results, newest first. */
  function historyRow(side, label, max) {
    var f = h("div", "hg-field"), row = h("div", "hg-history");
    f.appendChild(h("span", "hg-label", label));
    f.appendChild(row);
    side.appendChild(f);
    return function (node) {
      row.insertBefore(node, row.firstChild);
      while (row.children.length > max) row.lastChild.remove();
    };
  }

  /** The result in the middle of the board: "+120" with a line under it. */
  function banner(host, kind, big, small) {
    var old = host.querySelector(".hg-banner");
    if (old) old.remove();
    var b = h("div", "hg-banner");
    b.setAttribute("data-kind", kind);
    b.setAttribute("role", "status");
    b.appendChild(h("b", null, big));
    if (small) b.appendChild(h("span", null, small));
    host.appendChild(b);
    setTimeout(function () { b.setAttribute("data-out", "1"); setTimeout(function () { b.remove(); }, 350); }, 1900);
  }

  /** Space starts the main button of a game, unless somebody types or stands on another button. */
  function onKeys(root, api, fn) {
    var viaTab = false; // a button you clicked keeps the focus, but space must still play the game and not press it again
    function track(e) { if (e.type === "pointerdown") viaTab = false; else if (e.key === "Tab") viaTab = true; }
    document.addEventListener("pointerdown", track, true);
    document.addEventListener("keydown", track, true);
    api.onDispose(function () { document.removeEventListener("pointerdown", track, true); document.removeEventListener("keydown", track, true); });
    function on(e) {
      if (!root.isConnected || e.ctrlKey || e.metaKey || e.altKey) return;
      var t = (e.composedPath && e.composedPath()[0]) || e.target;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if ((e.key === " " || e.key === "Enter") && t && t.tagName === "BUTTON" && !t.classList.contains("hg-main") && viaTab) return; // reached with Tab: the button's own key
      if (fn(e.key.toLowerCase(), e.repeat)) { e.preventDefault(); e.stopPropagation(); }
    }
    document.addEventListener("keydown", on, true);
    api.onDispose(function () { document.removeEventListener("keydown", on, true); });
  }

  /** Canvas backing store for a CSS size; returns the pixel ratio. */
  function fit(cv, w, hh) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    cv.width = Math.max(1, Math.round(w * dpr));
    cv.height = Math.max(1, Math.round(hh * dpr));
    cv.style.width = w + "px";
    cv.style.height = hh + "px";
    return dpr;
  }

  /* ================================================================ */
  /* Mines                                                             */
  /* ================================================================ */

  var GEM_SVG = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M17 12h30l13 15-28 29L4 27z" fill="#12b98a"/><path d="M17 12h30l-7 15H24z" fill="#a8ffe2"/><path d="M4 27h20l8 29z" fill="#0c8f6d"/>' +
    '<path d="M60 27H40l-8 29z" fill="#0a7a5e"/><path d="M24 27h16l-8 29z" fill="#2fe0ac"/><path d="M17 12l7 15H4z" fill="#5df2c6"/><path d="M47 12l-7 15h20z" fill="#38d8a8"/><path d="M20 15h12l-4 9h-5z" fill="#fff" opacity=".75"/></svg>';
  var BOMB_SVG = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M44 18c2-8 8-10 13-7" stroke="#d9b48a" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="57" cy="11" r="5" fill="#ffb02e"/><circle cx="57" cy="11" r="2.500" fill="#fff3c4"/>' +
    '<rect x="36" y="13" width="13" height="10" rx="2.500" transform="rotate(38 42 18)" fill="#3a4256"/><circle cx="29" cy="38" r="21" fill="#171b27"/><path d="M29 59a21 21 0 0 0 20-27 21 21 0 0 1-34 21 21 21 0 0 0 14 6z" fill="#0a0c13"/><ellipse cx="21" cy="29" rx="7" ry="4.500" transform="rotate(-38 21 29)" fill="#fff" opacity=".5"/></svg>';

  function mineMultiplier(mines, picks) {
    var m = 1;
    for (var i = 0; i < picks; i++) m *= (25 - i) / (25 - mines - i);
    return picks ? 0.97 * m : 1;
  }

  function mines(stage, side, api) {
    var round = null; // { bet, mines, field: bool[25], picks, over }
    var mineCount = 3;
    stage.classList.add("hg-scene", "hg-scene--mines");

    var ladder = h("div", "hg-mn-ladder");
    var board = h("div", "hg-mn-board");
    var tiles = [];
    for (var i = 0; i < 25; i++) {
      (function (idx) {
        var t = btn("hg-mn-tile");
        t.setAttribute("aria-label", "Vak " + (idx + 1));
        var inner = h("span", "hg-mn-inner");
        inner.appendChild(h("span", "hg-mn-front"));
        var back = h("span", "hg-mn-back");
        inner.appendChild(back);
        t.appendChild(inner);
        t.addEventListener("click", function () { pick(idx); });
        tiles.push({ node: t, back: back });
        board.appendChild(t);
      })(i);
    }
    var fitBox = h("div", "hg-mn-fit");
    fitBox.appendChild(board);
    stage.appendChild(ladder);
    stage.appendChild(fitBox);

    side.appendChild(FX.button());
    var bet = betControl(api, 10, function () { paint(); });
    side.appendChild(bet.node);

    var minesField = h("div", "hg-field");
    var minesLabel = h("span", "hg-label");
    var slider = h("input", "hg-range");
    slider.type = "range";
    slider.min = "1";
    slider.max = "24";
    slider.setAttribute("aria-label", "Aantal mijnen");
    slider.addEventListener("input", function () { setMines(Number(slider.value)); });
    minesField.appendChild(minesLabel);
    minesField.appendChild(slider);
    var presets = h("div", "hg-quick");
    var presetButtons = [1, 3, 5, 10, 24].map(function (n) {
      var b = btn("hg-mini", n);
      b.addEventListener("click", function () { setMines(n); });
      presets.appendChild(b);
      return b;
    });
    minesField.appendChild(presets);
    side.appendChild(minesField);
    function setMines(n) { mineCount = n; paint(); }

    var stats = h("div", "hg-stats");
    var sNext = statLine("Kans op een diamant"), sWin = statLine("Uitbetaling nu");
    stats.appendChild(sNext.node);
    stats.appendChild(sWin.node);
    side.appendChild(stats);
    var main = btn("hg-main", "Start");
    side.appendChild(main);
    var lucky = btn("hg-ghost", "Willekeurig vak (R)");
    side.appendChild(lucky);
    var note = h("div", "hg-note", "Zoek diamanten en ontwijk de mijnen. Stop op tijd om je winst te innen.");
    side.appendChild(note);

    function live() { return !!round && !round.over; }
    function paint() {
      var m = live() ? round.mines : mineCount, picks = live() ? round.picks : 0;
      slider.value = String(m);
      minesLabel.textContent = "Mijnen: " + m;
      presetButtons.forEach(function (b) { b.setAttribute("data-on", b.textContent === String(m) ? "1" : "0"); });
      var safe = 25 - m - picks;
      sNext.set(safe > 0 ? Math.round((safe / (25 - picks)) * 100) + "%" : "–");
      sWin.set(live() ? fmt(Math.floor(round.bet * mineMultiplier(m, picks))) : "–");
      // the ladder: what every next diamond makes of your bet
      ladder.textContent = "";
      var from = Math.max(1, Math.min(picks, 25 - m - 5));
      for (var k = from; k < from + 6 && k <= 25 - m; k++) {
        var s = h("span", "hg-mn-step", times(Number(mineMultiplier(m, k).toFixed(2))));
        s.setAttribute("data-s", k < picks || (k === picks && picks) ? (k === picks ? "now" : "done") : k === picks + 1 ? "next" : "");
        ladder.appendChild(s);
      }
      main.disabled = live() && !round.picks;
      main.textContent = !live() ? "Start" : round.picks ? "Innen: " + fmt(Math.floor(round.bet * mineMultiplier(m, picks))) : "Kies een vak";
      main.setAttribute("data-cash", live() && round.picks ? "1" : "0");
      lucky.disabled = !live();
      bet.disable(live());
      slider.disabled = live();
      presetButtons.forEach(function (b) { b.disabled = live(); });
    }

    function start() {
      var b = bet.value();
      if (!api.take(b)) { note.textContent = "Niet genoeg munten."; return; }
      tiles.forEach(function (t) {
        ["data-state", "data-dim", "data-boom"].forEach(function (a) { t.node.removeAttribute(a); });
        t.node.disabled = false;
      });
      var old = stage.querySelector(".hg-banner");
      if (old) old.remove();
      var field = [], placed = 0;
      for (var j = 0; j < 25; j++) field.push(false);
      while (placed < mineCount) {
        var k = rand(25);
        if (!field[k]) { field[k] = true; placed++; }
      }
      round = { bet: b, mines: mineCount, field: field, picks: 0, over: false };
      board.setAttribute("data-live", "1");
      note.textContent = "Klik op een vak.";
      FX.chip();
      paint();
    }

    function reveal(idx, dim, delay) {
      var t = tiles[idx];
      if (t.node.getAttribute("data-state")) return;
      var bomb = round.field[idx];
      t.back.innerHTML = bomb ? BOMB_SVG : GEM_SVG;
      t.node.style.setProperty("--d", (delay || 0) + "ms");
      t.node.setAttribute("data-state", bomb ? "bomb" : "gem");
      if (dim) t.node.setAttribute("data-dim", "1");
      t.node.disabled = true;
    }

    /** Turn the rest around, in rings from tile `from`. */
    function finish(from) {
      round.over = true;
      board.removeAttribute("data-live");
      for (var j = 0; j < 25; j++) reveal(j, true, 260 + Math.hypot((j % 5) - (from % 5), ((j / 5) | 0) - ((from / 5) | 0)) * 85);
      paint();
    }

    function sparks(idx, colors, n) {
      if (calm()) return;
      var t = tiles[idx].node;
      for (var k = 0; k < n; k++) {
        var s = h("i", "hg-spark"), a = (k / n) * 6.283 + Math.random() * 0.5, d = 45 + Math.random() * 55;
        s.style.cssText = "background:" + colors[k % colors.length] + ";--x:" + (Math.cos(a) * d).toFixed(0) + "px;--y:" + (Math.sin(a) * d).toFixed(0) + "px";
        t.appendChild(s);
        setTimeout(function (n2) { n2.remove(); }, 700, s);
      }
    }

    function pick(idx) {
      if (!live() || tiles[idx].node.getAttribute("data-state")) return;
      reveal(idx, false);
      if (round.field[idx]) {
        tiles[idx].node.setAttribute("data-boom", "1");
        board.setAttribute("data-shake", "1");
        setTimeout(function () { board.removeAttribute("data-shake"); }, 450);
        FX.noise(0.7, 0.3, 420);
        FX.tone(120, 0.5, "sine", 0.16, 38);
        sparks(idx, ["#ffb02e", "#ff5a3c", "#fff3c4"], 16);
        note.textContent = "Boem! Je inzet van " + fmt(round.bet) + " is weg.";
        banner(stage, "lose", "Boem!", "-" + fmt(round.bet) + " munten");
        finish(idx);
        return;
      }
      round.picks++;
      FX.tone(520 * Math.pow(1.0595, Math.min(24, round.picks * 2)), 0.22, "triangle", 0.07);
      FX.tone(1040 * Math.pow(1.0595, Math.min(24, round.picks * 2)), 0.3, "sine", 0.035, 0, 0.05);
      sparks(idx, ["#5df2c6", "#ffffff"], 8);
      round.last = idx;
      if (round.picks >= 25 - round.mines) cashOut();
      else paint();
    }

    function cashOut() {
      if (!live() || !round.picks) return;
      var mult = mineMultiplier(round.mines, round.picks), win = Math.floor(round.bet * mult);
      api.give(win);
      api.record(win - round.bet);
      note.textContent = "Geïnd: " + fmt(win) + " munten.";
      banner(stage, "win", "+" + fmt(win), times(Number(mult.toFixed(2))));
      FX.win(mult >= 5);
      if (mult >= 3) FX.confetti(stage, 100);
      finish(round.last);
    }
    function random() {
      if (!live()) return;
      var free = [];
      tiles.forEach(function (t, k) { if (!t.node.getAttribute("data-state")) free.push(k); });
      pick(free[rand(free.length)]);
    }

    main.addEventListener("click", function () { if (live()) cashOut(); else start(); });
    lucky.addEventListener("click", random);
    onKeys(stage, api, function (k, repeat) {
      if (repeat) return k === " ";
      if (k === " ") { if (live()) cashOut(); else start(); return true; }
      if (k === "r") { random(); return true; }
      return false;
    });
    // Leaving mid-round: cash out what was found, or hand an untouched bet back.
    api.onDispose(function () {
      if (!live()) return;
      api.give(round.picks ? Math.floor(round.bet * mineMultiplier(round.mines, round.picks)) : round.bet);
      round.over = true;
    });
    paint();
  }

  /* ================================================================ */
  /* Plinko                                                            */
  /* ================================================================ */

  /*
   * The slot is decided first, by twelve fair left/right flips (one per peg
   * row), so the odds are exactly binomial and the payout table below can be
   * calculated. plinkoFall() then looks for a real fall that ends there, row
   * by row: gravity and bounces only, with a little chance in every bounce
   * (no peg is perfectly round). A row where the ball went the other way is
   * tried again. The whole fall is known before the ball drops.
   *
   * Payouts (x bet) per slot, edge to edge, tuned to a return of about 96 %,
   * the same house edge as Mines and Roulette (97 %).
   */
  var PLINKO_ROWS = 12;
  var PLINKO_PAY = {
    laag: [5, 3.7, 2.6, 1.7, 1.1, 0.7, 0.6, 0.7, 1.1, 1.7, 2.6, 3.7, 5],
    midden: [12, 7.7, 4.5, 2.4, 1.05, 0.45, 0.35, 0.45, 1.05, 2.4, 4.5, 7.7, 12],
    hoog: [30, 16, 7.2, 2.7, 0.8, 0.25, 0.2, 0.25, 0.8, 2.7, 7.2, 16, 30],
  };

  var PL = { W: 600, TOP: 58, S: 42, ROW_H: 39, R_BALL: 9, R_PEG: 4.6, G: 2700, E: 0.42, HZ: 240 };
  PL.BUCKETS = PLINKO_ROWS + 1;
  PL.BUCKET_Y = PL.TOP + (PLINKO_ROWS - 1) * PL.ROW_H + PL.ROW_H * 0.8; // the ball's centre when it reaches the slots
  PL.H = PL.BUCKET_Y + 56;
  PL.BUCKET_LEFT = PL.W / 2 - (PL.BUCKETS / 2) * PL.S;

  /** Row r has r + 3 pegs, shifted half a gap per row: a triangle. */
  function plinkoPegs() {
    var pegs = [];
    for (var r = 0; r < PLINKO_ROWS; r++) {
      for (var i = 0, n = r + 3; i < n; i++) pegs.push({ x: PL.W / 2 + (i - (n - 1) / 2) * PL.S, y: PL.TOP + r * PL.ROW_H, row: r, hit: -1e9 });
    }
    return pegs;
  }

  /** Twelve flips -> the middle of the gap the ball goes through in every row, and the slot it ends in. */
  function plinkoPlan() {
    var gx = [], j = 0;
    for (var r = 0; r < PLINKO_ROWS; r++) {
      if (rand(2) === 1) j++;
      gx.push(PL.W / 2 + (j + 0.5 - (r + 2) / 2) * PL.S);
    }
    return { gx: gx, bucket: j };
  }

  /** One fixed step of gravity and bouncing; `loose` turns every bounce by up to that many radians. Returns the peg hit or -1. */
  function plinkoStep(b, pegs, loose) {
    var dt = 1 / PL.HZ, hit = -1, contact = PL.R_BALL + PL.R_PEG;
    b.vy += PL.G * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    var near = Math.round((b.y - PL.TOP) / PL.ROW_H);
    for (var r = Math.max(0, near - 1); r <= Math.min(PLINKO_ROWS - 1, near + 1); r++) {
      for (var p = (r * (r + 5)) / 2, end = p + r + 3; p < end; p++) {
        var dx = b.x - pegs[p].x, dy = b.y - pegs[p].y, d = Math.sqrt(dx * dx + dy * dy);
        if (d >= contact) continue;
        var nx = d ? dx / d : 0, ny = d ? dy / d : -1;
        b.x = pegs[p].x + nx * contact;
        b.y = pegs[p].y + ny * contact;
        var a = (Math.random() - 0.5) * 2 * loose, ca = Math.cos(a), sa = Math.sin(a), tx = nx * ca - ny * sa;
        ny = nx * sa + ny * ca;
        nx = tx;
        var vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          b.vx = (b.vx - (1 + PL.E) * vn * nx) * 0.93;
          b.vy = (b.vy - (1 + PL.E) * vn * ny) * 0.93;
          hit = p;
        }
      }
    }
    return hit;
  }

  /** The fall for a plan: { x: [], y: [] } at PL.HZ, plus hits [[step, peg], ...]. */
  function plinkoFall(plan, pegs) {
    var parts = [], tries = 0, total = 0;
    while (parts.length < PLINKO_ROWS) {
      var r = parts.length, goal = r === PLINKO_ROWS - 1 ? PL.BUCKET_Y : PL.TOP + (r + 0.5) * PL.ROW_H;
      var from = r ? parts[r - 1].end : { x: PL.W / 2 + (Math.random() - 0.5) * 9, y: 8, vx: (Math.random() - 0.5) * 26, vy: 0 }, b = { x: from.x, y: from.y, vx: from.vx, vy: from.vy }, xs = [], ys = [], hits = [];
      while (b.y < goal && xs.length < 500) {
        var hit = plinkoStep(b, pegs, 0.45);
        if (hit >= 0) hits.push([xs.length, hit]);
        xs.push(b.x);
        ys.push(b.y);
      }
      // the ball must come through the planned gap, above the next pin and without much sideways speed
      if (b.y >= goal && Math.abs(b.x - plan.gx[r]) < PL.S * 0.3 && Math.abs(b.vx) < 105) { parts.push({ x: xs, y: ys, hits: hits, end: b }); tries = 0; continue; }
      if (++total > 60000) throw new Error("plinko: no fall found"); // the test drops thousands of balls and never gets near this
      // some bounces cannot go the other way any more: then the rows before it are played again too
      if (++tries > 40) { parts.length = Math.max(0, r - 1 - Math.floor(Math.random() * 3)); tries = 0; }
    }
    var out = { x: [], y: [], hits: [] };
    parts.forEach(function (q) {
      q.hits.forEach(function (t) { out.hits.push([out.x.length + t[0], t[1]]); });
      out.x = out.x.concat(q.x);
      out.y = out.y.concat(q.y);
    });
    out.tries = total;
    return out;
  }

  /** Exact return of a risk level: sum of binomial odds x payout. */
  function plinkoReturn(risk) {
    var c = 1, total = 0;
    PLINKO_PAY[risk].forEach(function (m, k) {
      total += (c / Math.pow(2, PLINKO_ROWS)) * m;
      c = (c * (PLINKO_ROWS - k)) / (k + 1);
    });
    return total;
  }

  /** The numbers the test checks: odds, payout tables and a physics run. */
  function plinkoTest(balls) {
    var pegs = plinkoPegs(), out = { returns: {}, balls: balls, planned: 0, exact: 0, maxSeconds: 0, avgSeconds: 0, maxJump: 0, minGap: 1e9, slots: new Array(PL.BUCKETS).fill(0) }, sum = 0;
    Object.keys(PLINKO_PAY).forEach(function (k) { out.returns[k] = plinkoReturn(k); });
    for (var i = 0; i < balls; i++) {
      var plan = plinkoPlan(), f = plinkoFall(plan, pegs), n = f.x.length;
      out.planned++;
      out.slots[plan.bucket]++;
      if (Math.floor((f.x[n - 1] - PL.BUCKET_LEFT) / PL.S) === plan.bucket) out.exact++;
      for (var k = 1; k < n; k++) {
        out.maxJump = Math.max(out.maxJump, Math.hypot(f.x[k] - f.x[k - 1], f.y[k] - f.y[k - 1]));
        if (i < 200) for (var p = 0; p < pegs.length; p++) out.minGap = Math.min(out.minGap, Math.hypot(f.x[k] - pegs[p].x, f.y[k] - pegs[p].y));
      }
      sum += n / PL.HZ;
      out.maxTries = Math.max(out.maxTries || 0, f.tries);
      out.maxSeconds = Math.max(out.maxSeconds, n / PL.HZ);
    }
    out.avgSeconds = balls ? sum / balls : 0;
    out.contact = PL.R_BALL + PL.R_PEG;
    return out;
  }

  var PL_COL = ["#ff3b57", "#ff5548", "#ff7a3d", "#ff9d36", "#ffbd3a", "#ffd34a", "#ffe07a"]; // edge to middle

  function plinko(stage, side, api) {
    var risk = "midden", pegs = plinkoPegs(), balls = [], sparks = [], hitAt = new Array(PL.BUCKETS).fill(-1e9);
    stage.classList.add("hg-scene", "hg-scene--plinko");
    var canvas = h("canvas", "hg-pl-canvas");
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Plinkobord met twaalf rijen pinnen");
    stage.appendChild(canvas);
    var ctx = canvas.getContext("2d"), back = document.createElement("canvas"), k = 1, ox = 0, oy = 0, dpr = 1;

    side.appendChild(FX.button());
    var bet = betControl(api, 10);
    side.appendChild(bet.node);
    side.appendChild(segmented("Risico", [["laag", "Laag"], ["midden", "Midden"], ["hoog", "Hoog"]], risk, function (v) { risk = v; paintOdds(); draw(performance.now()); }).node);
    var drop = btn("hg-main", "Laat vallen");
    side.appendChild(drop);
    var stats = h("div", "hg-stats"), sBack = statLine("Terugbetaling"), sNet = statLine("Deze sessie"), net = 0;
    stats.appendChild(sBack.node);
    stats.appendChild(sNet.node);
    side.appendChild(stats);
    function paintOdds() { sBack.set((plinkoReturn(risk) * 100).toFixed(1).replace(".", ",") + "%"); }
    paintOdds();
    sNet.set("0");
    var addHistory = historyRow(side, "Laatste ballen", 8);
    var note = h("div", "hg-note", "Hou de knop (of spatie) ingedrukt voor een regen van ballen.");
    side.appendChild(note);

    function tint(idx) { return PL_COL[Math.min(idx, PL.BUCKETS - 1 - idx)]; }

    /** Everything that never moves, drawn once per size: the light behind the board and the pins. */
    function resize() {
      var W = stage.clientWidth, H = stage.clientHeight;
      if (!W || !H) return;
      dpr = fit(canvas, W, H);
      k = Math.min((W - 24) / PL.W, (H - 20) / PL.H);
      ox = (W - PL.W * k) / 2;
      oy = (H - PL.H * k) / 2;
      back.width = canvas.width;
      back.height = canvas.height;
      var c = back.getContext("2d");
      c.setTransform(dpr * k, 0, 0, dpr * k, ox * dpr, oy * dpr);
      var g = c.createRadialGradient(PL.W / 2, 200, 20, PL.W / 2, 260, 380);
      g.addColorStop(0, "rgba(120,130,255,.26)");
      g.addColorStop(1, "rgba(120,130,255,0)");
      c.fillStyle = g;
      c.fillRect(-400, -100, 1400, 900);
      pegs.forEach(function (p) {
        c.fillStyle = "rgba(4,6,22,.5)";
        c.beginPath(); c.ellipse(p.x + 2.5, p.y + 5, PL.R_PEG * 1.15, PL.R_PEG, 0, 0, 7); c.fill();
        var m = c.createRadialGradient(p.x - 1.6, p.y - 1.8, 0.4, p.x, p.y, PL.R_PEG);
        m.addColorStop(0, "#ffffff"); m.addColorStop(0.45, "#d5dcff"); m.addColorStop(1, "#7480c4");
        c.fillStyle = m;
        c.beginPath(); c.arc(p.x, p.y, PL.R_PEG, 0, 7); c.fill();
      });
      draw(performance.now());
    }
    var ro = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(stage);

    function slot(c, x, y, w, hh, r) {
      c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + hh, r); c.arcTo(x + w, y + hh, x, y + hh, r); c.arcTo(x, y + hh, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
    }

    function draw(now) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(back, 0, 0);
      ctx.setTransform(dpr * k, 0, 0, dpr * k, ox * dpr, oy * dpr);
      // a pin that was just hit lights up and sends out a ring
      pegs.forEach(function (p) {
        var a = (now - p.hit) / 420;
        if (a < 0 || a >= 1) return;
        ctx.globalAlpha = (1 - a) * 0.55;
        ctx.strokeStyle = "#ffe07a"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, PL.R_PEG + 13 * a, 0, 7); ctx.stroke();
        ctx.globalAlpha = 1 - a;
        ctx.fillStyle = "#fff0b3";
        ctx.beginPath(); ctx.arc(p.x, p.y, PL.R_PEG + 0.6, 0, 7); ctx.fill();
        ctx.globalAlpha = 1;
      });
      // balls (behind the slots, so they sink into them)
      balls.forEach(function (b) {
        var step = Math.min(b.f.x.length - 1.001, Math.max(0, (now - b.t0) / 1000 * PL.HZ)), i = Math.floor(step), q = step - i, f = b.f;
        var x = f.x[i] + (f.x[i + 1] - f.x[i]) * q, y = f.y[i] + (f.y[i + 1] - f.y[i]) * q;
        if (b.done) y += Math.min(1, (now - b.done) / 160) * 34;
        for (var s = 8; s >= 1; s--) {
          var j = i - s * 5;
          if (j < 0 || b.done) continue;
          ctx.globalAlpha = 0.2 * (1 - s / 9);
          ctx.fillStyle = b.col;
          ctx.beginPath(); ctx.arc(f.x[j], f.y[j], PL.R_BALL * (1 - s * 0.07), 0, 7); ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = "rgba(4,6,22,.45)";
        ctx.beginPath(); ctx.arc(x + 3, y + 6, PL.R_BALL * 0.95, 0, 7); ctx.fill();
        var g = ctx.createRadialGradient(x - 3, y - 3.5, 0.5, x, y, PL.R_BALL);
        g.addColorStop(0, "#fff"); g.addColorStop(0.32, b.light); g.addColorStop(1, b.col);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, PL.R_BALL, 0, 7); ctx.fill();
      });
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (var s2 = 0; s2 < PL.BUCKETS; s2++) {
        var a2 = (now - hitAt[s2]) / 420, push = a2 >= 0 && a2 < 1 ? Math.sin(a2 * Math.PI) * 9 * (1 - a2 * 0.4) : 0, col = tint(s2);
        var bx = PL.BUCKET_LEFT + s2 * PL.S + 2, by = PL.BUCKET_Y + 6 + push, bw = PL.S - 4;
        if (push) { ctx.shadowColor = col; ctx.shadowBlur = 26 * dpr; }
        ctx.fillStyle = "rgba(0,0,0,.35)"; slot(ctx, bx, by + 4, bw, 32, 8); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = col; slot(ctx, bx, by, bw, 32, 8); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,.3)"; slot(ctx, bx + 3, by + 2.5, bw - 6, 9, 5); ctx.fill();
        var m = times(PLINKO_PAY[risk][s2]);
        ctx.fillStyle = "#2b0c12";
        ctx.font = "800 " + (m.length > 5 ? 11 : 13) + "px system-ui, sans-serif";
        ctx.fillText(m, bx + bw / 2, by + 17);
      }
      sparks.forEach(function (p) {
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2)); ctx.fillStyle = p.c;
        if (p.t) { ctx.font = "900 19px system-ui, sans-serif"; ctx.fillText(p.t, p.x, p.y); }
        else { ctx.beginPath(); ctx.arc(p.x, p.y, 2.6, 0, 7); ctx.fill(); }
      });
      ctx.globalAlpha = 1;
    }

    function pay(b) {
      var win = Math.round(b.bet * PLINKO_PAY[b.risk][b.slot]);
      if (win > 0) api.give(win);
      return win;
    }
    function land(b, now) {
      var idx = b.slot, m = PLINKO_PAY[b.risk][idx], win = pay(b), diff = win - b.bet, x = PL.BUCKET_LEFT + (idx + 0.5) * PL.S;
      api.record(diff);
      net += diff;
      sNet.set((net > 0 ? "+" : "") + fmt(net));
      hitAt[idx] = now;
      var chip = h("span", "hg-hist", times(m));
      chip.style.setProperty("--c", tint(idx));
      addHistory(chip);
      sparks.push({ t: (diff > 0 ? "+" : "") + fmt(diff), x: x, y: PL.BUCKET_Y - 14, vx: 0, vy: -46, g: 0, life: 1.1, c: diff >= 0 ? "#7dffb0" : "#ff9aa5" });
      if (m > 1 && !calm()) for (var i = 0; i < Math.min(46, 8 + m * 3); i++) sparks.push({ x: x, y: PL.BUCKET_Y, vx: (Math.random() - 0.5) * 260, vy: -120 - Math.random() * 260, g: 620, life: 0.5 + Math.random() * 0.5, c: i % 3 ? tint(idx) : "#fff" });
      if (m >= 7) { FX.win(true); FX.confetti(stage, 120); }
      else if (m > 1) { FX.tone(660, 0.18, "triangle", 0.06, 880); FX.tone(990, 0.22, "triangle", 0.045, 0, 0.07); }
      else FX.tone(190, 0.14, "sine", 0.07, 120);
    }

    var frame = 0, last = 0, lastBusy = 0, lastTick = 0;
    function loop(now) {
      frame = 0;
      if (!stage.isConnected) return;
      var dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      for (var i = balls.length - 1; i >= 0; i--) {
        var b = balls[i], step = (now - b.t0) / 1000 * PL.HZ;
        while (b.next < b.f.hits.length && b.f.hits[b.next][0] <= step) {
          var p = pegs[b.f.hits[b.next++][1]];
          if (p.hit !== now && now - lastTick > 28) { FX.tone(620 + p.row * 48, 0.05, "sine", 0.03); lastTick = now; }
          p.hit = now;
        }
        if (!b.done && step >= b.f.x.length - 1) { b.done = now; land(b, now); }
        else if (b.done && now - b.done > 170) balls.splice(i, 1);
      }
      sparks = sparks.filter(function (p) { p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; return p.life > 0; });
      if (balls.length || sparks.length) lastBusy = now;
      draw(now);
      if (now - lastBusy < 600) frame = requestAnimationFrame(loop);
      else last = 0;
    }

    var COLORS = [["#ff4d6d", "#ffb3c1"], ["#ffb703", "#ffe8a3"], ["#3ddc97", "#c4ffe4"], ["#4cc9f0", "#cdf3ff"], ["#b07bff", "#e6d6ff"]], dropped = 0;
    function dropBall() {
      if (balls.length >= 40) return;
      var b = bet.value();
      if (!api.take(b)) { note.textContent = "Niet genoeg munten."; stopHold(); return; }
      var plan = plinkoPlan(), c = COLORS[dropped++ % COLORS.length], now = performance.now();
      balls.push({ bet: b, risk: risk, slot: plan.bucket, f: plinkoFall(plan, pegs), t0: now, next: 0, done: 0, col: c[0], light: c[1] });
      lastBusy = now;
      if (!frame) frame = requestAnimationFrame(loop);
    }
    // one press is one ball; holding on keeps them coming
    var hold = 0;
    function stopHold() { clearInterval(hold); hold = 0; }
    function startHold() { stopHold(); dropBall(); hold = setInterval(dropBall, 170); }
    drop.addEventListener("pointerdown", function (e) { if (e.button === 0) startHold(); });
    ["pointerup", "pointercancel", "blur"].forEach(function (t) { window.addEventListener(t, stopHold); });
    drop.addEventListener("click", function (e) { if (e.detail === 0) dropBall(); }); // keyboard or screen reader
    onKeys(stage, api, function (key, repeat) {
      if (key !== " ") return false;
      if (!repeat || performance.now() - lastDrop > 170) { lastDrop = performance.now(); dropBall(); }
      return true;
    });
    var lastDrop = 0;
    api.onDispose(function () {
      if (ro) ro.disconnect();
      stopHold();
      ["pointerup", "pointercancel", "blur"].forEach(function (t) { window.removeEventListener(t, stopHold); });
      cancelAnimationFrame(frame);
      balls.forEach(function (b) { if (!b.done) pay(b); });
      balls = [];
    });
    resize();
  }

  /* ================================================================ */
  /* Blackjack                                                         */
  /* ================================================================ */

  /*
   * One standard 52-card deck, shuffled (Fisher-Yates on the crypto source)
   * and reshuffled before a round when fewer than 20 cards are left. The
   * dealer stands on every 17. Blackjack pays 3:2, a win 1:1, a push gives
   * the bet back, double takes exactly one more card for a second bet, and a
   * pair can be split once into two hands (21 after a split pays 1:1).
   */
  var SUITS = ["♠", "♥", "♦", "♣"];
  var RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

  function newDeck() {
    var deck = [];
    SUITS.forEach(function (s) { RANKS.forEach(function (r) { deck.push({ rank: r, suit: s }); }); });
    for (var i = deck.length - 1; i > 0; i--) {
      var j = rand(i + 1), t = deck[i];
      deck[i] = deck[j];
      deck[j] = t;
    }
    return deck;
  }

  function cardValue(c) { return c.rank === "A" ? 11 : Number(c.rank) || 10; }
  /** Best total of a hand: aces count 11 while that does not bust. */
  function handTotal(cards) {
    var total = 0, aces = 0;
    cards.forEach(function (c) { total += cardValue(c); if (c.rank === "A") aces++; });
    while (total > 21 && aces > 0) { total -= 10; aces--; }
    return { total: total, soft: aces > 0 };
  }
  function isBlackjack(cards) { return cards.length === 2 && handTotal(cards).total === 21; }

  /** What a finished hand pays back. `split` hands have no blackjack. Returns { kind, back }. */
  function bjSettle(cards, bet, dealer, split) {
    var p = handTotal(cards).total, d = handTotal(dealer).total, pbj = !split && isBlackjack(cards), dbj = isBlackjack(dealer);
    if (p > 21) return { kind: "lose", back: 0 };
    if (pbj && !dbj) return { kind: "blackjack", back: Math.round(bet * 2.5) };
    if (dbj && !pbj) return { kind: "lose", back: 0 };
    if (d > 21 || p > d) return { kind: "win", back: bet * 2 };
    return p === d ? { kind: "push", back: bet } : { kind: "lose", back: 0 };
  }

  function blackjack(stage, side, api) {
    var deck = newDeck(), dealer = [], hands = [], active = 0, phase = "idle", busy = false, timers = []; // phase: idle | deal | player | dealer
    stage.classList.add("hg-scene", "hg-scene--felt");
    var tally = { w: 0, l: 0, p: 0 };
    function later(fn, ms) { timers.push(setTimeout(fn, ms)); }

    var table = h("div", "hg-bj");
    table.innerHTML = '<svg class="hg-bj-print" viewBox="0 0 800 220" aria-hidden="true"><defs><path id="hgBjA" d="M90 20Q400 190 710 20"/><path id="hgBjB" d="M120 62Q400 218 680 62"/></defs>' +
      '<text font-size="25" letter-spacing="4"><textPath href="#hgBjA" startOffset="50%" text-anchor="middle">BLACKJACK BETAALT 3 OP 2</textPath></text>' +
      '<text font-size="14.500" letter-spacing="3" opacity=".8"><textPath href="#hgBjB" startOffset="50%" text-anchor="middle">DE BANK BLIJFT OP 17</textPath></text></svg>';
    var shoe = h("div", "hg-bj-shoe");
    shoe.appendChild(h("i"));
    var dealerRow = h("div", "hg-bj-row"), dealerCards = h("div", "hg-bj-cards"), dealerTag = h("span", "hg-bj-tag");
    dealerRow.appendChild(dealerCards);
    dealerRow.appendChild(dealerTag);
    var msg = h("div", "hg-bj-msg");
    msg.setAttribute("role", "status");
    var playerRow = h("div", "hg-bj-hands");
    var acts = h("div", "hg-bj-acts");
    function action(text, key, cls, fn) {
      var b = btn("hg-bj-act " + cls, text);
      b.appendChild(h("kbd", null, key));
      b.addEventListener("click", fn);
      acts.appendChild(b);
      return b;
    }
    var hitBtn = action("Kaart", "K", "hg-bj-act--hit", hit), standBtn = action("Blijven", "B", "hg-bj-act--stand", stand);
    var dblBtn = action("Verdubbel", "V", "", double), splitBtn = action("Splits", "S", "", split);
    [shoe, dealerRow, msg, playerRow, acts].forEach(function (n) { table.appendChild(n); });
    stage.appendChild(table);

    side.appendChild(FX.button());
    var bet = betControl(api, 10, paintBet);
    side.appendChild(bet.node);
    var dealBtn = btn("hg-main", "Delen");
    side.appendChild(dealBtn);
    var stats = h("div", "hg-stats"), wins = statLine("Gewonnen"), losses = statLine("Verloren"), pushes = statLine("Gelijk");
    [wins, losses, pushes].forEach(function (s) { stats.appendChild(s.node); });
    side.appendChild(stats);
    var addHistory = historyRow(side, "Laatste handen", 10);
    side.appendChild(h("div", "hg-note", "Kom zo dicht mogelijk bij 21 zonder erover te gaan. Een paar mag je één keer splitsen."));

    function say(t, kind) {
      msg.textContent = t;
      if (kind) msg.setAttribute("data-kind", kind); else msg.removeAttribute("data-kind");
    }
    function newHand(cards, amount) {
      var hand = { cards: cards, bet: amount, done: false };
      hand.node = h("div", "hg-bj-row hg-bj-hand");
      hand.row = h("div", "hg-bj-cards");
      hand.tag = h("span", "hg-bj-tag");
      hand.spot = h("div", "hg-bj-spot");
      var line = h("div", "hg-bj-line");
      line.appendChild(hand.spot);
      line.appendChild(hand.tag);
      hand.node.appendChild(hand.row);
      hand.node.appendChild(line);
      playerRow.appendChild(hand.node);
      paintSpot(hand);
      return hand;
    }
    function paintSpot(hand) {
      hand.spot.textContent = "";
      hand.spot.appendChild(chipStack(hand.bet));
      hand.spot.appendChild(h("b", null, fmt(hand.bet)));
    }
    /** Before a round the bet already lies on the table. */
    function paintBet() {
      if (phase !== "idle") return;
      if (hands.length) return;
      playerRow.textContent = "";
      newHand([], bet.value());
    }

    /** Only cards that lie face up count in the numbers on the table. */
    function seen(cards, row) { return cards.filter(function (c, i) { return row.children[i] && !row.children[i].hasAttribute("data-down"); }); }
    function paint() {
      hands.forEach(function (hd, i) {
        var up = seen(hd.cards, hd.row), t = handTotal(up);
        hd.tag.textContent = up.length ? (t.soft && t.total < 21 ? t.total - 10 + " / " + t.total : t.total) : "";
        hd.tag.setAttribute("data-bust", t.total > 21 ? "1" : "0");
        hd.node.setAttribute("data-active", phase === "player" && hands.length > 1 && i === active ? "1" : "0");
      });
      var open = seen(dealer, dealerCards), d = handTotal(open);
      dealerTag.textContent = open.length ? d.total : "";
      dealerTag.setAttribute("data-bust", d.total > 21 ? "1" : "0");
      var on = phase === "player", hd2 = hands[active], two = on && hd2.cards.length === 2 && api.coins() >= hd2.bet;
      bet.disable(phase !== "idle");
      dealBtn.disabled = phase !== "idle";
      acts.setAttribute("data-on", on ? "1" : "0");
      hitBtn.disabled = standBtn.disabled = !on;
      dblBtn.disabled = !two;
      splitBtn.disabled = !(two && hands.length === 1 && cardValue(hd2.cards[0]) === cardValue(hd2.cards[1]));
      wins.set(tally.w); losses.set(tally.l); pushes.set(tally.p);
    }

    /** Cards that already lie there glide aside for the new one. */
    function glide(row, change) {
      var old = Array.prototype.map.call(row.children, function (n) { return [n, n.getBoundingClientRect().left]; });
      change();
      old.forEach(function (o) {
        var dx = o[1] - o[0].getBoundingClientRect().left;
        if (dx && o[0].animate) o[0].animate([{ transform: "translateX(" + dx + "px)" }, { transform: "none" }], { duration: 380, easing: "ease-in-out" });
      });
    }
    function deal1(cards, row, down) {
      var c = deck.pop();
      cards.push(c);
      var node = cardNode(c.rank, c.suit, true);
      glide(row, function () { row.appendChild(node); });
      var a = shoe.getBoundingClientRect(), b = node.getBoundingClientRect();
      if (node.animate) node.animate([{ transform: "translate(" + (a.left - b.left) + "px," + (a.top - b.top) + "px) rotate(24deg)" }, { transform: "none" }], { duration: 520, easing: "cubic-bezier(.25,.7,.25,1)" });
      FX.card();
      if (!down) later(function () { node.removeAttribute("data-down"); FX.noise(0.05, 0.07, 3600, 0, "bandpass"); paint(); }, 480);
      return node;
    }

    /** First the chips move: the bank pays next to your bet, or takes it. Then the result. */
    function showdown() {
      phase = "dealer";
      hands.forEach(function (hd) {
        var kind = bjSettle(hd.cards, hd.bet, dealer, hands.length > 1).kind, a = dealerCards.getBoundingClientRect(), b = hd.spot.getBoundingClientRect();
        var from = "translate(" + (a.left + a.width / 2 - b.left - b.width / 2) + "px," + (a.top + a.height / 2 - b.top) + "px)";
        if (kind === "push" || !hd.spot.animate) return;
        if (kind === "lose") { hd.spot.animate([{ transform: "none" }, { transform: from, opacity: 0 }], { duration: 620, easing: "cubic-bezier(.5,0,.6,1)", fill: "forwards" }); return; }
        var pay = chipStack(hd.bet);
        hd.spot.insertBefore(pay, hd.spot.firstChild);
        pay.animate([{ transform: from }, { transform: "none" }], { duration: 620, easing: "cubic-bezier(.3,.6,.3,1)" });
      });
      later(FX.chip, 420);
      later(finish, 760);
    }
    function finish() {
      phase = "idle";
      var back = 0, staked = 0, kinds = [];
      hands.forEach(function (hd) {
        var r = bjSettle(hd.cards, hd.bet, dealer, hands.length > 1);
        back += r.back;
        staked += hd.bet;
        kinds.push(r.kind);
        hd.node.setAttribute("data-kind", r.kind);
        if (r.kind === "lose") tally.l++; else if (r.kind === "push") tally.p++; else tally.w++;
      });
      var net = back - staked, d = handTotal(dealer).total, p = handTotal(hands[0].cards).total;
      if (back > 0) api.give(back);
      if (net > 0) api.record(net);
      var chip = h("span", "hg-hist", (net > 0 ? "+" : "") + fmt(net));
      chip.setAttribute("data-kind", net > 0 ? "win" : net < 0 ? "lose" : "push");
      addHistory(chip);
      var text = hands.length > 1 ? (net > 0 ? "Samen winst!" : net < 0 ? "Samen verlies." : "Samen gelijk.")
        : kinds[0] === "blackjack" ? "Blackjack!" : kinds[0] === "push" ? "Gelijkspel op " + p + "." : p > 21 ? "Over de 21." : isBlackjack(dealer) ? "De bank heeft blackjack."
        : kinds[0] === "win" ? (d > 21 ? "De bank gaat over 21!" : "Jij wint met " + p + "!") : "De bank wint met " + d + ".";
      say(text, net > 0 ? "win" : net < 0 ? "lose" : "push");
      banner(table, net > 0 ? "win" : net < 0 ? "lose" : "push", (net > 0 ? "+" : "") + fmt(net), text);
      if (net > 0) { FX.win(kinds[0] === "blackjack"); if (kinds[0] === "blackjack" || net >= staked * 2) FX.confetti(stage, 120); }
      else if (net < 0) FX.lose();
      paint();
    }

    function reveal() {
      var hole = dealerCards.querySelector("[data-down]");
      if (hole) { hole.removeAttribute("data-down"); FX.card(); }
      paint();
    }
    function dealerPlay() {
      phase = "dealer";
      say("De bank speelt.");
      later(reveal, 350);
      // nothing to beat when every hand is already over 21
      if (hands.every(function (hd) { return handTotal(hd.cards).total > 21; })) { later(showdown, 1100); return; }
      (function turn(first) {
        later(function () {
          if (handTotal(dealer).total >= 17) { showdown(); return; }
          deal1(dealer, dealerCards, false);
          turn(false);
        }, first ? 1300 : 1250);
      })(true);
    }
    /** The next hand that still has to be played, or the bank. */
    function advance() {
      hands[active].done = true;
      if (active + 1 < hands.length) {
        active++;
        phase = "player";
        say("Je tweede hand.");
        if (handTotal(hands[active].cards).total === 21) { phase = "dealer"; paint(); later(advance, 900); return; }
        paint();
      } else dealerPlay();
    }

    function deal() {
      if (phase !== "idle") return;
      var b = bet.value();
      if (!api.take(b)) { say("Niet genoeg munten.", "lose"); return; }
      if (deck.length < 20) deck = newDeck();
      phase = "deal";
      var old = table.querySelector(".hg-banner"), gone = table.querySelectorAll(".hg-card"), wait = gone.length ? 340 : 0;
      if (old) old.remove();
      say("");
      dealBtn.disabled = true;
      // the old cards are swept to the side first
      if (wait) gone.forEach(function (n, i) { n.animate([{ transform: "none" }, { transform: "translate(-46vw,-60px) rotate(-30deg)", opacity: 0 }], { duration: 320, delay: i * 14, easing: "ease-in", fill: "forwards" }); });
      dealer = [];
      hands = [{ cards: [], bet: b, row: h("div") }]; // so leaving right now still settles this bet
      later(function () { dealRound(b); }, wait);
    }
    function dealRound(b) {
      active = 0;
      dealerCards.textContent = "";
      playerRow.textContent = "";
      hands = [newHand([], b)];
      say("");
      paint();
      FX.chip();
      var me = hands[0];
      [function () { deal1(me.cards, me.row); }, function () { deal1(dealer, dealerCards); }, function () { deal1(me.cards, me.row); }, function () { deal1(dealer, dealerCards, true); }].forEach(function (fn, i) { later(fn, 150 + i * 480); });
      later(function () {
        if (isBlackjack(me.cards) || isBlackjack(dealer)) { phase = "dealer"; reveal(); later(showdown, 1000); return; }
        phase = "player";
        say("Kaart of blijven?");
        paint();
      }, 150 + 3 * 480 + 700);
    }

    function hit() {
      if (phase !== "player" || busy) return;
      var hd = hands[active];
      busy = true;
      say("");
      deal1(hd.cards, hd.row);
      paint();
      later(function () { // the card lies open before you choose again
        busy = false;
        if (handTotal(hd.cards).total >= 21) { phase = "dealer"; paint(); later(advance, 600); }
        else say("Kaart of blijven?");
      }, 620);
    }
    function stand() {
      if (phase === "player" && !busy) advance();
    }
    function double() {
      var hd = hands[active];
      if (phase !== "player" || busy || dblBtn.disabled || !api.take(hd.bet)) return;
      hd.bet *= 2;
      paintSpot(hd);
      FX.chip();
      deal1(hd.cards, hd.row);
      phase = "dealer";
      paint();
      later(advance, 1200);
    }
    function split() {
      var hd = hands[0];
      if (phase !== "player" || busy || splitBtn.disabled || !api.take(hd.bet)) return;
      phase = "dealer";
      var second = newHand([hd.cards.pop()], hd.bet);
      hands.push(second);
      glide(playerRow, function () { second.row.appendChild(hd.row.lastChild); });
      FX.chip();
      paint();
      later(function () { deal1(hd.cards, hd.row); }, 420);
      later(function () { deal1(second.cards, second.row); }, 950);
      later(function () {
        phase = "player";
        say("Je eerste hand.");
        paint();
        if (handTotal(hd.cards).total === 21) { phase = "dealer"; advance(); }
      }, 1650);
    }

    dealBtn.addEventListener("click", deal);
    onKeys(stage, api, function (k, repeat) {
      if (repeat) return k === " ";
      if (k === " " || k === "enter") { if (phase === "idle") deal(); return true; }
      if (phase !== "player") return false;
      if (k === "k") hit(); else if (k === "b") stand(); else if (k === "v") double(); else if (k === "s") split(); else return false;
      return true;
    });
    // Leaving in the middle of a hand counts as staying: the bank plays on by its rules and the result is paid.
    api.onDispose(function () {
      timers.forEach(clearTimeout);
      if (phase === "idle") return;
      while (hands[0].cards.length < 2) hands[0].cards.push(deck.pop());
      hands.forEach(function (hd) { while (hd.cards.length < 2) hd.cards.push(deck.pop()); });
      while (dealer.length < 2 || handTotal(dealer).total < 17) dealer.push(deck.pop());
      var back = 0;
      hands.forEach(function (hd) { back += bjSettle(hd.cards, hd.bet, dealer, hands.length > 1).back; });
      phase = "idle";
      if (back > 0) api.give(back);
    });
    say("Leg je inzet klaar en klik op Delen.");
    paintBet();
    paint();
  }

  /* ================================================================ */
  /* Roulette                                                          */
  /* ================================================================ */

  var WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
  var REDS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
  var TAU = Math.PI * 2, SEG = TAU / 37;

  function colorOf(n) {
    return n === 0 ? "green" : REDS.indexOf(n) !== -1 ? "red" : "black";
  }

  /* Outside bets: id, label, the numbers they cover. */
  function outsideBets() {
    function pick(f) { var o = []; for (var i = 1; i <= 36; i++) if (f(i)) o.push(i); return o; }
    return [
      { id: "d1", label: "1e 12", nums: pick(function (n) { return n <= 12; }) },
      { id: "d2", label: "2e 12", nums: pick(function (n) { return n > 12 && n <= 24; }) },
      { id: "d3", label: "3e 12", nums: pick(function (n) { return n > 24; }) },
      { id: "lo", label: "1–18", nums: pick(function (n) { return n <= 18; }) },
      { id: "even", label: "Even", nums: pick(function (n) { return n % 2 === 0; }) },
      { id: "red", label: "Rood", nums: REDS.slice() },
      { id: "black", label: "Zwart", nums: pick(function (n) { return REDS.indexOf(n) === -1; }) },
      { id: "odd", label: "Oneven", nums: pick(function (n) { return n % 2 === 1; }) },
      { id: "hi", label: "19–36", nums: pick(function (n) { return n > 18; }) },
      { id: "c1", label: "2:1", nums: pick(function (n) { return n % 3 === 1; }) },
      { id: "c2", label: "2:1", nums: pick(function (n) { return n % 3 === 2; }) },
      { id: "c3", label: "2:1", nums: pick(function (n) { return n % 3 === 0; }) },
    ];
  }
  var OUT = outsideBets(), OUT_BY_ID = {};
  OUT.forEach(function (o) { OUT_BY_ID[o.id] = o; });
  /** The numbers of a bet: an outside bet by its id, or an inside bet "n17", "n17-20" (split), "n16-17-19-20" (corner). */
  function betNumbers(id) {
    return OUT_BY_ID[id] ? OUT_BY_ID[id].nums : id.slice(1).split("-").map(Number);
  }
  /** What the bets { id: amount } pay back when n falls, stake included: always 36 divided by the numbers covered. */
  function roulettePay(bets, n) {
    var sum = 0;
    Object.keys(bets).forEach(function (id) {
      var nums = betNumbers(id);
      if (nums.indexOf(n) !== -1) sum += (bets[id] * 36) / nums.length;
    });
    return Math.floor(sum);
  }

  /*
   * The spin. Distances are in wheel radii, angles in radians (0 = up, clockwise). The wheel (rotor) always turns
   * slowly; a spin gives it a push. The ball runs the other way in the track and loses speed until it cannot stay up,
   * spirals down the slope (one of the eight studs may deflect it), crosses the number ring and drops between the
   * frets. Those are real obstacles: it knocks against their tops and sides and hops on until one pocket holds it.
   * BALL = its radius, FRET = height of the frets, LIP = height of the number ring above the pocket floor.
   */
  var RL = { TRACK: 0.905, STUD: 0.822, IN: 0.752, EDGE: 0.682, POCKET: 0.63, BALL: 0.034, FRET: 0.036, LIP: 0.052, G: 4.2, IDLE: 0.2, PUSH: 1.3, TAU: 4.6, HZ: 240 };
  /** How far the rotor turned t seconds after a push. */
  function rotorAt(t) {
    var c = 1 / (1 / RL.TAU + 4);
    return RL.IDLE * t + RL.PUSH * (RL.TAU * (1 - Math.exp(-t / RL.TAU)) - c * (1 - Math.exp(-t / c)));
  }
  function rotorSpeed(t) {
    return RL.IDLE + RL.PUSH * (Math.exp(-t / RL.TAU) - Math.exp(-t * (1 / RL.TAU + 4)));
  }
  function wrap(a) { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; }

  /** One free spin from rotor angle r0. Returns the pocket index it stays in and the track of the ball (angle, radius, height) at RL.HZ. */
  function rouletteSpin(r0) {
    var dt = 1 / RL.HZ, R = Math.random, a = R() * TAU, w = -(8.4 + R() * 3.2), r = RL.TRACK, vr = 0, z = 0, vz = 0, fall = 2.7 + R() * 0.25, hold = r * fall * fall;
    var out = { a: [], r: [], z: [], hits: [], pocket: -1 }, phase = 0, stud = -1, calmFor = 0, B = RL.BALL, half = SEG / 2;
    for (var i = 0; i < 20 * RL.HZ; i++) {
      var t = i * dt, turned = r0 + rotorAt(t), ws = rotorSpeed(t);
      if (phase === 0) { // in the track
        w += (0.95 + 0.055 * w * w) * dt;
        if (r * w * w < hold) phase = 1;
      } else if (phase === 1) { // too slow to stay up: a spiral down the slope
        w += (0.16 * (w < 0 ? 1 : -1) - 0.8 * vr * w / r) * dt;
        vr += (r * w * w - hold - vr * 5) * dt;
        r += vr * dt;
        if (r > RL.TRACK) { r = RL.TRACK; vr = 0; }
        if (Math.abs(r - RL.STUD) < 0.03) {
          var s = Math.round(a / (TAU / 8)), da = wrap(a - s * (TAU / 8));
          if (Math.abs(da) * r < (s % 2 ? 0.05 : 0.026) && stud !== s) { // a stud: part of the speed goes sideways and up
            stud = s;
            vr = R() < 0.3 ? 0.06 + R() * 0.12 : -(0.06 + R() * 0.12);
            w *= 0.75 + R() * 0.2;
            vz = 0.2 + R() * 0.2;
            out.hits.push([i, "stud", 1]);
          }
        }
        vz -= RL.G * dt; z += vz * dt;
        if (z <= 0) { z = 0; vz = vz < -0.2 ? -vz * 0.35 : 0; }
        if (r <= RL.IN) { phase = 2; z += RL.LIP; vr = Math.max(vr, -0.05); a -= turned; w -= ws; } // from here on seen from the turning wheel
      }
      if (phase < 2) { a += w * dt; out.a.push(a); out.r.push(r); out.z.push(z); continue; }

      for (var q = 0, h4 = dt / 4; q < 4; q++) {
        var deep = r < RL.EDGE, floor = deep ? 0 : RL.LIP, down = z <= floor + 0.001;
        vz -= RL.G * h4;
        if (!deep) { vr -= 0.12 * h4; if (down) w *= 1 - 0.25 * h4; }
        else if (down) { // on the hollow pocket floor
          w += (-wrap(a - Math.round(a / SEG) * SEG) * 60 - w * (Math.abs(wrap(a - Math.round(a / SEG) * SEG)) < 0.008 ? 4.5 : 1.7)) * h4;
          vr += ((RL.POCKET - r) * 40 - vr * 6) * h4;
        }
        a += w * h4; r += vr * h4; z += vz * h4;
        if (r < 0.578 + B) { r = 0.578 + B; vr = Math.abs(vr) * 0.4; }                                    // the cone in the middle
        if (deep && r > RL.EDGE - B * 0.6 && z < RL.LIP) { if (vr > 0) vr *= -0.4; vr -= 4 * h4; } // it slides off the step at the edge of the numbers
        if (r > RL.IN) { r = RL.IN; vr = -Math.abs(vr) * 0.4; }
        floor = r < RL.EDGE ? 0 : RL.LIP;
        if (z < floor) {
          if (floor && z < floor - 0.012) z = floor;
          z = floor;
          if (vz < -0.25) { if (vz < -0.45) out.hits.push([i, "floor", Math.min(1, -vz)]); vz *= -0.38; } else vz = 0;
        }
        if (r < RL.EDGE) { // the two frets beside the ball: a round ball against their top edge or side
          var off = wrap(a - Math.round(a / SEG) * SEG), dir = off < 0 ? -1 : 1, gap = (half - Math.abs(off)) * r, up = z + B - RL.FRET;
          var dist = up > 0 ? Math.sqrt(gap * gap + up * up) : gap;
          if (dist < B) {
            var nx = up > 0 ? -dir * gap / (dist || 1) : -dir, nz = up > 0 ? up / (dist || 1) : 0, vs = w * r, vn = vs * nx + vz * nz;
            a += nx * (B - dist) / r; z += nz * (B - dist);
            if (vn < 0) {
              var e = 0.7 + R() * 0.22;
              vs -= (1 + e) * vn * nx; vz -= (1 + e) * vn * nz;
              w = vs * 0.94 / r;
              vz = Math.min(vz, 0.95);
              vr += (R() - 0.5) * 0.25 * Math.min(1, -vn);
              if (vn < -0.12) out.hits.push([i, "fret", Math.min(1, -vn / 1.6)]);
            }
          }
        }
      }
      var rest = wrap(a - Math.round(a / SEG) * SEG);
      calmFor = r < RL.EDGE && z < 0.0005 && Math.abs(rest) < 0.0012 && Math.abs(w) < 0.02 && Math.abs(r - RL.POCKET) < 0.002 ? calmFor + dt : 0;
      // in the picture the number ring is the ground until the ball drops off its edge
      var k = Math.max(0, Math.min(1, (r - 0.645) / 0.045));
      out.a.push(a + turned); out.r.push(r); out.z.push(Math.max(0, z - RL.LIP * k * k * (3 - 2 * k)));
      if (calmFor > 0.1) break;
    }
    out.pocket = ((Math.round(a / SEG) % 37) + 37) % 37;
    out.z[out.z.length - 1] = 0;
    return out;
  }
  /** A real spin that ends on number n: free spins are tried until one does (about 37 on average, a few milliseconds each batch). */
  function rouletteTo(n, r0) {
    var want = WHEEL.indexOf(n), s;
    for (var i = 0; i < 6000; i++) {
      s = rouletteSpin(r0);
      if (s.pocket === want) return s;
    }
    // shortcut: 6000 misses in a row never happen (chance 1e-71); turning the whole track still gives the right number
    var d = (want - s.pocket) * SEG;
    s.a = s.a.map(function (a) { return a + d; });
    s.pocket = want;
    return s;
  }

  /** Bowl (does not turn) and rotor (turns), drawn once per size on their own canvases. */
  function drawWheel(size) {
    var R = size / 2, i;
    function sheet() { var c = document.createElement("canvas"); c.width = c.height = size; var x = c.getContext("2d"); x.translate(R, R); return x; }
    function ring(x, r, fill) { x.fillStyle = fill; x.beginPath(); x.arc(0, 0, R * r, 0, TAU); x.fill(); }
    function line(x, r, w, col) { x.strokeStyle = col; x.lineWidth = Math.max(0.6, R * w); x.beginPath(); x.arc(0, 0, R * r, 0, TAU); x.stroke(); }
    function rad(x, r0, r1, stops) { var g = x.createRadialGradient(0, 0, R * r0, 0, 0, R * r1); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); return g; }
    /** Polished metal: light and dark take turns around the circle. */
    function metal(x, gold) {
      var g = x.createConicGradient(0.6, 0, 0), c = gold ? ["#fff3c4", "#b9822a", "#ffe49a", "#8d5c17"] : ["#ffffff", "#8b93a3", "#eef1f6", "#666d7c"];
      for (var k = 0; k <= 12; k++) g.addColorStop(k / 12, c[k % 4]);
      return g;
    }
    /** Veneer: wedges of wood, each a little lighter or darker. */
    function wood(x, r0, r1, n, a, b) {
      for (var k = 0; k < n; k++) {
        x.fillStyle = k % 2 ? a : b;
        x.beginPath(); x.arc(0, 0, R * r1, k * TAU / n, (k + 1) * TAU / n + 0.004); x.arc(0, 0, R * r0, (k + 1) * TAU / n + 0.004, k * TAU / n, true); x.closePath(); x.fill();
      }
      x.save(); x.beginPath(); x.arc(0, 0, R * r1, 0, TAU); x.arc(0, 0, R * r0, 0, TAU, true); x.clip(); x.lineWidth = Math.max(0.5, R * 0.0025);
      for (k = 0; k < 260; k++) { var q = k * 2.399, rr = r0 + (r1 - r0) * ((k * 37 % 101) / 101); x.strokeStyle = k % 3 ? "rgba(40,14,4,.2)" : "rgba(255,206,150,.16)"; x.beginPath(); x.arc(0, 0, R * rr, q, q + 0.25 + (k % 5) * 0.09); x.stroke(); }
      x.restore();
    }

    var b = sheet();
    wood(b, 0.9, 0.995, 16, "#7a3a1c", "#6b3017");
    ring(b, 0.995, rad(b, 0.9, 0.995, [[0, "rgba(0,0,0,.5)"], [0.3, "rgba(255,190,130,.2)"], [0.6, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,.6)"]]));
    ring(b, 0.95, metal(b, true)); line(b, 0.95, 0.004, "rgba(60,30,5,.7)");
    ring(b, 0.938, rad(b, 0.868, 0.938, [[0, "#8d4d28"], [0.35, "#5b2a13"], [0.75, "#2a1108"], [1, "#0e0502"]])); // track
    line(b, 0.888, 0.005, "rgba(255,205,150,.25)");
    wood(b, 0.76, 0.868, 24, "#9a5429", "#8a4822");
    ring(b, 0.868, rad(b, 0.76, 0.868, [[0, "rgba(0,0,0,.62)"], [0.45, "rgba(0,0,0,.12)"], [0.85, "rgba(255,210,160,.2)"], [1, "rgba(255,225,180,.42)"]]));
    for (i = 0; i < 8; i++) { // studs: little pyramids, lit from above left
      b.save(); b.rotate(i * TAU / 8); b.translate(0, -R * RL.STUD); if (i % 2) b.rotate(Math.PI / 2);
      b.shadowColor = "rgba(0,0,0,.65)"; b.shadowBlur = R * 0.02; b.shadowOffsetX = b.shadowOffsetY = R * 0.008;
      b.fillStyle = "#c9d0dc"; b.beginPath(); b.moveTo(0, -R * 0.044); b.lineTo(R * 0.016, 0); b.lineTo(0, R * 0.044); b.lineTo(-R * 0.016, 0); b.closePath(); b.fill();
      b.shadowColor = "transparent";
      [["#ffffff", -1, -1], ["#9aa3b4", 1, -1], ["#dfe4ec", -1, 1], ["#6d7586", 1, 1]].forEach(function (f) { b.fillStyle = f[0]; b.beginPath(); b.moveTo(0, 0); b.lineTo(f[1] * R * 0.016, 0); b.lineTo(0, f[2] * R * 0.044); b.closePath(); b.fill(); });
      b.restore();
    }
    ring(b, 0.776, "#0c0603");

    var w = sheet();
    ring(w, 0.766, metal(w, true));
    WHEEL.forEach(function (n, k) {
      var a0 = -Math.PI / 2 + (k - 0.5) * SEG, c = colorOf(n), col = c === "green" ? ["#17a765", "#0b6b3e", "#07472a"] : c === "red" ? ["#e0293f", "#a5142a", "#6b0b1a"] : ["#2c2f3a", "#14161d", "#07080b"];
      function cell(r0, r1, fill) { w.fillStyle = fill; w.beginPath(); w.arc(0, 0, R * r1, a0, a0 + SEG + 0.002); w.arc(0, 0, R * r0, a0 + SEG + 0.002, a0, true); w.closePath(); w.fill(); }
      cell(RL.EDGE, 0.754, rad(w, RL.EDGE, 0.754, [[0, col[1]], [0.5, col[0]], [1, col[0]]]));
      cell(0.578, RL.EDGE, rad(w, 0.578, RL.EDGE, [[0, col[1]], [0.55, col[1]], [0.86, col[2]], [1, "#050304"]])); // the pocket lies deeper
      w.save(); w.rotate(k * SEG);
      var sh = w.createLinearGradient(-R * 0.055, 0, R * 0.055, 0); // the frets throw shade on both sides
      sh.addColorStop(0, "rgba(0,0,0,.6)"); sh.addColorStop(0.3, "rgba(0,0,0,0)"); sh.addColorStop(0.75, "rgba(255,255,255,.07)"); sh.addColorStop(1, "rgba(0,0,0,.35)");
      w.fillStyle = sh; w.beginPath(); w.arc(0, 0, R * RL.EDGE, -Math.PI / 2 - SEG / 2, -Math.PI / 2 + SEG / 2); w.arc(0, 0, R * 0.578, -Math.PI / 2 + SEG / 2, -Math.PI / 2 - SEG / 2, true); w.closePath(); w.fill();
      w.fillStyle = "#fff"; w.font = "800 " + Math.round(R * 0.06) + "px Georgia, 'Times New Roman', serif"; w.textAlign = "center"; w.textBaseline = "middle";
      w.fillText(String(n), 0, -R * 0.717);
      w.restore();
    });
    for (i = 0; i < 37; i++) { // frets between the pockets, a thin line between the numbers
      w.save(); w.rotate((i - 0.5) * SEG);
      w.fillStyle = "rgba(240,205,120,.75)"; w.fillRect(-R * 0.002, -R * 0.754, R * 0.004, R * 0.072);
      w.fillStyle = "#4e5563"; w.fillRect(-R * 0.0065, -R * RL.EDGE, R * 0.013, R * 0.104);
      w.fillStyle = "#f4f6fa"; w.fillRect(-R * 0.0045, -R * RL.EDGE, R * 0.006, R * 0.104);
      w.restore();
    }
    line(w, RL.EDGE, 0.009, "#7a5317"); line(w, RL.EDGE + 0.002, 0.005, "#ffe49a");
    ring(w, 0.584, metal(w, true)); line(w, 0.584, 0.004, "rgba(0,0,0,.5)");
    wood(w, 0.02, 0.566, 37, "#a55d2f", "#8c4a22");
    ring(w, 0.566, rad(w, 0.08, 0.566, [[0, "rgba(255,226,180,.35)"], [0.45, "rgba(255,200,140,.08)"], [0.8, "rgba(0,0,0,.18)"], [1, "rgba(0,0,0,.62)"]]));
    line(w, 0.4, 0.006, "rgba(255,221,150,.5)"); line(w, 0.392, 0.004, "rgba(50,18,4,.5)");
    w.shadowColor = "rgba(0,0,0,.5)"; w.shadowBlur = R * 0.03;
    ring(w, 0.17, metal(w, true));
    for (i = 0; i < 4; i++) { // the turret with its four arms
      w.save(); w.rotate(i * Math.PI / 2);
      var arm = w.createLinearGradient(-R * 0.022, 0, R * 0.022, 0); arm.addColorStop(0, "#8d5c17"); arm.addColorStop(0.35, "#fff3c4"); arm.addColorStop(1, "#a06d1e");
      w.fillStyle = arm; w.beginPath(); w.moveTo(-R * 0.026, 0); w.lineTo(-R * 0.012, -R * 0.29); w.lineTo(R * 0.012, -R * 0.29); w.lineTo(R * 0.026, 0); w.closePath(); w.fill();
      var tip = w.createRadialGradient(-R * 0.012, -R * 0.315, 1, 0, -R * 0.3, R * 0.038); tip.addColorStop(0, "#fffbe6"); tip.addColorStop(0.5, "#e2b04a"); tip.addColorStop(1, "#7c4f10");
      w.fillStyle = tip; w.beginPath(); w.arc(0, -R * 0.3, R * 0.036, 0, TAU); w.fill();
      w.restore();
    }
    var knob = w.createRadialGradient(-R * 0.035, -R * 0.045, 1, 0, 0, R * 0.12);
    knob.addColorStop(0, "#fffdf0"); knob.addColorStop(0.4, "#f0c766"); knob.addColorStop(0.8, "#a8741f"); knob.addColorStop(1, "#6b430c");
    ring(w, 0.115, knob);
    w.shadowColor = "transparent"; line(w, 0.075, 0.004, "rgba(90,55,10,.5)");
    return { bowl: b.canvas, rotor: w.canvas };
  }

  function roulette(stage, side, api) {
    var bets = {}, order = [], chip = 5, spinning = false, lastBets = null, pending = -1;
    stage.classList.add("hg-scene", "hg-scene--felt", "hg-scene--rl");

    var top = h("div", "hg-rl-top"), wheelBox = h("div", "hg-rl-wheel"), canvas = h("canvas");
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Roulettewiel");
    wheelBox.appendChild(canvas);
    wheelBox.title = "Klik tijdens het draaien om door te spoelen";
    var info = h("div", "hg-rl-info"), result = h("div", "hg-rl-result", "?"), rTxt = h("div", "hg-rl-rtxt", "Leg je fiches"), hist = h("div", "hg-rl-hist"), netEl = h("div", "hg-rl-net");
    info.appendChild(result); info.appendChild(rTxt); info.appendChild(netEl); info.appendChild(hist);
    top.appendChild(wheelBox); top.appendChild(info);
    stage.appendChild(top);

    /* ---- the table ---- */
    var table = h("div", "hg-rl-table"), cells = {};
    function cellFor(id, label, row, col, color, cls) {
      var c = btn("hg-rl-cell" + (cls || ""), label);
      c.setAttribute("data-bet", id);
      if (color) c.setAttribute("data-c", color);
      c.style.gridRow = String(row);
      c.style.gridColumn = String(col);
      table.appendChild(c);
      cells[id] = c;
    }
    cellFor("n0", "0", "1 / 4", 1, "green");
    for (var row = 0; row < 3; row++) for (var col = 0; col < 12; col++) cellFor("n" + (col * 3 + 3 - row), col * 3 + 3 - row, row + 1, col + 2, colorOf(col * 3 + 3 - row));
    var PLACE = { d1: [4, "2 / 6"], d2: [4, "6 / 10"], d3: [4, "10 / 14"], lo: [5, "2 / 4"], even: [5, "4 / 6"], red: [5, "6 / 8"], black: [5, "8 / 10"], odd: [5, "10 / 12"], hi: [5, "12 / 14"], c1: [3, 14], c2: [2, 14], c3: [1, 14] };
    OUT.forEach(function (o) { cellFor(o.id, o.label, PLACE[o.id][0], PLACE[o.id][1], o.id === "red" || o.id === "black" ? o.id : "", " hg-rl-out"); });
    var layer = h("div", "hg-rl-chips");
    table.appendChild(layer);
    stage.appendChild(table);

    /** The bet under the pointer: in the middle of a number that number, near a line the split, near a corner four numbers. */
    function betAt(e) {
      var c = e.target.closest && e.target.closest("[data-bet]");
      if (!c) return null;
      var id = c.getAttribute("data-bet"), n = id.charAt(0) === "n" ? Number(id.slice(1)) : 0;
      if (!n || !e.clientX) return id;
      var b = c.getBoundingClientRect(), fx = (e.clientX - b.left) / b.width, fy = (e.clientY - b.top) / b.height;
      var dx = fx < 0.2 ? -3 : fx > 0.8 ? 3 : 0, dy = fy < 0.2 ? 1 : fy > 0.8 ? -1 : 0; // one column is 3 numbers, one row up is 1
      if (dy === 1 && n % 3 === 0) dy = 0;
      if (dy === -1 && n % 3 === 1) dy = 0;
      if (n + dx > 36) dx = 0;
      if (n + dx < 1) return dy || dx === 0 ? "n" + (dy ? [n, n + dy].sort(function (p, q) { return p - q; }).join("-") : n) : "n0-" + n;
      var set = [n];
      if (dx) set.push(n + dx);
      if (dy) set.push(n + dy);
      if (dx && dy) set.push(n + dx + dy);
      return "n" + set.sort(function (p, q) { return p - q; }).join("-");
    }
    function light(id) {
      var nums = id ? betNumbers(id) : [];
      for (var n = 0; n <= 36; n++) cells["n" + n].toggleAttribute("data-hot", nums.indexOf(n) !== -1);
    }
    table.addEventListener("pointermove", function (e) { if (!spinning) light(betAt(e)); });
    table.addEventListener("pointerleave", function () { light(null); });
    table.addEventListener("click", function (e) {
      var id = betAt(e);
      if (!id || spinning) return;
      if (total() + chip > api.coins()) { say("Niet genoeg munten voor nog een fiche."); return; }
      clearWins();
      bets[id] = (bets[id] || 0) + chip;
      order.push([id, chip]);
      FX.chip();
      paintBets(id);
    });
    table.addEventListener("contextmenu", function (e) {
      var id = betAt(e);
      e.preventDefault();
      if (!id || spinning || !bets[id]) return;
      delete bets[id];
      order = order.filter(function (o) { return o[0] !== id; });
      paintBets();
    });

    /* ---- controls ---- */
    side.appendChild(FX.button());
    var chipField = h("div", "hg-field"), chipRow = h("div", "hg-chips");
    chipField.appendChild(h("span", "hg-label", "Fiche"));
    var chipButtons = CHIPS.map(function (v) {
      var b = btn("hg-chip", v);
      b.setAttribute("data-v", String(v));
      b.setAttribute("data-on", v === chip ? "1" : "0");
      b.setAttribute("aria-label", "Fiche van " + v);
      b.addEventListener("click", function () {
        chip = v;
        FX.chip();
        chipButtons.forEach(function (x) { x.setAttribute("data-on", x === b ? "1" : "0"); });
      });
      chipRow.appendChild(b);
      return b;
    });
    chipField.appendChild(chipRow);
    side.appendChild(chipField);
    var stats = h("div", "hg-stats"), sBet = statLine("Totale inzet");
    stats.appendChild(sBet.node);
    side.appendChild(stats);
    var row2 = h("div", "hg-row"), undo = btn("hg-ghost", "Ongedaan"), clear = btn("hg-ghost", "Wissen"), again = btn("hg-ghost", "Herhaal"), twice = btn("hg-ghost", "Verdubbel");
    [undo, clear, again, twice].forEach(function (b) { row2.appendChild(b); });
    side.appendChild(row2);
    var spin = btn("hg-main", "Draai");
    side.appendChild(spin);
    var note = h("div", "hg-note", "Klik op een nummer of vak. Op een lijn leg je een split (17 op 1), op een kruispunt vier nummers (8 op 1). Rechtsklik neemt fiches weg.");
    side.appendChild(note);
    function say(t) { rTxt.textContent = t; }

    function sum(b) { var t = 0; for (var k in b) t += b[k]; return t; }
    function total() { return sum(bets); }
    function clearWins() { Object.keys(cells).forEach(function (id) { cells[id].removeAttribute("data-win"); }); }

    /** Chips lie in the middle of what they cover. */
    function paintBets(fresh) {
      layer.textContent = "";
      var box = table.getBoundingClientRect();
      Object.keys(bets).forEach(function (id) {
        var list = OUT_BY_ID[id] ? [cells[id]] : betNumbers(id).filter(function (n, i, all) { return n || all.length === 1; }).map(function (n) { return cells["n" + n]; }), x = 0, y = 0;
        list.forEach(function (c) { var b = c.getBoundingClientRect(); x += (b.left + b.width / 2 - box.left) / list.length; y += (b.top + b.height / 2 - box.top) / list.length; });
        if (/^n0-/.test(id)) x = cells[id.replace("0-", "")].getBoundingClientRect().left - box.left; // on the line next to zero
        var c = h("span", "hg-rl-bet", bets[id] >= 1000 ? Math.round(bets[id] / 100) / 10 + "k" : bets[id]), top2 = CHIPS[0];
        CHIPS.forEach(function (v) { if (bets[id] >= v) top2 = v; });
        c.setAttribute("data-v", String(top2));
        c.style.left = x + "px";
        c.style.top = y + "px";
        if (id === fresh) c.setAttribute("data-new", "1");
        layer.appendChild(c);
      });
      var t = total();
      sBet.set(fmt(t));
      spin.disabled = spinning || !t;
      undo.disabled = clear.disabled = spinning || !t;
      twice.disabled = spinning || !t || t * 2 > api.coins();
      again.disabled = spinning || !lastBets;
    }
    undo.addEventListener("click", function () {
      var o = order.pop();
      if (!o) return;
      bets[o[0]] -= o[1];
      if (!(bets[o[0]] > 0)) delete bets[o[0]];
      paintBets();
    });
    clear.addEventListener("click", function () { bets = {}; order = []; paintBets(); });
    twice.addEventListener("click", function () {
      if (total() * 2 > api.coins()) return;
      Object.keys(bets).forEach(function (id) { order.push([id, bets[id]]); bets[id] *= 2; });
      FX.chip();
      paintBets();
    });
    again.addEventListener("click", function () {
      if (sum(lastBets) > api.coins()) { say("Niet genoeg munten om dat te herhalen."); return; }
      clearWins();
      bets = Object.assign({}, lastBets);
      order = Object.keys(bets).map(function (id) { return [id, bets[id]]; });
      FX.chip();
      paintBets();
    });

    /* ---- the wheel ---- */
    var ctx = canvas.getContext("2d"), art = null, size = 0, dpr = 1, frame = 0, base = Math.random() * TAU, t = 60, run = null, lastNow = 0, speed = 1, nextHit = 0, restAt = 0; // t = seconds since the last push
    base -= rotorAt(t);
    function resize() {
      var s = Math.floor(Math.min(wheelBox.clientWidth, wheelBox.clientHeight));
      if (s > 40 && s !== size) {
        size = s;
        dpr = fit(canvas, s, s);
        art = drawWheel(canvas.width);
      }
      paintBets();
      if (art) paintWheel();
    }
    var ro = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
    if (ro) { ro.observe(wheelBox); ro.observe(table); }

    function paintWheel() {
      var S = canvas.width, R = S / 2, turned = base + rotorAt(t);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, S, S);
      ctx.drawImage(art.bowl, 0, 0);
      ctx.translate(R, R);
      ctx.save(); ctx.rotate(turned); ctx.drawImage(art.rotor, -R, -R);
      if (restAt && !spinning) { // the winning pocket glows
        ctx.rotate(run.pocket * SEG);
        ctx.strokeStyle = "#ffe48a"; ctx.lineWidth = R * 0.016; ctx.globalAlpha = 0.65 + 0.35 * Math.sin(t * 5);
        ctx.beginPath(); ctx.arc(0, 0, R * 0.752, -Math.PI / 2 - SEG / 2, -Math.PI / 2 + SEG / 2); ctx.arc(0, 0, R * 0.576, -Math.PI / 2 + SEG / 2, -Math.PI / 2 - SEG / 2, true); ctx.closePath(); ctx.stroke();
      }
      ctx.restore();
      if (run) {
        var i = Math.min(run.a.length - 1, t * RL.HZ), j = Math.floor(i), q = i - j, j2 = Math.min(run.a.length - 1, j + 1);
        var last = j >= run.a.length - 1, a = last ? turned + run.pocket * SEG : run.a[j] + (run.a[j2] - run.a[j]) * q, r = run.r[j] + (run.r[j2] - run.r[j]) * q, z = last ? 0 : run.z[j] + (run.z[j2] - run.z[j]) * q;
        var x = Math.sin(a) * r * R, y = -Math.cos(a) * r * R, br = R * RL.BALL * (1 + z * 2.2), lift = z * R * 1.1;
        if (!last && !calm()) { // at speed the eye sees a streak behind the ball
          var back = Math.max(0, j - 9), arc = a - run.a[back];
          if (Math.abs(arc) > 0.12) for (var m = 1; m < 9; m++) {
            ctx.globalAlpha = 0.17 * (1 - m / 9) * Math.min(1, Math.abs(arc) * 3); ctx.fillStyle = "#fff";
            ctx.beginPath(); ctx.arc(Math.sin(a - arc * m / 9) * r * R, -Math.cos(a - arc * m / 9) * r * R, br * (1 - m * 0.05), 0, TAU); ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
        var soft = ctx.createRadialGradient(0, 0, br * 0.3, 0, 0, br * 1.35);
        soft.addColorStop(0, "rgba(0,0,0,.6)"); soft.addColorStop(1, "rgba(0,0,0,0)");
        ctx.save(); ctx.translate(x + R * 0.012 + lift * 0.6, y + R * 0.015 + lift * 0.8); ctx.fillStyle = soft; ctx.beginPath(); ctx.arc(0, 0, br * 1.35, 0, TAU); ctx.fill(); ctx.restore();
        y -= lift * 0.35;
        var g = ctx.createRadialGradient(x - br * 0.35, y - br * 0.4, br * 0.1, x, y, br);
        g.addColorStop(0, "#fff"); g.addColorStop(0.45, "#f6f4ee"); g.addColorStop(0.8, "#cfcbc2"); g.addColorStop(1, "#8b8791");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, br, 0, TAU); ctx.fill();
      }
      // light from the upper left stays put while the wheel turns
      var gl = ctx.createLinearGradient(-R * 0.7, -R * 0.8, R * 0.5, R * 0.6);
      gl.addColorStop(0, "rgba(255,255,255,.2)"); gl.addColorStop(0.45, "rgba(255,255,255,0)"); gl.addColorStop(1, "rgba(0,0,0,.2)");
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, R * 0.93, 0, TAU); ctx.fill();
    }
    function loop(now) {
      frame = 0;
      if (!stage.isConnected) return;
      var dt = Math.min(0.05, (now - (lastNow || now)) / 1000) * (spinning ? speed : 1);
      lastNow = now;
      t += dt;
      if (spinning) {
        while (nextHit < run.hits.length && run.hits[nextHit][0] <= t * RL.HZ) {
          var hit = run.hits[nextHit++], loud = hit[2];
          if (hit[1] === "stud") FX.tone(1900, 0.07, "triangle", 0.09, 1300);
          else if (hit[1] === "fret") { FX.tone(1500 + Math.random() * 600, 0.04, "triangle", 0.03 + 0.07 * loud, 1000); FX.noise(0.025, 0.09 * loud, 4000); }
          else FX.tone(420, 0.05, "sine", 0.05 * loud, 240);
        }
        if (t * RL.HZ >= run.a.length - 1) settle();
      }
      if (art) paintWheel();
      frame = requestAnimationFrame(loop);
    }

    spin.addEventListener("click", go);
    function go() {
      var stake = total();
      if (spinning || !stake) return;
      if (!api.take(stake)) { say("Niet genoeg munten."); return; }
      lastBets = Object.assign({}, bets);
      pending = WHEEL[rand(37)];
      base = (base + rotorAt(t)) % TAU; // carry on from where the wheel is now
      t = 0;
      run = rouletteTo(pending, base);
      nextHit = 0;
      restAt = 0;
      spinning = true;
      speed = 1; // also with system animations off: the rolling ball is the game
      table.setAttribute("data-locked", "1");
      result.removeAttribute("data-c");
      result.textContent = "?";
      say("De bal rolt…");
      light(null);
      clearWins();
      netEl.textContent = "";
      FX.noise(6, 0.06, 900, 0, "bandpass"); // the ball in the track
      paintBets();
    }
    wheelBox.addEventListener("click", function () { if (spinning) speed = 5; });

    function settle() {
      var n = pending, stake = sum(lastBets), payout = roulettePay(lastBets, n), net = payout - stake, c = colorOf(n);
      pending = -1;
      spinning = false;
      restAt = t;
      if (payout) api.give(payout);
      api.record(net);
      result.textContent = String(n);
      result.setAttribute("data-c", c);
      say((c === "red" ? "Rood" : c === "black" ? "Zwart" : "Groen") + (n ? (n % 2 ? ", oneven" : ", even") : ""));
      cells["n" + n].setAttribute("data-win", "1");
      OUT.forEach(function (o) { if (o.nums.indexOf(n) !== -1) cells[o.id].setAttribute("data-win", "1"); });
      var pill = h("span", "hg-rl-pill", n);
      pill.setAttribute("data-c", c);
      hist.insertBefore(pill, hist.firstChild);
      while (hist.children.length > 12) hist.lastChild.remove();
      netEl.textContent = (net > 0 ? "+" : "") + fmt(net); // beside the wheel, so the ball stays in view
      netEl.setAttribute("data-kind", net > 0 ? "win" : net < 0 ? "lose" : "push");
      if (net > 0) { FX.win(payout >= stake * 8); if (payout >= stake * 5) FX.confetti(stage, 130); }
      else FX.lose();
      bets = {};
      order = [];
      table.removeAttribute("data-locked");
      paintBets();
    }
    onKeys(stage, api, function (k, repeat) {
      if (k !== " ") return false;
      if (!repeat) { if (spinning) speed = 5; else if (total()) go(); else if (lastBets && !again.disabled) again.click(); }
      return true;
    });
    // Leaving while the ball rolls: the number was already drawn, so it is paid.
    api.onDispose(function () {
      if (ro) ro.disconnect();
      cancelAnimationFrame(frame);
      if (spinning && pending >= 0) { var back = roulettePay(lastBets, pending); if (back) api.give(back); }
      spinning = false;
    });
    resize();
    frame = requestAnimationFrame(loop);
  }

  window.sscHubGames = { mines: mines, plinko: plinko, roulette: roulette, blackjack: blackjack };
  // The rules and physics without any DOM, for tests/casino.js.
  window.sscHubGames.casinoTest = { plinko: plinkoTest, plinkoPay: PLINKO_PAY, roulettePay: roulettePay, rouletteTo: rouletteTo, rotorAt: rotorAt, WHEEL: WHEEL, RL: RL, bjSettle: bjSettle, handTotal: handTotal, newDeck: newDeck, mineMultiplier: mineMultiplier };

  window.sscHubGamesCss = [
    /* the two panels: the board takes all the height there is, the controls stay beside it */
    ".hub-shell:has(> .hub-stage .hg-layout) { height: 100%; min-height: 620px; padding-bottom: 24px; } .hub-shell:has(.hg-layout) .hub-sub { min-height: 0; }",
    ".hg-layout { flex: 1; min-height: 0; align-items: stretch; }",
    ".hub .hg-stage { min-height: 0; overflow: hidden; } .hub .hg-side { overflow-y: auto; padding: 18px; gap: 14px; }",
    ".hub .hg-scene { padding: 16px; display: flex; flex-direction: column; color: #fff; box-shadow: inset 0 0 0 1px rgb(255 255 255 / .08); }",
    ".hub .hg-scene--mines { background: radial-gradient(90% 80% at 50% 0%, #2c4c6e, #15263d 60%, #0d1828); }",
    ".hub .hg-scene--plinko { padding: 0; background: linear-gradient(180deg, #1c1f56, #2b1d5c 55%, #45205c); }",
    ".hub .hg-scene--felt { background: radial-gradient(75% 85% at 50% 38%, #1b8156, #0e5a3b 58%, #07371f); }",
    ".hub .hg-scene--felt::before { content: ''; position: absolute; inset: 0; pointer-events: none; opacity: .5; background: repeating-linear-gradient(45deg, rgb(255 255 255 / .022) 0 2px, transparent 2px 4px), repeating-linear-gradient(-45deg, rgb(0 0 0 / .05) 0 2px, transparent 2px 4px); }",
    ".hg-scene > * { position: relative; }",
    "@media (max-width: 860px) { .hub-shell:has(> .hub-stage .hg-layout) { height: auto; } .hub .hg-stage { min-height: min(560px, 78vh); } }",

    /* shared controls */
    ".hg-field { display: flex; flex-direction: column; gap: 8px; }",
    ".hg-label { font-size: 13px; font-weight: 700; color: var(--muted); }",
    ".hg-bet { display: flex; align-items: center; gap: 8px; height: 46px; padding: 0 12px; border-radius: 12px; background: var(--hb-field); box-shadow: inset 0 0 0 1px var(--line); }",
    ".hg-bet:focus-within { box-shadow: inset 0 0 0 2px var(--hb-acc); }",
    ".hg-coin { width: 20px; height: 20px; border-radius: 50%; flex: none; background: radial-gradient(circle at 35% 30%, #fff3b8, #f2b92f 50%, #a86f0c); box-shadow: inset 0 0 0 1.5px #a86f0c; }",
    ".hg-bet-input { flex: 1; min-width: 0; width: 60px; border: 0; background: transparent; color: var(--ink); font: inherit; font-size: 19px; font-weight: 800; font-variant-numeric: tabular-nums; outline: none; appearance: textfield; -moz-appearance: textfield; }",
    ".hg-bet-input::-webkit-inner-spin-button, .hg-bet-input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }",
    ".hg-mini, .hg-ghost, .hg-seg-btn, .hg-chip, .hg-snd { font: inherit; cursor: pointer; color: var(--ink); border: 0; }",
    ".hg-quick { display: flex; gap: 6px; } .hg-quick .hg-mini { flex: 1; }",
    ".hub .hg-mini { padding: 8px 4px; border-radius: 9px; font-size: 13px; font-weight: 700; background: var(--hb-fill); box-shadow: inset 0 0 0 1px var(--line); }",
    ".hub .hg-mini[data-on='1'] { background: var(--hb-acc); color: var(--hb-on-acc); }",
    ".hub .hg-mini:hover:not(:disabled):not([data-on='1']), .hub .hg-ghost:hover:not(:disabled) { background: var(--hb-fill2); }",
    ".hg-side button:disabled { opacity: .45; cursor: default; }",
    ".hg-seg { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 4px; padding: 4px; border-radius: 12px; background: var(--hb-field); }",
    ".hg-seg-btn { padding: 9px 6px; border-radius: 9px; font-size: 14px; font-weight: 700; background: transparent; }",
    ".hg-seg-btn[data-on='1'] { background: var(--hb-acc); color: var(--hb-on-acc); }",
    ".hg-range { width: 100%; accent-color: var(--hb-acc); }",
    ".hg-stats { display: flex; flex-direction: column; gap: 6px; padding: 12px 14px; border-radius: 12px; background: var(--hb-fill); }",
    ".hg-stat { display: flex; justify-content: space-between; gap: 10px; font-size: 14px; color: var(--muted); } .hg-stat b { color: var(--ink); font-variant-numeric: tabular-nums; }",
    ".hub .hg-main { font: inherit; font-size: 17px; font-weight: 800; color: var(--hb-on-acc); cursor: pointer; border: 0; padding: 15px 16px; border-radius: 13px; background: var(--hb-acc); box-shadow: 0 4px 0 color-mix(in srgb, var(--hb-acc) 62%, black); transition: transform .08s, box-shadow .08s, background .15s; flex: none; touch-action: manipulation; }",
    ".hub .hg-main:hover:not(:disabled) { background: color-mix(in srgb, var(--hb-acc) 88%, white); }",
    ".hub .hg-main:active:not(:disabled) { transform: translateY(3px); box-shadow: 0 1px 0 color-mix(in srgb, var(--hb-acc) 62%, black); }",
    ".hub .hg-main[data-cash='1'] { color: #3a2500; background: #ffc83d; box-shadow: 0 4px 0 #b57d0d; } .hub .hg-main[data-cash='1']:hover:not(:disabled) { background: #ffd76b; }",
    ".hg-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }",
    ".hub .hg-ghost { padding: 11px 10px; border-radius: 11px; font-size: 14px; font-weight: 700; background: var(--hb-fill); box-shadow: inset 0 0 0 1px var(--line); }",
    ".hg-note { font-size: 13px; line-height: 1.5; color: var(--muted); }",
    ".hub .hg-snd { position: absolute; right: 14px; top: 12px; display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px; background: var(--hb-fill); } .hg-snd[aria-pressed='false'] { color: var(--muted); }",
    ".hg-history { display: flex; flex-wrap: wrap; gap: 6px; min-height: 28px; }",
    ".hg-hist { --c: var(--hb-fill2); display: inline-grid; place-items: center; min-width: 38px; height: 28px; padding: 0 8px; border-radius: 8px; font-size: 13px; font-weight: 800; color: #2b0c12; background: var(--c); animation: hg-pop .25s ease-out; font-variant-numeric: tabular-nums; }",
    ".hg-hist[data-kind='win'] { --c: #35c983; color: #042514; } .hg-hist[data-kind='lose'] { --c: #e5484d; color: #fff; } .hg-hist[data-kind='push'] { color: var(--ink); }",
    "@keyframes hg-pop { from { transform: scale(.5); opacity: 0; } }",
    ".hg-confetti { position: absolute; inset: 0; z-index: 8; pointer-events: none; }",
    ".hub .hg-banner { position: absolute; left: 50%; top: 42%; z-index: 9; translate: -50% -50%; display: flex; flex-direction: column; align-items: center; gap: 2px; min-width: 190px; padding: 16px 30px 18px; border-radius: 18px; pointer-events: none; color: #fff; background: rgb(8 14 24 / .95); box-shadow: 0 0 0 2px var(--k, #9aa4b8), 0 24px 50px rgb(0 0 0 / .45); animation: hg-banner .34s cubic-bezier(.2, 1.3, .4, 1); transition: opacity .3s, transform .3s; }",
    ".hg-banner b { font-size: 38px; font-weight: 900; line-height: 1.1; color: var(--k, #fff); font-variant-numeric: tabular-nums; } .hg-banner span { font-size: 15px; font-weight: 600; text-align: center; }",
    ".hg-banner[data-kind='win'] { --k: #ffd35c; } .hg-banner[data-kind='lose'] { --k: #ff7b86; } .hub .hg-banner[data-out] { opacity: 0; transform: translateY(-14px); }",
    "@keyframes hg-banner { from { transform: scale(.6); opacity: 0; } }",

    /* chips */
    ".hg-disc, .hg-chip, .hg-rl-bet { --chip: #7c879b; } .hub [data-v='5'] { --chip: #d8283f; } .hub [data-v='25'] { --chip: #16965c; } .hub [data-v='100'] { --chip: #23262f; } .hub [data-v='500'] { --chip: #7a3fd1; }",
    ".hg-stack { position: relative; display: inline-block; width: 38px; height: calc(24px + var(--n, 1) * 5px); }",
    ".hg-disc { position: absolute; left: 0; bottom: calc(var(--k) * 5px); width: 38px; height: 23px; border-radius: 50%; background: radial-gradient(closest-side, var(--chip) 58%, #fff 60% 66%, transparent 67%), repeating-conic-gradient(from 10deg, #fff 0 20deg, var(--chip) 20deg 60deg); box-shadow: 0 4px 0 color-mix(in srgb, var(--chip) 60%, black), 0 7px 8px rgb(0 0 0 / .35); }",
    ".hg-chips { display: flex; justify-content: space-between; padding: 4px 0 2px; }",
    ".hub .hg-chip { width: 47px; height: 47px; border-radius: 50%; font-size: 14px; font-weight: 900; color: #fff; background: radial-gradient(closest-side, var(--chip) 62%, #fff 64% 69%, transparent 70%), repeating-conic-gradient(from 8deg, #fff 0 16deg, var(--chip) 16deg 60deg); box-shadow: 0 3px 0 color-mix(in srgb, var(--chip) 55%, black), 0 6px 10px rgb(0 0 0 / .3); transition: transform .15s, box-shadow .15s; }",
    ".hub .hg-chip:hover { transform: translateY(-2px); } .hub .hg-chip[data-on='1'] { transform: translateY(-5px); box-shadow: 0 0 0 3px #ffd35c, 0 9px 12px rgb(0 0 0 / .35); }",

    /* playing cards */
    ".hg-card { position: relative; flex: none; width: var(--cw); height: calc(var(--cw) * 1.4); perspective: 800px; }",
    ".hg-card-in { position: absolute; inset: 0; transform-style: preserve-3d; transition: transform .38s cubic-bezier(.3, .8, .3, 1); } .hg-card[data-down] .hg-card-in { transform: rotateY(180deg); }",
    ".hg-card-face, .hg-card-back { position: absolute; inset: 0; border-radius: calc(var(--cw) * .085); backface-visibility: hidden; -webkit-backface-visibility: hidden; box-shadow: 0 3px 8px rgb(0 0 0 / .35), inset 0 0 0 1px rgb(0 0 0 / .14); }",
    ".hg-card-face { background: #fffdf8; } .hg-card-face svg { display: block; width: 100%; height: 100%; font-family: Georgia, 'Times New Roman', serif; font-weight: 700; }",
    ".hg-card-back { transform: rotateY(180deg); border: calc(var(--cw) * .06) solid #fffdf8; background: radial-gradient(circle at 50% 50%, #ffd35c 0 9%, #1d2f6f 10% 17%, #ffd35c 18% 20%, transparent 21%), repeating-linear-gradient(45deg, rgb(255 255 255 / .16) 0 2px, transparent 2px 9px), repeating-linear-gradient(-45deg, rgb(255 255 255 / .16) 0 2px, transparent 2px 9px), #26408f; }",

    /* Mines */
    ".hg-mn-ladder { display: flex; justify-content: center; gap: 8px; min-height: 38px; margin-bottom: 14px; }",
    ".hg-mn-step { display: grid; place-items: center; min-width: 74px; padding: 0 10px; height: 38px; border-radius: 10px; font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; color: rgb(255 255 255 / .72); background: rgb(255 255 255 / .08); }",
    ".hg-mn-step[data-s='next'] { color: #fff; box-shadow: inset 0 0 0 2px #5df2c6; } .hg-mn-step[data-s='now'] { color: #06281e; background: #5df2c6; } .hg-mn-step[data-s='done'] { color: #5df2c6; }",
    ".hg-mn-fit { flex: 1; min-height: 0; display: grid; place-items: center; container-type: size; }",
    ".hg-mn-board { position: relative; display: grid; grid-template-columns: repeat(5, 1fr); gap: 2.2cqmin; width: min(100cqw, 100cqh); aspect-ratio: 1; padding: 1cqmin; }",
    ".hg-mn-board[data-shake='1'] { animation: hg-shake .42s ease; }",
    "@keyframes hg-shake { 20% { transform: translate(-9px, 3px); } 40% { transform: translate(8px, -4px); } 60% { transform: translate(-6px, 2px); } 80% { transform: translate(3px, 0); } }",
    ".hub .hg-mn-tile { position: relative; padding: 0; border: 0; background: none; cursor: pointer; perspective: 700px; } .hub .hg-mn-tile:disabled, .hg-mn-board:not([data-live]) .hg-mn-tile { opacity: 1; cursor: default; }",
    ".hg-mn-inner { position: absolute; inset: 0; transform-style: preserve-3d; transition: transform .36s cubic-bezier(.3, 1.2, .5, 1); }",
    ".hg-mn-board[data-live] .hg-mn-tile:not([data-state]):hover .hg-mn-inner { transform: translateY(-3px); } .hg-mn-board[data-live] .hg-mn-tile:not([data-state]):active .hg-mn-inner { transform: translateY(3px); }",
    ".hg-mn-tile[data-state] .hg-mn-inner { transform: rotateY(180deg); transition-delay: var(--d, 0ms); }",
    ".hg-mn-front, .hg-mn-back { position: absolute; inset: 0; border-radius: 16%; backface-visibility: hidden; -webkit-backface-visibility: hidden; }",
    ".hg-mn-front { background: linear-gradient(180deg, #5b7da3, #46658a); box-shadow: inset 0 2px 0 rgb(255 255 255 / .28), 0 7px 0 #2b435f, 0 12px 14px rgb(0 0 0 / .3); }",
    ".hg-mn-board[data-live] .hg-mn-front { background: linear-gradient(180deg, #6f9bd0, #4f78ad); } .hg-mn-board[data-live] .hg-mn-tile:hover .hg-mn-front { background: linear-gradient(180deg, #8db6e8, #5f8cc6); }",
    ".hg-mn-back { display: grid; place-items: center; transform: rotateY(180deg); background: #12233a; box-shadow: inset 0 4px 12px rgb(0 0 0 / .55); } .hg-mn-back svg { width: 66%; height: 66%; }",
    ".hg-mn-tile[data-state='gem']:not([data-dim]) .hg-mn-back { background: #0f3b3c; box-shadow: inset 0 0 0 2px #38d8a8, 0 0 24px rgb(56 216 168 / .35); }",
    ".hg-mn-tile[data-state='bomb'] .hg-mn-back { background: #8d2836; } .hg-mn-tile[data-boom] .hg-mn-back { background: radial-gradient(circle, #ffb02e, #e2352f 65%); box-shadow: 0 0 40px rgb(255 90 60 / .8); }",
    ".hg-mn-tile[data-dim] .hg-mn-back { opacity: .62; } .hg-mn-tile[data-dim] .hg-mn-back svg { width: 50%; height: 50%; }",
    ".hg-spark { position: absolute; left: 50%; top: 50%; z-index: 3; width: 9px; height: 9px; margin: -4px; border-radius: 50%; pointer-events: none; animation: hg-spark .65s ease-out forwards; } @keyframes hg-spark { to { transform: translate(var(--x), var(--y)) scale(.2); opacity: 0; } }",

    /* Plinko */
    ".hub .hg-pl-canvas { position: absolute; left: 0; top: 0; display: block; }",

    /* Blackjack */
    ".hg-bj { --cw: clamp(62px, min(11vw, 13.5vh), 104px); flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: space-between; }",
    ".hg-bj-print { position: absolute; left: 50%; top: 18%; width: min(760px, 96%); translate: -50% 0; fill: #f0d68a; opacity: .5; font-family: Georgia, serif; font-weight: 700; pointer-events: none; }",
    ".hg-bj-row { display: flex; flex-direction: column; align-items: center; gap: 8px; position: relative; } .hg-bj-cards { display: flex; min-height: calc(var(--cw) * 1.4); } .hg-bj-cards .hg-card + .hg-card { margin-left: calc(var(--cw) * -.56); }",
    ".hg-bj-tag { min-width: 44px; padding: 4px 14px; border-radius: 99px; font-size: 17px; font-weight: 800; text-align: center; color: #fff; background: rgb(3 22 13 / .72); font-variant-numeric: tabular-nums; } .hg-bj-tag:empty, .hg-bj-msg:empty { visibility: hidden; } .hg-bj-tag[data-bust='1'] { background: #c92a3c; }",
    ".hg-bj .hg-banner { top: 52%; } .hg-bj-msg { align-self: center; justify-self: center; position: relative; z-index: 1; padding: 3px 18px; border-radius: 99px; background: rgb(6 58 36 / .92); min-height: 30px; font-size: 21px; font-weight: 800; text-align: center; text-shadow: 0 2px 6px rgb(0 0 0 / .5); } .hg-bj-msg[data-kind='win'] { color: #ffd35c; } .hg-bj-msg[data-kind='lose'] { color: #ffb0b7; }",
    ".hg-bj-hands { display: flex; justify-content: center; gap: 48px; } .hg-bj-hand { padding: 8px 14px 6px; border-radius: 16px; } .hg-bj-hand[data-active='1'] { background: rgb(255 211 92 / .14); box-shadow: 0 0 0 2px #ffd35c; }",
    ".hg-bj-hand[data-kind='win'] .hg-bj-tag, .hg-bj-hand[data-kind='blackjack'] .hg-bj-tag { background: #ffd35c; color: #3a2500; }",
    ".hg-bj-line { display: flex; align-items: center; gap: 14px; } .hg-bj-spot { display: flex; align-items: center; gap: 9px; min-height: 40px; font-size: 16px; font-variant-numeric: tabular-nums; } .hg-bj-spot .hg-stack { align-self: flex-end; margin-bottom: 7px; }",
    ".hg-bj-acts { display: flex; gap: 10px; margin-top: 10px; transition: opacity .2s; } .hg-bj-acts[data-on='0'] { opacity: .35; }",
    ".hub .hg-bj-act { display: flex; align-items: center; gap: 9px; height: 48px; padding: 0 18px; border: 0; border-radius: 13px; font: inherit; font-size: 16px; font-weight: 800; cursor: pointer; color: #10281c; background: #f4efe0; box-shadow: 0 4px 0 #a9a08a; }",
    ".hub .hg-bj-act--hit { background: #57d99a; box-shadow: 0 4px 0 #1f8a57; } .hub .hg-bj-act--stand { background: #ff8b86; box-shadow: 0 4px 0 #b14440; color: #3b0d0c; }",
    ".hub .hg-bj-act:hover:not(:disabled) { filter: brightness(1.08); } .hub .hg-bj-act:active:not(:disabled) { transform: translateY(3px); box-shadow: none; } .hub .hg-bj-act:disabled { opacity: .5; cursor: default; }",
    ".hg-bj-act kbd { font: inherit; font-size: 12px; padding: 1px 7px; border-radius: 6px; background: rgb(0 0 0 / .13); }",
    ".hub .hg-bj-shoe { position: absolute; right: 6px; top: 2px; width: 88px; height: 112px; border-radius: 14px 14px 10px 10px; background: linear-gradient(160deg, #3b2417, #1d0f08); box-shadow: inset 0 0 0 2px rgb(255 255 255 / .12), 0 10px 18px rgb(0 0 0 / .35); } .hg-bj-shoe i { position: absolute; left: 12px; right: 12px; bottom: 9px; height: 78px; border-radius: 6px; border: 4px solid #fffdf8; background: repeating-linear-gradient(45deg, rgb(255 255 255 / .16) 0 2px, transparent 2px 8px), #26408f; }",

    /* Roulette */
    ".hub .hg-scene--rl { gap: 14px; } .hg-rl-top { flex: 1; min-height: 0; display: flex; justify-content: center; align-items: stretch; gap: 26px; }",
    ".hg-rl-wheel { flex: 0 1 auto; height: 100%; aspect-ratio: 1; min-width: 0; display: grid; place-items: center; } .hg-rl-wheel canvas { filter: drop-shadow(0 14px 16px rgb(0 0 0 / .45)); }",
    ".hg-rl-info { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; width: 168px; }",
    ".hg-rl-result { display: grid; place-items: center; width: 92px; height: 92px; border-radius: 22px; font-size: 46px; font-weight: 900; font-variant-numeric: tabular-nums; background: rgb(3 22 13 / .5); box-shadow: inset 0 0 0 3px rgb(255 255 255 / .22); }",
    ".hg-rl-result[data-c] { animation: hg-banner .4s cubic-bezier(.2, 1.3, .4, 1); box-shadow: inset 0 0 0 3px #ffd35c; } .hg-rl-net { height: 38px; font-size: 32px; font-weight: 900; line-height: 38px; font-variant-numeric: tabular-nums; } .hg-rl-net[data-kind='win'] { color: #ffd35c; } .hg-rl-net[data-kind='lose'] { color: #ffb0b7; } .hg-rl-net:not(:empty) { animation: hg-pop .3s ease-out; } .hg-bj-tag:empty, .hg-bj-msg:empty { visibility: hidden; } .hg-rl-rtxt { min-height: 22px; font-size: 15px; font-weight: 700; text-align: center; }",
    ".hub .hg-scene--rl [data-c='red'] { background: #cf2237; } .hub .hg-scene--rl [data-c='black'] { background: #1d1f28; } .hub .hg-scene--rl [data-c='green'] { background: #12945a; }",
    ".hg-rl-hist { display: grid; grid-template-columns: repeat(4, 34px); gap: 6px; min-height: 34px; } .hg-rl-pill { display: grid; place-items: center; height: 34px; border-radius: 9px; font-size: 15px; font-weight: 800; animation: hg-pop .25s ease-out; }",
    ".hg-rl-table { display: grid; grid-template-columns: 1.15fr repeat(12, 1fr) 1.15fr; grid-template-rows: repeat(3, clamp(34px, 6.2vh, 52px)) repeat(2, clamp(30px, 5vh, 42px)); gap: 2px; padding: 2px; touch-action: manipulation; }",
    ".hub .hg-rl-cell { font: inherit; font-size: 17px; font-weight: 800; color: #fff; cursor: pointer; border: 0; padding: 0; background: #0f6a45; box-shadow: 0 0 0 2px rgb(240 246 236 / .85); } .hub .hg-rl-out { font-size: 15px; } .hg-rl-cell[data-bet='n0'] { border-radius: 8px 0 0 8px; font-size: 24px; }",
    ".hub .hg-rl-cell[data-hot], .hub .hg-rl-out:hover { filter: brightness(1.45); } .hub .hg-rl-table[data-locked] { pointer-events: none; }",
    ".hub .hg-rl-cell[data-win] { box-shadow: inset 0 0 0 3px #ffd35c; } .hub .hg-rl-cell[data-win]:not(.hg-rl-out) { box-shadow: inset 0 0 0 4px #ffd35c, 0 0 22px #ffd35c; z-index: 1; }",
    ".hub .hg-rl-chips { position: absolute; inset: 0; pointer-events: none; z-index: 2; }",
    ".hg-rl-bet { position: absolute; translate: -50% -50%; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; font-size: 11.5px; font-weight: 900; color: #fff; background: radial-gradient(closest-side, var(--chip) 64%, #fff 66% 71%, transparent 72%), repeating-conic-gradient(from 8deg, #fff 0 16deg, var(--chip) 16deg 60deg); box-shadow: 0 2px 0 color-mix(in srgb, var(--chip) 55%, black), 0 5px 8px rgb(0 0 0 / .45); } .hg-rl-bet[data-new] { animation: hg-drop .2s ease-in; } @keyframes hg-drop { from { transform: translateY(-34px) scale(1.4); opacity: 0; } }",

    "@media (max-width: 860px) { .hg-rl-top { min-height: 260px; gap: 12px; } .hub .hg-rl-cell { font-size: 13px; } .hub .hg-rl-out { font-size: 11px; } .hg-rl-info { width: 110px; } .hg-rl-hist { grid-template-columns: repeat(3, 34px); } .hg-bj-acts { flex-wrap: wrap; justify-content: center; } .hg-mn-step { min-width: 0; font-size: 13px; padding: 0 7px; } .hg-bj-hands { gap: 8px; } }",
    "@media (max-height: 720px) { .hub-shell:has(> .hub-stage .hg-layout) { padding: 14px 24px; gap: 12px; } .hub .hg-side { gap: 11px; padding: 14px; } }",
  ].join("\n");
})();
