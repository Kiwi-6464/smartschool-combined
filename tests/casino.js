// Plinko, Roulette, Blackjack and Mines (hub-games.js): odds, payouts and the physics that must end where the draw said. node tests/casino.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const win = { crypto: require("crypto").webcrypto };
new Function("window", "document", fs.readFileSync(path.join(__dirname, "..", "hub-games.js"), "utf8"))(win, {});
const T = win.sscHubGames.casinoTest;

// Plinko: every ball ends in the slot that was drawn, moves smoothly, never goes through a pin, and the return stays about 96 %
const p = T.plinko(800);
assert.strictEqual(p.exact, p.balls, "every ball lands in its slot");
Object.keys(p.returns).forEach((k) => assert(p.returns[k] > 0.94 && p.returns[k] < 0.98, "return of " + k + " is " + p.returns[k]));
assert(p.maxJump < 5, "no jumps (" + p.maxJump.toFixed(2) + " px in one step)");
assert(p.minGap > p.contact * 0.8, "never inside a pin (" + p.minGap.toFixed(2) + " of " + p.contact + ")");
assert(p.avgSeconds > 1.5 && p.maxSeconds < 9, "a fall takes " + p.avgSeconds.toFixed(1) + " s, at most " + p.maxSeconds.toFixed(1));
const mean = p.slots.reduce((a, n, i) => a + n * i, 0) / p.balls;
assert(Math.abs(mean - 6) < 0.3, "slots are centred (" + mean.toFixed(2) + ")");

// Roulette: the ball stays in the pocket of the drawn number and rides along with the wheel
const TAU = Math.PI * 2;
let longest = 0, landing = 99, worst = 0, late = 0, seconds = 0, knocks = 0, t0 = Date.now();
for (let n = 0; n <= 36; n++) {
  const r0 = Math.random() * TAU, s = T.rouletteTo(n, r0), last = s.a.length - 1;
  assert.strictEqual(T.WHEEL[s.pocket], n);
  let off = (s.a[last] - r0 - T.rotorAt(last / T.RL.HZ) - (s.pocket * TAU) / 37) % TAU;
  if (off > Math.PI) off -= TAU; if (off < -Math.PI) off += TAU;
  assert(Math.abs(off) < (TAU / 37) * 0.2, "ball rests in the middle of its pocket (" + off + ")");
  assert(Math.abs(s.r[last] - T.RL.POCKET) < 0.02 && s.z[last] === 0, "ball lies down in the pocket ring");
  for (let i = 1; i <= last; i++) worst = Math.max(worst, Math.abs(s.r[i] - s.r[i - 1]), Math.abs(s.a[i] - s.a[i - 1]));
  // seen from the wheel the ball never jumps, and it comes to rest instead of being put in its place
  const rel = (i) => s.a[i] - r0 - T.rotorAt(i / T.RL.HZ);
  for (let i = last - 2.5 * T.RL.HZ; i <= last; i++) late = Math.max(late, Math.abs(rel(i) - rel(i - 1)));
  assert(Math.abs(off) < 0.002 && Math.abs(rel(last) - rel(last - 24)) < 0.002, "ball lies still at the end");
  seconds += last / T.RL.HZ / 37; knocks += s.hits.filter((x) => x[1] === "fret").length / 37;
  landing = Math.min(landing, (last - s.r.findIndex((x) => x < 0.9)) / T.RL.HZ);
  longest = Math.max(longest, last / T.RL.HZ);
}
assert(late < 0.03, "no snap into the pocket (" + late.toFixed(4) + " in one step)");
assert(worst < 0.06, "no jumps in the track (" + worst.toFixed(3) + ")");
// no matter what: the way from the track to lying still takes its time, so you can follow it
assert(landing > 3, "the ball lands too fast (" + landing.toFixed(1) + " s)");
assert(longest < 17, "a spin takes at most " + longest.toFixed(1) + " s");
assert((Date.now() - t0) / 37 < 150, "finding a spin takes " + ((Date.now() - t0) / 37).toFixed(0) + " ms");
// payouts, stake included; every bet has the same house edge of 1/37
assert.strictEqual(T.roulettePay({ n17: 10 }, 17), 360);
assert.strictEqual(T.roulettePay({ "n17-20": 10 }, 20), 180);
assert.strictEqual(T.roulettePay({ "n16-17-19-20": 10 }, 16), 90);
assert.strictEqual(T.roulettePay({ red: 10, d1: 10, c1: 10 }, 1), 20 + 30 + 30);
assert.strictEqual(T.roulettePay({ red: 10, even: 10, lo: 10, c3: 10 }, 0), 0);
["n5", "n5-8", "n1-2-4-5", "red", "black", "even", "odd", "lo", "hi", "d1", "d2", "d3", "c1", "c2", "c3"].forEach((id) => {
  let sum = 0; for (let n = 0; n <= 36; n++) sum += T.roulettePay({ [id]: 36 }, n);
  assert.strictEqual(sum, 36 * 36, id + " pays 36/37 back");
});

// Blackjack
const c = (s) => s.split(" ").map((r) => ({ rank: r, suit: "♠" }));
assert.strictEqual(T.handTotal(c("A A 9")).total, 21);
assert.strictEqual(T.handTotal(c("K Q A A")).total, 22);
const bj = (a, d, split) => { const r = T.bjSettle(c(a), 10, c(d), split); return r.kind + " " + r.back; };
assert.strictEqual(bj("A K", "9 9"), "blackjack 25");
assert.strictEqual(bj("A K", "A Q"), "push 10");
assert.strictEqual(bj("A K", "9 9", true), "win 20", "21 after a split is a normal win");
assert.strictEqual(bj("7 7 7", "A K"), "lose 0", "blackjack beats 21");
assert.strictEqual(bj("K 6 9", "K 6 9"), "lose 0", "over 21 loses even when the bank is over too");
assert.strictEqual(bj("K 2", "K 6 9"), "win 20");
assert.strictEqual(bj("K 8", "K 8"), "push 10");
assert.strictEqual(new Set(T.newDeck().map((x) => x.rank + x.suit)).size, 52);

// Mines: the multiplier is 97 % of the fair one
assert(Math.abs(T.mineMultiplier(3, 1) - 0.97 * 25 / 22) < 1e-9);
assert(Math.abs(T.mineMultiplier(24, 1) - 24.25) < 1e-9);
console.log("casino: ok (plinko " + p.avgSeconds.toFixed(1) + " s, roulette " + seconds.toFixed(1) + " s, at most " + longest.toFixed(1) + " s, " + knocks.toFixed(1) + " fret hits)");
