// Proves every Cube Dash level can be finished: a search over all press/release timings. node tests/geometry.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const win = { sscHubGames: {} };
new Function("window", "document", fs.readFileSync(path.join(__dirname, "..", "hub-geometry.js"), "utf8"))(win, {});
const T = win.sscHubGames.geometryTest;
const levels = T.build();
// the engine itself: standing still on the ground never kills, a lone spike does
const s = T.newState(levels[0]);
for (let i = 0; i < 120; i++) T.step(s, levels[0], false);
assert(!s.dead && s.grounded, "idle on the floor is safe");
levels.forEach((lv, i) => {
  const t0 = Date.now(), r = T.solve(lv);
  console.log(`level ${i + 1} ${lv.name}: ${r.ok ? "haalbaar in " + r.seconds.toFixed(1) + " s" : "ONHAALBAAR, verst x=" + r.x.toFixed(1) + " van " + lv.end} (${Date.now() - t0} ms)`);
  assert(r.ok, "level " + (i + 1) + " must be beatable");
});
// Basisritme: only cube and ship, no pads, orbs or gravity/speed portals, about 89 s long
const sm = levels[3];
assert(sm.name === "Basisritme" && sm.pads.length === 0, "no pads or orbs in Basisritme");
assert(sm.portals.every((p) => p.k === "cube" || p.k === "ship"), "only cube and ship portals");
assert(Math.abs(sm.end / 10.386 - 89) < 6, "about 89 seconds long");
// a bot that never presses must die in every level (the levels are not trivial)
levels.forEach((lv, i) => { const st = T.newState(lv); let n = 0; while (!st.dead && !st.won && n++ < 100000) T.step(st, lv, false); assert(st.dead, "level " + (i + 1) + " is not a walk"); });
// the early levels must stay forgiving: still beatable when the input can only change every N/60 s, for every phase of that grid
[[0, 8], [1, 5], [2, 5]].forEach(([i, grain]) => { for (let ph = 0; ph < grain; ph++) assert(T.solve(levels[i], grain, ph).ok, "level " + (i + 1) + " must forgive " + Math.round(grain / 0.06) + " ms of timing (phase " + ph + ")"); });
// v3 level format: half blocks and colour triggers; v2 still reads, unknown letters still refuse
const v3 = T.levelFromData({ v: 3, o: "h5,0;s10,0;s20,0;K8,2;C30,9", p: 1 }, "x");
assert(v3 && v3.blocks.length === 1 && v3.blocks[0].h === 0.5 && v3.colors.length === 1 && v3.colors[0].p === T.PALS[2], "v3 half block + colour trigger");
assert(T.levelFromData({ v: 2, o: "s6,0;s14,0;b22,0", p: 0 }, "x"), "v2 still reads");
assert(!T.levelFromData({ v: 3, o: "s6,0;s14,0;K8,7", p: 0 }, "x"), "colour trigger outside the palettes is refused");
assert(!T.levelFromData({ v: 3, o: "s6,0;s14,0;x8,1", p: 0 }, "x"), "unknown letter is refused");
// a half block is a real obstacle: running into it kills
const hb = T.levelFromData({ v: 3, o: "h3,0;h40,0;h41,0", p: 0 }, "x"), hs = T.newState(hb);
for (let i = 0; i < 400 && !hs.dead; i++) T.step(hs, hb, false);
assert(hs.dead, "half block kills from the side");
// colour triggers fade the palette, they never touch the physics
const pal = T.palAt(levels[1], levels[1].colors[0].x + 10);
assert(pal.top === levels[1].colors[0].p.top, "colour trigger reached after 4 columns");
// playtest from the middle: every portal before the start counts
const shipAt = levels[1].portals.find((p) => p.k === "ship").x, st2 = T.startAt(levels[1], shipAt + 2);
assert(st2.mode === "ship" && st2.x === shipAt + 2, "startAt applies the portals before it");
// v4 parts: small spike, upper half block, pink/blue orbs, pink pad, very fast + slow portals, decorations without collision
assert.strictEqual(T.formatVersion("s1,0;b2,0"), 2); assert.strictEqual(T.formatVersion("h1,0;s2,0"), 3); assert.strictEqual(T.formatVersion("m1,0;s2,0"), 4);
const v4 = T.levelFromData({ v: 4, o: "m5,0;u8,2;q12,0;g16,2;y20,2;a24,3;e26,4;X30,9;L40,9;s50,0", p: 0 }, "x");
assert(v4 && v4.spikes.some((o) => o.small) && v4.blocks.some((b) => b.y === 2.5 && b.y1 === 3) && v4.decos.length === 2, "v4 parts read");
assert(v4.pads.filter((o) => o.c === "pink").length === 2 && v4.pads.some((o) => o.c === "blue") && v4.portals.map((o) => o.k).join() === "xfast,slowx", "v4 pads, orbs and portals");
assert(!T.levelFromData({ v: 4, o: "a5,0;e6,0;a7,0;e8,0", p: 0 }, "x"), "decorations alone are not a level");
// a decoration never kills; a small spike does
const deco = T.levelFromData({ v: 4, o: "a3,0;e4,0;s60,0;s70,0;s80,0", p: 0 }, "x"), ds = T.newState(deco);
for (let i = 0; i < 500; i++) T.step(ds, deco, false);
assert(!ds.dead, "running through decorations is safe");
const smL = T.levelFromData({ v: 4, o: "m3,0;m40,0;m41,0", p: 0 }, "x"), ss = T.newState(smL);
for (let i = 0; i < 400 && !ss.dead; i++) T.step(ss, smL, false);
assert(ss.dead && ss.why === "spike", "a small spike kills");
assert(T.solve(T.levelFromData({ v: 4, o: "m10,0;m20,0;q30,0;s33,0;s34,0;m45,0;X55,9;s70,0;L80,9;s90,0", p: 0 }, "x")).ok, "a v4 level can be beaten");
// the blue orb flips gravity in every mode
const bo = T.levelFromData({ v: 4, o: "y14,0;s40,0;s50,0;s60,0", p: 0 }, "x"), bs = T.newState(bo);
for (let i = 0; i < 400 && bs.dir === 1; i++) T.step(bs, bo, bs.x > bo.pads[0].x - 0.4);   // a fresh click at the orb
assert.strictEqual(bs.dir, -1, "blue orb flips gravity");
console.log("geometry: ok");
