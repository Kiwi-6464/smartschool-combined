// Penalties: the tamper evidence in admin.js, the penalty in the league table (league.js) and the rules for penalties/economies. node tests/penalty.js
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const dir = path.join(__dirname, "..");
const adm = fs.readFileSync(path.join(dir, "admin.js"), "utf8");
const tamper = new Function(adm.slice(adm.indexOf("var SCRIPT_PEAK"), adm.indexOf("/* tamper:end */")) + "; return tamper;")();
assert.strictEqual(tamper({ coins: 900, peak: 1000 }), "", "a normal balance is fine");
assert.strictEqual(tamper({ coins: 9000, peak: 1000 }), "", "only the coin script is looked for now (balance above peak is no longer flagged)");
assert.strictEqual(tamper({ coins: 5e6, peak: 9e11 }), "", "a big but reachable peak is fine");
assert.strictEqual(tamper({ coins: 1e15, peak: 1e15, unlimited: 1 }), "", "unlimited is never flagged");
assert(tamper({ coins: 5e6, peak: 1e15 }), "an old version filled by the script: peak 1e15 is flagged");
assert.strictEqual(tamper({ coins: 1e15, peak: 1e15, adminSetAt: 5 }), "", "coins the owner gave raise the peak: not flagged");
assert(/munten-script/.test(tamper({ coins: 1e15, peak: 1e15, adminSetAt: 5, cheatAt: 9, cheatSum: 1e15 })), "a script mark still counts after an owner edit");
assert(/munten-script/.test(tamper({ coins: 1000, peak: 1000, cheatAt: Date.now(), cheatSum: 1e15 })), "the mark of 7.1.0+ is flagged");
assert.strictEqual(tamper({ coins: 1e15, peak: 1e15, unlimited: 1, cheatAt: 5 }), "", "unlimited wins over a mark");

const ctx = { globalThis: null, Date, Number, Object, String, Math };
ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(dir, "league.js"), "utf8"), ctx);
const L = ctx.sscLeague;
const members = { a: { displayName: "A" }, b: { displayName: "B" } };
const matches = { "2026-W01": { matches: { m1: { user1: "a", user2: "b", score1: 5, score2: 1 } } } };
let rows = L.standings(members, matches, {});
assert.strictEqual(rows[0].userId, "a"); assert.strictEqual(rows[0].points, 3);
rows = L.standings(members, matches, { a: { points: 4 } });
assert.strictEqual(rows[0].userId, "b", "a penalty can drop a player in the table");
assert.strictEqual(rows.find((r) => r.userId === "a").points, -1); assert.strictEqual(rows.find((r) => r.userId === "a").penalty, 4);
assert.strictEqual(L.standings(members, matches, { a: { points: -9 } }).find((r) => r.userId === "a").points, 3, "a negative or nonsense penalty is ignored");

const rules = JSON.parse(fs.readFileSync(path.join(dir, "database.rules.json"), "utf8")).rules;
assert(rules.economies[".read"].includes("admins"), "only an admin may list all economies");
assert(rules.leagues.$class.penalties.$userId[".write"].includes("admins"), "only an admin may write a penalty");
console.log("penalty ok");
