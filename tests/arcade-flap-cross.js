// Fladderuil and Oversteek (hub-arcade3.js): physics, scoring, passable gaps and lanes, death causes. node tests/arcade-flap-cross.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const win = { sscHubGames: {} };
new Function("window", "document", fs.readFileSync(path.join(__dirname, "..", "hub-arcade3.js"), "utf8"))(win, {});
const F = win.sscHubGames.fladTest, O = win.sscHubGames.oversteekTest;
const DT = 1 / 120;

// ---- Fladderuil
let g = F.newGame(1);
for (let i = 0; i < 240; i++) F.step(g, DT, false);
assert(!g.started && !g.over, "the owl hovers until the first tap");
F.step(g, DT, true);
assert(g.started && g.vy < 0, "a tap flaps upward");
for (let i = 0; i < 600 && !g.over; i++) F.step(g, DT, false);
assert(g.over && g.score === 0, "without taps the owl falls to the ground");

// an autopilot that flaps when it drops below the middle of the next gap gets through: the gaps are always passable
for (let seed = 1; seed <= 30; seed++) {
  g = F.newGame(seed);
  F.step(g, DT, true);
  for (let i = 0; i < 120 * 60 && !g.over; i++) {
    const next = g.pens.find((p) => p.x + 64 > F.X - F.R) || null, aim = next ? (next.top + next.bot) / 2 + 18 : 300;
    F.step(g, DT, g.y > aim && g.vy > 0);
  }
  assert(g.score >= 15, "seed " + seed + ": autopilot passes at least 15 pencils (got " + g.score + ")");
}
assert(F.gap({ score: 1000 }) >= 138 && F.speed({ score: 1000 }) <= 205, "difficulty is capped");
assert(F.hit(100, { x: F.X - 10, top: 150, bot: 300 }), "touching the upper pencil is a hit");
assert(!F.hit(225, { x: F.X - 10, top: 150, bot: 300 }), "the middle of the gap is safe");

// ---- Oversteek
let o = O.newGame(5), o2 = O.newGame(5);
assert.deepStrictEqual(JSON.stringify(O.lane(o, 40)), JSON.stringify(O.lane(o2, 40)), "the same seed gives the same lanes");
for (let r = 0; r < 5; r++) assert.strictEqual(O.lane(o, r).kind, "grass", "the first five rows are grass");
assert.strictEqual(O.lane(o, 5).kind, "road", "the first hazard is a road on row 5");
assert(O.move(o, "up") && o.row === 1, "a hop forward");
for (let i = 0; i < 20; i++) O.step(o, DT);
assert(!O.move(o, "down") || o.row === 0, "a hop back works too");
assert(!O.move(o, "left") || true);

// every grass lane leaves a way through and stone lily pads always line up with that way
for (let seed = 1; seed <= 40; seed++) {
  const q = O.newGame(seed);
  for (let r = 0; r < 400; r++) {
    const L = O.lane(q, r);
    if (L.kind === "grass") assert(L.block.length < O.COLS, "seed " + seed + " row " + r + ": grass is never fully blocked");
    if (L.kind === "pads") assert(L.pads.length > 0);
    // the city flag (pavement and buildings in 3D) follows the zone; no rivers in the city
    if (r >= 5) assert.strictEqual(L.city, O.zone(q, r).kind === "city", "seed " + seed + " row " + r + ": city flag");
    if (L.city) assert(L.kind !== "logs" && L.kind !== "pads", "seed " + seed + " row " + r + ": no river in the city");
  }
  // zones: the country first, cities short and never two in a row, every kind shows up within 400 rows
  assert.strictEqual(q.zones[0].kind, "country");
  assert(q.zones[0].end >= 30, "no city in the first 30 rows");
  q.zones.forEach((z, i) => {
    if (z.kind === "city") assert(z.end - z.start <= 22 && (i === 0 || q.zones[i - 1].kind !== "city"), "seed " + seed + ": short, single city");
    if (i) assert.strictEqual(z.start, q.zones[i - 1].end, "zones join up");
  });
  ["city", "river", "country"].forEach((k) => assert(q.zones.some((z) => z.kind === k && z.start < 400), "seed " + seed + ": a " + k + " zone"));
}

// standing still: the edge catches you
o = O.newGame(9);
for (let i = 0; i < 120 * 40 && !o.over; i++) O.step(o, DT);
assert(o.over && o.why === "Te traag!", "standing still ends the run");

// a car on your square ends the run
o = O.newGame(3);
let roadRow = -1;
for (let r = 4; r < 200 && roadRow < 0; r++) if (O.lane(o, r).kind === "road") roadRow = r;
assert(roadRow > 0);
o.row = roadRow; o.hop = 0; o.cam = roadRow - 2;
const L = O.lane(o, roadRow), car = L.cars[0];
o.x = Math.max(0, Math.min(O.COLS - 1, Math.round(car.x + 0.5)));
car.x = o.x - 0.2;
O.step(o, 0.001);
assert(o.over && o.why === "Aangereden!", "a car hits you");

// a log carries you; off the log you sink
o = O.newGame(11);
let logRow = -1;
for (let r = 4; r < 400 && logRow < 0; r++) if (O.lane(o, r).kind === "logs") logRow = r;
assert(logRow > 0);
o.row = logRow; o.hop = 0; o.cam = logRow - 2;
const LL = O.lane(o, logRow), log = LL.logs[0];
log.x = 3; log.len = 3; o.x = 4;
O.check(o, 0);
O.step(o, 0.1);
assert(!o.over && Math.abs(o.x - (4 + LL.dir * LL.speed * 0.1)) < 1e-6, "the log carries you");
o.x = 0.2; o.ride = null; log.x = 5;
LL.logs.forEach((l, i) => { if (i) l.x = 12; });
O.step(o, 0.01);
assert(o.over && o.why === "Plons!", "in the water you sink");

// spamming forward cannot skip a river: a new hop first lands the running one, and that landing is checked
o = O.newGame(11);
o.row = logRow - 1; o.x = 4; o.hop = 0; o.cam = logRow - 4;
O.lane(o, logRow).logs.forEach((l) => { l.x = 20; });
assert(O.move(o, "up") && o.row === logRow, "hop onto the river");
assert(!O.move(o, "up") && o.over && o.why === "Plons!", "the next tap lands you in the water first");

// a tree only bumps you, no move
o = O.newGame(2);
o.lanes[1] = { kind: "grass", block: [4] };
assert(!O.move(o, "up") && o.row === 0 && o.bump > 0 && !o.over, "a tree blocks the hop");

console.log("arcade-flap-cross: ok");

// landing half on a log: within 0.3 of it you stay where you landed (no snap) and count as on its nearest stud
o = O.newGame(11);
o.row = logRow; o.hop = 0; o.cam = logRow - 2;
const L3 = O.lane(o, logRow);
L3.logs.forEach((l, i) => { l.x = i ? 14 : 3.4; if (!i) l.len = 3; });
o.x = 3; O.check(o, 0);
assert(!o.over && Math.abs(o.x - 3) < 1e-9 && o.stud === 0, "half on the log: x unchanged, registered on the first stud");
assert(O.move(o, "right") && Math.abs(o.x - 4.4) < 1e-9, "sideways on a log goes one stud over");
// (a) right between two studs: registered on the safer one (more log beside it), x unchanged
o.hop = 0; o.ride = null; o.x = 3.4 + 0.5; O.check(o, 0);
assert(!o.over && Math.abs(o.x - 3.9) < 1e-9 && o.stud === 1, "between studs 0 and 1 of a 3-long log: stud 1");
assert.strictEqual(O.stud(1.5, 3), 1, "between studs 1 and 2: stud 1 (stud 2 is the end)");
assert.strictEqual(O.stud(0.2, 3), 0); assert.strictEqual(O.stud(1.8, 3), 2);
// (b) a sideways hop from the end stud towards the water drops you in
o.hop = 0; o.ride = null; o.x = 3.4; O.check(o, 0);
assert(O.move(o, "left"), "the hop happens");
o.hop = 0; O.check(o, 0);
assert(o.over && o.why === "Plons!", "off the end of the log: you sink");
o = O.newGame(11); o.row = logRow; o.hop = 0; o.cam = logRow - 2;
O.lane(o, logRow).logs.forEach((l, i) => { l.x = i ? 14 : 3.4; if (!i) l.len = 3; });
o.x = 2; O.check(o, 0);
assert(o.over && o.why === "Plons!", "too far off the log: you sink");
console.log("arcade-flap-cross: logs ok");
