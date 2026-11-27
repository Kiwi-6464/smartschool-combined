/**
 * Smartschool Combined — Fermi for the Arcade: window.sscHubGames.fermi(stage, side, api).
 * Three "Hoeveel? ongeveer." questions per game. Type one number (25000, 2,5 mln, 3 miljard, 4e9, 25k ...) and lock it in; no clock.
 * Each guess is scored by its factor: max(guess/answer, answer/guess). The reveal shows the guess on a ruler from 0,1x to 10x and
 * the napkin math. The game score is the geometric mean of the three factors: lower is better, 1x is perfect.
 * For the Arcade record the factor becomes points: 100 at 1x, 67 at 10x, 0 at 1000x.
 * A scratch pad with a calculator (π, %) can fill in the guess. Own code; questions and napkin math in puzzles/fermi-data.js.
 */
(function () {
  "use strict";
  window.sscHubGames = window.sscHubGames || {};
  if (window.sscHubGames.fermi) return;
  var P = window.sscPz, h = P.h, btn = P.btn;

  /* ---------------------------------------------------------------- numbers */
  var SUFFIX = {
    "": 1, k: 1e3, dz: 1e3, duizend: 1e3, thousand: 1e3,
    m: 1e6, mln: 1e6, mio: 1e6, miljoen: 1e6, miljoenen: 1e6, million: 1e6,
    b: 1e9, bn: 1e9, mld: 1e9, mrd: 1e9, miljard: 1e9, billion: 1e9,
    t: 1e12, tn: 1e12, bln: 1e12, biljoen: 1e12, trillion: 1e12,
    biljard: 1e15, quadrillion: 1e15,
  };
  /** Digits with Dutch or English separators -> number. "1.500" and "1,500" are fifteen hundred; "1,5" and "1.5" one and a half. */
  function plain(s) {
    s = s.replace(/\s+/g, "");
    if (!s) return NaN;
    var e = 0, m = /e([+-]?\d+)$/.exec(s);
    if (m) { e = +m[1]; s = s.slice(0, m.index); }
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
    else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
    else s = s.replace(",", ".");
    if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
    return parseFloat(s) * Math.pow(10, e);
  }
  /** A guess like "2,5 mln", "3 miljard", "25k", "4e9", "1.200.000" -> number, or NaN. */
  function parseGuess(s) {
    s = String(s == null ? "" : s).trim().toLowerCase().replace(/[’']/g, "");
    var m = /^([\d.,\s]*\d(?:e[+-]?\d+)?|[\d.,]*\.\d+)\s*([a-z]*)\.?$/.exec(s);
    if (!m || !(m[2] in SUFFIX)) return NaN;
    var n = plain(m[1]) * SUFFIX[m[2]];
    return isFinite(n) && n > 0 ? n : NaN;
  }
  function factor(guess, answer) { return guess > 0 && answer > 0 ? Math.max(guess / answer, answer / guess) : Infinity; }
  function geoMean(fs) { return Math.pow(10, fs.reduce(function (a, f) { return a + Math.log10(f); }, 0) / fs.length); }
  function points(f) { return Math.max(0, Math.min(100, Math.round(100 * (1 - Math.log10(f) / 3)))); }
  function verdict(f) { return f < 1.25 ? "Zo goed als exact!" : f < 2 ? "Binnen een factor 2" : f < 10 ? "Juiste grootteorde" : "Meer dan 10× ernaast"; }
  /** 1234567 -> "1.234.567"; very big numbers also in words. */
  function big(n) {
    var s = n >= 1e6 ? P.fmt(Math.round(n)) : P.fmt(n, n < 10 ? 2 : n < 100 ? 1 : 0), w = "";
    [[1e15, "biljard"], [1e12, "biljoen"], [1e9, "miljard"], [1e6, "miljoen"]].some(function (x) {
      if (n >= x[0]) { w = P.fmt(n / x[0], n / x[0] < 10 ? 2 : 1) + " " + x[1]; return true; }
      return false;
    });
    return { n: s, w: w };
  }
  function fx(f) { return "×" + P.fmt(f, f < 10 ? 2 : f < 100 ? 1 : 0); }

  /** Calculator: + - * / ^, brackets, π, %, Dutch decimal comma. Returns NaN on anything else (no eval). */
  function calc(src) {
    var s = String(src).replace(/\s+/g, "").replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/,/g, "."), i = 0;
    function num() {
      var m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
      if (!m) return NaN;
      i += m[0].length;
      return parseFloat(m[0]);
    }
    function atom() {
      var c = s[i], v;
      if (c === "-") { i++; return -atom(); }
      if (c === "+") { i++; return atom(); }
      if (c === "(") { i++; v = sum(); if (s[i] !== ")") return NaN; i++; }
      else if (c === "π") { i++; v = Math.PI; }
      else if (s.slice(i, i + 2) === "pi") { i += 2; v = Math.PI; }
      else v = num();
      while (s[i] === "%") { i++; v /= 100; }
      if (s[i] === "^") { i++; v = Math.pow(v, atom()); }
      return v;
    }
    function prod() {
      var v = atom();
      while (s[i] === "*" || s[i] === "/" || s[i] === "(" || s[i] === "π") {
        var op = s[i] === "/" ? "/" : "*";
        if (s[i] === "*" || s[i] === "/") i++;
        var r = atom();
        v = op === "*" ? v * r : v / r;
      }
      return v;
    }
    function sum() {
      var v = prod();
      while (s[i] === "+" || s[i] === "-") { var op = s[i++], r = prod(); v = op === "+" ? v + r : v - r; }
      return v;
    }
    if (!s) return NaN;
    var out = sum();
    return i === s.length && isFinite(out) ? out : NaN;
  }

  /* ---------------------------------------------------------------- look */
  var HAND = "'Segoe Print', 'Bradley Hand', 'Comic Sans MS', 'Chalkboard SE', cursive";
  var CSS = [
    ".fm { --or: #f97316; --or2: #ea580c; --ink: #1f1308; --cream: #fff7ed; --mute: #8a6a4f; --yel: #fde047; --pzm-bg: #fff7ed; --pzm-ink: #1f1308;",
    "  position: relative; flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; padding: 18px 14px 24px; min-height: max(560px, calc(100vh - 190px));",
    "  border-radius: 14px; background: var(--cream); color: var(--ink); font: 500 15px/1.45 system-ui, -apple-system, 'Segoe UI', sans-serif; overflow: hidden; }",
    ".fm *, .fm *::before, .fm *::after { box-sizing: border-box; } .fm [hidden] { display: none !important; }",
    ".fm-card { position: relative; width: min(640px, 100%); padding: 28px 28px 26px; border-radius: 28px; background: linear-gradient(160deg, var(--or), var(--or2)); color: #fff;",
    "  box-shadow: 0 22px 40px -22px rgb(234 88 12 / .8); animation: fm-in .35s cubic-bezier(.2, .9, .3, 1.15) both; }",
    "@keyframes fm-in { from { transform: translateY(14px) scale(.98); opacity: 0; } }",
    ".fm-how { font: 900 clamp(44px, 9vw, 76px)/.95 system-ui, sans-serif; letter-spacing: -.03em; } .fm-hand { font: 700 clamp(30px, 6vw, 48px)/1 " + HAND + "; color: var(--yel); transform: rotate(-4deg); display: inline-block; margin-left: 6px; }",
    ".fm-tag { margin-top: 10px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; font-size: 12px; opacity: .85; }",
    ".fm-pips { display: flex; gap: 8px; margin: 18px 0 20px; } .fm-pips span { padding: 5px 11px; border-radius: 99px; background: rgb(255 255 255 / .18); font-weight: 800; font-size: 13px; }",
    ".fm-pips span[data-now] { background: #fff; color: var(--or2); } .fm-pips span[data-done] { background: rgb(255 255 255 / .42); }",
    ".fm-pill { height: 50px; padding: 0 30px; border: 0; border-radius: 99px; background: #fff; color: var(--or2); font: 900 17px/1 system-ui, sans-serif; letter-spacing: .04em; cursor: pointer; box-shadow: 0 6px 0 rgb(0 0 0 / .12); }",
    ".fm-pill:active { transform: translateY(3px); box-shadow: 0 3px 0 rgb(0 0 0 / .12); } .fm-pill:disabled { opacity: .55; cursor: default; }",
    ".fm-pill--dark { background: var(--ink); color: #fff; } .fm-pill--soft { background: rgb(255 255 255 / .2); color: #fff; box-shadow: none; }",
    ".fm-pill:focus-visible, .fm-in:focus-visible, .fm-ic:focus-visible, .fm-k:focus-visible { outline: 3px solid var(--yel); outline-offset: 2px; }",
    ".fm-cat { font-weight: 800; font-size: 12px; letter-spacing: .14em; text-transform: uppercase; opacity: .85; }",
    ".fm-q { margin: 8px 0 18px; font: 900 clamp(22px, 3.6vw, 32px)/1.15 system-ui, sans-serif; letter-spacing: -.015em; text-wrap: balance; }",
    ".fm-row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }",
    ".fm-in { flex: 1; min-width: 180px; height: 56px; padding: 0 20px; border: 0; border-radius: 99px; background: #fff; color: var(--ink); font: 800 22px/1 system-ui, sans-serif; }",
    ".fm-in::placeholder { color: #c4a88f; font-weight: 600; } .fm-in[data-bad] { box-shadow: 0 0 0 3px #7f1d1d; animation: fm-shake .3s; } @keyframes fm-shake { 25% { transform: translateX(-5px); } 75% { transform: translateX(5px); } }",
    ".fm-unit { font-weight: 800; opacity: .9; } .fm-prev { min-height: 22px; margin-top: 8px; font-weight: 700; opacity: .92; font-variant-numeric: tabular-nums; }",
    ".fm-ic { position: absolute; top: 18px; right: 18px; width: 42px; height: 42px; border: 0; border-radius: 50%; background: rgb(255 255 255 / .2); color: #fff; font-size: 20px; cursor: pointer; }",
    /* reveal */
    ".fm-words { font-weight: 700; opacity: .85; margin-top: 2px; }",
    ".fm-ruler { width: 100%; height: 86px; margin: 14px 0 4px; display: block; overflow: visible; }",
    ".fm-cmp { display: grid; grid-template-columns: 1.25fr 1fr; gap: 10px; margin-top: 4px; }",
    ".fm-cmp > div { padding: 12px 16px 14px; border-radius: 18px; min-width: 0; } .fm-cmp span { display: block; font-size: 11.5px; font-weight: 900; letter-spacing: .14em; text-transform: uppercase; }",
    ".fm-cmp b { display: block; margin-top: 4px; font: 900 clamp(26px, 5.4vw, 46px)/1 system-ui, sans-serif; letter-spacing: -.02em; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }",
    ".fm-cmp small { display: block; margin-top: 4px; font-weight: 800; font-size: 13px; }",
    ".fm-cmp-a { background: #fff; color: var(--ink); animation: fm-pop .45s .05s cubic-bezier(.2, .9, .3, 1.3) both; } .fm-cmp-a span, .fm-cmp-a small { color: var(--or2); }",
    ".fm-cmp-g { background: rgb(0 0 0 / .16); } .fm-cmp-g b { font-size: clamp(22px, 4.2vw, 34px); opacity: .95; }",
    "@keyframes fm-pop { from { transform: scale(.85); opacity: 0; } }",
    ".fm-q--small { font-size: clamp(16px, 2.4vw, 20px); margin: 6px 0 12px; opacity: .92; }",
    ".fm-verdict { display: inline-block; margin-top: 6px; padding: 6px 12px; border-radius: 99px; background: #fff; color: var(--or2); font-weight: 900; }",
    ".fm-nap { width: min(640px, 100%); padding: 16px 20px; border-radius: 20px; background: #fff; box-shadow: inset 0 0 0 2px #fed7aa; animation: fm-in .35s .1s both; }",
    ".fm-nap b { display: block; font-size: 12px; letter-spacing: .14em; text-transform: uppercase; color: var(--or2); margin-bottom: 4px; } .fm-nap p { margin: 0; }",
    /* end */
    ".fm-score { font: 900 clamp(56px, 11vw, 92px)/1 system-ui, sans-serif; letter-spacing: -.03em; }",
    ".fm-list { margin: 14px 0; display: grid; gap: 6px; } .fm-list div { display: grid; grid-template-columns: 1fr auto; gap: 10px; padding: 8px 12px; border-radius: 14px; background: rgb(255 255 255 / .16); }",
    ".fm-list small { display: block; opacity: .85; font-size: 12.5px; } .fm-list b { font-variant-numeric: tabular-nums; }",
    ".fm-chart { width: 100%; height: 120px; display: block; margin-top: 6px; }",
    ".fm-stats { display: flex; gap: 18px; flex-wrap: wrap; margin: 6px 0 14px; font-weight: 700; } .fm-stats span { opacity: .85; }",
    /* calculator */
    ".fm-pad { width: 100%; min-height: 90px; padding: 10px 12px; border: 0; border-radius: 12px; background: #fff; color: var(--ink); font: 500 14px/1.4 " + HAND + "; resize: vertical; box-shadow: inset 0 0 0 2px #fed7aa; }",
    ".fm-disp { margin: 10px 0 8px; padding: 10px 14px; border-radius: 12px; background: var(--ink); color: #fff; font: 700 22px/1.2 ui-monospace, Menlo, Consolas, monospace; text-align: right; min-height: 50px; overflow-wrap: anywhere; }",
    ".fm-disp small { display: block; font-size: 12px; opacity: .6; min-height: 14px; }",
    ".fm-keys { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }",
    ".fm-k { height: 44px; border: 0; border-radius: 10px; background: #ffedd5; color: var(--ink); font: 800 17px/1 system-ui, sans-serif; cursor: pointer; } .fm-k:active { transform: scale(.96); }",
    ".fm-k--op { background: #fed7aa; } .fm-k--eq { background: var(--or); color: #fff; }",
    ".fm .pz-toast { top: 22px; }",
    "@media (prefers-reduced-motion: reduce) { .fm-card, .fm-nap, .fm-cmp-a { animation: none; } }",
    "@media (max-width: 520px) { .fm-cmp { grid-template-columns: 1fr; } }",
  ].join("\n");

  /* ---------------------------------------------------------------- game */
  function fermi(stage, side, api) {
    if (side) side.hidden = true;
    var L = P.lifecycle(api), QS = window.sscFermiQuestions || [];
    P.style(stage, P.BASE + "\n" + CSS);
    var root = h("div", "fm");
    stage.appendChild(root);
    var mem = {}, save = function () {}, game = [], qi = 0, facs = [], guesses = [];

    function clear() { root.textContent = ""; }
    function pips(card) {
      var p = h("div", "fm-pips");
      for (var i = 0; i < 3; i++) {
        var s = h("span", null, "V" + (i + 1));
        if (i < facs.length) s.setAttribute("data-done", ""); else if (i === qi && game.length) s.setAttribute("data-now", "");
        p.appendChild(s);
      }
      card.appendChild(p);
    }
    function takeQuestions() {
      if (!Array.isArray(mem.bag) || mem.bag.length < 3) mem.bag = P.shuffle(QS.map(function (_, i) { return i; }));
      var out = mem.bag.splice(-3, 3).map(function (i) { return QS[i]; }).filter(Boolean);
      save();
      return out;
    }

    function home() {
      clear(); game = []; qi = 0; facs = []; guesses = [];
      var card = h("div", "fm-card"), title = h("div", "fm-how", "Hoeveel?");
      title.appendChild(h("span", "fm-hand", "ongeveer."));
      card.append(title, h("div", "fm-tag", "Fermi · onbeperkt"));
      pips(card);
      var go = btn("fm-pill", "SPELEN");
      card.appendChild(go);
      root.appendChild(card);
      var info = h("div", "fm-nap"), hist = mem.hist || [];
      info.append(h("b", null, "Zo werkt het"), h("p", null, "Drie vragen, geen klok, één gok per vraag. Typ gerust 2,5 mln, 3 miljard, 25k of 4e9. Je score is hoeveel keer je ernaast zat: ×1 is perfect, lager is beter. Gebruik ✎ voor een kladblok met rekenmachine."));
      if (hist.length) info.appendChild(h("p", null, "Beste: " + fx(mem.best) + " · gespeeld: " + hist.length));
      root.appendChild(info);
      go.addEventListener("click", function () { game = takeQuestions(); qi = 0; facs = []; guesses = []; ask(); });
      go.focus({ preventScroll: true });
    }
    function ask() {
      clear();
      var q = game[qi], card = h("div", "fm-card"), calcB = btn("fm-ic", "✎");
      calcB.title = "Kladblok en rekenmachine"; calcB.setAttribute("aria-label", "Kladblok en rekenmachine");
      card.append(calcB, h("div", "fm-cat", "Vraag " + (qi + 1) + " van 3 · " + q[0]), h("div", "fm-q", q[1]));
      var row = h("div", "fm-row"), inp = h("input", "fm-in"), lock = btn("fm-pill fm-pill--dark", "Vastzetten"), prev = h("div", "fm-prev");
      inp.placeholder = "jouw schatting"; inp.autocomplete = "off"; inp.spellcheck = false; inp.inputMode = "decimal"; inp.setAttribute("aria-label", "Jouw schatting in " + q[2]);
      row.append(inp, h("span", "fm-unit", q[2]), lock);
      card.append(row, prev);
      pips(card);
      root.appendChild(card);
      inp.focus({ preventScroll: true });
      inp.addEventListener("input", function () {
        inp.removeAttribute("data-bad");
        var n = parseGuess(inp.value);
        prev.textContent = inp.value.trim() ? (isNaN(n) ? "Dat is geen getal (probeer 25000, 2,5 mln of 3e9)" : "= " + big(n).n + (big(n).w ? " (" + big(n).w + ")" : "") + " " + q[2]) : "";
      });
      function go() {
        var n = parseGuess(inp.value);
        if (isNaN(n)) { inp.removeAttribute("data-bad"); void inp.offsetWidth; inp.setAttribute("data-bad", ""); inp.focus(); return; }
        reveal(n);
      }
      lock.addEventListener("click", go);
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") go(); });
      calcB.addEventListener("click", function () { calculator(function (v) { inp.value = String(+v.toPrecision(6)).replace(".", ","); inp.dispatchEvent(new Event("input")); inp.focus(); }); });
    }
    function reveal(g) {
      var q = game[qi], f = factor(g, q[3]);
      facs.push(f); guesses.push(g);
      clear();
      var card = h("div", "fm-card"), a = big(q[3]), gb = big(g), last = qi === 2;
      card.append(h("div", "fm-cat", "Vraag " + (qi + 1) + " van 3"), h("div", "fm-q fm-q--small", q[1]));
      // the real answer big and first, your guess next to it: you see at once how far off you were
      var cmp = h("div", "fm-cmp"), A = h("div", "fm-cmp-a"), G = h("div", "fm-cmp-g");
      A.append(h("span", null, "Het antwoord"), h("b", null, a.w || a.n), h("small", null, (a.w ? a.n + " " : "") + q[2]));
      G.append(h("span", null, "Jouw gok"), h("b", null, gb.w || gb.n), h("small", null, fx(f) + (g < q[3] ? " te laag" : g > q[3] ? " te hoog" : " · exact")));
      cmp.append(A, G);
      card.append(cmp, ruler(g, q[3]), h("div", "fm-verdict", verdict(f) + " · " + points(f) + " punten"));
      var next = null;
      if (!last) {
        var row = h("div", "fm-row");
        next = btn("fm-pill", "Volgende vraag");
        row.style.marginTop = "18px";
        row.appendChild(next);
        card.appendChild(row);
      }
      pips(card);
      root.appendChild(card);
      var nap = h("div", "fm-nap");
      nap.append(h("b", null, "Napkin math"), h("p", null, q[4]));
      root.appendChild(nap);
      if (last) { end(true); return; }
      next.addEventListener("click", function () { qi++; ask(); });
      next.focus({ preventScroll: true });
    }
    function ruler(g, a) {
      var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), W = 600, y = 46;
      s.setAttribute("viewBox", "0 0 " + W + " 86"); s.setAttribute("class", "fm-ruler");
      function X(r) { return (Math.max(-1, Math.min(1, Math.log10(r))) + 1) / 2 * (W - 40) + 20; }
      function el(tag, at) { var e = document.createElementNS(NS, tag); for (var k in at) e.setAttribute(k, at[k]); s.appendChild(e); return e; }
      el("rect", { x: 20, y: y - 5, width: W - 40, height: 10, rx: 5, fill: "rgba(255,255,255,.22)" });
      el("rect", { x: X(1 / 10), y: y - 5, width: X(10) - X(1 / 10), height: 10, rx: 5, fill: "rgba(255,255,255,.16)" });
      el("rect", { x: X(1 / 2), y: y - 5, width: X(2) - X(1 / 2), height: 10, fill: "rgba(253,224,71,.55)" });
      el("rect", { x: X(1 / 1.25), y: y - 5, width: X(1.25) - X(1 / 1.25), height: 10, fill: "#fde047" });
      [[0.1, "0,1×"], [0.5, "½×"], [1, "1×"], [2, "2×"], [10, "10×"]].forEach(function (t) {
        el("line", { x1: X(t[0]), x2: X(t[0]), y1: y + 8, y2: y + 15, stroke: "#fff", "stroke-width": 2 });
        var tx = el("text", { x: X(t[0]), y: y + 30, "text-anchor": "middle", "font-size": 13, "font-weight": 800, fill: "#fff" });
        tx.textContent = t[1];
      });
      var r = g / a, gx = X(r), out = Math.abs(Math.log10(r)) > 1;
      var m = el("g", { transform: "translate(" + gx + "," + (y - 10) + ")" });
      var pin = document.createElementNS(NS, "path");
      pin.setAttribute("d", out ? (r > 1 ? "M-10 -16 L6 -16 L14 -8 L6 0 L-10 0 Z" : "M10 -16 L-6 -16 L-14 -8 L-6 0 L10 0 Z") : "M-9 -22 L9 -22 L9 -6 L0 2 L-9 -6 Z");
      pin.setAttribute("fill", "#1f1308");
      m.appendChild(pin);
      var lab = document.createElementNS(NS, "text");
      lab.setAttribute("y", out ? -4 : -9); lab.setAttribute("text-anchor", "middle"); lab.setAttribute("font-size", 10); lab.setAttribute("font-weight", 900); lab.setAttribute("fill", "#fff");
      lab.textContent = "jij";
      m.appendChild(lab);
      return s;
    }
    /** The final score; `below` keeps the last answer on screen and puts the score right under it. */
    function end(below) {
      if (!below) clear();
      var gm = geoMean(facs), pts = points(gm), prevBest = mem.best || 0;
      mem.hist = (Array.isArray(mem.hist) ? mem.hist : []).concat([Math.round(gm * 100) / 100]).slice(-40);
      mem.best = prevBest ? Math.min(prevBest, gm) : gm;
      save();
      var coins = P.pay(api, pts, pts / 4);
      var card = h("div", "fm-card");
      card.append(h("div", "fm-cat", "Jouw Fermi-score"), h("div", "fm-score", fx(gm)), h("div", "fm-words", verdict(gm) + " · " + pts + " punten" + (coins ? " · +" + coins + " munten" : "") + (prevBest && gm < prevBest ? " · nieuw record!" : "")));
      var list = h("div", "fm-list");
      game.forEach(function (q, i) {
        var d = h("div"), l = h("span", null, q[1]);
        l.appendChild(h("small", null, "jij " + big(guesses[i]).n + " · antwoord " + big(q[3]).n + " " + q[2]));
        d.append(l, h("b", null, fx(facs[i])));
        list.appendChild(d);
      });
      card.appendChild(list);
      var hist = mem.hist, avg = geoMean(hist);
      var st = h("div", "fm-stats");
      st.append(h("span", null, "Beste " + fx(mem.best)), h("span", null, "Gemiddeld " + fx(avg)), h("span", null, "Gespeeld " + hist.length));
      card.append(st, chart(hist));
      var row = h("div", "fm-row"), share = btn("fm-pill fm-pill--soft", "Delen"), again = btn("fm-pill", "Nog eens");
      row.style.marginTop = "16px";
      row.append(share, again);
      card.appendChild(row);
      root.appendChild(card);
      if (below) card.style.animationDelay = ".25s";
      share.addEventListener("click", function () {
        var txt = "Fermi " + fx(gm) + "\n" + facs.map(function (f) { return f < 1.25 ? "🎯" : f < 2 ? "🟩" : f < 10 ? "🟨" : "🟥"; }).join("") + " " + facs.map(fx).join(" · ");
        P.copy(txt, function (ok) { share.textContent = ok ? "Gekopieerd!" : "Lukte niet"; L.later(function () { share.textContent = "Delen"; }, 1500); });
      });
      again.addEventListener("click", function () { game = takeQuestions(); qi = 0; facs = []; guesses = []; ask(); });
      again.focus({ preventScroll: true });
    }
    function chart(hist) {
      var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), W = 600, H = 120;
      s.setAttribute("viewBox", "0 0 " + W + " " + H); s.setAttribute("class", "fm-chart"); s.setAttribute("preserveAspectRatio", "none");
      function Y(f) { return 8 + Math.min(3, Math.log10(Math.max(1, f))) / 3 * (H - 24); }
      [[1, "1×"], [10, "10×"], [100, "100×"], [1000, "1000×"]].forEach(function (t) {
        var l = document.createElementNS(NS, "line");
        l.setAttribute("x1", 44); l.setAttribute("x2", W); l.setAttribute("y1", Y(t[0])); l.setAttribute("y2", Y(t[0])); l.setAttribute("stroke", "rgba(255,255,255,.25)"); l.setAttribute("stroke-dasharray", "4 4");
        s.appendChild(l);
        var tx = document.createElementNS(NS, "text");
        tx.setAttribute("x", 0); tx.setAttribute("y", Y(t[0]) + 4); tx.setAttribute("font-size", 12); tx.setAttribute("font-weight", 800); tx.setAttribute("fill", "#fff");
        tx.textContent = t[1]; s.appendChild(tx);
      });
      var n = hist.length;
      var ptsA = hist.map(function (f, i) { return [n === 1 ? (W + 44) / 2 : 52 + i / (n - 1) * (W - 64), Y(f)]; });
      var pl = document.createElementNS(NS, "polyline");
      pl.setAttribute("points", ptsA.map(function (p) { return p.join(","); }).join(" "));
      pl.setAttribute("fill", "none"); pl.setAttribute("stroke", "#fff"); pl.setAttribute("stroke-width", 3); pl.setAttribute("stroke-linejoin", "round");
      s.appendChild(pl);
      var last = ptsA[n - 1], c = document.createElementNS(NS, "circle");
      c.setAttribute("cx", last[0]); c.setAttribute("cy", last[1]); c.setAttribute("r", 6); c.setAttribute("fill", "#fde047");
      s.appendChild(c);
      return s;
    }
    function calculator(use) {
      var d = P.modal(root, "Kladblok"), b = d.box, pad = h("textarea", "fm-pad"), disp = h("div", "fm-disp"), expr = "", last = NaN;
      pad.placeholder = "Reken hier je schatting uit…";
      pad.value = mem.pad || "";
      pad.addEventListener("input", function () { mem.pad = pad.value.slice(0, 2000); save(); });
      var small = h("small"), val = h("span", null, "0");
      disp.append(small, val);
      function paint() { small.textContent = expr || ""; val.textContent = isNaN(last) ? (expr ? "…" : "0") : P.fmt(last, 6); }
      var keys = h("div", "fm-keys");
      ["7", "8", "9", "÷", "C", "4", "5", "6", "×", "(", "1", "2", "3", "−", ")", "0", ",", "π", "+", "%", "⌫", "=", "^"].forEach(function (k) {
        var kb = btn("fm-k" + (/[÷×−+%^()]/.test(k) ? " fm-k--op" : k === "=" ? " fm-k--eq" : ""), k);
        if (k === "=") kb.style.gridColumn = "span 2";
        kb.addEventListener("click", function () {
          if (k === "C") { expr = ""; last = NaN; }
          else if (k === "⌫") expr = expr.slice(0, -1);
          else if (k === "=") { var v = calc(expr); if (!isNaN(v)) { last = v; expr = String(+v.toPrecision(10)).replace(".", ","); } else last = NaN; paint(); return; }
          else expr += k;
          last = calc(expr);
          paint();
        });
        keys.appendChild(kb);
      });
      var row = h("div", "fm-row"), useB = btn("fm-pill fm-pill--dark", "Gebruik als gok");
      row.style.marginTop = "12px";
      row.appendChild(useB);
      useB.addEventListener("click", function () {
        var v = calc(expr);
        if (!(v > 0)) { P.toast(root, "Eerst een positief getal uitrekenen"); return; }
        d.close(); use(v);
      });
      b.append(pad, disp, keys, row);
      paint();
    }

    L.on(document, "keydown", function (e) {
      if (!root.isConnected || !root.querySelector(".pzm")) return;
      var tgt = e.composedPath ? e.composedPath()[0] : e.target;
      if (tgt && tgt.tagName === "TEXTAREA") return;
      // typing into the calculator from the keyboard
      var map = { "*": "×", "/": "÷", "-": "−", ".": ",", "Enter": "=", "Backspace": "⌫", "Escape": null, "p": "π" };
      var k = e.key in map ? map[e.key] : e.key;
      if (!k) return;
      var kb = Array.prototype.find.call(root.querySelectorAll(".fm-k"), function (x) { return x.textContent === k; });
      if (kb) { e.preventDefault(); kb.click(); }
    });

    P.store("fermi", function (m, s) {
      if (L.dead()) return;
      mem = m; save = s;
      home();
    });
  }

  window.sscHubGames.fermi = fermi;
  window.sscHubGames.fermiTest = { parseGuess: parseGuess, factor: factor, geoMean: geoMean, points: points, verdict: verdict, calc: calc, big: big };
})();
