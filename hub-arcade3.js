/**
 * Smartschool Combined — two small arcade games for the Hub, loaded lazily (lazy.js "arcade3"):
 *   window.sscHubGames.dino(stage, side, api)     an endless runner: jump over cacti, duck under birds, it gets faster
 *   window.sscHubGames.blocks(stage, side, api)   "Blokken": a falling-blocks stacker (7-bag, rotation with wall kicks, hold, next 3, ghost)
 *   window.sscHubGames.sweeper(stage, side, api)  "Mijnenveger": open every cell without a mine; numbers count the mines around
 *   window.sscHubGames.dinoTest / blocksTest / sweeperTest      the pure game logic, for tests/dino.js and tests/blocks.js
 * Same contract as the other Hub games (see hub-games.js). Both draw their own original shapes on a canvas; no outside assets.
 * The player picks "Venster" (the game inside the Hub) or "Volledig scherm" (the browser's fullscreen) on the start screen.
 * Coins: at game over the score is turned into coins (Dino 1 per 50 points, Blokken 1 per 150 points, at most 40 per game).
 */
(function () {
  "use strict";
  window.sscHubGames = window.sscHubGames || {};
  if (window.sscHubGames.dino && window.sscHubGames.blocks && window.sscHubGames.sweeper) return;

  /** Small seeded random generator, so the tests can replay a game. */
  function rng(seed) {
    var a = seed >>> 0 || 1;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ====================================================================== */
  /* Dino: pure logic. World units: 600 wide, the ground line at y = 130.   */
  /* ====================================================================== */
  var DW = 600, GROUND = 130, GRAV = 2400, JUMP_V = 720, SHORT_V = 380, MAX_SPEED = 780;

  function dinoNew(seed) {
    return { t: 0, speed: 360, score: 0, y: 0, vy: 0, duck: false, prevJump: false, ground: true, obs: [], next: 320, over: false, jumps: 0, r: rng(seed || Date.now()) };
  }
  /** The runner's hit box; ducking on the ground makes it long and flat. */
  function dinoBox(g) {
    var low = g.duck && g.ground, w = low ? 56 : 40, hh = low ? 26 : 44;
    return { x: 40, y: GROUND - g.y - hh, w: w, h: hh };
  }
  function hit(a, b, pad) {
    pad = pad || 0;
    return a.x + pad < b.x + b.w - pad && a.x + a.w - pad > b.x + pad && a.y + pad < b.y + b.h - pad && a.y + a.h - pad > b.y + pad;
  }
  /** Birds fly in three lanes: low (jump), middle (duck or jump high), high (just keep running). */
  var BIRD_LANES = [GROUND - 30, GROUND - 58, GROUND - 82];
  function dinoSpawn(g) {
    var r = g.r, o;
    if (g.score > 250 && r() < 0.28) o = { k: "bird", x: DW + 10, y: BIRD_LANES[Math.floor(r() * 3)], w: 44, h: 28 };
    else {
      var n = 1 + Math.floor(r() * (g.speed > 520 ? 3 : 2)), big = r() < 0.4, w = big ? 24 : 17, hh = big ? 48 : 34;
      o = { k: "cactus", x: DW + 10, y: GROUND - hh, w: w * n + (n - 1) * 2, h: hh, n: n, big: big };
    }
    g.obs.push(o);
    g.next = g.speed * (0.62 + r() * 0.7) + o.w;   // never closer than ~0.6 s of running, so there is always time to land and jump again
  }
  /** One step of dt seconds. inp = { jump: held, duck: held }. */
  function dinoStep(g, dt, inp) {
    if (g.over) return g;
    g.t += dt;
    g.speed = Math.min(MAX_SPEED, 360 + g.t * 9);
    var dx = g.speed * dt, i;
    g.score += dx / 10;
    var press = !!inp.jump && !g.prevJump;
    g.prevJump = !!inp.jump;
    g.duck = !!inp.duck;
    if (g.ground && press && !g.duck) { g.vy = JUMP_V; g.ground = false; g.jumps++; }
    if (!g.ground) {
      if (!inp.jump && g.vy > SHORT_V) g.vy = SHORT_V;     // let go early = a short hop
      g.vy -= GRAV * (g.duck ? 2.6 : 1) * dt;             // duck in the air = drop fast
      g.y += g.vy * dt;
      if (g.y <= 0) { g.y = 0; g.vy = 0; g.ground = true; }
    }
    for (i = g.obs.length - 1; i >= 0; i--) {
      var o = g.obs[i];
      o.x -= dx * (o.k === "bird" ? 1.08 : 1);
      if (o.x + o.w < -20) g.obs.splice(i, 1);
    }
    g.next -= dx;
    if (g.next <= 0) dinoSpawn(g);
    var box = dinoBox(g);
    for (i = 0; i < g.obs.length; i++) if (hit(box, g.obs[i], 5)) { g.over = true; break; }
    return g;
  }
  window.sscHubGames.dinoTest = { newGame: dinoNew, step: dinoStep, box: dinoBox, hit: hit, GROUND: GROUND, LANES: BIRD_LANES };

  /* ====================================================================== */
  /* Blokken: pure logic. 10 x 22 board (the top 2 rows are hidden).        */
  /* ====================================================================== */
  var COLS = 10, ROWS = 22, HIDDEN = 2, KINDS = "IOTSZJL";
  var SHAPES = {
    I: { n: 4, c: [[0, 1], [1, 1], [2, 1], [3, 1]] }, O: { n: 4, c: [[1, 0], [2, 0], [1, 1], [2, 1]] },
    T: { n: 3, c: [[1, 0], [0, 1], [1, 1], [2, 1]] }, S: { n: 3, c: [[1, 0], [2, 0], [0, 1], [1, 1]] },
    Z: { n: 3, c: [[0, 0], [1, 0], [1, 1], [2, 1]] }, J: { n: 3, c: [[0, 0], [0, 1], [1, 1], [2, 1]] },
    L: { n: 3, c: [[2, 0], [0, 1], [1, 1], [2, 1]] },
  };
  /** Cells of piece k in rotation r (0..3, clockwise), relative to its box. */
  function cells(k, r) {
    var s = SHAPES[k], out = s.c.map(function (p) { return [p[0], p[1]]; });
    if (k === "O") return out;
    for (var i = 0; i < (r & 3); i++) out = out.map(function (p) { return [s.n - 1 - p[1], p[0]]; });
    return out;
  }
  // Wall kicks (the usual tables for this kind of game): tests per rotation, x right and y UP as written; fits() turns y around.
  var KICK = {
    "01": "0,0 -1,0 -1,1 0,-2 -1,-2", "10": "0,0 1,0 1,-1 0,2 1,2", "12": "0,0 1,0 1,-1 0,2 1,2", "21": "0,0 -1,0 -1,1 0,-2 -1,-2",
    "23": "0,0 1,0 1,1 0,-2 1,-2", "32": "0,0 -1,0 -1,-1 0,2 -1,2", "30": "0,0 -1,0 -1,-1 0,2 -1,2", "03": "0,0 1,0 1,1 0,-2 1,-2",
  };
  var KICK_I = {
    "01": "0,0 -2,0 1,0 -2,-1 1,2", "10": "0,0 2,0 -1,0 2,1 -1,-2", "12": "0,0 -1,0 2,0 -1,2 2,-1", "21": "0,0 1,0 -2,0 1,-2 -2,1",
    "23": "0,0 2,0 -1,0 2,1 -1,-2", "32": "0,0 -2,0 1,0 -2,-1 1,2", "30": "0,0 1,0 -2,0 1,-2 -2,1", "03": "0,0 -1,0 2,0 -1,2 2,-1",
  };
  function kicks(k, from, to) {
    if (k === "O") return [[0, 0]];
    return (k === "I" ? KICK_I : KICK)[String(from) + to].split(" ").map(function (p) { var v = p.split(","); return [+v[0], -v[1]]; });
  }
  function fits(st, k, r, x, y) {
    var cs = cells(k, r);
    for (var i = 0; i < cs.length; i++) {
      var cx = x + cs[i][0], cy = y + cs[i][1];
      if (cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS || st.board[cy * COLS + cx]) return false;
    }
    return true;
  }
  function refill(st) {
    while (st.queue.length < 7) {
      var bag = KINDS.split("");
      for (var i = bag.length - 1; i > 0; i--) { var j = Math.floor(st.r() * (i + 1)), t = bag[i]; bag[i] = bag[j]; bag[j] = t; }
      st.queue = st.queue.concat(bag);
    }
  }
  function blocksNew(seed) {
    var st = { board: new Array(COLS * ROWS).fill(0), queue: [], hold: null, canHold: true, cur: null, score: 0, lines: 0, level: 1, over: false,
      fallT: 0, lockT: 0, lockMoves: 0, cleared: [], r: rng(seed || Date.now()) };
    refill(st);
    spawnPiece(st);
    return st;
  }
  function spawnPiece(st, k) {
    k = k || st.queue.shift();
    refill(st);
    st.cur = { k: k, r: 0, x: 3, y: 0 };
    st.fallT = 0; st.lockT = 0; st.lockMoves = 0;
    if (!fits(st, k, 0, 3, 0)) st.over = true;
  }
  function grounded(st) { var c = st.cur; return !fits(st, c.k, c.r, c.x, c.y + 1); }
  function touched(st) { if (grounded(st) && st.lockMoves < 15) { st.lockT = 0; st.lockMoves++; } }
  function move(st, dx) {
    var c = st.cur;
    if (st.over || !fits(st, c.k, c.r, c.x + dx, c.y)) return false;
    c.x += dx; touched(st);
    return true;
  }
  function rotate(st, dir) {
    var c = st.cur, to = (c.r + (dir > 0 ? 1 : 3)) % 4, ks = kicks(c.k, c.r, to);
    if (st.over) return false;
    for (var i = 0; i < ks.length; i++) {
      if (fits(st, c.k, to, c.x + ks[i][0], c.y + ks[i][1])) { c.x += ks[i][0]; c.y += ks[i][1]; c.r = to; touched(st); return true; }
    }
    return false;
  }
  function ghostY(st) { var c = st.cur, y = c.y; while (fits(st, c.k, c.r, c.x, y + 1)) y++; return y; }
  var LINE_PTS = [0, 100, 300, 500, 800];
  function lock(st) {
    var c = st.cur;
    cells(c.k, c.r).forEach(function (p) { st.board[(c.y + p[1]) * COLS + c.x + p[0]] = KINDS.indexOf(c.k) + 1; });
    var full = [];
    for (var y = 0; y < ROWS; y++) {
      var n = 0;
      for (var x = 0; x < COLS; x++) if (st.board[y * COLS + x]) n++;
      if (n === COLS) full.push(y);
    }
    full.forEach(function (y) { st.board.splice(y * COLS, COLS); st.board.unshift.apply(st.board, new Array(COLS).fill(0)); });
    st.cleared = full;
    if (full.length) {
      st.score += LINE_PTS[full.length] * st.level;
      st.lines += full.length;
      st.level = 1 + Math.floor(st.lines / 10);
    }
    st.canHold = true;
    spawnPiece(st);
    return full.length;
  }
  function softDrop(st) {
    var c = st.cur;
    if (st.over || !fits(st, c.k, c.r, c.x, c.y + 1)) return false;
    c.y++; st.score += 1; st.fallT = 0;
    return true;
  }
  function hardDrop(st) {
    if (st.over) return 0;
    var g = ghostY(st), d = g - st.cur.y;
    st.cur.y = g; st.score += 2 * d;
    return lock(st);
  }
  function hold(st) {
    if (st.over || !st.canHold) return false;
    var k = st.cur.k, h = st.hold;
    st.hold = k;
    spawnPiece(st, h || undefined);
    st.canHold = false;
    return true;
  }
  /** Seconds per row for a level (the usual curve: level 1 = 1 s, level 15 about 0.007 s). */
  function gravity(level) { return Math.pow(0.8 - (level - 1) * 0.007, level - 1); }
  /** Time passes: the piece falls, and after half a second on the ground it locks. Returns lines cleared by a lock, or -1. */
  function tick(st, dt, soft) {
    if (st.over) return -1;
    st.cleared = [];
    var per = gravity(st.level);
    if (soft) per = Math.min(per, 0.05);
    st.fallT += dt;
    while (st.fallT >= per) {
      st.fallT -= per;
      if (!grounded(st)) { st.cur.y++; if (soft) st.score += 1; }
      else break;
    }
    if (grounded(st)) { st.lockT += dt; if (st.lockT >= 0.5) return lock(st); }
    else st.lockT = 0;
    return -1;
  }
  window.sscHubGames.blocksTest = { newGame: blocksNew, cells: cells, fits: fits, move: move, rotate: rotate, softDrop: softDrop, hardDrop: hardDrop,
    hold: hold, tick: tick, ghostY: ghostY, lock: lock, gravity: gravity, COLS: COLS, ROWS: ROWS, HIDDEN: HIDDEN };

  /* ====================================================================== */
  /* Shared shell: start screen, windowed or fullscreen, pause, game over   */
  /* ====================================================================== */
  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }
  var SVGNS = "http://www.w3.org/2000/svg";
  var ICON = {
    play: "M7 5l12 7-12 7z", pause: "M8 5v14M16 5v14", retry: "M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4",
    full: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", win: "M4 6h16v12H4zM4 10h16",
    left: "M15 18l-6-6 6-6", right: "M9 6l6 6-6 6", down: "M6 9l6 6 6-6", drop: "M12 4v12M7 11l5 5 5-5M5 20h14",
    rot: "M20 12a8 8 0 1 1-2.4-5.7M20 4v4h-4", hold: "M6 4h12v16H6zM9 9h6M9 13h6", up: "M6 15l6-6 6 6", duck: "M4 16h16M8 12h8",
  };
  function ico(name, size) {
    var s = document.createElementNS(SVGNS, "svg"), fill = name === "play";
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("width", String(size || 20));
    s.setAttribute("height", String(size || 20));
    s.setAttribute("aria-hidden", "true");
    var p = document.createElementNS(SVGNS, "path");
    p.setAttribute("d", ICON[name]);
    p.setAttribute("fill", fill ? "currentColor" : "none");
    p.setAttribute("stroke", "currentColor");
    p.setAttribute("stroke-width", "2");
    p.setAttribute("stroke-linecap", "round");
    p.setAttribute("stroke-linejoin", "round");
    s.appendChild(p);
    return s;
  }
  function ibtn(cls, icon, label, text) {
    var b = h("button", cls);
    b.type = "button";
    b.appendChild(ico(icon));
    if (text) b.appendChild(h("span", null, text));
    b.setAttribute("aria-label", label);
    b.title = label;
    return b;
  }

  var CSS = [
    ".ax { --ax-bg: var(--ssc-base01, #ffffff); --ax-ink: var(--ssc-text, #1b2430); --ax-mute: color-mix(in srgb, var(--ax-ink) 60%, transparent);",
    "  --ax-line: color-mix(in srgb, var(--ax-ink) 14%, transparent); --ax-acc: var(--ssc-accent, #2f6fd6); --ax-on: var(--ssc-accent-ink, #ffffff);",
    "  position: relative; flex: 1; display: flex; flex-direction: column; min-height: max(520px, calc(100vh - 190px)); border-radius: 18px; overflow: hidden;",
    "  background: var(--ax-bg); color: var(--ax-ink); box-shadow: inset 0 0 0 1px var(--ax-line); font: 600 14px/1.35 system-ui, -apple-system, 'Segoe UI', sans-serif;",
    "  user-select: none; -webkit-user-select: none; }",
    ".ax *, .ax *::before { box-sizing: border-box; }",
    ".ax [hidden] { display: none !important; }",
    ".ax svg { display: block; flex: none; }",
    ".ax:fullscreen { border-radius: 0; min-height: 100vh; }",
    ".ax-bar { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid var(--ax-line); }",
    ".ax-stat { display: flex; flex-direction: column; min-width: 64px; } .ax-stat small { font-size: 11px; color: var(--ax-mute); font-weight: 600; } .ax-stat b { font-size: 18px; font-variant-numeric: tabular-nums; }",
    ".ax-sp { flex: 1; }",
    ".ax-b { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 38px; min-width: 38px; padding: 0 12px; border: 0; border-radius: 10px; font: inherit; cursor: pointer;",
    "  color: var(--ax-ink); background: color-mix(in srgb, var(--ax-ink) 7%, transparent); transition: background .15s, transform .12s cubic-bezier(.3, 1.6, .5, 1); }",
    ".ax-b:hover { background: color-mix(in srgb, var(--ax-ink) 13%, transparent); } .ax-b:active { transform: scale(.94); }",
    ".ax-b:focus-visible { outline: 2px solid var(--ax-acc); outline-offset: 2px; }",
    ".ax-b--go { background: var(--ax-acc); color: var(--ax-on); padding: 0 22px; height: 44px; font-weight: 800; } .ax-b--go:hover { background: color-mix(in srgb, var(--ax-acc) 85%, black); }",
    ".ax-b--ico { width: 38px; padding: 0; }",
    ".ax-stage { position: relative; flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; }",
    ".ax-stage canvas { display: block; width: 100%; height: 100%; touch-action: none; }",
    ".ax-ov { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 16px;",
    "  background: color-mix(in srgb, var(--ax-bg) 72%, transparent); animation: ax-in .22s ease both; }",
    "@keyframes ax-in { from { opacity: 0; } }",
    ".ax-card { width: min(380px, 100%); display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 24px; border-radius: 18px; text-align: center;",
    "  background: var(--ax-bg); box-shadow: 0 0 0 1px var(--ax-line), 0 20px 50px -24px rgb(0 0 0 / .45); animation: ax-up .32s cubic-bezier(.2, .9, .3, 1.15) both; }",
    "@keyframes ax-up { from { opacity: 0; transform: translateY(14px) scale(.97); } }",
    ".ax-title { font-size: 28px; font-weight: 900; letter-spacing: -.01em; line-height: 1.1; }",
    ".ax-sub { font-size: 13px; color: var(--ax-mute); }",
    ".ax-seg { display: flex; padding: 3px; gap: 3px; border-radius: 11px; background: color-mix(in srgb, var(--ax-ink) 7%, transparent); }",
    ".ax-seg button { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 12px; border: 0; border-radius: 8px; font: inherit; font-size: 13px; color: var(--ax-mute); background: transparent; cursor: pointer; }",
    ".ax-seg button[aria-pressed='true'] { background: var(--ax-bg); color: var(--ax-ink); box-shadow: 0 1px 3px rgb(0 0 0 / .15); }",
    ".ax-keys { font-size: 12px; color: var(--ax-mute); line-height: 1.7; } .ax-keys kbd { font: inherit; font-weight: 800; padding: 1px 6px; border-radius: 6px; background: color-mix(in srgb, var(--ax-ink) 9%, transparent); color: var(--ax-ink); }",
    ".ax-pads { display: none; gap: 8px; padding: 10px; justify-content: center; border-top: 1px solid var(--ax-line); }",
    ".ax-pads .ax-b { height: 52px; min-width: 56px; }",
    "@media (pointer: coarse) { .ax-pads { display: flex; } }",
    ".ax-win { max-width: 980px; width: 100%; margin: 0 auto; }",
    "@media (prefers-reduced-motion: reduce) { .ax-ov, .ax-card { animation: none; } .ax-b { transition: none; } }",
  ].join("\n");

  /**
   * The frame both games live in. o = { id, title, keys: [[keys, text]], stats: [labels], onStart(), onPause(bool), pads: [[icon, label, down, up]] }.
   * Returns { root, stage, canvas, setStat(i, v), menu(kind, data), running(), paused() }.
   */
  function shell(stage, api, o) {
    var st = h("style");
    st.textContent = CSS + "\n" + (o.css || "");
    stage.appendChild(st);
    var root = h("div", "ax ax--" + o.id);
    stage.appendChild(root);
    var bar = h("div", "ax-bar"), statEls = [];
    o.stats.forEach(function (lab) {
      var d = h("div", "ax-stat"), b = h("b", null, "0");
      d.append(h("small", null, lab), b);
      statEls.push(b);
      bar.appendChild(d);
    });
    bar.appendChild(h("div", "ax-sp"));
    var pauseB = ibtn("ax-b ax-b--ico", "pause", "Pauze (P)"), fullB = ibtn("ax-b ax-b--ico", "full", "Volledig scherm aan of uit");
    bar.append(pauseB, fullB);
    var area = h("div", "ax-stage"), canvas = h("canvas");
    area.appendChild(canvas);
    var ov = h("div", "ax-ov");
    area.appendChild(ov);
    var pads = h("div", "ax-pads");
    (o.pads || []).forEach(function (p) {
      var b = ibtn("ax-b", p[0], p[1]);
      b.addEventListener("pointerdown", function (e) { e.preventDefault(); if (state === "run") p[2](); });
      b.addEventListener("pointerup", function () { if (p[3]) p[3](); });
      b.addEventListener("pointercancel", function () { if (p[3]) p[3](); });
      pads.appendChild(b);
    });
    root.append(bar, area, pads);
    var state = "menu", full = false, best = 0;

    function isFull() { return document.fullscreenElement === root; }
    function setFull(on) {
      full = on;
      try {
        if (on && !isFull() && root.requestFullscreen) root.requestFullscreen().catch(function () { full = false; paintSeg(); });
        else if (!on && isFull()) document.exitFullscreen();
      } catch (e) { full = false; }
      paintSeg();
    }
    var segBtns = [];
    function paintSeg() { segBtns.forEach(function (b, i) { b.setAttribute("aria-pressed", (i === 1) === full ? "true" : "false"); }); }
    function onFs() { full = isFull(); paintSeg(); if (!full && state === "run") pause(true); }
    document.addEventListener("fullscreenchange", onFs);

    function card() {
      ov.textContent = "";
      ov.hidden = false;
      var c = h("div", "ax-card");
      ov.appendChild(c);
      return c;
    }
    /** kind: "start" | "pause" | "over" */
    function menu(kind, data) {
      var c = card();
      c.appendChild(h("div", "ax-title", kind === "pause" ? "Pauze" : kind === "over" ? (data && data.record ? "Nieuw record!" : (data && data.title) || "Game over") : o.title));
      if (kind === "over") c.appendChild(h("div", "ax-sub", "Score " + data.score + " · record " + best + (data.coins ? " · +" + data.coins + " munten" : "")));
      else if (kind === "start") c.appendChild(h("div", "ax-sub", best ? "Je record: " + best : o.sub));
      if (kind !== "pause") {
        var seg = h("div", "ax-seg");
        seg.setAttribute("role", "group");
        seg.setAttribute("aria-label", "Hoe wil je spelen?");
        segBtns = [];
        [["win", "Venster"], ["full", "Volledig scherm"]].forEach(function (d, i) {
          var b = h("button");
          b.type = "button";
          b.append(ico(d[0], 16), document.createTextNode(d[1]));
          b.addEventListener("click", function () { setFull(i === 1); });
          segBtns.push(b);
          seg.appendChild(b);
        });
        paintSeg();
        c.appendChild(seg);
      }
      var go = ibtn("ax-b ax-b--go", kind === "pause" ? "play" : kind === "over" ? "retry" : "play", kind === "pause" ? "Doorgaan" : "Spelen", kind === "pause" ? "Doorgaan" : kind === "over" ? "Opnieuw" : "Spelen");
      go.addEventListener("click", function () { if (kind === "pause") pause(false); else start(); });
      c.appendChild(go);
      var keys = h("div", "ax-keys");
      o.keys.forEach(function (k) {
        var line = h("div");
        k[0].forEach(function (key, i) { if (i) line.appendChild(document.createTextNode(" ")); line.appendChild(h("kbd", null, key)); });
        line.appendChild(document.createTextNode(" " + k[1]));
        keys.appendChild(line);
      });
      c.appendChild(keys);
    }
    function start() {
      ov.hidden = true;
      state = "run";
      o.onStart();
    }
    function pause(on) {
      if (on && state === "run") { state = "pause"; menu("pause"); }
      else if (!on && state === "pause") { state = "run"; ov.hidden = true; o.onPause && o.onPause(false); }
    }
    function gameOver(score, title) {
      state = "over";
      var record = score > best, coins = Math.min(40, Math.floor(score / o.perCoin));
      if (record) { best = score; api.record(score); saveBest(); }
      if (coins > 0 && api.give) api.give(coins);
      menu("over", { score: score, record: record, coins: coins, title: title });
    }
    pauseB.addEventListener("click", function () { pause(state === "run"); });
    fullB.addEventListener("click", function () { setFull(!isFull()); });

    var KEY = "sscArcade3";
    function saveBest() {
      try { chrome.storage.local.get(KEY, function (r) { var v = (r && r[KEY]) || {}; v[o.id] = best; var w = {}; w[KEY] = v; chrome.storage.local.set(w); }); } catch (e) { /* a record is a bonus */ }
    }
    try {
      chrome.storage.local.get(KEY, function (r) { var v = r && r[KEY]; best = (v && Number(v[o.id])) || 0; if (state === "menu") menu("start"); });
    } catch (e) { /* ignore */ }
    menu("start");
    api.onDispose(function () {
      document.removeEventListener("fullscreenchange", onFs);
      if (isFull()) try { document.exitFullscreen(); } catch (e) { /* fine */ }
    });
    return {
      root: root, area: area, canvas: canvas,
      setStat: function (i, v) { if (statEls[i].textContent !== String(v)) statEls[i].textContent = String(v); },
      state: function () { return state; }, start: start, pause: pause, over: gameOver,
    };
  }

  /** Keyboard for a game: only while its root is on the page and nobody types in a field. */
  function keys(root, fn) {
    function on(e) {
      if (!root.isConnected) return;
      var tg = (e.composedPath && e.composedPath()[0]) || e.target;
      if (tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)) return;
      if (fn(e.key, e.type === "keydown", e)) { e.preventDefault(); e.stopPropagation(); }
    }
    document.addEventListener("keydown", on, true);
    document.addEventListener("keyup", on, true);
    return function () { document.removeEventListener("keydown", on, true); document.removeEventListener("keyup", on, true); };
  }

  function fitCanvas(cv) {
    var r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.max(200, Math.round(r.width * dpr)), hh = Math.max(120, Math.round(r.height * dpr));
    if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; }
    return { w: w, h: hh, dpr: dpr };
  }
  var reduced = false;
  try { reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { /* fine */ }
  function css(el, name, fb) { var v = getComputedStyle(el).getPropertyValue(name).trim(); return v || fb; }

  /* ====================================================================== */
  /* Dino: the view                                                          */
  /* ====================================================================== */
  function dino(stage, side, api) {
    if (side) side.hidden = true;
    var g = dinoNew(), held = { jump: false, duck: false }, alive = true, last = 0, flash = 0, night = 0, milestone = 0, dust = [];
    var sh = shell(stage, api, {
      id: "dino", title: "Dino", perCoin: 50, sub: "Spring over de cactussen, duik onder de vogels. Het wordt steeds sneller.",
      stats: ["Score", "Record"],
      keys: [[["Spatie", "↑"], "springen (lang drukken = hoger)"], [["↓"], "duiken"], [["P"], "pauze"]],
      onStart: function () { g = dinoNew(); held = { jump: false, duck: false }; dust = []; milestone = 0; },
      pads: [["up", "Springen", function () { held.jump = true; }, function () { held.jump = false; }], ["duck", "Duiken", function () { held.duck = true; }, function () { held.duck = false; }]],
    });
    var cv = sh.canvas, ctx = cv.getContext("2d");
    var offKeys = keys(sh.root, function (k, down, e) {
      if (k === " " || k === "ArrowUp" || k === "w" || k === "W") {
        if (down && !e.repeat && sh.state() !== "run" && sh.state() !== "pause") { sh.start(); held.jump = true; return true; }
        if (down && sh.state() === "pause") { sh.pause(false); return true; }
        held.jump = down;
        return true;
      }
      if (k === "ArrowDown" || k === "s" || k === "S") { held.duck = down; return true; }
      if (down && (k === "p" || k === "P")) { sh.pause(sh.state() === "run"); return true; }
      return false;
    });
    cv.addEventListener("pointerdown", function (e) { e.preventDefault(); if (sh.state() === "run") held.jump = true; });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) { cv.addEventListener(t, function () { held.jump = false; }); });

    function frame(now) {
      if (!alive || !sh.root.isConnected) return;
      requestAnimationFrame(frame);
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (sh.state() === "run") {
        var wasGround = g.ground, steps = Math.ceil(dt / 0.008);
        for (var i = 0; i < steps && !g.over; i++) dinoStep(g, dt / steps, held);
        if (!wasGround && g.ground) for (var d = 0; d < 6; d++) dust.push({ x: 52 + Math.random() * 20, y: GROUND, vx: -40 - Math.random() * 80, vy: -20 - Math.random() * 50, life: 0.4 });
        var sc = Math.floor(g.score);
        if (Math.floor(sc / 100) > milestone) { milestone = Math.floor(sc / 100); flash = 0.6; }
        sh.setStat(0, sc);
        if (g.over) { sh.over(sc); flash = 0; }
      }
      // day and night swap every 700 points, with a slow fade
      var want = (Math.floor(g.score / 700) % 2) ^ (darkUi() ? 1 : 0);   // a dark theme starts at night
      night += (want - night) * Math.min(1, dt * (reduced ? 20 : 1.5));
      dust = dust.filter(function (p) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; return p.life > 0; });
      if (flash > 0) flash = Math.max(0, flash - dt);
      draw(now);
    }

    var darkCache = { t: 0, v: false };
    function darkUi() {
      if (performance.now() - darkCache.t > 1000) {
        var m = /(\d+)\D+(\d+)\D+(\d+)/.exec(getComputedStyle(sh.root).backgroundColor) || [0, 255, 255, 255];
        darkCache = { t: performance.now(), v: (0.299 * m[1] + 0.587 * m[2] + 0.114 * m[3]) < 128 };
      }
      return darkCache.v;
    }
    function mix(a, b, t) {
      var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), o = "#";
      for (var s = 16; s >= 0; s -= 8) o += ("0" + Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t).toString(16)).slice(-2);
      return o;
    }
    function draw(now) {
      var f = fitCanvas(cv), W = f.w, H = f.h;
      var k = Math.min(W / DW, H / 170), ox = (W - DW * k) / 2, oy = (H - 170 * k) / 2 + 10 * k;
      var sky = mix("#f4f6f9", "#151a26", night), ink = mix("#2b3340", "#e7ecf4", night), soft = mix("#c9d1dc", "#3a4356", night);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      ctx.setTransform(k, 0, 0, k, ox, oy);
      var t = g.t, scroll = g.score * 10;
      // clouds (or stars at night), far and slow
      for (var i = 0; i < 6; i++) {
        var cx = ((i * 137 - scroll * 0.12) % 760 + 760) % 760 - 80, cy = 20 + (i * 53 % 50);
        ctx.fillStyle = soft;
        if (night > 0.5) { ctx.globalAlpha = night; ctx.fillRect(cx + 30, cy, 2, 2); ctx.fillRect(cx + 70, cy + 18, 1.5, 1.5); ctx.globalAlpha = 1; }
        else { ctx.globalAlpha = 1 - night; roundRect(ctx, cx, cy, 46, 12, 6); ctx.fill(); roundRect(ctx, cx + 12, cy - 7, 24, 12, 6); ctx.fill(); ctx.globalAlpha = 1; }
      }
      if (night > 0.05) { ctx.globalAlpha = night; ctx.fillStyle = "#f4f1df"; ctx.beginPath(); ctx.arc(520, 34, 12, 0, 7); ctx.fill(); ctx.fillStyle = sky; ctx.beginPath(); ctx.arc(526, 30, 10, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
      // ground: a line with pebbles that scroll
      ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-ox / k, GROUND + 0.5); ctx.lineTo((W - ox) / k, GROUND + 0.5); ctx.stroke();
      ctx.fillStyle = soft;
      for (i = 0; i < 40; i++) { var px = ((i * 47 - scroll) % 640 + 640) % 640 - 20; ctx.fillRect(px, GROUND + 5 + (i * 7 % 9), 2 + (i % 3), 1.5); }
      // obstacles
      g.obs.forEach(function (o) { if (o.k === "cactus") cactus(o, ink); else bird(o, ink, now); });
      dust.forEach(function (p) { ctx.globalAlpha = Math.max(0, p.life / 0.4); ctx.fillStyle = soft; ctx.fillRect(p.x, p.y - 3, 3, 3); });
      ctx.globalAlpha = 1;
      runner(ink, sky, now);
      if (flash > 0 && !reduced) { ctx.globalAlpha = flash; ctx.fillStyle = ink; ctx.font = "800 14px system-ui, sans-serif"; ctx.textAlign = "right"; ctx.fillText(String(Math.floor(g.score / 100) * 100), DW - 6, 18); ctx.globalAlpha = 1; ctx.textAlign = "left"; }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    function roundRect(c, x, y, w, hh, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + hh, r); c.arcTo(x + w, y + hh, x, y + hh, r); c.arcTo(x, y + hh, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
    function cactus(o, ink) {
      ctx.fillStyle = ink;
      var w = o.big ? 24 : 17;
      for (var i = 0; i < o.n; i++) {
        var x = o.x + i * (w + 2), stem = w * 0.4, sx = x + (w - stem) / 2;
        roundRect(ctx, sx, o.y, stem, o.h, stem / 2); ctx.fill();
        roundRect(ctx, x, o.y + o.h * 0.28, stem * 0.8, o.h * 0.3, stem * 0.4); ctx.fill();          // left arm
        roundRect(ctx, x + w - stem * 0.8, o.y + o.h * 0.18, stem * 0.8, o.h * 0.32, stem * 0.4); ctx.fill(); // right arm
        ctx.fillRect(x + stem * 0.4, o.y + o.h * 0.5, sx - x, stem * 0.5);
        ctx.fillRect(sx + stem, o.y + o.h * 0.42, x + w - stem * 0.4 - sx - stem, stem * 0.5);
      }
    }
    function bird(o, ink, now) {
      var up = Math.floor(now / 140) % 2 === 0;
      ctx.fillStyle = ink;
      roundRect(ctx, o.x + 8, o.y + 10, 30, 10, 5); ctx.fill();                  // body
      ctx.beginPath(); ctx.moveTo(o.x + 8, o.y + 13); ctx.lineTo(o.x, o.y + 15); ctx.lineTo(o.x + 8, o.y + 17); ctx.fill(); // beak
      ctx.beginPath(); ctx.moveTo(o.x + 36, o.y + 12); ctx.lineTo(o.x + 44, o.y + 8); ctx.lineTo(o.x + 42, o.y + 16); ctx.fill(); // tail
      ctx.beginPath();                                                              // wing, two frames
      if (up) { ctx.moveTo(o.x + 16, o.y + 12); ctx.lineTo(o.x + 26, o.y); ctx.lineTo(o.x + 30, o.y + 12); }
      else { ctx.moveTo(o.x + 16, o.y + 18); ctx.lineTo(o.x + 26, o.y + 28); ctx.lineTo(o.x + 30, o.y + 18); }
      ctx.fill();
    }
    /** The runner: a small round dinosaur with a school bag. Own drawing, squashes a little when it lands. */
    function runner(ink, sky, now) {
      var b = dinoBox(g), low = g.duck && g.ground, step = Math.floor(now / 90) % 2;
      var squash = reduced ? 0 : Math.max(0, Math.min(1, -g.vy / 900)) * (g.ground ? 0 : 0.12);
      ctx.save();
      ctx.translate(b.x, b.y + b.h);
      ctx.scale(1 + squash, 1 - squash);
      ctx.fillStyle = ink;
      if (low) {
        roundRect(ctx, 0, -22, 44, 16, 8); ctx.fill();                       // body
        roundRect(ctx, 34, -26, 22, 14, 7); ctx.fill();                      // head
        ctx.fillStyle = sky; ctx.fillRect(48, -22, 3, 3); ctx.fillStyle = ink;
        ctx.fillRect(8 + step * 10, -6, 6, 6); ctx.fillRect(24 - step * 10, -6, 6, 6);
      } else {
        roundRect(ctx, 4, -34, 26, 24, 10); ctx.fill();                      // body
        roundRect(ctx, 18, -46, 22, 18, 8); ctx.fill();                      // head
        ctx.beginPath(); ctx.moveTo(6, -24); ctx.lineTo(-6, -18); ctx.lineTo(6, -14); ctx.fill(); // tail
        ctx.fillStyle = sky; ctx.fillRect(31, -41, 3.5, 3.5);                // eye
        ctx.fillStyle = ink; ctx.fillRect(32.5, -40, 1.6, 1.6);
        ctx.fillRect(28, -26, 6, 3);                                         // arm
        roundRect(ctx, 0, -36, 10, 16, 3); ctx.fill();                       // school bag
        ctx.fillStyle = sky; ctx.fillRect(2, -31, 6, 1.5); ctx.fillStyle = ink;
        var air = !g.ground;
        ctx.fillRect(10, -10, 6, air ? 8 : step ? 10 : 6);                    // legs
        ctx.fillRect(20, -10, 6, air ? 8 : step ? 6 : 10);
      }
      ctx.restore();
    }
    api.onDispose(function () { alive = false; offKeys(); });
    requestAnimationFrame(frame);
  }

  /* ====================================================================== */
  /* Blokken: the view                                                       */
  /* ====================================================================== */
  // own colours per piece (index = KINDS order + 1)
  var PCOL = [null, "#ef6f6c", "#2bb3a3", "#f2b134", "#5b6ee1", "#8cc63f", "#e05fa8", "#3fa7e0"];

  function blocks(stage, side, api) {
    if (side) side.hidden = true;
    var st = blocksNew(), alive = true, last = 0, soft = false, das = { dir: 0, t: 0, rep: 0 }, flashRows = [], flashT = 0, pop = 0, landT = 0;
    var sh = shell(stage, api, {
      id: "blocks", title: "Blokken", perCoin: 150, sub: "Schuif en draai de blokken. Een volle rij verdwijnt.",
      stats: ["Score", "Rijen", "Level"],
      keys: [[["←", "→"], "schuiven"], [["↑", "X"], "draaien"], [["Z"], "andersom draaien"], [["↓"], "sneller"], [["Spatie"], "meteen neerzetten"], [["C"], "bewaren"], [["P"], "pauze"]],
      onStart: function () { st = blocksNew(); flashRows = []; pop = 0; },
      pads: [["left", "Links", function () { act("left"); }], ["rot", "Draaien", function () { act("rot"); }], ["right", "Rechts", function () { act("right"); }],
        ["down", "Sneller", function () { soft = true; }, function () { soft = false; }], ["drop", "Neerzetten", function () { act("drop"); }], ["hold", "Bewaren", function () { act("hold"); }]],
    });
    var cv = sh.canvas, ctx = cv.getContext("2d");
    function after(n) {
      if (n > 0) { flashRows = st.cleared.slice(); flashT = 0.28; pop = n; }
      else if (n === 0) landT = 0.12;
    }
    function act(a) {
      if (sh.state() !== "run") return;
      if (a === "left") move(st, -1);
      else if (a === "right") move(st, 1);
      else if (a === "rot") rotate(st, 1);
      else if (a === "ccw") rotate(st, -1);
      else if (a === "drop") after(hardDrop(st));
      else if (a === "hold") hold(st);
    }
    var offKeys = keys(sh.root, function (k, down, e) {
      var run = sh.state() === "run";
      if (down && (k === "p" || k === "P" || k === "Escape") && (run || sh.state() === "pause")) { if (k !== "Escape" || run) sh.pause(run); return true; }
      if (!run) {
        if (down && (k === " " || k === "Enter") && sh.state() !== "pause") { sh.start(); return true; }
        if (down && k === " " && sh.state() === "pause") { sh.pause(false); return true; }
        return false;
      }
      if (k === "ArrowLeft" || k === "ArrowRight") {
        var d = k === "ArrowLeft" ? -1 : 1;
        if (down) { if (!e.repeat) { act(d < 0 ? "left" : "right"); das = { dir: d, t: 0, rep: 0 }; } }
        else if (das.dir === d) das.dir = 0;
        return true;
      }
      if (k === "ArrowDown") { soft = down; return true; }
      if (!down) return k === " " || k === "ArrowUp";
      if (e.repeat && k !== "ArrowUp") return true;
      if (k === "ArrowUp" || k === "x" || k === "X") act("rot");
      else if (k === "z" || k === "Z" || k === "Control") act("ccw");
      else if (k === " ") act("drop");
      else if (k === "c" || k === "C" || k === "Shift") act("hold");
      else return false;
      return true;
    });

    function frame(now) {
      if (!alive || !sh.root.isConnected) return;
      requestAnimationFrame(frame);
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (sh.state() === "run") {
        if (das.dir) {                                       // hold a direction: wait 0.16 s, then repeat every 0.05 s
          das.t += dt;
          if (das.t > 0.16) { das.rep += dt; while (das.rep >= 0.05) { das.rep -= 0.05; move(st, das.dir); } }
        }
        after(tick(st, dt, soft));
        sh.setStat(0, st.score); sh.setStat(1, st.lines); sh.setStat(2, st.level);
        if (st.over) sh.over(st.score);
      }
      if (flashT > 0) flashT = Math.max(0, flashT - dt);
      if (landT > 0) landT = Math.max(0, landT - dt);
      if (pop > 0 && flashT === 0) pop = 0;
      draw();
    }

    function tile(c, x, y, s, col, ghost) {
      var r = s * 0.18;
      c.beginPath();
      c.moveTo(x + r, y); c.arcTo(x + s, y, x + s, y + s, r); c.arcTo(x + s, y + s, x, y + s, r); c.arcTo(x, y + s, x, y, r); c.arcTo(x, y, x + s, y, r); c.closePath();
      if (ghost) { c.strokeStyle = col; c.globalAlpha = 0.55; c.lineWidth = Math.max(1, s * 0.08); c.stroke(); c.globalAlpha = 1; return; }
      c.fillStyle = col; c.fill();
      c.fillStyle = "rgba(255,255,255,.28)"; c.fillRect(x + s * 0.18, y + s * 0.14, s * 0.64, s * 0.12);   // highlight
      c.fillStyle = "rgba(0,0,0,.14)"; c.fillRect(x + s * 0.12, y + s * 0.8, s * 0.76, s * 0.08);          // shade
    }
    function mini(c, k, cx, cy, s) {
      var cs = cells(k, 0), minx = 9, maxx = -9, miny = 9, maxy = -9;
      cs.forEach(function (p) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); });
      var w = (maxx - minx + 1) * s, hh = (maxy - miny + 1) * s;
      cs.forEach(function (p) { tile(c, cx - w / 2 + (p[0] - minx) * s, cy - hh / 2 + (p[1] - miny) * s, s - 1, PCOL[KINDS.indexOf(k) + 1]); });
    }
    function draw() {
      var f = fitCanvas(cv), W = f.w, H = f.h, root = sh.root;
      var ink = css(root, "--ax-ink", "#1b2430"), bg = css(root, "--ax-bg", "#ffffff");
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      var vis = ROWS - HIDDEN, s = Math.floor(Math.min((H - 24 * f.dpr) / vis, (W - 24 * f.dpr) / (COLS + 10))), bw = s * COLS, bh = s * vis;
      var bx = Math.round((W - bw) / 2), by = Math.round((H - bh) / 2);
      if (landT > 0 && !reduced) by += Math.round(landT * 14 * f.dpr);   // the board dips a little when a piece lands
      // well
      ctx.fillStyle = ink; ctx.globalAlpha = 0.05; ctx.fillRect(bx, by, bw, bh); ctx.globalAlpha = 1;
      ctx.strokeStyle = ink; ctx.globalAlpha = 0.07; ctx.lineWidth = 1;
      ctx.beginPath();
      for (var x = 1; x < COLS; x++) { ctx.moveTo(bx + x * s + 0.5, by); ctx.lineTo(bx + x * s + 0.5, by + bh); }
      for (var y = 1; y < vis; y++) { ctx.moveTo(bx, by + y * s + 0.5); ctx.lineTo(bx + bw, by + y * s + 0.5); }
      ctx.stroke(); ctx.globalAlpha = 1;
      ctx.strokeStyle = ink; ctx.globalAlpha = 0.25; ctx.lineWidth = 2 * f.dpr; ctx.strokeRect(bx - f.dpr, by - f.dpr, bw + 2 * f.dpr, bh + 2 * f.dpr); ctx.globalAlpha = 1;
      for (y = HIDDEN; y < ROWS; y++) for (x = 0; x < COLS; x++) {
        var v = st.board[y * COLS + x];
        if (v) tile(ctx, bx + x * s + 1, by + (y - HIDDEN) * s + 1, s - 2, PCOL[v]);
      }
      if (!st.over && st.cur) {
        var c = st.cur, gy = ghostY(st), col = PCOL[KINDS.indexOf(c.k) + 1];
        cells(c.k, c.r).forEach(function (p) { var yy = gy + p[1] - HIDDEN; if (yy >= 0) tile(ctx, bx + (c.x + p[0]) * s + 2, by + yy * s + 2, s - 4, col, true); });
        cells(c.k, c.r).forEach(function (p) { var yy = c.y + p[1] - HIDDEN; if (yy >= 0) tile(ctx, bx + (c.x + p[0]) * s + 1, by + yy * s + 1, s - 2, col); });
      }
      // cleared rows flash white and shrink
      if (flashT > 0) {
        var a = flashT / 0.28;
        flashRows.forEach(function (r) {
          var yy = r - HIDDEN;                                 // where the full row was on screen
          if (yy < 0) return;
          ctx.globalAlpha = a; ctx.fillStyle = bg;
          var shrink = reduced ? 0 : (1 - a) * bw / 2;
          ctx.fillRect(bx + shrink, by + yy * s, bw - shrink * 2, s);
          ctx.globalAlpha = 1;
        });
        if (pop >= 2) {
          ctx.globalAlpha = Math.min(1, a * 1.5); ctx.fillStyle = ink; ctx.textAlign = "center";
          ctx.font = "900 " + Math.round(s * (1 + (1 - a) * 0.3)) + "px system-ui, sans-serif";
          ctx.fillText(["", "", "Dubbel!", "Driedubbel!", "Viervoudig!"][pop], bx + bw / 2, by + bh * 0.42);
          ctx.globalAlpha = 1; ctx.textAlign = "left";
        }
      }
      // hold (left) and next 3 (right)
      var ps = Math.round(s * 0.62), lab = Math.round(s * 0.5);
      ctx.fillStyle = ink; ctx.globalAlpha = 0.6; ctx.font = "700 " + lab + "px system-ui, sans-serif"; ctx.textAlign = "center";
      ctx.fillText("Bewaard", bx - s * 2.6, by + lab); ctx.fillText("Volgende", bx + bw + s * 2.6, by + lab); ctx.globalAlpha = 1; ctx.textAlign = "left";
      if (st.hold) { ctx.globalAlpha = st.canHold ? 1 : 0.35; mini(ctx, st.hold, bx - s * 2.6, by + s * 2, ps); ctx.globalAlpha = 1; }
      for (var i = 0; i < 3; i++) mini(ctx, st.queue[i], bx + bw + s * 2.6, by + s * 2 + i * s * 2.6, ps);
    }
    api.onDispose(function () { alive = false; offKeys(); });
    requestAnimationFrame(frame);
  }

  /* ====================================================================== */
  /* Mijnenveger: the logic (pure, tested in tests/sweeper.js)              */
  /* ====================================================================== */
  var SWEEP_LEVELS = [
    { id: "easy", label: "Makkelijk", cols: 9, rows: 9, mines: 10 },
    { id: "mid", label: "Normaal", cols: 16, rows: 16, mines: 40 },
    { id: "hard", label: "Moeilijk", cols: 30, rows: 16, mines: 99 },
  ];
  /** A new field; the mines are laid on the first open, never on or next to that cell. */
  function sweepNew(cols, rows, mines, seed) {
    var n = cols * rows;
    return { cols: cols, rows: rows, mines: Math.min(mines, n - 9), rnd: rng(seed || 1), laid: false, over: false, won: false,
      mine: new Uint8Array(n), near: new Uint8Array(n), open: new Uint8Array(n), flag: new Uint8Array(n), opened: 0, boom: -1 };
  }
  function sweepAround(g, i, fn) {
    var x = i % g.cols, y = (i / g.cols) | 0;
    for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      var nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < g.cols && ny < g.rows) fn(ny * g.cols + nx);
    }
  }
  function sweepLay(g, first) {
    var keep = {}, cells = [], i;
    keep[first] = 1;
    sweepAround(g, first, function (j) { keep[j] = 1; });
    for (i = 0; i < g.cols * g.rows; i++) if (!keep[i]) cells.push(i);
    for (i = 0; i < g.mines; i++) {                                  // partial Fisher-Yates
      var k = i + Math.floor(g.rnd() * (cells.length - i)), t = cells[i];
      cells[i] = cells[k]; cells[k] = t;
      g.mine[cells[i]] = 1;
    }
    for (i = 0; i < g.cols * g.rows; i++) { var c = 0; sweepAround(g, i, function (j) { c += g.mine[j]; }); g.near[i] = c; }
    g.laid = true;
  }
  /** Open a cell (flood-fills zeros). Opening an opened number whose flags match opens its neighbours ("chord"). */
  function sweepOpen(g, i) {
    if (g.over || i < 0 || i >= g.cols * g.rows || g.flag[i]) return;
    if (!g.laid) sweepLay(g, i);
    if (g.open[i]) {
      var flags = 0;
      sweepAround(g, i, function (j) { flags += g.flag[j]; });
      if (flags === g.near[i] && g.near[i] > 0) sweepAround(g, i, function (j) { if (!g.open[j] && !g.flag[j]) reveal(j); });
    } else reveal(i);
    if (!g.over && g.opened === g.cols * g.rows - g.mines) { g.over = true; g.won = true; }
    function reveal(start) {
      if (g.over) return;
      if (g.mine[start]) { g.over = true; g.boom = start; return; }
      var stack = [start];
      while (stack.length) {
        var c = stack.pop();
        if (g.open[c] || g.flag[c]) continue;
        g.open[c] = 1; g.opened++;
        if (!g.near[c]) sweepAround(g, c, function (j) { if (!g.open[j] && !g.mine[j]) stack.push(j); });
      }
    }
  }
  function sweepFlag(g, i) { if (!g.over && !g.open[i]) g.flag[i] ^= 1; }
  function sweepFlags(g) { var f = 0; for (var i = 0; i < g.flag.length; i++) f += g.flag[i]; return f; }
  /** Points: every safe cell opened counts 1, a cleared field adds 10 per mine. */
  function sweepScore(g) { return g.opened + (g.won ? g.mines * 10 : 0); }
  window.sscHubGames.sweeperTest = { newGame: sweepNew, open: sweepOpen, flag: sweepFlag, flags: sweepFlags, score: sweepScore, around: sweepAround, LEVELS: SWEEP_LEVELS };

  /* ====================================================================== */
  /* Mijnenveger: the view                                                  */
  /* ====================================================================== */
  var NUM_COL = [null, "#2f6fd6", "#2e9d4f", "#d93f3f", "#3b3fa8", "#9b2c2c", "#1f8f8f", "#1b2430", "#7a8290"];
  function sweeper(stage, side, api) {
    if (side) side.hidden = true;
    var lvl = SWEEP_LEVELS[0], g = sweepNew(lvl.cols, lvl.rows, lvl.mines, 1), t0 = 0, elapsed = 0, cursor = -1, flagMode = false, raf = 0, dead = false, lastPaint = "";
    try { chrome.storage.local.get("sscSweeperLevel", function (r) { var id = r && r.sscSweeperLevel; SWEEP_LEVELS.forEach(function (l) { if (l.id === id) lvl = l; }); paintLevels(); fresh(); }); } catch (e) { /* default level */ }
    var sh = shell(stage, api, {
      id: "sweeper", title: "Mijnenveger", perCoin: 25, sub: "Open elk vakje zonder mijn. Een cijfer zegt hoeveel mijnen eromheen liggen.",
      stats: ["Mijnen", "Tijd"],
      keys: [[["Klik"], "openen"], [["Rechtsklik"], "vlag"], [["Pijlen", "Spatie", "F"], "met het toetsenbord"]],
      pads: [["hold", "Vlag-modus aan of uit", function () { flagMode = !flagMode; flagB.setAttribute("aria-pressed", String(flagMode)); }]],
      onStart: function () { fresh(); },
      css: [
        ".ax--sweeper .ax-stage canvas { cursor: pointer; }",
        ".ax-lv { display: flex; padding: 3px; gap: 3px; border-radius: 10px; background: color-mix(in srgb, var(--ax-ink) 7%, transparent); }",
        ".ax-lv button { height: 32px; padding: 0 10px; border: 0; border-radius: 8px; font: inherit; font-size: 12.5px; color: var(--ax-mute); background: transparent; cursor: pointer; }",
        ".ax-lv button[aria-pressed='true'] { background: var(--ax-bg); color: var(--ax-ink); box-shadow: 0 1px 3px rgb(0 0 0 / .15); }",
        ".ax-flag[aria-pressed='true'] { background: var(--ax-acc); color: var(--ax-on); }",
      ].join("\n"),
    });
    var cv = sh.canvas, ctx = cv.getContext("2d");
    var bar = sh.root.querySelector(".ax-bar"), spacer = bar.querySelector(".ax-sp");
    var lvBox = h("div", "ax-lv"), lvBtns = [];
    lvBox.setAttribute("role", "group");
    lvBox.setAttribute("aria-label", "Moeilijkheid");
    SWEEP_LEVELS.forEach(function (l) {
      var b = h("button", null, l.label);
      b.type = "button";
      b.addEventListener("click", function () {
        lvl = l; paintLevels();
        try { chrome.storage.local.set({ sscSweeperLevel: l.id }); } catch (e) { /* fine */ }
        fresh();
        if (sh.state() !== "run") sh.start();
      });
      lvBtns.push(b);
      lvBox.appendChild(b);
    });
    var flagB = ibtn("ax-b ax-b--ico ax-flag", "hold", "Vlag-modus (voor aanraakschermen)");
    flagB.setAttribute("aria-pressed", "false");
    flagB.addEventListener("click", function () { flagMode = !flagMode; flagB.setAttribute("aria-pressed", String(flagMode)); });
    bar.insertBefore(lvBox, spacer.nextSibling);
    bar.insertBefore(flagB, lvBox.nextSibling);
    function paintLevels() { lvBtns.forEach(function (b, i) { b.setAttribute("aria-pressed", String(SWEEP_LEVELS[i] === lvl)); }); }
    paintLevels();

    function fresh() {
      g = sweepNew(lvl.cols, lvl.rows, lvl.mines, (Date.now() ^ (Math.random() * 1e9)) >>> 0);
      t0 = 0; elapsed = 0; cursor = -1; lastPaint = "";
      paint(true);
    }
    function layout() {
      var f = fitCanvas(cv), pad = 14 * f.dpr;
      var cell = Math.floor(Math.min((f.w - pad * 2) / g.cols, (f.h - pad * 2) / g.rows));
      cell = Math.max(10, Math.min(cell, 56 * f.dpr));
      return { f: f, cell: cell, ox: Math.floor((f.w - cell * g.cols) / 2), oy: Math.floor((f.h - cell * g.rows) / 2) };
    }
    function cellAt(e) {
      var L = layout(), r = cv.getBoundingClientRect();
      var x = Math.floor(((e.clientX - r.left) * L.f.dpr - L.ox) / L.cell), y = Math.floor(((e.clientY - r.top) * L.f.dpr - L.oy) / L.cell);
      return x >= 0 && y >= 0 && x < g.cols && y < g.rows ? y * g.cols + x : -1;
    }
    function act(i, flag) {
      if (i < 0 || sh.state() !== "run") return;
      if (flag) sweepFlag(g, i);
      else { if (!g.laid) t0 = performance.now(); sweepOpen(g, i); }
      if (g.over) finish();
      paint(true);
    }
    function finish() {
      elapsed = t0 ? (performance.now() - t0) / 1000 : 0;
      var score = sweepScore(g);
      setTimeout(function () { if (!dead) sh.over(score, g.won ? "Gewonnen!" : "Boem!"); }, g.won ? 500 : 900);
    }
    var press = null;
    cv.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    cv.addEventListener("pointerdown", function (e) {
      if (sh.state() !== "run") return;
      var i = cellAt(e);
      press = { i: i, right: e.button === 2, t: setTimeout(function () { if (press && press.i === i) { act(i, true); press.done = true; } }, 420) };
    });
    cv.addEventListener("pointerup", function (e) {
      if (!press) return;
      clearTimeout(press.t);
      var p = press; press = null;
      if (p.done || cellAt(e) !== p.i) return;
      act(p.i, p.right || flagMode);
    });
    cv.addEventListener("pointercancel", function () { if (press) clearTimeout(press.t); press = null; });
    var unkey = keys(sh.root, function (k, down) {
      if (!down || sh.state() !== "run") return false;
      if (cursor < 0) cursor = ((g.rows / 2) | 0) * g.cols + ((g.cols / 2) | 0);
      var x = cursor % g.cols, y = (cursor / g.cols) | 0;
      if (k === "ArrowLeft") x = Math.max(0, x - 1);
      else if (k === "ArrowRight") x = Math.min(g.cols - 1, x + 1);
      else if (k === "ArrowUp") y = Math.max(0, y - 1);
      else if (k === "ArrowDown") y = Math.min(g.rows - 1, y + 1);
      else if (k === " " || k === "Enter") { act(cursor, false); return true; }
      else if (k === "f" || k === "F") { act(cursor, true); return true; }
      else if (k === "p" || k === "P") { sh.pause(true); return true; }
      else return false;
      cursor = y * g.cols + x;
      paint(true);
      return true;
    });

    function tile(x, y, s, raised, colTop, colSide) {
      ctx.fillStyle = colSide; ctx.fillRect(x, y, s, s);
      ctx.fillStyle = colTop; ctx.fillRect(x + 1, y + 1, s - 2, s - (raised ? 4 : 2));
    }
    function paint(force) {
      var L = layout(), c = L.cell, ink = css(sh.root, "--ax-ink", "#1b2430"), acc = css(sh.root, "--ax-acc", "#2f6fd6");
      var key = L.f.w + "x" + L.f.h + ":" + g.opened + ":" + sweepFlags(g) + ":" + cursor + ":" + g.over;
      if (!force && key === lastPaint) return;
      lastPaint = key;
      ctx.clearRect(0, 0, L.f.w, L.f.h);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = "800 " + Math.round(c * 0.58) + "px system-ui, sans-serif";
      for (var i = 0; i < g.cols * g.rows; i++) {
        var x = L.ox + (i % g.cols) * c, y = L.oy + ((i / g.cols) | 0) * c, show = g.open[i] || (g.over && g.mine[i]);
        if (!show) {
          tile(x, y, c, true, "#cfd8e8", "#93a0b8");
          if (g.flag[i] || (g.won && g.mine[i])) {
            ctx.fillStyle = "#d93f3f";
            ctx.beginPath(); ctx.moveTo(x + c * 0.36, y + c * 0.2); ctx.lineTo(x + c * 0.74, y + c * 0.36); ctx.lineTo(x + c * 0.36, y + c * 0.52); ctx.fill();
            ctx.fillStyle = ink; ctx.fillRect(x + c * 0.33, y + c * 0.2, Math.max(1, c * 0.07), c * 0.58); ctx.fillRect(x + c * 0.24, y + c * 0.74, c * 0.5, Math.max(1, c * 0.07));
          }
          if (g.over && g.flag[i] && !g.mine[i]) { ctx.strokeStyle = "#d93f3f"; ctx.lineWidth = Math.max(1.5, c * 0.08); ctx.beginPath(); ctx.moveTo(x + c * 0.2, y + c * 0.2); ctx.lineTo(x + c * 0.8, y + c * 0.8); ctx.stroke(); }
        } else {
          tile(x, y, c, false, i === g.boom ? "#f26a6a" : "#f7f8fb", "#d7dce5");
          if (g.mine[i]) {
            ctx.fillStyle = "#1b2430";
            ctx.beginPath(); ctx.arc(x + c / 2, y + c / 2, c * 0.24, 0, 7); ctx.fill();
            ctx.strokeStyle = "#1b2430"; ctx.lineWidth = Math.max(1, c * 0.07);
            ctx.beginPath(); ctx.moveTo(x + c * 0.18, y + c / 2); ctx.lineTo(x + c * 0.82, y + c / 2); ctx.moveTo(x + c / 2, y + c * 0.18); ctx.lineTo(x + c / 2, y + c * 0.82); ctx.stroke();
            ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x + c * 0.42, y + c * 0.42, c * 0.06, 0, 7); ctx.fill();
          } else if (g.near[i]) {
            ctx.fillStyle = NUM_COL[g.near[i]];
            ctx.fillText(String(g.near[i]), x + c / 2, y + c / 2 + c * 0.03);
          }
        }
        if (i === cursor) { ctx.strokeStyle = acc; ctx.lineWidth = Math.max(2, c * 0.08); ctx.strokeRect(x + 1.5, y + 1.5, c - 3, c - 3); }
      }
    }
    (function loop() {
      if (dead) return;
      if (sh.state() === "run" && t0 && !g.over) elapsed = (performance.now() - t0) / 1000;
      sh.setStat(0, Math.max(0, g.mines - sweepFlags(g)));
      sh.setStat(1, Math.floor(elapsed));
      paint(false);
      raf = requestAnimationFrame(loop);
    })();
    api.onDispose(function () { dead = true; cancelAnimationFrame(raf); unkey(); });
  }

  window.sscHubGames.dino = dino;
  window.sscHubGames.blocks = blocks;
  window.sscHubGames.sweeper = sweeper;
})();
