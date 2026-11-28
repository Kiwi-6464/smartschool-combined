// Puzzle games (puzzles/*.js): Wordle marks + word list + hard mode. node tests/puzzles.js
// (Krillion, Farflung, Perceptle and Fermi were moved to extension/archive in 7.0.0, with their tests.)
const fs = require("fs"), path = require("path"), assert = require("assert");
const dir = path.join(__dirname, "..", "puzzles");
// a tiny Path2D stand-in: the map code builds paths, the tests only need the numbers
class Path2D { moveTo() {} lineTo() {} closePath() {} rect() {} addPath() {} }
const win = { sscHubGames: {} };
for (const f of ["kit", "words", "wordle"]) {
  new Function("window", "document", "Path2D", fs.readFileSync(path.join(dir, f + ".js"), "utf8"))(win, {}, Path2D);
}
const G = win.sscHubGames;
for (const id of ["wordle"]) assert.strictEqual(typeof G[id], "function", id + " exists");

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

console.log("puzzles: ok");
