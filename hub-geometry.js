/**
 * Smartschool Combined — "Cube Dash": a rhythm-platformer in the style of Geometry Dash, drawn on a canvas.
 * Original code, levels and art (no assets from the real game). Lazy module "arcade2" (lazy.js).
 *
 *   window.sscHubGames.geometry(stage, side, api)    same contract as Mines / Plinko (see hub-games.js); it fills the whole stage, side stays empty
 *   window.sscHubGames.geometryTest                  the pure engine (levels, step, solver) for tests/geometry.js
 *
 * The simulation is a fixed 120 Hz step that never touches the DOM, so the harness can prove every level is
 * beatable (a search over all press/release timings) and the renderer only draws what the engine says.
 * Flat, classic look (no glow). Modes: cube (hold to jump), ship (hold to rise), ball (tap to flip gravity); pads, orbs, gravity and speed portals,
 * practice mode with checkpoints, particles, parallax and an optional chiptune made with WebAudio.
 * A first clear of each level pays arcade coins once.
 */
(function () {
  "use strict";

  if (window.sscSkipPage) return;
  window.sscHubGames = window.sscHubGames || {};
  if (window.sscHubGames.geometry) return;

  /* ====================================================================== */
  /* Engine (pure)                                                           */
  /* ====================================================================== */

  var DT = 1 / 120;
  /* Constants from the original game's physics, converted to blocks (1 block = 30 units, 60 ticks/s): 1x speed 10.386 blocks/s,
     gravity 0.958 u/tick^2 = 115 blocks/s^2, cube jump 11.18 u/tick = 22.36 blocks/s (a 2.17 block high jump that lasts 0.39 s),
     yellow pad 16 u/tick, yellow orb = a normal jump, terminal fall speed 15 u/tick. */
  var SPEED = 10.386, G = 115, V0 = 22.36, CEIL = 9;
  var PAD_V = 32, ORB_V = 22.36, SHIP_A = 40, SHIP_V = 9.2, BALL_G = 64, VMAX = 30;
  var STEP_TOL = 0.2;

  /** Level builder: a cursor walks to the right and drops obstacles. */
  function Builder() {
    this.o = [];
    this.x = 12;
    this.portals = [];
  }
  Builder.prototype = {
    gap: function (n) { this.x += n; return this; },
    spike: function (n, y, down) {
      for (var i = 0; i < (n || 1); i++) this.o.push({ t: "spike", x: this.x + i, y: y || 0, up: !down });
      this.x += n || 1;
      return this;
    },
    block: function (w, h, y) {
      this.o.push({ t: "block", x: this.x, y: y || 0, w: w || 1, h: h || 1 });
      this.x += w || 1;
      return this;
    },
    /** an extra object next to the cursor that does not advance it */
    at: function (dx, o) { o.x = this.x + dx; this.o.push(o); return this; },
    pit: function (w) { this.o.push({ t: "pit", x: this.x, w: w }); this.x += w; return this; },
    pad: function (y) { this.o.push({ t: "pad", x: this.x, y: y || 0 }); this.x += 1; return this; },
    orb: function (y) { this.o.push({ t: "orb", x: this.x, y: y }); this.x += 1; return this; },
    portal: function (kind) { this.portals.push({ t: "portal", x: this.x, k: kind }); this.x += 1; return this; },
    /** a colour trigger: from here the background and ground fade to palette i (looks only, the physics never see it) */
    color: function (i) { (this.colors = this.colors || []).push({ x: this.x, i: i }); return this; },
    /** floor + ceiling blocks that leave a corridor between lo and hi (y values), n blocks long */
    tunnel: function (n, lo, hi) {
      if (lo > 0) this.o.push({ t: "block", x: this.x, y: 0, w: n, h: lo });
      if (hi < CEIL) this.o.push({ t: "block", x: this.x, y: hi, w: n, h: CEIL - hi });
      this.x += n;
      return this;
    },
    finish: function (name, pal, speed, reward) {
      var end = this.x + 8;
      var objs = this.o.concat(this.portals);
      objs.sort(function (a, b) { return a.x - b.x; });
      var pits = [], blocks = [], spikes = [], pads = [], ports = [];
      objs.forEach(function (o) {
        if (o.t === "block") { o.x1 = o.x + o.w; o.y1 = o.y + o.h; blocks.push(o); }
        else if (o.t === "spike") spikes.push(o);
        else if (o.t === "pit") pits.push(o);
        else if (o.t === "portal") ports.push(o);
        else pads.push(o);
      });
      var colors = (this.colors || []).map(function (c) { return { x: c.x, p: PALS[c.i] }; });
      return placePortals({ name: name, pal: pal, speed: speed || SPEED, reward: reward, end: end, objs: objs, blocks: blocks, spikes: spikes, pits: pits, pads: pads, portals: ports, colors: colors });
    },
  };

  function buildLevels() {
    var L = [];

    // 1 — first steps: a gentle tutorial. Single and double spikes with long runs between them, one-block steps, a short pit and one pad.
    // The test (tests/geometry.js) demands that it is still beatable when the player's timing is off by about 130 ms.
    var b = new Builder();
    b.gap(10).spike(1).gap(9).spike(1).gap(9).spike(2).gap(9).block(1, 1).gap(9).spike(1).gap(9).block(3, 1).gap(8).spike(2).gap(9);
    b.pit(2).gap(9).color(5).block(1, 1).gap(1).block(1, 2).gap(9).spike(1).gap(8).pad(0).gap(8).spike(2).gap(9).block(2, 1).gap(8).spike(1).gap(9);
    b.pit(2).gap(8).spike(1).gap(8).spike(2).gap(9).block(1, 1).gap(8).spike(1).gap(9);
    b.color(0).block(3, 1).gap(8).spike(2).gap(9).pad(0).gap(8).spike(1).gap(9).pit(2).gap(8).spike(1).gap(1).gap(8).spike(2).gap(9).block(1, 1).gap(1).block(1, 2).gap(9).spike(1).gap(10);
    L.push(b.finish("Eerste stappen", { top: "#2f6df0", bot: "#1d46c4", block: "#ffffff", spike: "#ffffff", glow: "#7fb0ff", ground: "#0a1f6b", line: "#ffffff" }, SPEED, 40));

    // 2 — neon rocket: cube, then a ship tunnel
    b = new Builder();
    b.gap(6).spike(2).gap(6).block(1, 1).gap(5).spike(1).gap(1).spike(1).gap(1).spike(1).gap(7).pad(0).gap(3).block(2, 3).gap(6);
    b.pit(3).gap(6).spike(2).gap(1).block(1, 1).gap(7).orb(1.8).gap(2).orb(2.4).gap(7).spike(1).gap(7).color(2).portal("ship").gap(5);
    b.tunnel(7, 1.5, 6.5).tunnel(5, 3, 8).tunnel(6, 0.5, 5).tunnel(6, 2.5, 7.5).tunnel(5, 1, 6).tunnel(7, 3.5, 8.5).tunnel(6, 1.5, 6.5);
    b.gap(3).color(1).portal("cube").gap(6).spike(2).gap(6).block(1, 1).gap(1).block(1, 2).gap(6).spike(1).gap(5).spike(1).gap(6).pad(0).gap(6).spike(3).gap(8);
    b.portal("ship").gap(5).tunnel(6, 1, 6).tunnel(5, 2.5, 7.5).tunnel(6, 0.5, 5.5).tunnel(5, 3, 8).tunnel(6, 1.5, 6.5).gap(3).portal("cube").gap(7);
    b.spike(1).gap(1).spike(1).gap(6).block(2, 1).gap(2).block(2, 2).gap(6).orb(1.8).gap(2).orb(2.4).gap(7).spike(2).gap(8);
    L.push(b.finish("Raketstart", { top: "#27b04a", bot: "#127a32", block: "#ffffff", spike: "#ffffff", glow: "#8be8a2", ground: "#073016", line: "#ffffff" }, SPEED, 80));

    // 3 — gravity: flips, ball, faster
    b = new Builder();
    b.gap(6).portal("fast").gap(6).spike(1).gap(7).portal("g-").gap(6).spike(1, CEIL - 1, true).gap(7).spike(2, CEIL - 1, true).gap(6).portal("g+").gap(7);
    b.block(1, 1).gap(6).spike(2).gap(6).pad(0).gap(6).portal("ball").gap(4);
    b.tunnel(18, 2, 5.4);
    b.gap(4).color(5).portal("cube").gap(7).spike(1).gap(1).spike(1).gap(7).orb(1.4).gap(3).orb(2.2).gap(7).spike(2).gap(7).portal("ship").gap(5);
    b.tunnel(8, 1, 5).tunnel(6, 3, 7).tunnel(7, 0.5, 4.5).tunnel(7, 2.5, 6.5).tunnel(6, 1, 5);
    b.gap(3).portal("cube").gap(5).portal("g-").gap(6).spike(1, CEIL - 1, true).gap(6).spike(3, CEIL - 1, true).gap(7).portal("g+").gap(6).spike(3).gap(7).pit(3).gap(8);
    b.portal("fast").gap(6).spike(1).gap(1).spike(1).gap(7).block(1, 1).gap(1).block(1, 2).gap(6).portal("slow").gap(6).spike(2).gap(7).pad(0).gap(6).spike(3).gap(9);
    L.push(b.finish("Zwaartekracht", { top: "#8a3fd0", bot: "#5a1f9c", block: "#ffffff", spike: "#ffffff", glow: "#c9a0ff", ground: "#240c46", line: "#ffffff" }, SPEED, 150));
    // 4 - "Basisritme": a long classic level with only the cube and the ship (no pads, orbs or gravity portals), about 89 seconds:
    // single, double and triple spikes, steps of blocks, a ship part with sloping corridors, cube again, a harder ship part and a cube finale.
    function ramp(bb, n, lo, hi, dir) { for (var i = 0; i < n; i++) bb.tunnel(2, lo + dir * i * 0.5, hi + dir * i * 0.5); }
    b = new Builder();
    // cube, part 1: spikes and steps
    b.gap(9).spike(1).gap(7).spike(1).gap(6).spike(2).gap(7).spike(1).gap(1).spike(1).gap(7).block(1, 1).gap(6).spike(1).gap(1).spike(1).gap(1).spike(1).gap(8);
    b.block(2, 1).gap(5).block(1, 1).gap(1).block(1, 2).gap(6).spike(2).gap(1).block(1, 1).gap(7).block(3, 1).at(1, { t: "spike", y: 1, up: true }).gap(6).spike(1).gap(7);
    b.block(1, 1).gap(1).block(1, 2).gap(1).block(1, 3).gap(5).spike(3).gap(8).block(2, 2).gap(6).spike(1).gap(1).spike(1).gap(7).pit(3).gap(7).spike(2).gap(7);
    b.block(1, 1).gap(5).block(1, 1).gap(5).block(1, 1).gap(5).block(1, 1).gap(8).spike(1).gap(6).spike(1).gap(1).spike(1).gap(8).block(2, 1).gap(3).block(2, 1).gap(3).block(2, 1).gap(7);
    b.pit(2).gap(7).spike(2).gap(7).block(1, 1).gap(1).block(1, 2).gap(6).spike(1).gap(7).block(4, 1).at(1, { t: "spike", y: 1, up: true }).gap(6).spike(2).gap(8);
    // ship, part 1: wide corridors that slope up and down
    b.portal("ship").gap(5);
    b.tunnel(7, 1.5, 6.5); ramp(b, 5, 1.5, 6.5, 1); b.tunnel(4, 4, 9); ramp(b, 5, 4, 9, -1); b.tunnel(5, 1.5, 6.5);
    ramp(b, 6, 1.5, 6.5, 1); b.tunnel(5, 4.5, 9); ramp(b, 4, 4.5, 9, -1); b.tunnel(4, 2.5, 7.5); ramp(b, 6, 2.5, 7.5, -1); b.tunnel(5, 0, 5);
    b.tunnel(6, 0, 5); ramp(b, 7, 0, 5, 1); b.tunnel(5, 3.5, 8.5); b.tunnel(5, 1.5, 6.5); ramp(b, 6, 1.5, 6.5, 1); b.tunnel(6, 4, 9); ramp(b, 6, 4, 9, -1);
    b.gap(3).portal("cube").gap(7);
    // cube, part 2
    b.spike(1).gap(6).spike(2).gap(7).block(1, 1).gap(1).block(1, 2).gap(1).block(1, 3).gap(6).spike(1).gap(1).spike(1).gap(7).block(3, 1).at(1, { t: "spike", y: 1, up: true }).gap(6);
    b.spike(3).gap(7).block(2, 1).gap(3).block(2, 2).gap(3).block(2, 3).gap(7).spike(1).gap(6).spike(2).gap(7).pit(2).gap(6).block(1, 1).gap(5).block(1, 1).gap(5).block(1, 1).gap(7);
    b.pit(3).gap(7).spike(3).gap(8).block(1, 1).gap(5).spike(1).gap(1).spike(1).gap(8);
    // ship, part 2: tighter and faster to read
    b.portal("ship").gap(5);
    b.tunnel(6, 2, 7); ramp(b, 5, 2, 7, 1); b.tunnel(4, 4.5, 9); ramp(b, 6, 4.5, 9, -1); b.tunnel(4, 1.5, 6.5); b.tunnel(5, 3.5, 8.5); b.tunnel(5, 1, 6);
    ramp(b, 7, 1, 6, 1); b.tunnel(4, 4.5, 9); b.tunnel(5, 2, 7); b.tunnel(5, 4, 9); b.tunnel(5, 0.5, 5.5); ramp(b, 6, 0.5, 5.5, 1); ramp(b, 6, 3.5, 8.5, -1);
    b.tunnel(6, 1.5, 6.5); b.tunnel(6, 1, 6);
    b.gap(3).portal("cube").gap(7);
    // cube, finale
    b.spike(1).gap(6).spike(1).gap(1).spike(1).gap(7).block(2, 1).gap(5).spike(2).gap(7).block(1, 1).gap(1).block(1, 2).gap(1).block(1, 3).gap(6).spike(3).gap(8);
    b.block(1, 1).gap(5).block(1, 1).gap(5).block(1, 1).gap(7).spike(1).gap(1).spike(1).gap(1).spike(1).gap(1).spike(1).gap(8).pit(2).gap(7).block(3, 1).at(1, { t: "spike", y: 1, up: true }).gap(6);
    b.spike(2).gap(6).spike(1).gap(6).spike(2).gap(1).block(1, 1).gap(7).spike(3).gap(8).block(2, 2).gap(6).spike(1).gap(1).spike(1).gap(9);
    L.push(b.finish("Basisritme", { top: "#2c7bf2", bot: "#1648b8", block: "#ffffff", spike: "#ffffff", glow: "#7fb0ff", ground: "#0b2a7a", line: "#ffffff" }, SPEED, 200));
    // 5 - city at night: every ingredient of the first four, in a new order and with a faster rhythm
    b = new Builder();
    b.gap(8).spike(1).gap(5).spike(1).gap(1).spike(1).gap(6).block(1, 1).gap(1).block(1, 2).gap(6).spike(2).gap(6).pad(0).gap(3).block(2, 3).gap(6);
    b.orb(1.6).gap(2).orb(2.2).gap(6).spike(2).gap(5).block(3, 1).at(1, { t: "spike", y: 1, up: true }).gap(5).pit(3).gap(6).spike(1).gap(6).portal("ship").gap(5);
    b.tunnel(6, 1.5, 6.5).tunnel(5, 3, 8).tunnel(5, 0.5, 5.5).tunnel(6, 2.5, 7.5).tunnel(5, 4, 9).tunnel(6, 1.5, 6.5);
    b.gap(3).portal("cube").gap(6).spike(1).gap(1).spike(1).gap(6).block(1, 1).gap(5).block(1, 1).gap(5).block(1, 1).gap(7).color(2).portal("g-").gap(6);
    b.spike(1, CEIL - 1, true).gap(6).spike(2, CEIL - 1, true).gap(6).color(3).portal("g+").gap(7).spike(3).gap(7).portal("ball").gap(4).tunnel(16, 2, 5.4).gap(4).portal("cube").gap(7);
    b.spike(2).gap(1).block(1, 1).gap(6).spike(1).gap(5).spike(1).gap(1).spike(1).gap(6).pad(0).gap(6).spike(3).gap(8).block(2, 2).gap(6).pit(2).gap(8);
    L.push(b.finish("Neonstad", { top: "#e8553a", bot: "#a52a14", block: "#ffffff", spike: "#ffffff", glow: "#ffb199", ground: "#4a1005", line: "#ffffff" }, SPEED, 250));

    // 6 - the hardest one: fast from the start, short gaps, two ship parts around a ball part
    b = new Builder();
    b.gap(6).portal("fast").gap(6).spike(1).gap(5).spike(2).gap(5).block(1, 1).gap(1).block(1, 2).gap(1).block(1, 3).gap(5).spike(3).gap(6).pad(0).gap(5).spike(2).gap(6);
    b.orb(1.4).gap(3).orb(2.2).gap(6).pit(3).gap(5).spike(1).gap(1).spike(1).gap(1).spike(1).gap(6).portal("ship").gap(5);
    b.tunnel(7, 1, 6).tunnel(5, 3.5, 8.5).tunnel(5, 0.5, 5.5).tunnel(6, 2.5, 7.5).tunnel(5, 4, 9).tunnel(5, 1, 6).tunnel(6, 3, 8).tunnel(6, 1.5, 6.5);
    b.gap(3).color(7).portal("ball").gap(4).tunnel(14, 2, 5.4).gap(3).color(6).portal("cube").gap(6);
    b.spike(1).gap(5).spike(1).gap(5).spike(2).gap(5).block(2, 1).gap(2).block(2, 2).gap(6).portal("g-").gap(5).spike(1, CEIL - 1, true).gap(5).spike(3, CEIL - 1, true).gap(6).portal("g+").gap(6);
    b.spike(2).gap(1).block(1, 1).gap(5).pit(3).gap(6).portal("ship").gap(5);
    b.tunnel(6, 1.5, 6.5).tunnel(5, 4, 9).tunnel(5, 0.5, 5.5).tunnel(6, 3, 8).tunnel(5, 1, 6).tunnel(6, 2, 7);
    b.gap(3).portal("cube").gap(6).spike(1).gap(1).spike(1).gap(5).block(1, 1).gap(5).block(1, 1).gap(5).spike(3).gap(6).pad(0).gap(5).spike(2).gap(8);
    L.push(b.finish("Chaos", { top: "#5a0d16", bot: "#160306", block: "#ffffff", spike: "#ffffff", glow: "#ff4a4a", ground: "#2a0509", line: "#ffd6d6" }, SPEED, 350));
    // each level its own backdrop (see draw): squares, rings, honeycomb, skyline, neon, demon
    L.forEach(function (l, i) { l.theme = i; });
    return L;
  }

  /* ---------- levels made by students (editor + forum) ----------
     A level travels as { v: 2, o: "s12,0;b20,1;t30,9;S40,9", p: paletteIndex }: objects separated by ";", each a letter + column,row.
       s spike  d spike on the ceiling  b block  p pad  o orb      row 0..8 (0 = the ground)
       t pit  C cube  S ship  B ball  U gravity down  N gravity up  F fast  W slow      whole column, row is always 9
     v3 adds h (half block, the bottom half of a cell) and K (colour trigger for the whole column, its row is the palette index 0..5).
     v4 adds m (small spike), u (upper half block), q (pink pad: small jump), g (pink orb: small jump), y (blue orb: flips gravity),
       a (arrow) and e (star) as decoration without collision, and the column portals X (very fast) and L (slow).
     A level is saved with the lowest version that can hold it (v2, v3 or v4), so older versions keep reading what they understand.
     Everything that comes from the forum is untrusted: parseObjects only knows these letters and sizes, levelFromData builds the
     same level structure as the Builder and refuses levels that are too long or have (almost) no obstacles. */
  var PALS = [
    { top: "#2f6df0", bot: "#1d46c4", block: "#ffffff", spike: "#ffffff", glow: "#7fb0ff", ground: "#0a1f6b", line: "#ffffff" },
    { top: "#27b04a", bot: "#127a32", block: "#ffffff", spike: "#ffffff", glow: "#8be8a2", ground: "#073016", line: "#ffffff" },
    { top: "#8a3fd0", bot: "#5a1f9c", block: "#ffffff", spike: "#ffffff", glow: "#c9a0ff", ground: "#240c46", line: "#ffffff" },
    { top: "#e8553a", bot: "#a52a14", block: "#ffffff", spike: "#ffffff", glow: "#ffb199", ground: "#4a1005", line: "#ffffff" },
    { top: "#e8b73a", bot: "#a77a14", block: "#ffffff", spike: "#ffffff", glow: "#ffe49a", ground: "#4a3405", line: "#ffffff" },
    { top: "#2bb5c9", bot: "#117a8a", block: "#ffffff", spike: "#ffffff", glow: "#9aeaf5", ground: "#05353d", line: "#ffffff" },
    // 6 and 7: the demon colours of "Chaos" (only its colour triggers use them; the editor offers 0..5)
    { top: "#5a0d16", bot: "#160306", block: "#ffffff", spike: "#ffffff", glow: "#ff4a4a", ground: "#2a0509", line: "#ffd6d6" },
    { top: "#3c0c2c", bot: "#10030c", block: "#ffffff", spike: "#ffffff", glow: "#ff5ad0", ground: "#22061a", line: "#ffd6f0" },
  ];
  // levels made in the editor use only the first six colours, so older versions can still read them
  var EDIT_PALS = 6;
  var PORTAL_CODE = { C: "cube", S: "ship", B: "ball", U: "g-", N: "g+", F: "fast", W: "slow", X: "xfast", L: "slowx" };
  var TOKEN_RX = /^([sdbtpoCSBUNFWhKmuqgyaeXL])(\d{1,3}),(\d)$/;
  /** The lowest format version that holds these objects (older extension versions skip a level they cannot read). */
  function formatVersion(o) { return /(^|;)[mugqyaeXL]/.test(o) ? 4 : /(^|;)[hK]/.test(o) ? 3 : 2; }
  var MAX_COLS = 400, MAX_OBJ = 1500, START = 12, COLUMN_ROW = 9;

  /** "s12,0;b20,1" -> [{ c: "s", x: 12, y: 0 }, ...], or null when anything in it is not allowed. */
  function parseObjects(text) {
    if (typeof text !== "string" || text.length < 4 || text.length > 14000) return null;
    var parts = text.split(";");
    if (parts.length > MAX_OBJ) return null;
    var out = [], seen = {};
    for (var i = 0; i < parts.length; i++) {
      var m = TOKEN_RX.exec(parts[i]);
      if (!m) return null;
      var c = m[1], x = +m[2], y = +m[3];
      var column = c === "t" || Object.prototype.hasOwnProperty.call(PORTAL_CODE, c);
      if (x >= MAX_COLS) return null;
      if (c === "K" ? y >= EDIT_PALS : column ? y !== COLUMN_ROW : y >= COLUMN_ROW) return null;
      var key = c === "K" ? x + "K" : x + "," + y;
      if (seen[key]) continue;
      seen[key] = 1;
      out.push({ c: c, x: x, y: y });
    }
    return out;
  }

  function levelFromData(d, title) {
    var objs = d && (d.v === 2 || d.v === 3 || d.v === 4) ? parseObjects(d.o) : null;
    if (!objs) return null;
    var blocks = [], halves = [], colors = [], spikes = [], pads = [], ports = [], decos = [], rows = {}, pitCols = [], solid = 0, right = 0;
    objs.forEach(function (o) {
      var x = o.x + START;
      if (o.x + 1 > right) right = o.x + 1;
      if (o.c === "s" || o.c === "d") spikes.push({ t: "spike", x: x, y: o.y, up: o.c === "s" });
      else if (o.c === "m") spikes.push({ t: "spike", x: x, y: o.y, up: true, small: true });
      else if (o.c === "b") (rows[o.y] = rows[o.y] || []).push(x);
      else if (o.c === "h") halves.push({ t: "block", x: x, y: o.y, w: 1, h: 0.5, x1: x + 1, y1: o.y + 0.5, half: true });
      else if (o.c === "u") halves.push({ t: "block", x: x, y: o.y + 0.5, w: 1, h: 0.5, x1: x + 1, y1: o.y + 1, half: true });
      else if (o.c === "q") pads.push({ t: "pad", x: x, y: o.y, c: "pink" });
      else if (o.c === "g") pads.push({ t: "orb", x: x, y: o.y, c: "pink" });
      else if (o.c === "y") pads.push({ t: "orb", x: x, y: o.y, c: "blue" });
      else if (o.c === "a" || o.c === "e") decos.push({ x: x, y: o.y, k: o.c });
      else if (o.c === "K") colors.push({ x: x, p: PALS[o.y] });
      else if (o.c === "t") pitCols.push(x);
      else if (o.c === "p") pads.push({ t: "pad", x: x, y: o.y });
      else if (o.c === "o") pads.push({ t: "orb", x: x, y: o.y });
      else ports.push({ t: "portal", x: x, k: PORTAL_CODE[o.c] });
      if (!PORTAL_CODE[o.c] && o.c !== "K" && o.c !== "a" && o.c !== "e") solid++;
    });
    if (solid < 3) return null;
    // a row of block cells becomes runs, and equal runs in the rows above each other become one tall block
    var open = {};
    Object.keys(rows).map(Number).sort(function (a, b) { return a - b; }).forEach(function (y) {
      var xs = rows[y].sort(function (a, b) { return a - b; }), i = 0;
      while (i < xs.length) {
        var j = i;
        while (j + 1 < xs.length && xs[j + 1] === xs[j] + 1) j++;
        var w = j - i + 1, key = xs[i] + "|" + w, cur = open[key];
        if (cur && cur.y1 === y) { cur.y1++; cur.h++; }
        else { cur = open[key] = { t: "block", x: xs[i], y: y, w: w, h: 1, x1: xs[i] + w, y1: y + 1 }; blocks.push(cur); }
        i = j + 1;
      }
    });
    var pits = [];
    pitCols.sort(function (a, b) { return a - b; }).forEach(function (x) {
      var last = pits[pits.length - 1];
      if (last && last.x + last.w === x) last.w++;
      else pits.push({ t: "pit", x: x, w: 1 });
    });
    function byX(a, b) { return a.x - b.x; }
    blocks = blocks.concat(halves);
    blocks.sort(byX); colors.sort(byX); spikes.sort(byX); pads.sort(byX); ports.sort(byX); decos.sort(byX);
    var objsAll = blocks.concat(spikes, pits, pads, ports).sort(byX);
    return placePortals({ name: String(title || "Level").slice(0, 40), pal: PALS[Math.abs(Math.floor(Number(d.p)) || 0) % 6], speed: SPEED, reward: 0, custom: true,
      theme: [0, 1, 2, 3, 4, 0][Math.abs(Math.floor(Number(d.p)) || 0) % 6],
      end: right + START + 8, objs: objsAll, blocks: blocks, spikes: spikes, pits: pits, pads: pads, portals: ports, colors: colors, decos: decos });
  }

  /**
   * The height each portal is drawn at (o.cy, its centre; 3 blocks tall): where the player passes it. Walks the portals in order and
   * keeps track of mode and gravity: in a corridor (floor and ceiling blocks just before it) the middle of the corridor; upside down
   * the ceiling; on foot the top of whatever stands under it. Looks only: a portal still works at any height, like before.
   */
  function placePortals(lv) {
    var mode = "cube", dir = 1;
    function columnAt(x) {
      var floor = 0, ceil = CEIL;
      lv.blocks.forEach(function (b) {
        if (b.x > x || b.x1 <= x) return;
        if (b.y <= floor + 0.01) floor = Math.max(floor, b.y1);
        else if (b.y1 >= CEIL - 0.01) ceil = Math.min(ceil, b.y);
      });
      return { floor: floor, ceil: ceil };
    }
    lv.portals.forEach(function (o) {
      var here = columnAt(o.x + 0.5), cy;
      for (var back = 1; back <= 4 && here.ceil >= CEIL; back++) { var c = columnAt(o.x - back + 0.5); if (c.ceil < CEIL) here = c; }
      if (here.ceil < CEIL) cy = (here.floor + here.ceil) / 2;
      else if (mode === "ship") cy = 4.5;
      else if (dir < 0) cy = CEIL - 1.5;
      else cy = here.floor + 1.5;
      o.cy = Math.max(1.5, Math.min(CEIL - 1.5, cy));
      if (o.k === "cube" || o.k === "ship" || o.k === "ball") mode = o.k;
      else if (o.k === "g-") dir = -1;
      else if (o.k === "g+") dir = 1;
    });
    return lv;
  }

  /** A small picture of a level for the forum list. */
  function levelThumb(lv, w, hgt) {
    var cv = document.createElement("canvas");
    cv.width = w; cv.height = hgt;
    var c = cv.getContext("2d"), p = lv.pal, sx = w / lv.end, sy = hgt / 11, base = hgt - sy;
    var g = c.createLinearGradient(0, 0, 0, hgt);
    g.addColorStop(0, p.top); g.addColorStop(1, p.bot);
    c.fillStyle = g; c.fillRect(0, 0, w, hgt);
    c.fillStyle = p.ground; c.fillRect(0, base, w, sy);
    lv.pits.forEach(function (q) { c.fillStyle = p.bot; c.fillRect(q.x * sx, base, Math.max(1, q.w * sx), sy); });
    c.fillStyle = "rgba(255,255,255,.92)"; c.strokeStyle = p.line; c.lineWidth = 0.6;
    lv.blocks.forEach(function (b) { c.fillRect(b.x * sx, base - b.y1 * sy, Math.max(1.2, b.w * sx), b.h * sy); });
    lv.spikes.forEach(function (o) {
      var x = o.x * sx, wd = Math.max(2.4, sx), hS = o.small ? 0.5 : 1, top = o.up ? base - (o.y + hS) * sy : base - o.y * sy, bot = o.up ? base - o.y * sy : base - (o.y + 1) * sy;
      c.beginPath(); c.moveTo(x, bot); c.lineTo(x + wd / 2, top); c.lineTo(x + wd, bot); c.closePath(); c.fill();
    });
    var pc = { cube: "#5dff8a", ship: "#ff62d6", ball: "#ff9a3d", "g-": "#4ab3ff", "g+": "#ffe14a", fast: "#ff4a4a", slow: "#aaaaaa", xfast: "#d8ff3a", slowx: "#8a6cff" };
    lv.portals.forEach(function (o) { c.fillStyle = pc[o.k] || "#fff"; c.fillRect(o.x * sx, 0, Math.max(1.4, sx * 0.6), base); });
    lv.pads.forEach(function (o) { c.fillStyle = o.c === "pink" ? "#ff62d6" : o.c === "blue" ? "#4ab3ff" : "#ffe14a"; c.fillRect(o.x * sx, base - (o.y + 0.5) * sy, Math.max(1.4, sx), sy * 0.4); });
    return cv;
  }

  function newState(lv) {
    return { x: 0, y: 0, vy: 0, dir: 1, mode: "cube", speed: lv.speed, grounded: true, prev: false, buf: 0, hit: -1, pi: 0, dead: false, won: false, t: 0, rot: 0, why: "" };
  }

  function cloneState(s) {
    var c = {};
    for (var k in s) c[k] = s[k];
    return c;
  }

  function portal(s, lv, k) {
    if (k === "cube" || k === "ship" || k === "ball") { s.mode = k; s.vy *= 0.3; }
    else if (k === "g-") { s.dir = -1; s.grounded = false; }
    else if (k === "g+") { s.dir = 1; s.grounded = false; }
    else if (k === "fast") s.speed = lv.speed * 1.243;
    else if (k === "xfast") s.speed = lv.speed * 1.55;
    else if (k === "slowx") s.speed = lv.speed * 0.807;
    else if (k === "slow") s.speed = lv.speed;
  }

  /** A fresh run that starts at x (the editor's playtest from the camera): every portal before x already counts. */
  function startAt(lv, x) {
    var s = newState(lv);
    if (!(x > 0)) return s;
    s.x = x;
    while (s.pi < lv.portals.length && lv.portals[s.pi].x <= x) portal(s, lv, lv.portals[s.pi++].k);
    if (s.dir === -1) s.y = CEIL - 1;
    s.vy = 0; s.grounded = true;
    return s;
  }

  /** The palette at x: every colour trigger before x fades in over 4 columns. Hex in, hex out, so draw() keeps using rgba/shade. */
  function mixHex(a, b, t) {
    var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), out = 0;
    for (var sh = 16; sh >= 0; sh -= 8) out = out * 256 + Math.round(((x >> sh) & 255) * (1 - t) + ((y >> sh) & 255) * t);
    return "#" + (0x1000000 + out).toString(16).slice(1);
  }
  function palAt(lv, x) {
    var p = lv.pal, cs = lv.colors || [];
    for (var i = 0; i < cs.length && cs[i].x <= x; i++) {
      var t = Math.min(1, (x - cs[i].x) / 4), q = {};
      for (var k in p) q[k] = /^#[0-9a-f]{6}$/i.test(p[k]) && cs[i].p[k] ? mixHex(p[k], cs[i].p[k], t) : p[k];
      p = q;
    }
    return p;
  }

  /* ---------- drawing the level (shared by the game and the level picker's cover) ---------- */
  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16);
    function c(v) { return Math.max(0, Math.min(255, Math.round(v * f))); }
    return "rgb(" + c(n >> 16) + "," + c((n >> 8) & 255) + "," + c(n & 255) + ")";
  }
  function rgba(hex, a) { var n = parseInt(hex.slice(1), 16); return "rgba(" + (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")"; }
  function hash(n) { var v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }
  function cubeShape(c, S2, col) {
    c.fillStyle = col; c.fillRect(-S2 / 2, -S2 / 2, S2, S2);
    c.fillStyle = "#22e5ff"; c.fillRect(-S2 * 0.34, -S2 * 0.34, S2 * 0.68, S2 * 0.68);
    c.fillStyle = col; c.fillRect(-S2 * 0.24, -S2 * 0.24, S2 * 0.48, S2 * 0.48);
    c.strokeStyle = "#000"; c.lineWidth = S2 * 0.07; c.strokeRect(-S2 / 2 + 1, -S2 / 2 + 1, S2 - 2, S2 - 2);
    c.fillStyle = "#000"; c.fillRect(-S2 * 0.2, -S2 * 0.12, S2 * 0.14, S2 * 0.18); c.fillRect(S2 * 0.06, -S2 * 0.12, S2 * 0.14, S2 * 0.18);
    c.fillRect(-S2 * 0.2, S2 * 0.14, S2 * 0.4, S2 * 0.06);
  }

  var DPR_MAX = 1.5;   // canvases render at most 1.5 px per CSS px: sharp, and about half the pixels of 2x to fill every frame
  function beatAt(t) { return 0.5 + 0.5 * Math.cos(t * Math.PI * 2 * 2.1); }
  /** How far from the left edge the camera keeps the player (as a share of the width): further ahead after a speed portal. */
  function leadFor(st, lv) { return st.speed > lv.speed * 1.1 ? 0.21 : 0.27; }
  /** The attempt counter: it hangs in the level itself and scrolls away, like a sign at the start. Not on the first attempt:
   *  the picker's text lies over that same spot, and the first frame must match the picker exactly. */
  function attemptSign(c, n, x, y, S) {
    if (n <= 1) return;
    c.save();
    c.font = "900 " + Math.round(S * 0.85) + "px system-ui, sans-serif"; c.textAlign = "left";
    c.fillStyle = "rgba(255,255,255,.9)"; c.shadowColor = "rgba(0,0,0,.35)"; c.shadowBlur = S * 0.12;
    c.fillText("Poging " + n, x, y);
    c.restore();
  }
  /** The player (cube, ship or ball) at shown.x/shown.y; sq is the landing squash (0 = none). */
  function drawPlayer(c, shown, X, Y, S, sq) {
    c.save();
    c.translate(X(shown.x) + S / 2, Y(shown.y + 1) + S / 2);
    if (shown.mode === "cube") {
      c.translate(0, S / 2 * shown.dir); c.scale(1 + sq, 1 - sq); c.translate(0, -S / 2 * shown.dir);
      c.rotate(shown.grounded ? Math.round(shown.rot / (Math.PI / 2)) * (Math.PI / 2) : shown.rot);
      cubeShape(c, S, "#7dff1f");
    } else if (shown.mode === "ship") {
      c.rotate(-Math.atan2(shown.vy, shown.speed) * 0.8);
      if (shown.dir === -1) c.scale(1, -1);
      c.fillStyle = "#22e5ff"; c.strokeStyle = "#000"; c.lineWidth = S * 0.06; c.beginPath(); c.moveTo(-S * 0.5, S * 0.22); c.lineTo(S * 0.55, S * 0.05); c.lineTo(S * 0.3, -S * 0.15); c.lineTo(-S * 0.5, -S * 0.1); c.closePath(); c.fill(); c.stroke();
      c.scale(0.55, 0.55); c.translate(S * 0.1, -S * 0.55); cubeShape(c, S, "#7dff1f");
    } else {
      c.rotate(shown.t * 9 * shown.dir);
      c.fillStyle = "#7dff1f"; c.strokeStyle = "#000"; c.lineWidth = S * 0.06; c.beginPath(); c.arc(0, 0, S * 0.47, 0, 7); c.fill(); c.stroke(); c.strokeStyle = "#22e5ff"; c.lineWidth = S * 0.09; c.beginPath(); c.moveTo(-S * 0.4, 0); c.lineTo(S * 0.4, 0); c.moveTo(0, -S * 0.4); c.lineTo(0, S * 0.4); c.stroke();
    }
    c.restore();
  }

  /** One frame of the level as the game shows it: backdrop, ground, ceiling, blocks, spikes, pads and portals.
   *  v = { lv, p (palette at camX), camX, camY, S (pixels per cell), cw, ch, t, beat, reduced, mid }; mid() runs between backdrop and level. */
  function paintLevel(ctx, v) {
    var lv = v.lv, p = v.p, camX = v.camX, camY = v.camY || 0, S = v.S, cw = v.cw, ch = v.ch, beat = v.beat, pulse = beat, reduced = v.reduced, shown = { t: v.t };
    function X(x) { return (x - camX) * S; }
    function Y(y) { return (10.4 - y + camY) * S; }
    var topY = v.noCeil ? Math.min(0, Y(CEIL + 1)) : Y(CEIL + 1);   // where the backdrop pattern starts (the top edge when there is no ceiling)
    var g = ctx.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, p.top); g.addColorStop(1, p.bot);
    ctx.fillStyle = g; ctx.fillRect(-40, -40, cw + 80, ch + 80);
    var i, k, o, rg;
    // the backdrop of this level: its own pattern, scrolling slower than the level (parallax), pulsing on the beat
    var TH = lv.theme != null ? lv.theme : 3, tt = shown.t;
    function tile(cellB, speed, f) {
      var cell = cellB * S, sx0 = -(((camX * speed * S) % cell) + cell) % cell, j0 = Math.floor(camX * speed / cellB);
      var up = Math.ceil((Y(CEIL + 1) - topY) / cell);
      for (var gx = sx0 - cell, a = j0 - 1; gx < cw + cell; gx += cell, a++) for (var gy = Y(CEIL + 1) - cell * (1 + up), b = -up; gy < ch + cell; gy += cell, b++) f(gx, gy, cell, a, b);
    }
    if (TH === 0) {
      // big squares with a square inside, every other one a little lighter
      tile(4, 0.12, function (x, y, c, a, b) {
        if ((a + b) % 2) { ctx.fillStyle = rgba("#ffffff", 0.05); ctx.fillRect(x, y, c, c); }
        ctx.strokeStyle = rgba("#ffffff", 0.09); ctx.lineWidth = Math.max(1, S * 0.05); ctx.strokeRect(x + 1, y + 1, c - 2, c - 2);
        ctx.strokeStyle = rgba("#000000", 0.12); ctx.strokeRect(x + c * 0.3, y + c * 0.3, c * 0.4, c * 0.4);
      });
    } else if (TH === 1) {
      // light beams at an angle and big rings
      ctx.save(); ctx.globalAlpha = 0.07 + 0.04 * beat; ctx.fillStyle = "#ffffff";
      for (i = 0; i < 9; i++) { var bx2 = ((i * 6 - camX * 0.1) % 54 + 54) % 54 - 6; ctx.beginPath(); ctx.moveTo(bx2 * S, 0); ctx.lineTo((bx2 + 1.4) * S, 0); ctx.lineTo((bx2 - 4) * S, ch); ctx.lineTo((bx2 - 5.4) * S, ch); ctx.fill(); }
      ctx.restore();
      tile(6, 0.18, function (x, y, c, a, b) {
        if (hash(a * 7 + b * 13) < 0.45) return;
        ctx.strokeStyle = rgba("#ffffff", 0.08 + 0.05 * beat); ctx.lineWidth = S * 0.12;
        ctx.beginPath(); ctx.arc(x + c / 2, y + c / 2, c * (0.2 + hash(a + b * 3) * 0.25), 0, 7); ctx.stroke();
      });
    } else if (TH === 2) {
      // a honeycomb, a few cells lit
      var hr2 = 1.6 * S, hw = hr2 * Math.sqrt(3), hx0 = -(((camX * 0.1 * S) % hw) + hw) % hw;
      ctx.lineWidth = Math.max(1, S * 0.05);
      var up2 = Math.ceil((Y(CEIL + 1) - topY) / (hr2 * 3)) * 2;
      for (var row2 = -1 - up2, hy = Y(CEIL + 1) - up2 * hr2 * 1.5; hy < ch + hr2; row2++, hy += hr2 * 1.5) for (var col2 = -1, hx2 = hx0 - hw + (row2 % 2 ? hw / 2 : 0); hx2 < cw + hw; col2++, hx2 += hw) {
        ctx.beginPath();
        for (var q2 = 0; q2 < 6; q2++) { var an = Math.PI / 3 * q2 + Math.PI / 6; ctx.lineTo(hx2 + Math.cos(an) * hr2 * 0.94, hy + Math.sin(an) * hr2 * 0.94); }
        ctx.closePath();
        var lit = hash(Math.floor(camX * 0.1 / 2.77) + col2 * 5 + row2 * 11);
        if (lit > 0.86) { ctx.fillStyle = rgba(p.glow, 0.1 + 0.12 * beat); ctx.fill(); }
        ctx.strokeStyle = rgba("#ffffff", 0.07); ctx.stroke();
      }
    } else if (TH === 4) {
      // neon: a striped sun, a glowing grid running to the horizon, outlines of towers
      var sunX = cw * 0.68, sunY = Y(4.2), sunR = S * 3.2;
      rg = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
      rg.addColorStop(0, rgba("#ffe14a", 0.75)); rg.addColorStop(1, rgba(p.glow, 0.5));
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, 7); ctx.fill();
      ctx.fillStyle = p.bot; for (i = 0; i < 6; i++) ctx.fillRect(sunX - sunR, sunY + sunR * (0.1 + i * 0.15), sunR * 2, sunR * (0.03 + i * 0.012));
      ctx.save(); ctx.strokeStyle = rgba(p.glow, 0.5); ctx.shadowColor = p.glow; ctx.shadowBlur = S * 0.3; ctx.lineWidth = Math.max(1, S * 0.05);
      for (var j2 = 0; j2 < 14; j2++) { var tx2 = ((j2 * 3.1 - camX * 0.3) % 43 + 43) % 43 - 3, th2 = 1.5 + hash(j2 * 5) * 4.5; ctx.strokeRect(tx2 * S, Y(th2 + 0.6), S * (1.2 + hash(j2) * 1.2), th2 * S); }
      ctx.restore();
    } else if (TH === 5) {
      // demon: red glow that breathes, big saw blades turning far behind, chains hanging from the ceiling, embers rising
      rg = ctx.createRadialGradient(cw * 0.5, ch * 0.6, 0, cw * 0.5, ch * 0.6, cw * 0.7);
      rg.addColorStop(0, rgba("#ff2a2a", 0.16 + 0.14 * beat)); rg.addColorStop(1, rgba("#ff2a2a", 0));
      ctx.fillStyle = rg; ctx.fillRect(0, 0, cw, ch);
      for (i = 0; i < 6; i++) {
        var swx = ((i * 9.5 - camX * 0.22) % 57 + 57) % 57 - 4, swy = 2.5 + hash(i + 9) * 5, swr = (1.6 + hash(i) * 1.6) * S;
        ctx.save(); ctx.translate(swx * S, Y(swy)); ctx.rotate(tt * (i % 2 ? -1.6 : 1.6));
        ctx.fillStyle = rgba("#000000", 0.45); ctx.beginPath();
        for (var tth = 0; tth < 16; tth++) { var aa = tth / 16 * Math.PI * 2; ctx.lineTo(Math.cos(aa) * swr, Math.sin(aa) * swr); ctx.lineTo(Math.cos(aa + 0.2) * swr * 0.8, Math.sin(aa + 0.2) * swr * 0.8); }
        ctx.fill(); ctx.strokeStyle = rgba("#ff3b3b", 0.35); ctx.lineWidth = S * 0.06; ctx.stroke();
        ctx.fillStyle = rgba("#ff3b3b", 0.3); ctx.beginPath(); ctx.arc(0, 0, swr * 0.18, 0, 7); ctx.fill();
        ctx.restore();
      }
      ctx.strokeStyle = rgba("#000000", 0.5); ctx.lineWidth = S * 0.08;
      for (i = 0; i < 8; i++) {
        var chx = ((i * 7.3 - camX * 0.5) % 58 + 58) % 58 - 2, chl = 2 + hash(i * 3 + 1) * 3.5, sway = Math.sin(tt * 1.3 + i) * 0.15;
        for (var ln = 0; ln < chl; ln += 0.45) { ctx.beginPath(); ctx.ellipse((chx + sway * ln / chl) * S, Y(CEIL - ln), S * 0.12, S * 0.2, 0, 0, 7); ctx.stroke(); }
      }
      for (i = 0; i < 26; i++) {
        var ex = ((i * 3.7 - camX * 0.35 + Math.sin(tt + i) * 0.4) % 96 + 96) % 96 - 2, ey = ((hash(i) * 12 + tt * (0.6 + hash(i + 5))) % 12) - 1;
        ctx.fillStyle = rgba(i % 3 ? "#ff6a2a" : "#ffd23d", 0.5 * (1 - ey / 11));
        ctx.fillRect(ex * S, Y(ey), S * 0.09, S * 0.09);
      }
    } else {
      // the classic: soft lights, stars and a skyline in two depths
      for (i = 0; i < 5; i++) {
        var lx = ((i * 17.3 - camX * 0.12) % 80 + 80) % 80 - 10, ly = 1.5 + hash(i + 3) * 5, lr = (3 + hash(i) * 3) * S;
        rg = ctx.createRadialGradient(lx * S, Y(ly), 0, lx * S, Y(ly), lr);
        rg.addColorStop(0, rgba(p.glow, 0.2 + 0.07 * beat)); rg.addColorStop(1, rgba(p.glow, 0));
        ctx.fillStyle = rg; ctx.fillRect(lx * S - lr, Y(ly) - lr, lr * 2, lr * 2);
      }
      for (i = 0; i < 16; i++) {
        var stx = ((i * 5.3 - camX * 0.05) % 64 + 64) % 64 - 2;
        ctx.fillStyle = rgba("#ffffff", 0.18 + 0.3 * hash(i + 40) * (0.6 + 0.4 * Math.sin(shown.t * 2 + i)));
        ctx.fillRect(stx * S, Y(CEIL - 0.4 - hash(i + 7) * 5.5), S * 0.07, S * 0.07);
      }
      [[0.28, 0.5, 2.6, 6.5], [0.5, 0.8, 1.9, 4.2]].forEach(function (L, li) {
        var cell = L[2], j0 = Math.floor(camX * L[0] / cell) - 1, j1 = j0 + Math.ceil(cw / (S * cell)) + 3;
        for (var j = j0; j <= j1; j++) {
          var hx = j * cell - camX * L[0], hh2 = 1.4 + hash(j * 3 + li * 50) * L[3], ww = cell * (0.55 + hash(j * 7 + li) * 0.4);
          ctx.fillStyle = rgba(p.ground, L[1] * 0.55 + 0.05); ctx.fillRect(hx * S, Y(hh2), ww * S, hh2 * S + 4);
          ctx.fillStyle = rgba(p.glow, 0.1 + 0.2 * li);
          for (var wy = 0.6; wy < hh2 - 0.3; wy += 0.8) if (hash(j * 13 + wy * 5 + li) > 0.62) ctx.fillRect((hx + ww * 0.2) * S, Y(wy + 0.5), S * 0.22, S * 0.28);
        }
      });
    }
    rg = ctx.createLinearGradient(0, ch * 0.5, 0, ch);
    rg.addColorStop(0, rgba(p.bot, 0)); rg.addColorStop(1, rgba(p.bot, 0.55));
    ctx.fillStyle = rg; ctx.fillRect(0, ch * 0.5, cw, ch * 0.5);

    if (v.mid) v.mid();
    var gx0 = camX - 1, gx1 = camX + cw / S + 1, cur = gx0;
    var pl = lv.pits.filter(function (q) { return q.x + q.w > gx0 && q.x < gx1; });
    var gg = ctx.createLinearGradient(0, Y(0), 0, ch);
    gg.addColorStop(0, shade(p.ground, 1.9)); gg.addColorStop(0.12, shade(p.ground, 1.25)); gg.addColorStop(1, shade(p.ground, 0.7));
    ctx.fillStyle = gg;
    pl.forEach(function (q) {
      if (q.x > cur) ctx.fillRect(X(cur), Y(0), (q.x - cur) * S, ch);
      cur = q.x + q.w;
    });
    if (cur < gx1) ctx.fillRect(X(cur), Y(0), (gx1 - cur) * S, ch);
    if (!v.noCeil) { ctx.fillStyle = shade(p.ground, 1.1); ctx.fillRect(-40, -40, cw + 80, Y(CEIL) + 40); }
    ctx.strokeStyle = "rgba(255,255,255,.12)"; ctx.lineWidth = Math.max(1, S * 0.03);
    ctx.beginPath();
    for (var tx0 = Math.floor(gx0); tx0 < gx1; tx0++) {
      var inP = pl.some(function (q) { return tx0 > q.x && tx0 < q.x + q.w; });
      if (!inP) { ctx.moveTo(X(tx0), Y(0)); ctx.lineTo(X(tx0), ch); }
    }
    ctx.moveTo(0, Y(-0.35)); ctx.lineTo(cw, Y(-0.35));
    ctx.stroke();
    ctx.save(); ctx.shadowColor = p.glow; ctx.shadowBlur = S * (0.25 + (reduced ? 0.2 : 0.55 * beat * beat));
    ctx.strokeStyle = p.line; ctx.lineWidth = Math.max(2, S * (0.06 + (reduced ? 0 : 0.03 * beat))); ctx.beginPath();
    cur = gx0;
    pl.forEach(function (q) { if (q.x > cur) { ctx.moveTo(X(cur), Y(0)); ctx.lineTo(X(q.x), Y(0)); } cur = q.x + q.w; });
    if (cur < gx1) { ctx.moveTo(X(cur), Y(0)); ctx.lineTo(X(gx1), Y(0)); }
    if (!v.noCeil) { ctx.moveTo(0, Y(CEIL)); ctx.lineTo(cw, Y(CEIL)); }
    ctx.stroke(); ctx.restore();
    // decorations: no collision, a soft glow in the level's colours
    (lv.decos || []).forEach(function (q) {
      if (q.x + 1 < gx0 || q.x > gx1) return;
      var dx = X(q.x) + S / 2, dy = Y(q.y + 0.5);
      ctx.save(); ctx.globalAlpha = 0.55 + 0.25 * beat; ctx.shadowColor = p.glow; ctx.shadowBlur = S * 0.35;
      ctx.strokeStyle = p.line; ctx.fillStyle = rgba(p.glow, 0.35); ctx.lineWidth = Math.max(2, S * 0.08); ctx.lineJoin = "round";
      ctx.beginPath();
      if (q.k === "a") { ctx.moveTo(dx - S * 0.28, dy - S * 0.3); ctx.lineTo(dx + S * 0.12, dy); ctx.lineTo(dx - S * 0.28, dy + S * 0.3); ctx.moveTo(dx - S * 0.02, dy - S * 0.3); ctx.lineTo(dx + S * 0.38, dy); ctx.lineTo(dx - S * 0.02, dy + S * 0.3); ctx.stroke(); }
      else { for (var st5 = 0; st5 < 10; st5++) { var ra = st5 % 2 ? S * 0.17 : S * 0.4, an5 = -Math.PI / 2 + st5 * Math.PI / 5; ctx.lineTo(dx + Math.cos(an5) * ra, dy + Math.sin(an5) * ra); } ctx.closePath(); ctx.fill(); ctx.stroke(); }
      ctx.restore();
    });
    var blockBody = shade(p.ground, 1.45);
    for (k = 0; k < lv.blocks.length; k++) {
      o = lv.blocks[k];
      if (o.x1 < gx0) continue;
      if (o.x > gx1) break;
      var bx = X(o.x), bw = o.w * S, by = Y(o.y1), bh = o.h * S;
      ctx.fillStyle = blockBody; ctx.fillRect(bx, by, bw, bh);
      if (o.half) {
        ctx.fillStyle = "rgba(255,255,255,.2)"; ctx.fillRect(bx + 1, by + 1, bw - 2, S * 0.07);
        ctx.strokeStyle = p.line; ctx.lineWidth = Math.max(2, S * 0.06); ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
        continue;
      }
      for (var cx = 0; cx < o.w; cx++) for (var cy = 0; cy < o.h; cy++) {
        var cxp = bx + cx * S, cyp = by + cy * S;
        ctx.fillStyle = rgba(p.glow, 0.13); ctx.fillRect(cxp + S * 0.14, cyp + S * 0.14, S * 0.72, S * 0.72);
        ctx.fillStyle = "rgba(255,255,255,.2)"; ctx.fillRect(cxp + 1, cyp + 1, S - 2, S * 0.09);
        ctx.strokeStyle = p.line; ctx.lineWidth = Math.max(2, S * 0.06);
        ctx.strokeRect(cxp + 1, cyp + 1, S - 2, S - 2);
        ctx.strokeStyle = rgba(p.glow, 0.55); ctx.lineWidth = Math.max(1, S * 0.03);
        ctx.strokeRect(cxp + S * 0.14, cyp + S * 0.14, S * 0.72, S * 0.72);
      }
    }
    for (k = 0; k < lv.spikes.length; k++) {
      o = lv.spikes[k];
      if (o.x + 1 < gx0) continue;
      if (o.x > gx1) break;
      var sx0 = X(o.x), yb = o.up ? Y(o.y) : Y(o.y + 1), dirS = o.up ? -1 : 1, sH = o.small ? 0.45 : 0.9;
      ctx.beginPath(); ctx.moveTo(sx0 + S * 0.05, yb); ctx.lineTo(sx0 + S * 0.5, yb + dirS * S * sH); ctx.lineTo(sx0 + S * 0.95, yb); ctx.closePath();
      var sg = ctx.createLinearGradient(0, yb, 0, yb + dirS * S * sH);
      sg.addColorStop(0, "#05060c"); sg.addColorStop(1, shade(p.ground, 0.9));
      ctx.fillStyle = sg; ctx.fill();
      ctx.save(); ctx.shadowColor = p.glow; ctx.shadowBlur = S * 0.18;
      ctx.strokeStyle = p.line; ctx.lineWidth = Math.max(2, S * 0.07); ctx.lineJoin = "round"; ctx.stroke(); ctx.restore();
      ctx.beginPath(); ctx.moveTo(sx0 + S * 0.3, yb - dirS * S * 0.02); ctx.lineTo(sx0 + S * 0.5, yb + dirS * S * sH * 0.55); ctx.lineTo(sx0 + S * 0.7, yb - dirS * S * 0.02); ctx.closePath();
      ctx.fillStyle = rgba(p.glow, 0.28); ctx.fill();
    }
    for (k = 0; k < lv.pads.length; k++) {
      o = lv.pads[k];
      if (o.x + 1 < gx0) continue;
      if (o.x > gx1) break;
      var jc = o.c === "pink" ? "#ff62d6" : o.c === "blue" ? "#4ab3ff" : "#ffe14a";
      ctx.save(); ctx.shadowColor = jc; ctx.shadowBlur = S * 0.45;
      if (o.t === "pad") {
        ctx.fillStyle = jc; ctx.beginPath(); ctx.moveTo(X(o.x) + S * 0.08, Y(o.y)); ctx.lineTo(X(o.x) + S * 0.92, Y(o.y)); ctx.lineTo(X(o.x) + S * 0.8, Y(o.y + 0.26)); ctx.lineTo(X(o.x) + S * 0.2, Y(o.y + 0.26)); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = S * 0.04; ctx.beginPath(); ctx.moveTo(X(o.x) + S * 0.3, Y(o.y + 0.5 + 0.1 * beat)); ctx.lineTo(X(o.x) + S * 0.5, Y(o.y + 0.7 + 0.1 * beat)); ctx.lineTo(X(o.x) + S * 0.7, Y(o.y + 0.5 + 0.1 * beat)); ctx.stroke();
      } else {
        rg = ctx.createRadialGradient(X(o.x) + S * 0.5, Y(o.y + 0.5), 0, X(o.x) + S * 0.5, Y(o.y + 0.5), S * 0.4);
        rg.addColorStop(0, "rgba(255,255,255,.9)"); rg.addColorStop(1, rgba(jc, 0.15));
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(X(o.x) + S * 0.5, Y(o.y + 0.5), S * (0.3 + 0.04 * pulse), 0, 7); ctx.fill();
        ctx.strokeStyle = jc; ctx.lineWidth = S * 0.08; ctx.stroke();
      }
      ctx.restore();
    }
    var PCOL = { cube: "#5dff8a", ship: "#ff62d6", ball: "#ff9a3d", "g-": "#4ab3ff", "g+": "#ffe14a", fast: "#ff4a4a", slow: "#8a8a8a", xfast: "#d8ff3a", slowx: "#8a6cff" };
    for (k = 0; k < lv.portals.length; k++) {
      o = lv.portals[k];
      if (o.x + 1 < gx0) continue;
      if (o.x > gx1) break;
      var pc = PCOL[o.k] || "#fff", cyy = o.cy != null ? o.cy : o.k === "g-" || o.k === "g+" ? 4.6 : 2, pcx = X(o.x) + S * 0.5;
      rg = ctx.createLinearGradient(pcx - S * 0.35, 0, pcx + S * 0.35, 0);
      rg.addColorStop(0, rgba(pc, 0.05)); rg.addColorStop(0.5, rgba(pc, 0.38)); rg.addColorStop(1, rgba(pc, 0.05));
      ctx.fillStyle = rg; ctx.beginPath(); ctx.ellipse(pcx, Y(cyy), S * 0.35, S * 1.5, 0, 0, 7); ctx.fill();
      ctx.save(); ctx.shadowColor = pc; ctx.shadowBlur = S * 0.55;
      ctx.strokeStyle = pc; ctx.lineWidth = S * 0.14; ctx.beginPath(); ctx.ellipse(pcx, Y(cyy), S * 0.35, S * 1.5, 0, 0, 7); ctx.stroke(); ctx.restore();
      ctx.strokeStyle = rgba("#ffffff", 0.55); ctx.lineWidth = S * 0.04; ctx.beginPath(); ctx.ellipse(pcx, Y(cyy), S * 0.2, S * (1.15 + 0.1 * beat), 0, 0, 7); ctx.stroke();
    }
  }

  function inPit(lv, cx) {
    for (var i = 0; i < lv.pits.length; i++) if (cx > lv.pits[i].x && cx < lv.pits[i].x + lv.pits[i].w) return true;
    return false;
  }

  function die(s, why) {
    s.dead = true;
    s.why = why;
    return s;
  }

  /** One 1/120 s step. held = jump button is down. Mutates and returns s. */
  function step(s, lv, held) {
    if (s.dead || s.won) return s;
    var pressed = held && !s.prev;
    s.prev = held;
    if (!held) s.used = false;
    s.buf = pressed ? 0.1 : Math.max(0, s.buf - DT);
    s.x += s.speed * DT;
    s.t += DT;

    while (s.pi < lv.portals.length && lv.portals[s.pi].x <= s.x) portal(s, lv, lv.portals[s.pi++].k);

    // pads and orbs
    var cur = -1, i, o;
    for (i = 0; i < lv.pads.length; i++) {
      o = lv.pads[i];
      if (o.x > s.x + 1) break;
      if (o.x + 1 < s.x) continue;
      if (!(s.x + 1.05 > o.x && s.x - 0.05 < o.x + 1)) continue;
      if (o.t === "pad") {
        var pyb = s.dir === 1 ? o.y : CEIL - 0.3 - o.y;
        if (s.y < pyb + 0.3 && s.y + 1 > pyb) {
          cur = i;
          if (s.hit !== i) { s.hit = i; s.vy = s.dir * (o.c === "pink" ? PAD_V * 0.72 : PAD_V); s.grounded = false; }
        }
      } else if (s.y < o.y + 1.25 && s.y + 1 > o.y - 0.25) {
        cur = i;
        if (s.hit !== i && held && (s.buf > 0 || !s.used)) {
          s.hit = i;
          s.buf = 0;
          s.used = true;
          if (s.mode === "ball" || o.c === "blue") { s.dir = -s.dir; s.vy = s.dir * 4; }   // the blue orb flips gravity in every mode
          else s.vy = s.dir * (o.c === "pink" ? ORB_V * 0.72 : ORB_V);
          s.grounded = false;
        }
      }
    }
    if (cur === -1) s.hit = -1;

    // intent
    if (s.mode === "cube") {
      if (s.grounded && held) { s.vy = s.dir * V0; s.grounded = false; s.used = true; }
      s.vy -= s.dir * G * DT;
    } else if (s.mode === "ship") {
      s.vy += (held ? 1 : -1) * s.dir * SHIP_A * DT;
      if (s.vy > SHIP_V) s.vy = SHIP_V;
      if (s.vy < -SHIP_V) s.vy = -SHIP_V;
    } else {
      if (s.buf > 0 && s.grounded) { s.dir = -s.dir; s.grounded = false; s.buf = 0; s.vy = s.dir * 2; s.used = true; }
      s.vy -= s.dir * BALL_G * DT;
    }
    if (s.vy > VMAX) s.vy = VMAX;
    if (s.vy < -VMAX) s.vy = -VMAX;

    // sideways: any block we now overlap deeper than a small step kills us; a small step is climbed
    var oldY = s.y, b;
    var x0 = s.x + 0.05, x1 = s.x + 0.95;
    for (i = 0; i < lv.blocks.length; i++) {
      b = lv.blocks[i];
      if (b.x > x1) break;
      if (b.x1 <= x0) continue;
      var oy = Math.min(oldY + 1, b.y1) - Math.max(oldY, b.y);
      if (oy <= 0.001 || Math.min(x1, b.x1) - Math.max(x0, b.x) <= 0.001) continue;
      if (oy > STEP_TOL) return die(s, "block");
      if (s.dir === 1 && b.y1 - oldY <= STEP_TOL) { s.y = oldY = b.y1; if (s.vy < 0) s.vy = 0; s.grounded = true; }
      else if (s.dir === -1 && oldY + 1 - b.y <= STEP_TOL) { s.y = oldY = b.y - 1; if (s.vy > 0) s.vy = 0; s.grounded = true; }
      else return die(s, "block");
    }

    // vertical
    s.y += s.vy * DT;
    s.grounded = false;
    var cx = s.x + 0.5;
    if (s.y < 0) {
      if (!inPit(lv, cx)) { s.y = 0; if (s.vy < 0) s.vy = 0; s.grounded = s.dir === 1; }
      else if (s.y < -1.4) return die(s, "pit");
    }
    if (s.y + 1 > CEIL) { s.y = CEIL - 1; if (s.vy > 0) s.vy = 0; s.grounded = s.grounded || s.dir === -1; }
    for (i = 0; i < lv.blocks.length; i++) {
      b = lv.blocks[i];
      if (b.x > x1) break;
      if (b.x1 <= x0) continue;
      if (Math.min(x1, b.x1) - Math.max(x0, b.x) <= 0.001) continue;
      if (Math.min(s.y + 1, b.y1) - Math.max(s.y, b.y) <= 0.001) continue;
      var fromAbove = oldY >= b.y1 - 0.001, fromBelow = oldY + 1 <= b.y + 0.001;
      if (s.dir === 1 && fromAbove && s.vy <= 0) { s.y = b.y1; s.vy = 0; s.grounded = true; }
      else if (s.dir === -1 && fromBelow && s.vy >= 0) { s.y = b.y - 1; s.vy = 0; s.grounded = true; }
      else if (s.mode === "ship" && fromAbove) { s.y = b.y1; if (s.vy < 0) s.vy = 0; }
      else if (s.mode === "ship" && fromBelow) { s.y = b.y - 1; if (s.vy > 0) s.vy = 0; }
      else return die(s, "block");
    }

    // spikes
    for (i = 0; i < lv.spikes.length; i++) {
      o = lv.spikes[i];
      if (o.x > s.x + 1) break;
      if (o.x + 1 < s.x) continue;
      var sh0 = o.small ? 0.28 : 0.5, sy0 = o.up ? o.y : o.y + 1 - sh0;   // a small spike only hurts its lower part
      if (s.x + 0.8 > o.x + 0.3 && s.x + 0.2 < o.x + 0.7 && s.y + 0.85 > sy0 && s.y + 0.15 < sy0 + sh0) return die(s, "spike");
    }

    // looks: the cube turns while it is in the air
    if (s.mode === "cube" && !s.grounded) s.rot += s.dir * 6.2 * DT;
    if (s.x >= lv.end) s.won = true;
    return s;
  }

  function stateKey(s) {
    return Math.round(s.y * 40) + "|" + Math.round(s.vy * 12) + "|" + s.dir + s.mode + (s.grounded ? 1 : 0) + (s.prev ? 1 : 0) + "|" + Math.round(s.buf * 60) + "|" + s.hit + "|" + s.pi + (s.used ? "u" : "");
  }

  /** Search over press/release decisions every 1/60 s. { ok, seconds } or { ok:false, x } (furthest x reached).
      grain > 1 makes the player clumsy: the input may only change on every grain-th 1/60 s tick (phase shifts that grid), so a level that
      still passes for every phase has timing windows of about grain/60 s: the test uses it to keep the early levels forgiving. */
  function solve(lv, grain, phase) {
    grain = grain || 1; phase = phase || 0;
    function key(c) { return stateKey(c) + "|" + (c.hold ? 1 : 0); }
    var first = newState(lv); first.hold = false;
    var cur = {};
    cur[key(first)] = first;
    var tick = 0, far = 0;
    for (;;) {
      var next = {}, keys = Object.keys(cur), canSwitch = (tick + phase) % grain === 0;
      if (!keys.length) return { ok: false, x: far };
      for (var a = 0; a < keys.length; a++) {
        for (var hh = 0; hh < 2; hh++) {
          var prevHold = !!cur[keys[a]].hold;
          if (!canSwitch && !!hh !== prevHold) continue;
          var c = cloneState(cur[keys[a]]);
          step(c, lv, !!hh);
          if (!c.dead && !c.won) step(c, lv, !!hh);
          if (c.won) return { ok: true, seconds: c.t };
          if (c.dead) continue;
          c.hold = !!hh;
          if (c.x > far) far = c.x;
          var k2 = key(c);
          if (!next[k2]) next[k2] = c;
        }
      }
      cur = next;
      // keep the search small: an evenly spread sample is enough, any path that reaches the end is a real one
      var nk = Object.keys(cur);
      if (nk.length > 1500) { var thin = {}, stp = nk.length / 1500; for (var q = 0; q < 1500; q++) thin[nk[Math.floor(q * stp)]] = cur[nk[Math.floor(q * stp)]]; cur = thin; }
      if (++tick > 20000) return { ok: false, x: far };
    }
  }

  window.sscHubGames.geometryTest = { formatVersion: formatVersion, build: buildLevels, newState: newState, step: step, solve: solve, DT: DT, CEIL: CEIL, levelFromData: levelFromData, parseObjects: parseObjects, MAX_COLS: MAX_COLS, START: START, startAt: startAt, palAt: palAt, PALS: PALS };
  window.sscHubGames.geometryFromData = levelFromData; // used by forum.js to play a level from the forum
  /** For the forum list: { canvas, seconds, objects } of a stored level, or null when it is not valid. */
  window.sscHubGames.geometryPreview = function (data, w, hgt) {
    var l = levelFromData(data, "");
    if (!l) return null;
    var ks = {}, feats = [];
    l.portals.forEach(function (o) { ks[o.k] = 1; });
    if (ks.ship) feats.push("Schip");
    if (ks.ball) feats.push("Bal");
    if (ks["g-"] || l.pads.some(function (o) { return o.c === "blue"; })) feats.push("Zwaartekracht");
    if (ks.fast || ks.xfast) feats.push("Snel");
    if (l.pads.length) feats.push("Pads & orbs");
    if (l.colors.length) feats.push("Kleuren");
    return { canvas: levelThumb(l, w, hgt), seconds: Math.round(l.end / SPEED), objects: l.blocks.length + l.spikes.length + l.pits.length + l.pads.length, feats: feats };
  };

  /* ====================================================================== */
  /* UI                                                                      */
  /* ====================================================================== */

  var STORE_KEY = "sscGeometry";
  // per built-in level: difficulty (index into the names below) and the stars it is worth; the stars are only shown, the coins are real
  var DIFF = [0, 1, 2, 2, 3, 4], STARS = [1, 2, 3, 4, 6, 8];
  var DIFF_NAME = ["Makkelijk", "Normaal", "Moeilijk", "Moeilijker", "Zwaar", "Extreem"];
  var DIFF_COL = ["#3fb8ff", "#45c96b", "#ffc23d", "#ff8a3d", "#ff4d6a", "#a855f7"];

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

  var SVGNS = "http://www.w3.org/2000/svg";
  var ICONS = {
    left: "M15 18l-6-6 6-6", right: "M9 6l6 6-6 6", up: "M6 15l6-6 6 6", down: "M6 9l6 6 6-6",
    play: "M7 5l12 7-12 7z", pause: "M8 5v14M16 5v14", stop: "M6 6h12v12H6z",
    retry: "M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4", diamond: "M12 3l8 9-8 9-8-9z", flag: "M5 21V4M5 4h11l-2 4 2 4H5",
    undo: "M9 14l-5-5 5-5M4 9h10a6 6 0 0 1 0 12h-3", redo: "M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3",
    save: "M5 4h11l3 3v13H5zM8 4v5h7M8 20v-6h8v6", folder: "M3 7h6l2 2h10v10H3z", upload: "M12 16V4M7 9l5-5 5 5M5 20h14",
    check: "M5 12l5 5 9-10", grid: "M4 4h16v16H4zM9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16",
    sound: "M4 9h4l5-4v14l-5-4H4zM17 9a4 4 0 0 1 0 6", mute: "M4 9h4l5-4v14l-5-4H4zM17 9l4 6M21 9l-4 6",
    plus: "M12 5v14M5 12h14", move: "M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3",
    trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13", swipe: "M3 12c3-6 6-6 9 0s6 6 9 0",
    users: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 14.5a6 6 0 0 1 3 5.5",
    star: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z",
    full: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", shrink: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5",
    coin: "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM12 8v8", clock: "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM12 7v5l3 2", x: "M6 6l12 12M18 6L6 18",
  };
  function ico(name, size) {
    var s = document.createElementNS(SVGNS, "svg"), fill = name === "play" || name === "star";
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("width", String(size || 20));
    s.setAttribute("height", String(size || 20));
    s.setAttribute("aria-hidden", "true");
    var p = document.createElementNS(SVGNS, "path");
    p.setAttribute("d", ICONS[name]);
    p.setAttribute("fill", fill ? "currentColor" : "none");
    p.setAttribute("stroke", "currentColor");
    p.setAttribute("stroke-width", fill ? "1.5" : "2");
    p.setAttribute("stroke-linecap", "round");
    p.setAttribute("stroke-linejoin", "round");
    s.appendChild(p);
    return s;
  }
  function ibtn(cls, icon, label, text) {
    var b = btn(cls);
    b.appendChild(ico(icon));
    if (text) b.appendChild(h("span", null, text));
    b.setAttribute("aria-label", label);
    b.title = label;
    return b;
  }
  /** The difficulty face: a round face that gets angrier, the hardest one gets horns. Own drawing. */
  function face(d, size) {
    var s = document.createElementNS(SVGNS, "svg"), ink = "#0b1020";
    s.setAttribute("viewBox", "0 0 48 48");
    s.setAttribute("width", String(size));
    s.setAttribute("height", String(size));
    s.setAttribute("aria-hidden", "true");
    var eyes = d >= 3 ? '<path d="M13 17l8 4M35 17l-8 4" stroke="' + ink + '" stroke-width="3" stroke-linecap="round"/><circle cx="18" cy="25" r="2.6" fill="' + ink + '"/><circle cx="30" cy="25" r="2.6" fill="' + ink + '"/>'
      : '<circle cx="18" cy="23" r="2.8" fill="' + ink + '"/><circle cx="30" cy="23" r="2.8" fill="' + ink + '"/>';
    var mouth = ["M16 30q8 8 16 0", "M17 31q7 5 14 0", "M17 33h14", "M17 35q7-5 14 0", "M16 36q8-8 16 0", "M16 36q8-8 16 0"][d];
    s.innerHTML = (d >= 5 ? '<path d="M11 15L8 3l10 7zM37 15l3-12-10 7z" fill="' + ink + '"/>' : "") +
      '<circle cx="24" cy="26" r="18" fill="' + DIFF_COL[d] + '" stroke="' + ink + '" stroke-width="3"/>' + eyes +
      '<path d="' + mouth + '" fill="none" stroke="' + ink + '" stroke-width="3" stroke-linecap="round"/>';
    return s;
  }

  var CSS = [
    ".cd { position: relative; flex: 1; min-height: max(540px, calc(100vh - 190px)); border-radius: 18px; overflow: hidden; background: #0b1230; color: #fff;",
    "  user-select: none; -webkit-user-select: none; font: 600 14px/1.3 system-ui, -apple-system, 'Segoe UI', sans-serif; }",
    ".cd *, .cd *::before, .cd *::after { box-sizing: border-box; }",
    ".cd:fullscreen { border-radius: 0; width: 100vw; height: 100vh; min-height: 0; }",
    ".cd [hidden] { display: none !important; }",
    ".cd svg { display: block; flex: none; }",
    ".cd-scr { position: absolute; inset: 0; display: flex; flex-direction: column; }",
    ".cd-b { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 38px; min-width: 38px; padding: 0 12px; border: 0; border-radius: 10px;",
    "  font: inherit; color: #fff; background: rgb(255 255 255 / .1); cursor: pointer; box-shadow: inset 0 0 0 1px rgb(255 255 255 / .14);",
    "  transition: background .12s, transform .32s cubic-bezier(.3, 1.7, .45, 1); }",
    ".cd-b:hover { background: rgb(255 255 255 / .18); transform: translateY(-1px); } .cd-b:active { transform: scale(.93); transition-duration: .05s; }",
    ".cd-b:focus-visible, .cd-tab:focus-visible, .cd-card:focus-visible, .cd-item:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }",
    ".cd-b[aria-pressed='true'] { background: #fff; color: #0b1230; }",
    ".cd-b--go { background: #7dff1f; color: #08130a; box-shadow: none; font-weight: 800; } .cd-b--go:hover { background: #98ff52; }",
    ".cd-b--ico { padding: 0; width: 38px; }",
    ".cd-b:disabled { opacity: .35; cursor: default; }",
    ".cd-sel { background: linear-gradient(160deg, var(--top, #2f6df0), var(--bot, #1d46c4)); }",
    ".cd-sel::before { content: ''; position: absolute; inset: 0; pointer-events: none; background-size: 48px 48px; background-position: var(--px, 0) 0;",
    "  transition: background-position .6s cubic-bezier(.2, .8, .2, 1);",
    "  background-image: linear-gradient(rgb(255 255 255 / .06) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255 / .06) 1px, transparent 1px); }",
    ".cd-sel { padding-bottom: clamp(48px, 11vh, 84px); }",
    ".cd-sel .cd-bars, .cd-sel .cd-hint { text-shadow: 0 1px 3px rgb(0 0 0 / .7); }",
    // the picker sits at the top, so the lower part shows the level itself (the cover drawn on .cd-mcv)
    ".cd-sel .cd-mid { flex: 0 0 auto; padding-top: clamp(4px, 3%, 28px); } .cd-sel .cd-hint { margin-bottom: auto; }",
    ".cd-mcv { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }",
    ".cd-top { position: relative; display: flex; align-items: center; gap: 8px; padding: 14px; flex-wrap: wrap; }",
    ".cd-tabs { display: flex; gap: 4px; padding: 4px; border-radius: 12px; background: rgb(0 0 0 / .25); }",
    ".cd-tab { height: 34px; padding: 0 14px; border: 0; border-radius: 9px; font: inherit; color: rgb(255 255 255 / .8); background: transparent; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }",
    ".cd-tab:hover { color: #fff; } .cd-tab[aria-selected='true'] { background: #fff; color: #0b1230; }",
    ".cd-sp { flex: 1; }",
    ".cd-mid { position: relative; flex: 1; display: flex; align-items: center; justify-content: center; gap: 14px; padding: 0 14px; }",
    ".cd-arrow { width: 52px; height: 52px; border-radius: 50%; }",
    ".cd-card { width: min(560px, 100%); display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 8px 20px; padding: 24px; border: 0; border-radius: 20px;",
    "  font: inherit; text-align: left; color: #fff; cursor: pointer; background: rgb(8 12 32 / .55); box-shadow: inset 0 0 0 2px rgb(255 255 255 / .2), 0 18px 40px -18px rgb(0 0 0 / .6); transition: transform .15s, box-shadow .15s; }",
    ".cd-card { transition: transform .35s cubic-bezier(.3, 1.6, .5, 1), box-shadow .15s; } .cd-card:active { transform: scale(.98); transition-duration: .06s; }",
    ".cd-card:hover { transform: translateY(-2px); box-shadow: inset 0 0 0 2px #fff, 0 22px 44px -18px rgb(0 0 0 / .7); }",
    ".cd-in { animation: cd-slide .26s ease both; } @keyframes cd-slide { from { opacity: 0; transform: translateX(var(--dx, 30px)); } }",
    ".cd-face { grid-row: span 3; display: flex; flex-direction: column; align-items: center; gap: 6px; font-size: 12px; color: rgb(255 255 255 / .85); }",
    ".cd-name { font-size: clamp(22px, 4vw, 34px); font-weight: 900; line-height: 1.1; }",
    ".cd-meta { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: 13px; color: rgb(255 255 255 / .85); } .cd-meta span { display: inline-flex; align-items: center; gap: 5px; }",
    ".cd-meta svg { color: #ffd23d; }",
    ".cd-badge { justify-self: start; font-size: 11px; font-weight: 800; padding: 3px 9px; border-radius: 99px; background: #7dff1f; color: #08130a; }",
    ".cd-bars { position: relative; width: min(560px, calc(100% - 28px)); margin: 0 auto; display: grid; gap: 8px; }",
    ".cd-barrow { display: grid; grid-template-columns: 72px 1fr 44px; align-items: center; gap: 10px; font-size: 12px; text-align: left; }",
    ".cd-barrow b { text-align: right; }",
    ".cd-bar { height: 12px; border-radius: 99px; background: rgb(0 0 0 / .35); overflow: hidden; box-shadow: inset 0 0 0 1px rgb(255 255 255 / .15); }",
    ".cd-bar i { display: block; height: 100%; background: #7dff1f; border-radius: inherit; } .cd-bar--p i { background: #4ad8ff; }",
    ".cd-act { position: relative; display: flex; justify-content: center; gap: 10px; padding: 14px 14px 10px; }",
    ".cd-act .cd-b { height: 44px; padding: 0 20px; }",
    ".cd-dots { position: relative; display: flex; justify-content: center; gap: 6px; padding-bottom: 8px; }",
    ".cd-dots i { width: 7px; height: 7px; border-radius: 50%; background: rgb(255 255 255 / .35); } .cd-dots i[data-on='1'] { background: #fff; }",
    ".cd-hint { position: relative; text-align: center; font-size: 12px; color: rgb(255 255 255 / .75); padding: 0 14px 14px; }",
    ".cd-play canvas, .cd-ecv canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; }",
    ".cd-hud { position: absolute; left: 0; right: 0; top: 0; display: flex; align-items: center; gap: 10px; padding: 10px 12px; pointer-events: none; }",
    ".cd-hud > * { pointer-events: auto; } .cd-hud .cd-b, .cd-cp { background: rgb(0 0 0 / .3); }",
    ".cd-prog { flex: 1; max-width: 460px; margin: 0 auto; display: flex; align-items: center; gap: 10px; font-weight: 800; font-size: 13px; text-shadow: 0 1px 2px rgb(0 0 0 / .5); pointer-events: none !important; }",
    ".cd-prog .cd-bar { flex: 1; height: 10px; } .cd-prog span { min-width: 3.2em; }",
    ".cd-cp { position: absolute; right: 12px; bottom: 12px; }",
    ".cd-ov { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgb(5 8 25 / .62); animation: cd-fade .2s ease both; }",
    "@keyframes cd-fade { from { opacity: 0; } }",
    ".cd-panel { width: min(470px, 100%); max-height: 100%; overflow: auto; display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 24px; border-radius: 20px; text-align: center;",
    "  background: #121a3d; box-shadow: inset 0 0 0 1px rgb(255 255 255 / .14), 0 24px 60px -20px rgb(0 0 0 / .8); }",
    ".cd-h { font-size: clamp(24px, 5vw, 36px); font-weight: 900; line-height: 1.1; }",
    ".cd-row { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }",
    ".cd-stars { display: flex; gap: 10px; color: #ffd23d; } .cd-stars svg { animation: cd-pop .45s cubic-bezier(.3, 1.6, .5, 1) both; }",
    ".cd-stars svg:nth-child(2) { animation-delay: .15s; } .cd-stars svg:nth-child(3) { animation-delay: .3s; } .cd-stars svg[data-off] { color: rgb(255 255 255 / .2); }",
    "@keyframes cd-pop { from { transform: scale(0) rotate(-30deg); opacity: 0; } }",
    ".cd-done .cd-stats { animation: cd-up .4s .55s cubic-bezier(.2, .9, .3, 1.15) both; } .cd-done .cd-sub { animation: cd-up .4s .7s both; }",
    ".cd-done .cd-row { animation: cd-up .4s .85s cubic-bezier(.2, .9, .3, 1.15) both; } .cd-done .cd-h { animation: cd-up .4s cubic-bezier(.2, .9, .3, 1.15) both; }",
    "@keyframes cd-up { from { opacity: 0; transform: translateY(10px); } }",
    ".cd-panel { animation: cd-panel .3s cubic-bezier(.2, .9, .3, 1.12) both; } @keyframes cd-panel { from { opacity: 0; transform: scale(.96); } }",
    "@media (prefers-reduced-motion: reduce) { .cd *, .cd *::before { animation: none !important; transition: none !important; } }",
    ".cd-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; width: 100%; }",
    ".cd-stats div { padding: 8px; border-radius: 12px; background: rgb(255 255 255 / .07); font-size: 12px; color: rgb(255 255 255 / .7); } .cd-stats b { display: block; font-size: 20px; color: #fff; }",
    ".cd-sub { font-size: 13px; color: rgb(255 255 255 / .8); }",
    ".cd-panel .cd-bars { width: 100%; }",
    ".cd-ed { background: #0b1230; }",
    ".cd-etop { display: flex; align-items: center; gap: 6px; padding: 8px; flex-wrap: wrap; background: #10183a; box-shadow: 0 1px 0 rgb(255 255 255 / .1); }",
    ".cd-etop input, .cd-etop select { height: 38px; font: inherit; color: #fff; background: rgb(255 255 255 / .08); border: 0; border-radius: 10px; padding: 0 10px; box-shadow: inset 0 0 0 1px rgb(255 255 255 / .14); }",
    ".cd-etop input { width: 180px; min-width: 0; } .cd-etop select option { color: #000; }",
    ".cd-sep { width: 1px; height: 26px; background: rgb(255 255 255 / .15); margin: 0 2px; }",
    ".cd-ecv { position: relative; flex: 1; min-height: 180px; cursor: crosshair; } .cd-ecv[data-pan='1'] { cursor: grab; }",
    ".cd-mini { display: block; width: 100%; height: 30px; cursor: pointer; touch-action: none; box-shadow: 0 1px 0 rgb(255 255 255 / .1); }",
    ".cd-desc { margin-top: 2px; max-width: none; color: rgb(255 255 255 / .85); }",
    ".cd-items { max-height: 140px; overflow-y: auto; }",
    ".cd-emsg { position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%); max-width: calc(100% - 20px); padding: 7px 12px; border-radius: 10px;",
    "  background: rgb(5 8 25 / .85); font-size: 13px; pointer-events: none; } .cd-emsg[data-bad='1'] { color: #ff9aa5; } .cd-emsg:empty { display: none; }",
    ".cd-ebar { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 10px; padding: 8px; background: #10183a; box-shadow: 0 -1px 0 rgb(255 255 255 / .1); }",
    ".cd-modes { display: flex; flex-direction: column; gap: 6px; } .cd-modes .cd-b { justify-content: flex-start; width: 118px; }",
    ".cd-pane { min-width: 0; display: flex; flex-direction: column; gap: 6px; }",
    ".cd-pages { display: flex; gap: 4px; overflow-x: auto; } .cd-pages .cd-tab { height: 30px; font-size: 13px; background: rgb(255 255 255 / .06); flex: none; }",
    ".cd-pages .cd-tab[aria-selected='true'] { background: #fff; color: #0b1230; }",
    ".cd-items { display: flex; flex-wrap: wrap; gap: 6px; }",
    ".cd-item { width: 66px; height: 62px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; border: 0; border-radius: 10px; font: inherit; font-size: 10px;",
    "  color: rgb(255 255 255 / .8); background: rgb(255 255 255 / .06); cursor: pointer; box-shadow: inset 0 0 0 1px rgb(255 255 255 / .1); }",
    ".cd-item canvas { width: 32px; height: 32px; } .cd-item[aria-pressed='true'] { box-shadow: inset 0 0 0 2px #7dff1f; background: rgb(125 255 31 / .12); color: #fff; }",
    ".cd-pad { display: grid; grid-template-columns: repeat(3, 38px); gap: 4px; }",
    ".cd-epane2 { display: flex; gap: 14px; align-items: center; flex-wrap: wrap; }",
    ".cd-side { display: flex; flex-direction: column; gap: 6px; }",
    ".cd-txt { font-size: 12px; color: rgb(255 255 255 / .72); max-width: 46ch; }",
    ".cd-list { width: 100%; display: flex; flex-direction: column; gap: 6px; max-height: 300px; overflow: auto; }",
    ".cd-li { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 12px; background: rgb(255 255 255 / .06); text-align: left; }",
    ".cd-li span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .cd-li small { color: rgb(255 255 255 / .6); }",
    "@media (max-width: 680px) { .cd-ebar { grid-template-columns: minmax(0, 1fr); } .cd-modes, .cd-side { flex-direction: row; flex-wrap: wrap; } .cd-modes .cd-b { width: auto; }",
    "  .cd-arrow { width: 40px; height: 40px; } .cd-card { padding: 16px; gap: 8px 12px; } .cd-etop input { width: 120px; } }",
  ].join("\n");

  function fmtTime(t) {
    t = Math.max(0, Math.floor(t));
    return Math.floor(t / 60) + ":" + ("0" + (t % 60)).slice(-2);
  }

  function geometry(stage, side, api) {
    var levels = buildLevels();
    var save = { best: {}, prac: {}, done: {}, attempts: {}, sound: false, slots: [] };
    var draft = { o: {}, k: {}, p: 0, name: "" };   // o: "column,row" -> letter, k: column -> palette (colour triggers)
    var alive = true, screen = "sel", sel = 0;
    if (side) side.hidden = true;                    // the hub gives Cube Dash the whole stage; an older host's side panel stays empty

    var st = h("style");
    st.textContent = CSS;
    stage.appendChild(st);
    var root = h("div", "cd");
    stage.appendChild(root);

    function persist() {
      save.draft = draft;
      try { var o = {}; o[STORE_KEY] = save; chrome.storage.local.set(o); } catch (e) { /* storage is a bonus */ }
    }

    /* ================= level selector ================= */
    var selScr = h("div", "cd-scr cd-sel");
    var top = h("div", "cd-top");
    var tabs = h("div", "cd-tabs");
    tabs.setAttribute("role", "tablist");
    var tMain = btn("cd-tab", "Hoofdlevels"), tClass = btn("cd-tab");
    tClass.appendChild(ico("users", 16));
    tClass.appendChild(h("span", null, "Gemaakt door klasgenoten"));
    [tMain, tClass].forEach(function (t, i) { t.setAttribute("role", "tab"); t.setAttribute("aria-selected", i ? "false" : "true"); tabs.appendChild(t); });
    var sndBtn = btn("cd-b cd-b--ico");
    sndBtn.setAttribute("aria-label", "Geluid aan of uit");
    sndBtn.title = "Geluid aan of uit";
    var buildBtn = ibtn("cd-b", "grid", "Level-editor openen", "Bouwen");
    // fullscreen: the whole game (picker, play and editor) fills the screen; Esc or the same button brings it back
    var fsBtn = btn("cd-b cd-b--ico");
    function paintFs() {
      var on = document.fullscreenElement === root;
      fsBtn.textContent = ""; fsBtn.appendChild(ico(on ? "shrink" : "full"));
      fsBtn.setAttribute("aria-label", on ? "Volledig scherm sluiten" : "Volledig scherm"); fsBtn.title = fsBtn.getAttribute("aria-label");
    }
    fsBtn.addEventListener("click", function () {
      try { if (document.fullscreenElement === root) document.exitFullscreen(); else root.requestFullscreen().catch(function () { /* blocked: stay windowed */ }); } catch (e) { /* no fullscreen here */ }
    });
    document.addEventListener("fullscreenchange", paintFs);
    paintFs();
    if (!document.fullscreenEnabled) fsBtn.hidden = true;
    top.append(tabs, h("div", "cd-sp"), fsBtn, sndBtn, buildBtn);
    var mid = h("div", "cd-mid");
    var prevB = ibtn("cd-b cd-arrow", "left", "Vorig level"), nextB = ibtn("cd-b cd-arrow", "right", "Volgend level");
    var card = btn("cd-card");
    mid.append(prevB, card, nextB);
    var bars = h("div", "cd-bars");
    var act = h("div", "cd-act");
    var pracB = ibtn("cd-b", "diamond", "Oefenen met checkpoints", "Oefenen"), playB = ibtn("cd-b cd-b--go", "play", "Spelen", "Spelen");
    act.append(pracB, playB);
    var dots = h("div", "cd-dots");
    var hint = h("div", "cd-hint", "Spatie of Enter: spelen · pijltjes: ander level");
    var menuCv = h("canvas", "cd-mcv");
    selScr.append(menuCv, top, mid, bars, act, dots, hint);
    root.appendChild(selScr);

    /* Behind the level picker: the chosen level itself, its opening part as you see it right after "Spelen" (portals, spikes,
       blocks in the level's own colours and backdrop), panning slowly through it, with the cube waiting at the left. */
    var mctx = menuCv.getContext("2d", { alpha: false });
    var reducedMotion = false;
    try { reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { /* fine */ }
    /* Behind the picker: a still of the exact first frame of the chosen level (same size, camera, colours, cube and "Poging 1"
       as play() draws), so pressing Spelen starts the run without anything jumping. Drawn once per change, no loop. */
    function paintMenu() {
      if (selScr.hidden || !selScr.isConnected) return;
      var r = menuCv.getBoundingClientRect();
      if (r.width < 10 || r.height < 10) return;
      var dpr = Math.min(DPR_MAX, window.devicePixelRatio || 1), W = Math.max(320, Math.round(r.width * dpr)), H = Math.max(180, Math.round(r.height * dpr));
      if (menuCv.width !== W || menuCv.height !== H) { menuCv.width = W; menuCv.height = H; }
      var l = levels[sel], st = startAt(l, 0), S = H / 12.4, camX = st.x - leadFor(st, l) * W / S;
      function X(x) { return (x - camX) * S; }
      function Y(y) { return (10.4 - y) * S; }
      paintLevel(mctx, { lv: l, p: palAt(l, st.x), camX: camX, camY: 0, S: S, cw: W, ch: H, t: st.t, beat: beatAt(st.t), reduced: reducedMotion });
      drawPlayer(mctx, st, X, Y, S, 0);
    }
    var menuRO = typeof ResizeObserver === "function" ? new ResizeObserver(function () { paintMenu(); }) : null;
    if (menuRO) menuRO.observe(selScr); else window.addEventListener("resize", paintMenu);

    function barRow(label, v, prac) {
      var r = h("div", "cd-barrow"), b = h("div", "cd-bar" + (prac ? " cd-bar--p" : "")), i = h("i");
      i.style.width = Math.round(v * 100) + "%";
      b.appendChild(i);
      r.append(h("span", null, label), b, h("b", null, Math.floor(v * 100) + "%"));
      return r;
    }
    function fillBars(box, i) {
      box.textContent = "";
      box.append(barRow("Normaal", Number(save.best[i]) || 0), barRow("Oefenen", Number(save.prac[i]) || 0, true));
    }
    function metaItem(icon, text) {
      var s = h("span");
      s.append(ico(icon, 15), document.createTextNode(text));
      return s;
    }
    function paintSel(dir) {
      var l = levels[sel], d = DIFF[sel];
      selScr.style.setProperty("--top", l.pal.top);
      selScr.style.setProperty("--bot", l.pal.bot);
      selScr.style.setProperty("--px", -sel * 96 + "px");
      card.textContent = "";
      var f = h("div", "cd-face");
      f.append(face(d, 68), h("span", null, DIFF_NAME[d]));
      var meta = h("div", "cd-meta");
      meta.append(metaItem("star", STARS[sel] + (STARS[sel] === 1 ? " ster" : " sterren")), metaItem("coin", l.reward + " munten"), metaItem("clock", Math.round(l.end / l.speed) + " s"));
      card.append(f, h("div", "cd-name", l.name), meta, save.done[sel] ? h("span", "cd-badge", "Gehaald") : h("span", "cd-sub", "Level " + (sel + 1) + " van " + levels.length));
      card.setAttribute("aria-label", "Speel " + l.name + ", " + DIFF_NAME[d]);
      card.classList.remove("cd-in");
      if (dir) { void card.offsetWidth; card.style.setProperty("--dx", dir * 30 + "px"); card.classList.add("cd-in"); }
      fillBars(bars, sel);
      dots.textContent = "";
      levels.forEach(function (x, i) { var dd = h("i"); dd.setAttribute("data-on", i === sel ? "1" : "0"); dots.appendChild(dd); });
      sndBtn.textContent = "";
      sndBtn.appendChild(ico(save.sound ? "sound" : "mute"));
      paintMenu();
    }
    function move(d) { sel = (sel + d + levels.length) % levels.length; paintSel(d); }
    prevB.addEventListener("click", function () { move(-1); });
    nextB.addEventListener("click", function () { move(1); });
    card.addEventListener("click", function () { startMain(false); });
    playB.addEventListener("click", function () { startMain(false); });
    pracB.addEventListener("click", function () { startMain(true); });
    tClass.addEventListener("click", openForum);
    buildBtn.addEventListener("click", openEditor);
    sndBtn.addEventListener("click", function () { save.sound = !save.sound; persist(); paintSel(0); });

    function openForum() {
      window.sscLoadModule("forum").then(function () {
        window.sscForumOpen({ tab: "levels", onPlayLevel: function (d, t) { var l = levelFromData(d, t); if (l) play(l, "custom", false); }, onBuild: openEditor,
          onRemix: function (d, t) { remix(d, t); } });
      }, function () { hint.textContent = "Het forum kon niet laden. Herlaad de pagina."; });
    }

    function show(name) {
      screen = name;
      selScr.hidden = name !== "sel";
      playScr.hidden = name !== "play";
      edScr.hidden = name !== "ed";
      if (name === "sel") requestAnimationFrame(paintMenu);
      if (name !== "play") stopMusic();
      if (name === "ed") requestAnimationFrame(function () { paintGrid(); paintPane(); });
    }

    /* ================= play ================= */
    var playScr = h("div", "cd-scr cd-play");
    var canvas = h("canvas");
    var hud = h("div", "cd-hud");
    var pauseB = ibtn("cd-b cd-b--ico", "pause", "Pauze (P)");
    var prog = h("div", "cd-prog"), pbar = h("div", "cd-bar"), pfill = h("i"), plab = h("span", null, "0%");
    pbar.appendChild(pfill);
    prog.append(pbar, plab);
    var pracT = ibtn("cd-b", "diamond", "Oefenmodus aan of uit", "Oefenen");
    var stopB = ibtn("cd-b", "stop", "Terug naar de editor", "Editor");
    hud.append(pauseB, prog, pracT, stopB);
    var cpB = ibtn("cd-b cd-cp", "flag", "Checkpoint zetten (C)", "Checkpoint");
    var ov = h("div", "cd-ov");
    ov.hidden = true;
    playScr.append(canvas, hud, cpB, ov);
    root.appendChild(playScr);
    var ctx = canvas.getContext("2d");

    var lv = levels[0], kind = "main", startX = 0, practice = false;   // kind: main (built-in), custom (forum), test (editor playtest)
    var s = newState(lv), held = false, attempt = 0, jumps = 0, shownPct = -1;
    var particles = [], rings = [], shake = 0, deadTimer = 0, acc = 0, last = 0, camX = 0;
    var checkpoints = [], cpTimer = 0, paused = false, phase = "idle";
    var squash = 0, wasGround = true, camLead = 0.27, camY = 0, reduced = false;   // looks only: the physics never read these
    var prev = { x: 0, y: 0, rot: 0, t: 0 };   // the state one physics step back, for drawing in between (smooth on every refresh rate)
    function keepPrev() { prev.x = s.x; prev.y = s.y; prev.rot = s.rot; prev.t = s.t; }
    try { reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { /* fine */ }

    function paintHud() {
      pracT.setAttribute("aria-pressed", practice ? "true" : "false");
      stopB.hidden = kind !== "test";
      cpB.hidden = !practice;
    }
    function play(l, k, prac, from) {
      lv = l; kind = k; practice = !!prac; startX = from || 0;
      attempt = 0; jumps = 0; checkpoints = [];
      show("play");
      paintHud();
      ov.hidden = true; paused = false; last = 0;
      resetRun(false);
    }
    function startMain(prac) { play(levels[sel], "main", prac); }
    function resetRun(fromCp) {
      if (fromCp && checkpoints.length) s = cloneState(checkpoints[checkpoints.length - 1]);
      else s = startAt(lv, startX);
      s.dead = false; s.why = ""; s.prev = false; held = false;
      deadTimer = 0; acc = 0; particles = []; rings = []; phase = "run"; cpTimer = 0; squash = 0; wasGround = true; camY = 0;
      camLead = leadFor(s, lv); keepPrev();   // every run starts on the same frame (the picker shows it too)
      attempt++;
      if (kind === "main") save.attempts[sel] = (save.attempts[sel] || 0) + 1;
      if (save.sound && !paused) startMusic();
    }
    function again() { ov.hidden = true; paused = false; checkpoints = []; last = 0; resetRun(false); }
    function togglePractice() {
      practice = !practice;
      checkpoints = [];
      paintHud();
      ov.hidden = true; paused = false;
      resetRun(false);
    }
    function placeCheckpoint() {
      if (phase !== "run" || s.dead || !practice || paused) return;
      var c = cloneState(s);
      c.prev = false;
      checkpoints.push(c);
    }
    function panel() {
      ov.textContent = "";
      ov.hidden = false;
      var p = h("div", "cd-panel");
      ov.appendChild(p);
      return p;
    }
    function showPause() {
      paused = true;
      stopMusic();
      var p = panel();
      p.appendChild(h("div", "cd-h", lv.name));
      if (kind === "main") { var bx = h("div", "cd-bars"); fillBars(bx, sel); p.appendChild(bx); }
      else p.appendChild(h("div", "cd-sub", kind === "test" ? "Test vanaf de camera in de editor." : "Level van een klasgenoot: geen munten, wel plezier."));
      p.appendChild(h("div", "cd-sub", "Poging " + attempt + " · " + jumps + " sprongen"));
      var row = h("div", "cd-row");
      var back = ibtn("cd-b", "left", kind === "test" ? "Terug naar de editor" : "Naar de levels", kind === "test" ? "Editor" : "Levels");
      var re = ibtn("cd-b", "retry", "Opnieuw vanaf het begin", "Opnieuw");
      var pr = ibtn("cd-b", "diamond", "Oefenmodus aan of uit", practice ? "Oefenen uit" : "Oefenen");
      var snd = ibtn("cd-b cd-b--ico", save.sound ? "sound" : "mute", "Geluid aan of uit");
      var cont = ibtn("cd-b cd-b--go", "play", "Doorgaan (spatie)", "Doorgaan");
      back.addEventListener("click", leavePlay);
      re.addEventListener("click", again);
      pr.addEventListener("click", togglePractice);
      snd.addEventListener("click", function () { save.sound = !save.sound; persist(); showPause(); });
      cont.addEventListener("click", resume);
      row.append(back, re, pr, snd, cont);
      p.appendChild(row);
    }
    function resume() {
      if (!paused) return;
      ov.hidden = true; paused = false; last = 0;
      if (save.sound && phase === "run") startMusic();
    }
    function leavePlay() {
      stopMusic();
      paused = false; ov.hidden = true; phase = "idle";
      if (kind === "test") show("ed");
      else { show("sel"); paintSel(0); }
    }
    function showDone(coins) {
      var p = panel(), normal = kind === "main" && !practice;
      p.classList.add("cd-done");
      p.appendChild(h("div", "cd-h", kind === "test" ? "Test gehaald!" : practice ? "Gehaald (oefenen)" : "Level gehaald!"));
      var stars = h("div", "cd-stars");
      for (var i = 0; i < 3; i++) { var sv = ico("star", 46); if (!normal) sv.setAttribute("data-off", "1"); stars.appendChild(sv); }
      p.appendChild(stars);
      var stats = h("div", "cd-stats");
      [["Pogingen", attempt], ["Sprongen", jumps], ["Tijd", fmtTime(s.t)]].forEach(function (r) {
        var d = h("div");
        d.append(h("b", null, String(r[1])), document.createTextNode(r[0]));
        stats.appendChild(d);
      });
      p.appendChild(stats);
      var first = normal && coins === lv.reward;
      p.appendChild(h("div", "cd-sub", first ? "+" + coins + " munten en " + STARS[sel] + " sterren (eerste keer)"
        : coins ? "+" + coins + " munten"
        : kind === "test" ? "Je level is haalbaar vanaf dit punt. Test ook vanaf het begin voor je uploadt."
        : "Bij oefenen en levels van klasgenoten krijg je geen munten."));
      var row = h("div", "cd-row");
      var back = ibtn("cd-b", "left", kind === "test" ? "Terug naar de editor" : "Naar de levels", kind === "test" ? "Editor" : "Levels");
      var re = ibtn("cd-b cd-b--go", "retry", "Opnieuw spelen", "Opnieuw");
      back.addEventListener("click", leavePlay);
      re.addEventListener("click", function () { attempt = 0; jumps = 0; again(); });
      row.append(back, re);
      p.appendChild(row);
    }
    pauseB.addEventListener("click", function () { if (paused) resume(); else if (phase === "run" || phase === "dead") showPause(); });
    pracT.addEventListener("click", togglePractice);
    stopB.addEventListener("click", leavePlay);
    cpB.addEventListener("click", placeCheckpoint);

    /* ---------------- input ---------------- */
    function press(v) {
      if (v && !held && phase === "run" && !paused) { jumps++; sfx("jump"); }
      held = v;
    }
    function typing(e) {
      var tg = (e.composedPath && e.composedPath()[0]) || e.target; // typing in the editor or the forum keeps its spaces
      return tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName);
    }
    function onKey(e) {
      if (!root.isConnected || typing(e)) return;
      var k = e.key, down = e.type === "keydown";
      if (screen === "sel") {
        if (!down) return;
        if (k === "ArrowLeft") move(-1);
        else if (k === "ArrowRight") move(1);
        else if (k === " " || k === "Enter") startMain(false);
        else return;
        e.preventDefault(); e.stopPropagation();
        return;
      }
      if (screen === "ed") { edKey(e); return; }
      if (k === " " || k === "ArrowUp" || k === "w" || k === "W") {
        e.preventDefault(); e.stopPropagation();
        if (!down) { press(false); return; }
        if (e.repeat) return;
        if (paused) resume();
        else if (phase === "won") { if (!ov.hidden) { attempt = 0; jumps = 0; again(); } }
        else press(true);
      } else if (down && (k === "p" || k === "P")) {
        e.preventDefault();
        if (paused) resume(); else if (phase === "run" || phase === "dead") showPause();
      } else if (down && (k === "c" || k === "C")) placeCheckpoint();
    }
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("keyup", onKey, true);
    canvas.addEventListener("pointerdown", function (e) { e.preventDefault(); if (phase === "run" && !paused) press(true); });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) { canvas.addEventListener(t, function () { press(false); }); });

    /* ---------------- audio ---------------- */
    var ac = null, musicTimer = 0;
    function audio() {
      if (ac === null) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = false; } }
      return ac || null;
    }
    function tone(freq, dur, type, vol, when, slide) {
      var c = audio();
      if (!c) return;
      var o = c.createOscillator(), g = c.createGain(), t = when || c.currentTime;
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
    }
    function sfx(k) {
      if (!save.sound || !audio()) return;
      if (k === "jump") tone(420, 0.09, "square", 0.04, 0, 620);
      else if (k === "die") tone(180, 0.35, "sawtooth", 0.07, 0, 40);
      else if (k === "win") [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.25, "triangle", 0.07, ac.currentTime + i * 0.11); });
    }
    var BASS = [55, 55, 82.4, 55, 65.4, 65.4, 98, 65.4], ARP = [220, 330, 440, 330, 262, 392, 523, 392];
    function startMusic() {
      stopMusic();
      var c = audio();
      if (!c) return;
      if (c.state === "suspended") c.resume();
      var spb = 60 / 128 / 2, nextT = c.currentTime + 0.05, beat = 0, up = kind === "main" && sel > 0 ? 1.2 : 1;
      musicTimer = setInterval(function () {
        while (nextT < c.currentTime + 0.25) {
          if (beat % 2 === 0) tone(110, 0.12, "sine", 0.12, nextT, 40);
          tone(BASS[(beat >> 1) % 8], spb * 1.6, "sawtooth", 0.03, nextT);
          tone(ARP[beat % 8] * up, spb * 0.8, "square", 0.012, nextT);
          nextT += spb; beat++;
        }
      }, 60);
    }
    function stopMusic() { clearInterval(musicTimer); musicTimer = 0; }

    /* ---------------- loop ---------------- */
    function burst(x, y, cols, n, spd) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, v = (0.3 + Math.random()) * spd, life = 0.5 + Math.random() * 0.6;
        particles.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life, max: life, g: 14, c: cols[i % cols.length], r: 0.06 + Math.random() * 0.14 });
      }
    }
    function frame(now) {
      if (!alive || !root.isConnected) return;
      requestAnimationFrame(frame);
      if (screen !== "play") { last = 0; return; }
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (!paused) {
        if (phase === "run") {
          acc += dt;
          var guard = 0;
          while (acc >= DT && guard++ < 12 && !s.dead && !s.won) {
            acc -= DT;
            keepPrev();
            step(s, lv, held);
            if (practice) { cpTimer += DT; if (cpTimer > 2.5 && s.grounded && !s.dead) { cpTimer = 0; placeCheckpoint(); } }
          }
          if (!reduced) {
            if (s.grounded && !wasGround) squash = 1;          // landed: flatten
            else if (!s.grounded && wasGround) squash = -0.8;  // took off: stretch
          }
          wasGround = s.grounded;
          if (!s.dead && (s.mode !== "cube" || !s.grounded || Math.random() < 0.3)) {
            particles.push({ x: s.x + 0.1, y: s.y + 0.3 + Math.random() * 0.4, vx: -2 - Math.random() * 2, vy: Math.random() - 0.5, life: 0.35, max: 0.35, g: 0, c: "#7dff1f", r: 0.07 });
          }
          if (s.dead) {
            sfx("die");
            burst(s.x + 0.5, s.y + 0.5, ["#7dff1f", "#22e5ff", "#ffffff"], 46, 7);
            rings.push({ x: s.x + 0.5, y: s.y + 0.5, t: 0 });
            shake = 0.3; phase = "dead"; deadTimer = 0;
            var pct = Math.min(1, s.x / lv.end);
            if (kind === "main") {
              var rec = practice ? save.prac : save.best;
              if (pct > (Number(rec[sel]) || 0)) rec[sel] = pct;
              persist();
            }
          } else if (s.won) {
            phase = "won"; stopMusic(); sfx("win");
            burst(s.x + 0.5, s.y + 0.5, [palAt(lv, s.x).glow, "#ffffff", "#ffd23d"], 70, 9);
            rings.push({ x: s.x + 0.5, y: s.y + 0.5, t: 0 });
            var coins = 0;
            if (kind === "main") {
              if (practice) save.prac[sel] = 1;
              else {
                save.best[sel] = 1;
                if (!save.done[sel]) { save.done[sel] = 1; coins = lv.reward; api.record(lv.reward); }
                else coins = Math.max(2, Math.round(lv.reward * 0.1));   // beating it again still pays a tenth
                api.give(coins);
              }
              persist();
            } else if (kind === "custom" && !practice && s.t >= 15) { coins = 5; api.give(5); }   // a student level: a small reward, only if it lasted 15 s
            setTimeout(function () { if (phase === "won" && screen === "play") showDone(coins); }, 900);
          }
        } else if (phase === "dead") {
          deadTimer += dt;
          if (deadTimer > 0.7) resetRun(practice);
        }
        particles = particles.filter(function (q) {
          q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy -= q.g * dt;
          return q.life > 0;
        });
        rings = rings.filter(function (r) { r.t += dt; return r.t < 0.5; });
        if (shake > 0) shake = Math.max(0, shake - dt);
        squash *= Math.pow(0.0008, dt);                        // springs back in about a quarter second
        var leadWant = leadFor(s, lv);                          // look further ahead after a speed portal
        camLead += (leadWant - camLead) * Math.min(1, dt * 2.5);
      }
      draw();
      var pc = Math.floor(Math.min(1, s.x / lv.end) * 100);
      if (pc !== shownPct) { shownPct = pc; pfill.style.width = pc + "%"; plab.textContent = pc + "%"; }
    }

    var cw = 0, ch = 0;
    function fit() {
      var r = playScr.getBoundingClientRect(), dpr = Math.min(DPR_MAX, window.devicePixelRatio || 1);
      var w = Math.max(320, Math.round(r.width * dpr)), hh = Math.max(180, Math.round(r.height * dpr));
      if (w !== cw || hh !== ch) { cw = canvas.width = w; ch = canvas.height = hh; }
    }

    function draw() {
      fit();
      var f = phase === "run" && !paused ? Math.min(1, acc / DT) : 1, shown = s;
      if (f < 1) shown = { x: prev.x + (s.x - prev.x) * f, y: prev.y + (s.y - prev.y) * f, rot: prev.rot + (s.rot - prev.rot) * f, t: prev.t + (s.t - prev.t) * f,
        mode: s.mode, dir: s.dir, grounded: s.grounded, vy: s.vy, speed: s.speed };
      var p = palAt(lv, shown.x), S = ch / 12.4, px = camLead * cw;   // 12.4 rows tall: the whole corridor plus some ground, not zoomed in
      camX = shown.x - px / S;
      var ox = shake > 0 ? (Math.random() - 0.5) * shake * 40 : 0, oy = shake > 0 ? (Math.random() - 0.5) * shake * 40 : 0;
      ctx.save();
      ctx.translate(ox, oy);
      function X(x) { return (x - camX) * S; }
      function Y(y) { return (10.4 - y + camY) * S; }   // camY stays 0: the camera does not follow jumps
      var beat = beatAt(shown.t);
      paintLevel(ctx, { lv: lv, p: p, camX: camX, camY: camY, S: S, cw: cw, ch: ch, t: shown.t, beat: beat, reduced: reduced, mid: function () {
        attemptSign(ctx, attempt, X(startX + 3), Y(5.4), S);
      } });
      checkpoints.forEach(function (c) {
        ctx.fillStyle = "#7dffb2";
        var cx2 = X(c.x) + S * 0.5, cy2 = Y(c.y + 1.4);
        ctx.beginPath(); ctx.moveTo(cx2, cy2 - S * 0.3); ctx.lineTo(cx2 + S * 0.22, cy2); ctx.lineTo(cx2, cy2 + S * 0.3); ctx.lineTo(cx2 - S * 0.22, cy2); ctx.closePath(); ctx.fill();
      });
      var fx = X(lv.end - 4);
      ctx.save(); ctx.shadowColor = "#fff"; ctx.shadowBlur = S * 0.4;
      for (var fy = 0; fy < 12; fy++) {
        ctx.fillStyle = fy % 2 ? "#fff" : "#111"; ctx.fillRect(fx, Y(CEIL) + fy * S * 0.75, S * 0.4, S * 0.75);
        ctx.fillStyle = fy % 2 ? "#111" : "#fff"; ctx.fillRect(fx + S * 0.4, Y(CEIL) + fy * S * 0.75, S * 0.4, S * 0.75);
      }
      ctx.restore();

      particles.forEach(function (q) {
        ctx.globalAlpha = Math.max(0, Math.min(1, q.life / Math.max(0.2, q.max * 0.6)));
        ctx.fillStyle = q.c; ctx.fillRect(X(q.x) - q.r * S, Y(q.y) - q.r * S, q.r * 2 * S, q.r * 2 * S);
      });
      rings.forEach(function (r) {
        ctx.globalAlpha = Math.max(0, 1 - r.t / 0.5);
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = S * 0.12 * (1 - r.t);
        ctx.beginPath(); ctx.arc(X(r.x), Y(r.y), S * (0.4 + r.t * 6), 0, 7); ctx.stroke();
      });
      ctx.globalAlpha = 1;

      if (phase !== "dead") drawPlayer(ctx, shown, X, Y, S, shown.mode === "cube" ? squash * 0.22 : 0);
      ctx.restore();
    }

    /* ================= editor ================= */
    var ROWS = 9, CELL = 30, gH = 300;
    var edScr = h("div", "cd-scr cd-ed");
    var etop = h("div", "cd-etop");
    var eBack = ibtn("cd-b", "left", "Terug naar de levels", "Levels");
    var nameIn = h("input");
    nameIn.type = "text"; nameIn.maxLength = 40; nameIn.placeholder = "Naam van je level";
    nameIn.setAttribute("aria-label", "Naam van je level");
    var palSel = h("select");
    palSel.setAttribute("aria-label", "Startkleur");
    PALS.slice(0, EDIT_PALS).forEach(function (p, i) { var o = h("option", null, "Startkleur " + (i + 1)); o.value = String(i); palSel.appendChild(o); });
    var undoB = ibtn("cd-b cd-b--ico", "undo", "Ongedaan maken (Ctrl+Z)"), redoB = ibtn("cd-b cd-b--ico", "redo", "Opnieuw doen (Ctrl+Y)");
    var saveB = ibtn("cd-b", "save", "Opslaan op dit toestel", "Opslaan"), loadB = ibtn("cd-b", "folder", "Een opgeslagen level laden", "Laden");
    var checkB = ibtn("cd-b", "check", "Controleren of het haalbaar is", "Haalbaar?"), upB = ibtn("cd-b", "upload", "Uploaden naar het forum", "Uploaden");
    var testB = ibtn("cd-b cd-b--go", "play", "Testen vanaf de camera", "Testen");
    etop.append(eBack, nameIn, palSel, h("div", "cd-sp"), undoB, redoB, h("div", "cd-sep"), saveB, loadB, h("div", "cd-sep"), checkB, upB, testB);
    var ecv = h("div", "cd-ecv"), ec = h("canvas"), emsgEl = h("div", "cd-emsg"), mini = h("canvas", "cd-mini");
    mini.setAttribute("aria-label", "Overzicht van het hele level: klik om erheen te gaan");
    mini.title = "Overzicht: klik of sleep om naar een stuk van je level te gaan";
    ec.tabIndex = 0;
    ec.setAttribute("aria-label", "Raster van het level");
    ecv.append(ec, emsgEl);
    var ebar = h("div", "cd-ebar"), modes = h("div", "cd-modes"), pane = h("div", "cd-pane"), eside = h("div", "cd-side");
    var emode = "build", page = 0, tool = "b", swipe = false, camC = -1, selObj = null, undo = [], redo = [];
    var modeBtns = {};
    [["build", "plus", "Bouwen"], ["edit", "move", "Bewerken"], ["del", "trash", "Wissen"]].forEach(function (m) {
      var b = ibtn("cd-b", m[1], m[2], m[2]);
      b.addEventListener("click", function () { emode = m[0]; selObj = null; paintPane(); paintGrid(); });
      modeBtns[m[0]] = b;
      modes.appendChild(b);
    });
    var swipeB = ibtn("cd-b", "swipe", "Vegen: plaatsen of wissen terwijl je sleept (anders schuift slepen de camera)", "Vegen");
    var panRow = h("div", "cd-row"), panL = ibtn("cd-b cd-b--ico", "left", "Camera naar links"), panR = ibtn("cd-b cd-b--ico", "right", "Camera naar rechts");
    panRow.append(panL, panR);
    eside.append(swipeB, panRow);
    ebar.append(modes, pane, eside);
    var eov = h("div", "cd-ov");
    eov.hidden = true;
    edScr.append(etop, mini, ecv, ebar, eov);
    edScr.hidden = true;
    playScr.hidden = true;
    root.appendChild(edScr);

    var PAGES = [["Blokken", ["b", "h", "u"]], ["Spikes", ["s", "m", "d", "t"]], ["Springen", ["p", "q", "o", "g", "y"]],
      ["Stukken", ["@trap", "@trapaf", "@pilaar", "@toren", "@spikes", "@spikeblok", "@padsprong", "@brug", "@put", "@orbs", "@tunnel", "@zigzag"]],
      ["Portalen", ["C", "S", "B", "U", "N", "W", "F", "X", "L"]], ["Kleuren", ["K0", "K1", "K2", "K3", "K4", "K5"]], ["Versiering", ["a", "e"]]];
    /* Ready-made pieces: [column offset, row offset, object]; placed with the clicked cell as bottom left. */
    var PIECES = {
      "@trap": [[0, 0, "b"], [1, 0, "b"], [1, 1, "b"], [2, 0, "b"], [2, 1, "b"], [2, 2, "b"]],
      "@spikes": [[0, 0, "s"], [1, 0, "s"], [2, 0, "s"]],
      "@pilaar": [[0, 0, "b"], [0, 1, "b"], [0, 2, "b"]],
      "@padsprong": [[0, 0, "p"], [2, 0, "s"], [3, 0, "s"], [4, 0, "s"]],
      "@brug": [[0, 2, "h"], [1, 2, "h"], [2, 2, "h"], [3, 2, "h"], [1, 0, "s"], [2, 0, "s"]],
      "@trapaf": [[0, 0, "b"], [0, 1, "b"], [0, 2, "b"], [1, 0, "b"], [1, 1, "b"], [2, 0, "b"]],
      "@toren": [[0, 0, "b"], [1, 0, "b"], [0, 1, "b"], [1, 1, "b"], [0, 2, "b"], [1, 2, "b"], [0, 3, "m"], [1, 3, "m"]],
      "@spikeblok": [[0, 0, "b"], [1, 0, "b"], [2, 0, "b"], [1, 1, "m"]],
      "@put": [[0, 9, "t"], [1, 9, "t"], [2, 9, "t"], [-1, 0, "a"]],
      "@orbs": [[0, 1, "o"], [3, 2, "o"], [6, 3, "o"], [1, 0, "s"], [2, 0, "s"], [4, 0, "s"], [5, 0, "s"]],
      "@tunnel": [[0, 0, "b"], [1, 0, "b"], [2, 0, "b"], [3, 0, "b"], [4, 0, "b"], [5, 0, "b"], [0, 6, "b"], [1, 6, "b"], [2, 6, "b"], [3, 6, "b"], [4, 6, "b"], [5, 6, "b"],
        [0, 7, "b"], [1, 7, "b"], [2, 7, "b"], [3, 7, "b"], [4, 7, "b"], [5, 7, "b"], [0, 8, "b"], [1, 8, "b"], [2, 8, "b"], [3, 8, "b"], [4, 8, "b"], [5, 8, "b"]],
      "@zigzag": [[0, 0, "b"], [3, 1, "b"], [3, 0, "b"], [6, 2, "b"], [6, 1, "b"], [6, 0, "b"], [1, 0, "m"], [2, 0, "m"], [4, 0, "m"], [5, 0, "m"]],
    };
    var PIECE_NAME = { "@trap": "Trap op", "@trapaf": "Trap af", "@spikes": "3 spikes", "@pilaar": "Pilaar", "@padsprong": "Pad-sprong", "@brug": "Brug",
      "@toren": "Toren", "@spikeblok": "Spikeblok", "@put": "Put + pijl", "@orbs": "Orb-ketting", "@tunnel": "Schip-tunnel", "@zigzag": "Zigzag" };
    var ITEM_NAME = { b: "Blok", h: "Halve blok", u: "Plaat boven", s: "Spike", m: "Kleine spike", d: "Plafond", t: "Put", p: "Gele pad", q: "Roze pad",
      o: "Gele orb", g: "Roze orb", y: "Blauwe orb", a: "Pijl", e: "Ster", C: "Kubus", S: "Schip", B: "Bal", U: "Omlaag", N: "Omhoog", F: "Sneller", W: "Normaal",
      X: "Supersnel", L: "Trager" };
    /* What each part does, shown under the toolbar so nobody has to guess. */
    var ITEM_DESC = { b: "Een vast blok: je kunt erop landen, ertegen botsen is dood.", h: "Halve blok onderaan de cel: een laag opstapje.",
      u: "Halve plaat bovenaan de cel: goed als plafond of om onderdoor te glijden.", s: "Spike: aanraken is dood.", m: "Kleine spike: half zo hoog, je springt er makkelijker over.",
      d: "Spike aan het plafond (voor als de zwaartekracht omgedraaid is).", t: "Put: een gat in de grond over de hele kolom.",
      p: "Gele pad: lanceert je hoog de lucht in.", q: "Roze pad: een kleine sprong.", o: "Gele orb: klik in de lucht om opnieuw te springen.",
      g: "Roze orb: klik voor een kleine sprong.", y: "Blauwe orb: klik en de zwaartekracht draait om.", a: "Pijl: alleen versiering, wijst de weg.", e: "Ster: alleen versiering.",
      C: "Kubus: springen met klikken.", S: "Schip: ingedrukt houden om te stijgen.", B: "Bal: klik om tussen vloer en plafond te wisselen.",
      U: "Zwaartekracht omdraaien: je loopt op het plafond.", N: "Zwaartekracht terug normaal.", W: "Normale snelheid.", F: "Sneller (1,25×).", X: "Supersnel (1,55×).", L: "Trager (0,8×).",
      "@trap": "Een trap van drie blokken omhoog.", "@trapaf": "Een trap naar beneden.", "@pilaar": "Een zuil van drie blokken.", "@toren": "Een brede toren met kleine spikes erop.",
      "@spikes": "Drie spikes naast elkaar.", "@spikeblok": "Een lang blok met een kleine spike in het midden.", "@padsprong": "Een pad die je over drie spikes lanceert.",
      "@brug": "Een brug van halve blokken boven twee spikes.", "@put": "Een put van drie breed, met een pijl ervoor.", "@orbs": "Drie gele orbs boven spikes: klik op het juiste moment.",
      "@tunnel": "Vloer en plafond voor een schip-stuk (zet er een Schip-portaal voor).", "@zigzag": "Trapjes met kleine spikes ertussen." };
    var PCOL = { C: "#5dff8a", S: "#ff62d6", B: "#ff9a3d", U: "#4ab3ff", N: "#ffe14a", F: "#ff4a4a", W: "#aaaaaa", X: "#d8ff3a", L: "#8a6cff" };
    function isColumn(code) { return code === "t" || !!PORTAL_CODE[code]; }
    function itemName(c) { return c.charAt(0) === "K" ? "Kleur " + (+c.charAt(1) + 1) : c.charAt(0) === "@" ? PIECE_NAME[c] : ITEM_NAME[c]; }
    ITEM_DESC.K = "de achtergrond en de grond krijgen vanaf deze kolom deze kleur.";

    function emsg(t, bad) { emsgEl.textContent = t; emsgEl.setAttribute("data-bad", bad ? "1" : "0"); }
    function count() { return Object.keys(draft.o).length + Object.keys(draft.k).length; }
    function draftText() {
      return Object.keys(draft.o).map(function (k) { return draft.o[k] + k; })
        .concat(Object.keys(draft.k).map(function (x) { return "K" + x + "," + draft.k[x]; })).join(";");
    }
    function draftData() { var o = draftText(); return { v: formatVersion(o), o: o, p: draft.p }; }
    function loadDraft(v) {
      draft.o = {}; draft.k = {};
      if (!v) return;
      Object.keys(v.o || {}).slice(0, MAX_OBJ).forEach(function (k) {
        var m = /^(\d{1,3}),(\d)$/.exec(k), c = v.o[k];
        if (m && typeof c === "string" && c !== "K" && TOKEN_RX.test(c + k)) draft.o[k] = c;
      });
      Object.keys(v.k || {}).forEach(function (x) {
        var n = v.k[x];
        if (/^\d{1,3}$/.test(x) && +x < MAX_COLS && n === Math.floor(n) && n >= 0 && n < EDIT_PALS) draft.k[x] = n;
      });
      draft.p = Math.abs(Math.floor(Number(v.p))) % EDIT_PALS || 0;
      draft.name = String(v.name || "").slice(0, 40);
      nameIn.value = draft.name;
      palSel.value = String(draft.p);
    }
    function saveDraft() { draft.name = nameIn.value.slice(0, 40); draft.p = Number(palSel.value) || 0; persist(); }
    function snap() { return JSON.stringify({ o: draft.o, k: draft.k }); }
    function pushUndo() { undo.push(snap()); if (undo.length > 80) undo.shift(); }
    function restore(t) { var v = JSON.parse(t); draft.o = v.o; draft.k = v.k; selObj = null; saveDraft(); paintGrid(); paintPane(); }
    function doUndo() { if (undo.length) { redo.push(snap()); restore(undo.pop()); } }
    function doRedo() { if (redo.length) { undo.push(snap()); restore(redo.pop()); } }

    /** One object in a cell of size C at (px, py) (top left). Shared by the grid and the toolbar icons. */
    function drawCell(c, code, px, py, C) {
      c.lineJoin = "round";
      if (code === "b" || code === "h" || code === "u") {
        var top = code === "h" ? py + C / 2 : py, hh = code === "b" ? C : C / 2;
        c.fillStyle = "rgba(0,0,0,.62)"; c.fillRect(px, top, C, hh);
        c.fillStyle = "rgba(255,255,255,.22)"; c.fillRect(px + 2, top + 2, C - 4, Math.max(1, C * 0.08));
        c.strokeStyle = "#fff"; c.lineWidth = Math.max(1.5, C * 0.07); c.strokeRect(px + 2, top + 2, C - 4, hh - 4);
        if (code === "b") { c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 1; c.strokeRect(px + C * 0.25, py + C * 0.25, C * 0.5, C * 0.5); }
      } else if (code === "s" || code === "d" || code === "m") {
        var tip = code === "m" ? C * 0.5 : 3;
        c.beginPath();
        if (code !== "d") { c.moveTo(px + 3, py + C); c.lineTo(px + C / 2, py + tip); c.lineTo(px + C - 3, py + C); }
        else { c.moveTo(px + 3, py); c.lineTo(px + C / 2, py + C - 3); c.lineTo(px + C - 3, py); }
        c.closePath(); c.fillStyle = "#05060c"; c.fill(); c.strokeStyle = "#fff"; c.lineWidth = Math.max(1.5, C * 0.07); c.stroke();
      } else if (code === "p" || code === "q") {
        c.fillStyle = code === "q" ? "#ff62d6" : "#ffe14a"; c.beginPath(); c.moveTo(px + 3, py + C); c.lineTo(px + C - 3, py + C); c.lineTo(px + C * 0.8, py + C * 0.7); c.lineTo(px + C * 0.2, py + C * 0.7); c.closePath(); c.fill();
      } else if (code === "o" || code === "g" || code === "y") {
        var oc = code === "g" ? "#ff62d6" : code === "y" ? "#4ab3ff" : "#ffe14a";
        c.fillStyle = oc; c.globalAlpha *= 0.35; c.beginPath(); c.arc(px + C / 2, py + C / 2, C * 0.3, 0, 7); c.fill(); c.globalAlpha /= 0.35;
        c.strokeStyle = oc; c.lineWidth = Math.max(2, C * 0.1); c.beginPath(); c.arc(px + C / 2, py + C / 2, C * 0.3, 0, 7); c.stroke();
      } else if (code === "a") {
        c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = Math.max(2, C * 0.09); c.beginPath();
        c.moveTo(px + C * 0.22, py + C * 0.2); c.lineTo(px + C * 0.52, py + C / 2); c.lineTo(px + C * 0.22, py + C * 0.8);
        c.moveTo(px + C * 0.48, py + C * 0.2); c.lineTo(px + C * 0.78, py + C / 2); c.lineTo(px + C * 0.48, py + C * 0.8); c.stroke();
      } else if (code === "e") {
        c.fillStyle = "rgba(255,255,255,.85)"; c.beginPath();
        for (var si = 0; si < 10; si++) { var sr = si % 2 ? C * 0.16 : C * 0.38, sa = -Math.PI / 2 + si * Math.PI / 5; c.lineTo(px + C / 2 + Math.cos(sa) * sr, py + C / 2 + Math.sin(sa) * sr); }
        c.closePath(); c.fill();
      }
      else if (code === "t") { c.fillStyle = "#05060c"; c.fillRect(px, py + C * 0.3, C, C * 0.7); c.strokeStyle = "#ff4d6a"; c.lineWidth = 2; c.strokeRect(px + 1, py + C * 0.3, C - 2, C * 0.7 - 1); }
      else if (PCOL[code]) {
        c.strokeStyle = PCOL[code]; c.lineWidth = Math.max(2, C * 0.12);
        c.beginPath(); c.ellipse(px + C / 2, py + C / 2, C * 0.22, C * 0.44, 0, 0, 7); c.stroke();
      } else if (code.charAt(0) === "K") {
        var pal = PALS[+code.charAt(1)];
        c.fillStyle = pal.top; c.beginPath(); c.arc(px + C / 2, py + C / 2, C * 0.36, 0, 7); c.fill();
        c.fillStyle = pal.ground; c.beginPath(); c.arc(px + C / 2, py + C / 2, C * 0.36, 0, Math.PI); c.fill();
        c.strokeStyle = "#fff"; c.lineWidth = 2; c.beginPath(); c.arc(px + C / 2, py + C / 2, C * 0.36, 0, 7); c.stroke();
      }
    }
    function itemIcon(code) {
      var cv = h("canvas");
      cv.width = cv.height = 64;
      var c = cv.getContext("2d"), pal = PALS[draft.p] || PALS[0];
      c.fillStyle = pal.bot; c.beginPath(); c.roundRect ? c.roundRect(0, 0, 64, 64, 10) : c.rect(0, 0, 64, 64); c.fill();
      if (PIECES[code]) {
        var ps = PIECES[code], w = 1, hh = 1, minX = 0;
        ps.forEach(function (q) { minX = Math.min(minX, q[0]); w = Math.max(w, q[0] + 1 - minX); if (!isColumn(q[2])) hh = Math.max(hh, q[1] + 1); });
        var C = Math.floor(48 / Math.max(w, hh)), ox = (64 - C * w) / 2 - minX * C, oy = (64 + C * hh) / 2;
        ps.forEach(function (q) { if (isColumn(q[2])) { c.fillStyle = "#05060c"; c.fillRect(ox + q[0] * C, oy - 2, C, 6); } else drawCell(c, q[2], ox + q[0] * C, oy - (q[1] + 1) * C, C); });
      } else drawCell(c, code, 12, 12, 40);
      return cv;
    }
    function paintPane() {
      pane.textContent = "";
      Object.keys(modeBtns).forEach(function (k) { modeBtns[k].setAttribute("aria-pressed", k === emode ? "true" : "false"); });
      swipeB.setAttribute("aria-pressed", swipe ? "true" : "false");
      swipeB.hidden = emode === "edit";
      ecv.setAttribute("data-pan", emode === "edit" || !swipe ? "1" : "0");
      if (emode === "build") {
        var pages = h("div", "cd-pages");
        pages.setAttribute("role", "tablist");
        PAGES.forEach(function (pg, i) {
          var t = btn("cd-tab", pg[0]);
          t.setAttribute("role", "tab");
          t.setAttribute("aria-selected", i === page ? "true" : "false");
          t.title = pg[0] + " (toets " + (i + 1) + ")";
          t.addEventListener("click", function () { page = i; if (pg[1].indexOf(tool) < 0) tool = pg[1][0]; paintPane(); });
          pages.appendChild(t);
        });
        var items = h("div", "cd-items");
        PAGES[page][1].forEach(function (code) {
          var b = btn("cd-item");
          b.append(itemIcon(code), h("span", null, itemName(code)));
          b.setAttribute("aria-pressed", code === tool ? "true" : "false");
          b.setAttribute("aria-label", itemName(code));
          b.addEventListener("click", function () { tool = code; paintPane(); });
          items.appendChild(b);
        });
        pane.append(pages, items, h("div", "cd-txt cd-desc", tool.charAt(0) === "K" ? itemName(tool) + ": " + ITEM_DESC.K : ITEM_DESC[tool] || ""));
      } else if (emode === "edit") {
        var wrap = h("div", "cd-epane2"), pad = h("div", "cd-pad");
        [null, ["up", 0, 1], null, ["left", -1, 0], "del", ["right", 1, 0], null, ["down", 0, -1], null].forEach(function (d) {
          if (!d) { pad.appendChild(h("span")); return; }
          var b = d === "del" ? ibtn("cd-b cd-b--ico", "trash", "Selectie wissen (Delete)") : ibtn("cd-b cd-b--ico", d[0], "Verplaatsen");
          b.disabled = !selObj;
          b.addEventListener("click", function () { if (d === "del") delSel(); else moveSel(d[1], d[2]); });
          pad.appendChild(b);
        });
        wrap.append(pad, h("div", "cd-txt", selObj ? "Geselecteerd: " + selName() + ". Verplaats met de knoppen of de pijltjes, Delete wist." : "Tik op een onderdeel om het te selecteren. Slepen schuift de camera."));
        pane.appendChild(wrap);
      } else {
        var clr = ibtn("cd-b", "trash", "Alles wissen", "Alles wissen");
        clr.addEventListener("click", function () {
          if (!count()) return;
          pushUndo(); draft.o = {}; draft.k = {}; redo = []; saveDraft(); paintGrid();
          emsg("Alles gewist. Met Ongedaan maken haal je het terug.");
        });
        pane.append(h("div", "cd-txt", swipe ? "Tik of veeg over onderdelen om ze te wissen. Rechtermuisknop wist ook in Bouwen." : "Tik op een onderdeel om het te wissen. Zet Vegen aan om over meerdere te vegen."), clr);
      }
    }
    function selName() {
      if (!selObj) return "";
      if (selObj.k !== undefined) return "kleur " + (draft.k[selObj.k] + 1) + " (kolom " + selObj.k + ")";
      return (itemName(draft.o[selObj.key]) || "?").toLowerCase() + " (kolom " + selObj.key.split(",")[0] + ")";
    }

    function startCol() { return Math.max(0, Math.floor(camC) + 1); }
    function paintGrid() {
      if (screen !== "ed") return;
      var r = ecv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      var W = Math.max(200, Math.round(r.width)), H = Math.max(160, Math.round(r.height));
      if (ec.width !== Math.round(W * dpr) || ec.height !== Math.round(H * dpr)) { ec.width = Math.round(W * dpr); ec.height = Math.round(H * dpr); }
      gH = H;
      CELL = Math.max(18, Math.floor(H / (ROWS + 1.6)));
      var c = ec.getContext("2d"), pal = PALS[draft.p] || PALS[0], base = H - CELL;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      var g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, pal.top); g.addColorStop(1, pal.bot);
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.fillStyle = pal.ground; c.fillRect(0, base, W, CELL);
      var c0 = Math.floor(camC), cols = Math.ceil(W / CELL) + 2, col, row, code, px, py, i;
      function XC(x) { return (x - camC) * CELL; }
      c.lineWidth = 1; c.font = "700 11px system-ui, sans-serif"; c.textAlign = "left";
      for (col = c0; col < c0 + cols; col++) {
        px = Math.round(XC(col)) + 0.5;
        c.strokeStyle = col % 10 === 0 ? "rgba(255,255,255,.5)" : "rgba(255,255,255,.13)";
        c.beginPath(); c.moveTo(px, 0); c.lineTo(px, H); c.stroke();
        if (col % 10 === 0 && col >= 0) { c.fillStyle = "#fff"; c.fillText(String(col), px + 3, 13); }
      }
      for (i = 0; i <= ROWS; i++) { c.strokeStyle = "rgba(255,255,255,.13)"; c.beginPath(); c.moveTo(0, base - i * CELL + 0.5); c.lineTo(W, base - i * CELL + 0.5); c.stroke(); }
      c.strokeStyle = "#fff"; c.lineWidth = 3; c.beginPath(); c.moveTo(0, base); c.lineTo(W, base); c.stroke();
      if (camC < 0) { c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(0, 0, XC(0), H); }
      // where Testen starts
      var sc = startCol(), sx = XC(sc <= 1 ? 0 : sc);
      c.strokeStyle = "#7dff1f"; c.lineWidth = 2; c.setLineDash([6, 5]); c.beginPath(); c.moveTo(sx, 18); c.lineTo(sx, base); c.stroke(); c.setLineDash([]);
      c.fillStyle = "#7dff1f"; c.fillText("Start", sx + 4, 28);
      for (col = Math.max(0, c0); col < c0 + cols; col++) {
        px = XC(col);
        code = draft.o[col + "," + COLUMN_ROW];
        if (code === "t") { c.fillStyle = "#05060c"; c.fillRect(px, base, CELL, CELL); c.strokeStyle = "#ff4d6a"; c.lineWidth = 2; c.strokeRect(px + 1, base + 1, CELL - 2, CELL - 2); }
        else if (code) {
          c.fillStyle = PCOL[code]; c.globalAlpha = 0.22; c.fillRect(px + 2, base - ROWS * CELL, CELL - 4, ROWS * CELL); c.globalAlpha = 1;
          c.fillRect(px + CELL / 2 - 2, base - ROWS * CELL, 4, ROWS * CELL);
          c.fillStyle = "#fff"; c.textAlign = "center"; c.fillText(ITEM_NAME[code].slice(0, 7), px + CELL / 2, base + CELL * 0.65); c.textAlign = "left";
        }
        if (draft.k[col] !== undefined) {
          var kp = PALS[draft.k[col]];
          c.strokeStyle = kp.glow; c.lineWidth = 2; c.setLineDash([3, 4]); c.beginPath(); c.moveTo(px + 1, base - ROWS * CELL); c.lineTo(px + 1, base); c.stroke(); c.setLineDash([]);
          drawCell(c, "K" + draft.k[col], px - CELL * 0.35, base - ROWS * CELL - CELL * 0.6, CELL * 0.7);
        }
        for (row = 0; row < ROWS; row++) {
          code = draft.o[col + "," + row];
          if (code) drawCell(c, code, px, base - (row + 1) * CELL, CELL);
        }
      }
      if (selObj) {
        var bx, by, bw = CELL, bh = CELL;
        if (selObj.k !== undefined) { bx = XC(+selObj.k) - CELL * 0.4; by = base - ROWS * CELL - CELL * 0.65; bw = bh = CELL * 0.8; }
        else {
          var m = selObj.key.split(",");
          bx = XC(+m[0]);
          if (+m[1] === COLUMN_ROW) { by = draft.o[selObj.key] === "t" ? base : base - ROWS * CELL; bh = draft.o[selObj.key] === "t" ? CELL : ROWS * CELL; }
          else by = base - (+m[1] + 1) * CELL;
        }
        c.strokeStyle = "#ffd23d"; c.lineWidth = 3; c.strokeRect(bx - 1, by - 1, bw + 2, bh + 2);
      }
      if (hover && !drag) {
        if (emode === "build") {
          c.globalAlpha = 0.45;
          if (PIECES[tool] || !(tool === "t" || PORTAL_CODE[tool] || tool.charAt(0) === "K")) {
            if (!hover.ground && hover.row >= 0 && hover.row < ROWS) {
              (PIECES[tool] || [[0, 0, tool]]).forEach(function (q) {
                if (isColumn(q[2])) { c.fillStyle = "#05060c"; c.fillRect(XC(hover.x + q[0]), base, CELL, CELL); }
                else if (hover.row + q[1] < ROWS) drawCell(c, q[2], XC(hover.x + q[0]), base - (hover.row + q[1] + 1) * CELL, CELL);
              });
            }
          } else { c.fillStyle = "#fff"; c.fillRect(XC(hover.x), base - ROWS * CELL, CELL, ROWS * CELL + (tool === "t" ? CELL : 0)); }
          c.globalAlpha = 1;
          // how far a jump from this spot goes (cube physics, normal speed)
          if (!hover.ground && hover.row >= 0 && hover.row < ROWS && tool.charAt(0) !== "K" && !PORTAL_CODE[tool]) {
            var x0 = XC(hover.x + 0.5), y0 = base - hover.row * CELL, tAir = 2 * V0 / G;
            c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 2; c.setLineDash([4, 5]); c.beginPath();
            for (var st = 0; st <= 24; st++) {
              var tt = tAir * st / 24, ax = x0 + SPEED * tt * CELL, ay = y0 - (V0 * tt - G * tt * tt / 2) * CELL;
              if (st) c.lineTo(ax, ay); else c.moveTo(ax, ay);
            }
            c.stroke(); c.setLineDash([]);
            c.fillStyle = "rgba(255,255,255,.85)"; c.textAlign = "center";
            c.fillText("sprong", x0 + SPEED * tAir / 2 * CELL, y0 - (V0 * V0 / (2 * G)) * CELL - 6); c.textAlign = "left";
          }
        } else {
          var ho = objAt(hover);
          if (ho && ho.key) {
            var hm = ho.key.split(","), hx = XC(+hm[0]), col1 = +hm[1] === COLUMN_ROW;
            var hy = col1 ? (draft.o[ho.key] === "t" ? base : base - ROWS * CELL) : base - (+hm[1] + 1) * CELL, hh2 = col1 ? (draft.o[ho.key] === "t" ? CELL : ROWS * CELL) : CELL;
            c.strokeStyle = emode === "del" ? "#ff4d6a" : "rgba(255,210,61,.8)"; c.lineWidth = 2; c.strokeRect(hx + 1, hy + 1, CELL - 2, hh2 - 2);
          }
        }
      }
      pops.forEach(function (q) {
        var a = (performance.now() - q.t) / 220, r = CELL * (0.5 + a * 0.5);
        c.strokeStyle = "rgba(255,255,255," + (1 - a) + ")"; c.lineWidth = 3 * (1 - a) + 1;
        c.strokeRect(XC(q.x) + CELL / 2 - r, (q.row < 0 ? base + CELL / 2 : base - (q.row + 0.5) * CELL) - r, r * 2, r * 2);
      });
      undoB.disabled = !undo.length;
      redoB.disabled = !redo.length;
      paintMini(W);
    }
    function miniCols() {
      var right = 0;
      Object.keys(draft.o).forEach(function (k) { right = Math.max(right, +k.split(",")[0] + 1); });
      Object.keys(draft.k).forEach(function (x) { right = Math.max(right, +x + 1); });
      return Math.max(80, right + 20, Math.ceil(camC + gW / CELL) + 4);
    }
    var gW = 600;
    function paintMini(W) {
      gW = W;
      var dpr = Math.min(2, window.devicePixelRatio || 1), MH = 30;
      if (mini.width !== Math.round(W * dpr) || mini.height !== Math.round(MH * dpr)) { mini.width = Math.round(W * dpr); mini.height = Math.round(MH * dpr); }
      var c = mini.getContext("2d"), pal = PALS[draft.p] || PALS[0], cols = miniCols(), sx = W / cols, sy = (MH - 6) / ROWS;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = "#0c1434"; c.fillRect(0, 0, W, MH);
      c.fillStyle = pal.ground; c.fillRect(0, MH - 4, W, 4);
      Object.keys(draft.o).forEach(function (k) {
        var m = k.split(","), x = +m[0], y = +m[1], code = draft.o[k];
        if (y === COLUMN_ROW) { c.fillStyle = code === "t" ? "#ff4d6a" : PCOL[code] || "#fff"; c.fillRect(x * sx, code === "t" ? MH - 4 : 0, Math.max(1, sx), code === "t" ? 4 : MH - 4); return; }
        c.fillStyle = /[spoqgy]/.test(code) || code === "m" || code === "d" ? (/[oqgyp]/.test(code) ? "#ffe14a" : "#ff8a9a") : code === "a" || code === "e" ? "rgba(255,255,255,.35)" : "#fff";
        c.fillRect(x * sx, MH - 4 - (y + 1) * sy, Math.max(1, sx), Math.max(1, sy));
      });
      var vx = camC * sx, vw = gW / CELL * sx;
      c.strokeStyle = "#7dff1f"; c.lineWidth = 2; c.strokeRect(vx + 1, 1, vw - 2, MH - 2);
      c.fillStyle = "rgba(125,255,31,.08)"; c.fillRect(vx, 0, vw, MH);
    }
    var miniDrag = false;
    function miniJump(e) { var r = mini.getBoundingClientRect(); camTo((e.clientX - r.left) / r.width * miniCols() - gW / CELL / 2); }
    mini.addEventListener("pointerdown", function (e) { miniDrag = true; try { mini.setPointerCapture(e.pointerId); } catch (err) { /* fine */ } miniJump(e); });
    mini.addEventListener("pointermove", function (e) { if (miniDrag) miniJump(e); });
    mini.addEventListener("pointerup", function () { miniDrag = false; });
    mini.addEventListener("pointercancel", function () { miniDrag = false; });
    function cellAt(e) {
      var r = ec.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, base = gH - CELL;
      return { x: Math.floor(x / CELL + camC), row: Math.floor((base - y) / CELL), ground: y >= base };
    }
    function place(cell) {
      if (cell.x < 0 || cell.x >= MAX_COLS) return false;
      if (PIECES[tool]) {
        if (cell.ground || cell.row < 0) return false;
        var parts = PIECES[tool], free = 0;
        function partKey(q) { return (cell.x + q[0]) + "," + (isColumn(q[2]) ? COLUMN_ROW : cell.row + q[1]); }
        for (var pi = 0; pi < parts.length; pi++) {
          var px = cell.x + parts[pi][0], pr = isColumn(parts[pi][2]) ? 0 : cell.row + parts[pi][1];
          if (px < 0 || px >= MAX_COLS || pr >= ROWS) { emsg("Dit stuk past hier niet: zet het lager of verder naar rechts.", true); return false; }
          if (!draft.o[partKey(parts[pi])]) free++;
        }
        if (count() + free > MAX_OBJ) { emsg("Maximaal " + MAX_OBJ + " onderdelen.", true); return false; }
        parts.forEach(function (q) { draft.o[partKey(q)] = q[2]; });
        return true;
      }
      if (tool.charAt(0) === "K") { if (draft.k[cell.x] === +tool.charAt(1)) return false; draft.k[cell.x] = +tool.charAt(1); return true; }
      if (tool === "t" || PORTAL_CODE[tool]) { if (draft.o[cell.x + "," + COLUMN_ROW] === tool) return false; draft.o[cell.x + "," + COLUMN_ROW] = tool; return true; }
      if (cell.ground || cell.row < 0 || cell.row >= ROWS) return false;
      var key = cell.x + "," + cell.row;
      if (draft.o[key] === tool) return false;
      if (!draft.o[key] && count() >= MAX_OBJ) { emsg("Maximaal " + MAX_OBJ + " onderdelen.", true); return false; }
      draft.o[key] = tool;
      return true;
    }
    /** What a tap on this cell means: the object in the cell, else the column object (pit or portal), else the colour trigger. */
    function objAt(cell) {
      if (cell.x < 0) return null;
      var key = cell.x + "," + cell.row;
      if (!cell.ground && cell.row >= 0 && cell.row < ROWS && draft.o[key]) return { key: key };
      if (draft.o[cell.x + "," + COLUMN_ROW]) return { key: cell.x + "," + COLUMN_ROW };
      if (draft.k[cell.x] !== undefined) return { k: cell.x };
      return null;
    }
    function erase(cell) {
      var o = objAt(cell);
      if (!o) return false;
      if (o.key) delete draft.o[o.key]; else delete draft.k[o.k];
      selObj = null;
      return true;
    }
    function moveSel(dx, dy) {
      if (!selObj) return;
      var snapBefore = snap();
      if (selObj.k !== undefined) {
        var nx = +selObj.k + dx;
        if (dy || nx < 0 || nx >= MAX_COLS || draft.k[nx] !== undefined) return;
        draft.k[nx] = draft.k[selObj.k]; delete draft.k[selObj.k]; selObj = { k: nx };
      } else {
        var m = selObj.key.split(","), x = +m[0] + dx, y = +m[1], column = y === COLUMN_ROW;
        if (column && dy) return;
        if (!column) y += dy;
        var nk = x + "," + y;
        if (x < 0 || x >= MAX_COLS || y < 0 || (!column && y >= ROWS) || draft.o[nk]) return;
        draft.o[nk] = draft.o[selObj.key]; delete draft.o[selObj.key]; selObj = { key: nk };
      }
      undo.push(snapBefore); redo = [];
      saveDraft();
      var sx = (selObj.k !== undefined ? +selObj.k : +selObj.key.split(",")[0]), vis = ec.getBoundingClientRect().width / CELL;
      if (sx < camC + 1) camC = sx - 1; else if (sx > camC + vis - 2) camC = sx - vis + 2;
      paintGrid(); paintPane();
    }
    function delSel() {
      if (!selObj) return;
      pushUndo();
      if (selObj.key) delete draft.o[selObj.key]; else delete draft.k[selObj.k];
      selObj = null; redo = [];
      saveDraft(); paintGrid(); paintPane();
    }
    function camTo(v) { camC = Math.max(-2, Math.min(MAX_COLS - 4, v)); paintGrid(); }
    var pops = [], popping = false;
    /** Snap feedback: a ring that grows out of the cell for 0.22 s. */
    function snapFx(cell) {
      if (reduced) return;
      pops.push({ x: cell.x, row: cell.ground || cell.row >= ROWS || cell.row < 0 ? -1 : cell.row, t: performance.now() });
      if (popping) return;
      popping = true;
      (function loop() {
        pops = pops.filter(function (q) { return performance.now() - q.t < 220; });
        paintGrid();
        if (pops.length && screen === "ed") requestAnimationFrame(loop); else { popping = false; paintGrid(); }
      })();
    }

    var drag = null, hover = null;
    ec.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    ec.addEventListener("pointerleave", function () { if (hover) { hover = null; paintGrid(); } });
    ec.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      try { ec.focus({ preventScroll: true }); ec.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
      var paint = e.button === 2 || (e.button === 0 && swipe && emode !== "edit");
      drag = { x: e.clientX, y: e.clientY, cam: camC, moved: false, paint: paint, erase: e.button === 2 || emode === "del", pan: e.button === 1, last: "", changed: false };
      if (paint) { pushUndo(); stroke(e); }
    });
    function stroke(e) {
      var cell = cellAt(e), key = cell.x + "," + cell.row;
      if (key === drag.last) return;
      drag.last = key;
      if (drag.erase ? erase(cell) : place(cell)) { drag.changed = true; if (!drag.erase) snapFx(cell); paintGrid(); }
    }
    ec.addEventListener("pointermove", function (e) {
      if (!drag) {
        if (e.pointerType !== "mouse") return;   // a finger has no hover
        var hc = cellAt(e);
        if (!hover || hc.x !== hover.x || hc.row !== hover.row || hc.ground !== hover.ground) { hover = hc; paintGrid(); }
        return;
      }
      if (drag.paint) { stroke(e); return; }
      var dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) + Math.abs(e.clientY - drag.y) > 6) drag.moved = true;
      if (drag.moved) camTo(drag.cam - dx / CELL);
    });
    function endDrag(e) {
      if (!drag) return;
      var d = drag;
      drag = null;
      if (d.paint) {
        if (d.changed) { redo = []; saveDraft(); emsg(count() + " onderdelen."); } else undo.pop();
        paintGrid();
        return;
      }
      if (d.moved || d.pan || e.type === "pointercancel") return;
      var cell = cellAt(e);
      if (emode === "edit") { selObj = objAt(cell); paintPane(); paintGrid(); return; }
      pushUndo();
      if (emode === "del" ? erase(cell) : place(cell)) { redo = []; saveDraft(); emsg(count() + " onderdelen."); if (emode !== "del") snapFx(cell); } else undo.pop();
      paintGrid();
    }
    ec.addEventListener("pointerup", endDrag);
    ec.addEventListener("pointercancel", endDrag);
    ec.addEventListener("wheel", function (e) { e.preventDefault(); camTo(camC + (e.deltaY + e.deltaX) / CELL * 0.6); }, { passive: false });
    function edKey(e) {
      if (e.type !== "keydown" || !eov.hidden) return;
      var tgt = (e.composedPath && e.composedPath()[0]) || e.target;
      if (tgt && /^(INPUT|TEXTAREA|SELECT)$/.test(tgt.tagName)) return;   // typing a level name
      var k = e.key, ctrl = e.ctrlKey || e.metaKey;
      if (!ctrl && !e.altKey) {
        var modeKey = { b: "build", v: "edit", x: "del" }[k.toLowerCase()];
        if (modeKey) { e.preventDefault(); emode = modeKey; selObj = null; paintPane(); paintGrid(); return; }
        if (/^[1-7]$/.test(k) && emode === "build") { e.preventDefault(); page = +k - 1; tool = PAGES[page][1][0]; paintPane(); paintGrid(); return; }
        if ((k === "q" || k === "e" || k === "Q" || k === "E") && emode === "build") {
          e.preventDefault();
          var list = PAGES[page][1], at = list.indexOf(tool);
          tool = list[(Math.max(0, at) + (k.toLowerCase() === "e" ? 1 : list.length - 1)) % list.length];
          paintPane(); paintGrid(); return;
        }
      }
      if (ctrl && (k === "z" || k === "Z")) { e.preventDefault(); if (e.shiftKey) doRedo(); else doUndo(); }
      else if (ctrl && (k === "y" || k === "Y")) { e.preventDefault(); doRedo(); }
      else if (/^Arrow/.test(k)) {
        e.preventDefault(); e.stopPropagation();
        var dx = k === "ArrowLeft" ? -1 : k === "ArrowRight" ? 1 : 0, dy = k === "ArrowUp" ? 1 : k === "ArrowDown" ? -1 : 0;
        if (emode === "edit" && selObj) moveSel(dx, dy); else if (dx) camTo(camC + dx * 3);
      } else if ((k === "Delete" || k === "Backspace") && emode === "edit" && selObj) { e.preventDefault(); delSel(); }
    }
    swipeB.addEventListener("click", function () { swipe = !swipe; paintPane(); });
    panL.addEventListener("click", function () { camTo(camC - Math.max(4, ec.getBoundingClientRect().width / CELL * 0.6)); });
    panR.addEventListener("click", function () { camTo(camC + Math.max(4, ec.getBoundingClientRect().width / CELL * 0.6)); });
    undoB.addEventListener("click", doUndo);
    redoB.addEventListener("click", doRedo);
    nameIn.addEventListener("change", saveDraft);
    palSel.addEventListener("change", function () { saveDraft(); paintGrid(); paintPane(); });
    eBack.addEventListener("click", function () { saveDraft(); show("sel"); paintSel(0); });

    function buildDraft() {
      saveDraft();
      var l = levelFromData(draftData(), draft.name || "Mijn level");
      if (!l) emsg(count() < 3 ? "Zet eerst minstens 3 obstakels (spikes, blokken, putten, pads of orbs)." : "Dit level kan niet: te lang of ongeldig.", true);
      return l;
    }
    testB.addEventListener("click", function () {
      var l = buildDraft();
      if (!l) return;
      var c0 = startCol();
      play(l, "test", false, c0 <= 1 ? 0 : c0 + START);
    });
    function check(done) {
      var l = buildDraft();
      if (!l) return;
      emsg("Controleren… (de pagina staat even stil)");
      setTimeout(function () { done(l, solve(l)); }, 40);
    }
    checkB.addEventListener("click", function () {
      check(function (l, r) { emsg(r.ok ? "Haalbaar: er bestaat een route (ongeveer " + Math.round(r.seconds) + " s)." : "Onhaalbaar: verder dan " + Math.round(r.x / l.end * 100) + "% komt niemand.", !r.ok); });
    });
    upB.addEventListener("click", function () {
      var nm = nameIn.value.trim();
      if (nm.length < 3) { emsg("Geef je level eerst een naam (minstens 3 letters).", true); return; }
      check(function (l, r) {
        if (!r.ok) { emsg("Alleen haalbare levels mogen op het forum. Verder dan " + Math.round(r.x / l.end * 100) + "% komt niemand.", true); return; }
        emsg("Uploaden…");
        window.sscLoadModule("forum").then(function () { return window.sscForumPostLevel(nm, draftData()); })
          .then(function (res) { emsg(res.msg, !res.ok); }, function () { emsg("Het forum kon niet laden. Herlaad de pagina.", true); });
      });
    });
    saveB.addEventListener("click", function () {
      var nm = nameIn.value.trim().slice(0, 40);
      if (!nm) { emsg("Geef je level eerst een naam.", true); try { nameIn.focus(); } catch (e) { /* fine */ } return; }
      if (!count()) { emsg("Er staat nog niets in je level.", true); return; }
      var slot = { name: nm, o: JSON.parse(JSON.stringify(draft.o)), k: JSON.parse(JSON.stringify(draft.k)), p: draft.p, at: Date.now() };
      var i = save.slots.findIndex(function (x) { return x.name === nm; });
      if (i >= 0) save.slots[i] = slot;
      else if (save.slots.length >= 8) { emsg("Er passen 8 levels op dit toestel. Wis er eerst één via Laden.", true); return; }
      else save.slots.unshift(slot);
      saveDraft();
      emsg("Opgeslagen als “" + nm + "”.");
    });
    var SAMPLE = "s6,0;s14,0;s15,0;b22,0;b23,0;s24,0;t32,9;t33,9;t34,9;h40,0;b42,0;b43,0;b43,1;b44,0;b44,1;b44,2;s46,0;s47,0;s48,0;K52,2;p58,0;s61,0;o66,1;s70,0;s71,0";
    /** A random beginner level: ready-made pieces with 6 to 9 empty columns between them, a colour change halfway. */
    function randomDraft() {
      var o = {}, k = {}, x = 6, pick = ["@spikes", "@trap", "@pilaar", "@padsprong", "@brug", "@put", "@spikeblok", "@trapaf", "@zigzag", "@orbs"];
      var singles = [["s"], ["m"], ["s", "s"], ["b"], ["h"]];
      while (x < 110) {
        if (Math.random() < 0.55) {
          var pc = PIECES[pick[Math.floor(Math.random() * pick.length)]], w = 0;
          pc.forEach(function (q) { o[(x + q[0]) + "," + (isColumn(q[2]) ? COLUMN_ROW : q[1])] = q[2]; w = Math.max(w, q[0] + 1); });
          x += w;
        } else {
          singles[Math.floor(Math.random() * singles.length)].forEach(function (c) { o[x + ",0"] = c; x++; });
        }
        if (Math.random() < 0.25) o[(x + 3) + "," + (2 + Math.floor(Math.random() * 3))] = Math.random() < 0.5 ? "e" : "a";
        x += 6 + Math.floor(Math.random() * 4);
      }
      var p = Math.floor(Math.random() * EDIT_PALS);
      k[60] = (p + 1 + Math.floor(Math.random() * (EDIT_PALS - 1))) % EDIT_PALS;
      var text = Object.keys(o).map(function (q) { return o[q] + q; }).concat(["K60," + k[60]]).join(";");
      return { o: o, k: k, p: p, text: text };
    }
    function loadInto(v) {
      pushUndo(); redo = [];
      loadDraft(v);
      selObj = null; camC = -1;
      saveDraft(); eov.hidden = true; paintGrid(); paintPane();
    }
    loadB.addEventListener("click", function () {
      eov.textContent = "";
      eov.hidden = false;
      var p = h("div", "cd-panel");
      p.appendChild(h("div", "cd-h", "Laden"));
      var list = h("div", "cd-list");
      function row(name, sub, onLoad, onDel) {
        var r = h("div", "cd-li"), t = h("span");
        t.append(document.createTextNode(name + " "), h("small", null, sub));
        var lb = ibtn("cd-b", "folder", "Laden: " + name, "Laden");
        lb.addEventListener("click", onLoad);
        r.append(t, lb);
        if (onDel) {
          var db = ibtn("cd-b cd-b--ico", "trash", "Wissen: " + name);
          db.addEventListener("click", function () {
            if (db.getAttribute("data-sure") !== "1") { db.setAttribute("data-sure", "1"); db.title = "Nog eens klikken om te wissen"; db.style.background = "#ff4d6a"; return; }
            onDel();
          });
          r.appendChild(db);
        }
        list.appendChild(r);
      }
      save.slots.forEach(function (sl, i) {
        row(sl.name, new Date(sl.at || 0).toLocaleDateString("nl-BE"), function () { loadInto(sl); emsg("“" + sl.name + "” geladen."); },
          function () { save.slots.splice(i, 1); persist(); loadB.click(); });
      });
      row("Voorbeeldlevel", "om mee te beginnen", function () {
        var o = {}, k = {};
        SAMPLE.split(";").forEach(function (t) { if (t.charAt(0) === "K") k[t.slice(1).split(",")[0]] = +t.split(",")[1]; else o[t.slice(1)] = t.charAt(0); });
        loadInto({ o: o, k: k, p: draft.p, name: "Mijn eerste level" });
        emsg("Een voorbeeld staat klaar. Pas het aan of druk op Testen.");
      });
      row("Willekeurig level", "een nieuw begin, altijd haalbaar", function () {
        emsg("Een level bedenken… (de pagina staat even stil)");
        setTimeout(function () {
          for (var tries = 0; tries < 6; tries++) {
            var v = randomDraft(), l = levelFromData({ v: 4, o: v.text, p: v.p }, "x");
            if (l && solve(l).ok) { loadInto({ o: v.o, k: v.k, p: v.p, name: "" }); emsg("Een willekeurig level staat klaar: pas het aan, test het en geef het een naam."); return; }
          }
          emsg("Er lukte even geen level. Probeer nog eens.", true);
        }, 40);
      });
      row("Leeg level", "begin opnieuw", function () { loadInto({ o: {}, k: {}, p: draft.p, name: "" }); emsg("Leeg level. Met Ongedaan maken haal je het vorige terug."); });
      p.appendChild(list);
      var close = ibtn("cd-b", "x", "Sluiten", "Sluiten");
      close.addEventListener("click", function () { eov.hidden = true; });
      p.appendChild(close);
      eov.appendChild(p);
    });
    /** A forum level becomes your draft (the one you had stays one Ongedaan maken away). */
    function remix(d, t) {
      var objs = d ? parseObjects(d.o) : null;
      if (!objs) return;
      var o = {}, k = {};
      objs.forEach(function (q) { if (q.c === "K") k[q.x] = q.y; else o[q.x + "," + q.y] = q.c; });
      loadInto({ o: o, k: k, p: d.p, name: ("Remix " + String(t || "")).slice(0, 40) });
      openEditor();
      emsg("Remix van “" + String(t || "level") + "”: pas het aan en upload je eigen versie.");
    }
    function openEditor() {
      show("ed");
      emsg(count() ? count() + " onderdelen. Druk op Testen om te spelen vanaf de groene lijn." : "Kies onderaan een onderdeel en tik op het raster, of kies Laden > Willekeurig level. Sneltoetsen: B bouwen, V bewerken, X wissen, 1-7 tabbladen, Q/E vorig/volgend onderdeel.");
    }
    function onResize() { paintGrid(); }
    window.addEventListener("resize", onResize);

    try {
      chrome.storage.local.get(STORE_KEY, function (r) {
        var v = r && r[STORE_KEY];
        if (v && typeof v === "object") {
          ["best", "prac", "done", "attempts"].forEach(function (k) { if (v[k] && typeof v[k] === "object") save[k] = v[k]; });
          save.sound = !!v.sound;
          if (Array.isArray(v.slots)) save.slots = v.slots.filter(function (x) { return x && typeof x.name === "string" && x.o && typeof x.o === "object"; }).slice(0, 8);
          if (v.draft && typeof v.draft.o === "object" && v.draft.o) loadDraft(v.draft);
        }
        if (screen === "sel") paintSel(0);
        if (screen === "ed") { paintGrid(); paintPane(); }
      });
    } catch (e) { /* ignore */ }

    api.onDispose(function () {
      alive = false;
      if (menuRO) menuRO.disconnect(); else window.removeEventListener("resize", paintMenu);
      document.removeEventListener("fullscreenchange", paintFs);
      try { if (document.fullscreenElement === root) document.exitFullscreen(); } catch (e) { /* ignore */ }
      stopMusic();
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("keyup", onKey, true);
      window.removeEventListener("resize", onResize);
      try { if (ac) ac.close(); } catch (e) { /* ignore */ }
    });

    show("sel");
    paintSel(0);
    var pend = window.sscPendingLevel;           // set by the forum when it was opened from the Hub
    window.sscPendingLevel = null;
    if (pend) { var pl = levelFromData(pend.d, pend.t); if (pl) play(pl, "custom", false); }
    var pendRemix = window.sscPendingRemix;     // a forum level to remix, when the forum was opened from the Hub
    window.sscPendingRemix = null;
    if (pendRemix) { window.sscPendingEditor = false; remix(pendRemix.d, pendRemix.t); }
    if (window.sscPendingEditor) { window.sscPendingEditor = false; openEditor(); }
    requestAnimationFrame(frame);
  }

  window.sscHubGames.geometry = geometry;
})();
