// Puzzle games (puzzles/*.js): Wordle marks + word list + hard mode, Krillion judging, Farflung map hits + grades,
// Perceptle scoring, Fermi number input + calculator, and the data files. node tests/puzzles.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const dir = path.join(__dirname, "..", "puzzles");
// a tiny Path2D stand-in: the map code builds paths, the tests only need the numbers
class Path2D { moveTo() {} lineTo() {} closePath() {} rect() {} addPath() {} }
const win = { sscHubGames: {} };
for (const f of ["kit", "words", "wordle", "krillion-data", "krillion", "world", "farflung-data", "farflung", "perceptle", "fermi-data", "fermi"]) {
  new Function("window", "document", "Path2D", fs.readFileSync(path.join(dir, f + ".js"), "utf8"))(win, {}, Path2D);
}
const G = win.sscHubGames;
for (const id of ["wordle", "krillion", "farflung", "perceptle", "fermi"]) assert.strictEqual(typeof G[id], "function", id + " exists");

/* Wordle */
const W = G.wordleTest;
assert.strictEqual(W.mark("water", "water"), "ggggg");
assert.strictEqual(W.mark("speed", "abide"), "xxyxy");   // one e in the answer: only the first e is yellow
assert.strictEqual(W.mark("llama", "hello"), "yyxxx");
assert.strictEqual(W.mark("eerie", "there"), "yxyxg");
assert.strictEqual(W.mark("geese", "eagle"), "yyxxg");
assert.strictEqual(W.points(1, true), 100);
assert.strictEqual(W.points(6, true), 20);
assert.strictEqual(W.points(6, false), 0);
assert.strictEqual(W.hardError("xxxxx", [{ word: "water", mark: "gxxyx" }]), "1e letter moet een W zijn");
assert.strictEqual(W.hardError("wxxxx", [{ word: "water", mark: "gxxyx" }]), "Gebruik de letter E");
assert.strictEqual(W.hardError("wexxx", [{ word: "water", mark: "gxxyx" }]), "");
const s1 = W.stats(null, 3, true), s2 = W.stats(s1, 0, false);
assert.deepStrictEqual([s1.played, s1.won, s1.streak, s1.dist[2]], [1, 1, 1, 1]);
assert.deepStrictEqual([s2.played, s2.won, s2.streak, s2.maxStreak], [2, 1, 0, 1]);
for (const lang of ["nl", "en"]) {
  const L = W.wordList(lang);
  assert(L.answers.length > 500, lang + " answers");
  assert(L.valid.size > 5000, lang + " guesses");
  L.answers.forEach((w) => { assert(/^[a-z]{5}$/.test(w), lang + " bad answer " + w); assert(L.valid.has(w)); });
  assert.strictEqual(new Set(L.answers).size, L.answers.length, lang + " duplicate answers");
}
assert(W.wordList("nl").valid.has("fiets") && !W.wordList("nl").valid.has("xxxxx") && !W.wordList("nl").valid.has("kaarx"));
assert(W.wordList("en").valid.has("zebra") && !W.wordList("en").valid.has("qzxjv"));

/* Krillion */
const K = G.krillionTest, KP = win.sscKrillionPrompts;
const kaas = KP.find((p) => p.q === "Noem een kaassoort");
assert.deepStrictEqual(K.judge(kaas, "Gouda"), { kind: "hit", t: "p", name: "gouda" });
assert.strictEqual(K.judge(kaas, "wensleydale kaas").t, "d");          // the prompt word is ignored
assert.strictEqual(K.judge(kaas, "kaas").t, "x");                      // the prompt word itself: Te slim
assert.strictEqual(K.judge(kaas, "wensledale").kind, "typo");          // a near miss must be confirmed
assert.strictEqual(K.judge(kaas, "wensledale").name, "wensleydale");
assert.strictEqual(K.judge(kaas, "auto").kind, "none");                // not on the list: rejected, not 0 points
assert.strictEqual(K.judge(kaas, "   ").kind, "empty");
assert.strictEqual(K.judge(kaas, "de").kind, "none");              // only filler words: rejected
assert.strictEqual(K.judge(kaas, "een").kind, "none");
assert.strictEqual(K.judge(kaas, "de kaas").t, "x");
const fruit = KP.find((p) => p.q === "Noem een fruitsoort");
assert.strictEqual(K.judge(fruit, "aardbeien").name, "aardbei");
assert.strictEqual(K.judge(fruit, "appels").name, "appel");
assert.strictEqual(K.judge(fruit, "Sinaasappel").t, "s");
assert.strictEqual(K.rating(150), "p"); assert.strictEqual(K.rating(151), "s"); assert.strictEqual(K.rating(351), "d"); assert.strictEqual(K.rating(450), "k");
assert.strictEqual(K.dist("ab", "ba"), 1);
// every prompt: no key in two tiers, every tier has entries
KP.forEach((p) => {
  const I = K.index(p);
  assert(I.list.length >= 10, p.q + " has enough answers");   // closed sets like the 10 provinces are small
  assert(String(p.p || "").trim(), p.q + " has Plankton answers");
});
assert(KP.length >= 40);

/* Farflung */
const F = G.farflungTest, merc = (lat) => 180 / Math.PI * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
const at = (lon, lat) => { const f = F.hit(lon, merc(lat), 0.2); return f ? f.sov : ""; };
assert.strictEqual(at(4.4, 50.8), "BEL");
assert.strictEqual(at(-42, 72), "DNK");     // Greenland counts for Denmark
assert.strictEqual(at(-69, 12.15), "NLD");  // Curaçao counts for the Netherlands
assert.strictEqual(at(7.42, 43.74), "MCO");
assert.strictEqual(at(12.45, 43.94), "SMR");
assert.strictEqual(at(179.2, -8.52), "TUV");
assert.strictEqual(at(-30, 0), "");          // the Atlantic
const euro = win.sscFarflungTopics.find((t) => t.id === "euro");
assert.strictEqual(F.grade(euro, "BEL").km, 40);
assert.strictEqual(F.grade(euro, "MNE").km, 100);
assert.strictEqual(F.grade(euro, "SWE").km, 0);
assert.strictEqual(F.grade(euro, "").km, 0);
assert.strictEqual(F.zone(99)[1], "Het Woud"); assert.strictEqual(F.zone(100)[1], "De Vlakte"); assert.strictEqual(F.zone(430)[1], "De Rand");
const picked = F.pickTopics(win.sscFarflungTopics, ["euro", "eu", "nato", "nuke", "ussr"]);
assert.strictEqual(picked.length, 5);
assert(picked.every((t) => ["euro", "eu", "nato", "nuke", "ussr"].indexOf(t.id) < 0), "recent topics are held back");
const names = win.sscWorld.names;
win.sscFarflungTopics.forEach((t) => {
  const seen = new Set();
  ["c", "u", "r", "e", "f"].forEach((k) => String(t[k] || "").split(" ").filter(Boolean).forEach((a3) => {
    assert(names[a3], t.id + ": unknown code " + a3);
    assert(!seen.has(a3), t.id + ": " + a3 + " twice");
    seen.add(a3);
  }));
});

/* Perceptle */
const PC = G.perceptleTest;
assert.strictEqual(PC.SCORE.count(50, 50), 100);
assert.strictEqual(PC.SCORE.count(45, 50), 78);    // 10% off: a little over 2 points per 1%
assert.strictEqual(PC.SCORE.track(3), 100);        // the first 3 px are free
assert.strictEqual(PC.SCORE.track(13), 93);
assert.strictEqual(PC.SCORE.angle(3), 70);
assert.strictEqual(PC.SCORE.split(5), 85);
assert.strictEqual(PC.angDiff(359, 2), 3);
assert.deepStrictEqual(["S", "A", "B", "C", "D", "F"], [95, 85, 75, 65, 45, 10].map(PC.letter));
for (let i = 0; i < 500; i++) {
  const a = PC.targetAngle();
  assert(a >= 15 && a <= 345 && [0, 90, 180, 270, 360].every((x) => Math.abs(a - x) > 6), "angle " + a);
  const fr = PC.fraction();
  assert(fr[1] >= 3 && fr[1] <= 12 && fr[0] >= 1 && fr[0] < fr[1]);
}
assert.deepStrictEqual(PC.tempoStats([0, 500, 1000, 1500], 500), { drift: 0, jitter: 0 });
assert.strictEqual(Math.round(PC.tempoStats([0, 520, 1040], 500).drift), 20);

/* Fermi */
const FM = G.fermiTest;
const cases = { "25000": 25000, "2,5 mln": 2.5e6, "2.5m": 2.5e6, "3 miljard": 3e9, "4e9": 4e9, "25k": 25000, "1.500.000": 1.5e6, "1,5": 1.5, "1.500": 1500, "3bn": 3e9, "12 biljoen": 12e12, "25 000": 25000, "1,200,000": 1.2e6 };
for (const [k, v] of Object.entries(cases)) assert.strictEqual(FM.parseGuess(k), v, k);
["abc", "0", "", "-5", "12 apen"].forEach((k) => assert(isNaN(FM.parseGuess(k)), "rejects " + k));
assert.strictEqual(FM.factor(50, 100), 2);
assert.strictEqual(FM.factor(200, 100), 2);
assert.strictEqual(Math.round(FM.geoMean([1, 10, 100])), 10);
assert.deepStrictEqual([FM.points(1), FM.points(10), FM.points(1000)], [100, 67, 0]);
assert.strictEqual(FM.verdict(1.2), "Zo goed als exact!");
assert.strictEqual(FM.verdict(9), "Juiste grootteorde");
assert.strictEqual(FM.calc("2*(3+4)"), 14);
assert.strictEqual(FM.calc("50%*200"), 100);
assert.strictEqual(FM.calc("1,5*2"), 3);
assert(isNaN(FM.calc("2(")) && isNaN(FM.calc("alert(1)")));
win.sscFermiQuestions.forEach((q) => { assert.strictEqual(q.length, 5); assert(q[3] > 0, q[1]); assert(q[4].length > 20, q[1]); });

console.log("puzzles: ok");
