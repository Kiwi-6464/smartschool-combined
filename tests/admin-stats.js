// The install counter and the admin overview: the daily ping writes only { first, last, v }, the switch removes it, the numbers add up.
// node tests/admin-stats.js
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const dir = path.join(__dirname, "..");

const db = {};
function dbPath(url) { return decodeURIComponent(new URL(url).pathname).replace(/^\/|\.json$/g, "").split("/").filter(Boolean); }
let econGets = 0;
function dbGet(parts) { let n = db; for (const k of parts) { if (n == null || typeof n !== "object") return null; n = n[k]; } return n === undefined ? null : n; }
function dbSet(parts, v) { let n = db; parts.slice(0, -1).forEach((k) => { if (typeof n[k] !== "object" || n[k] === null) n[k] = {}; n = n[k]; }); if (v === null) delete n[parts[parts.length - 1]]; else n[parts[parts.length - 1]] = v; }
const fakeFetch = async (url, init) => {
  const u = String(url), res = (status, body) => ({ ok: status < 300, status, text: async () => JSON.stringify(body), json: async () => body });
  if (u.indexOf("identitytoolkit") !== -1) return res(200, { idToken: "tok", refreshToken: "ref", localId: "uid-1", expiresIn: "3600" });
  const parts = dbPath(u), body = init && init.body ? JSON.parse(init.body) : undefined, m = (init && init.method) || "GET";
  if (m === "GET") { if (parts.length === 1 && parts[0] === "economies") econGets++; return res(200, dbGet(parts)); }
  if (m === "PUT") { dbSet(parts, body); return res(200, body); }
  if (m === "DELETE") { dbSet(parts, null); return res(200, null); }
  return res(400, null);
};
const listeners = [], storage = {}, changed = [], installed = [];
const sandbox = { console, JSON, Promise, Date, Math, Object, Array, String, Number, isFinite, setTimeout, clearTimeout, URL, encodeURIComponent, decodeURIComponent, fetch: fakeFetch,
  chrome: { runtime: { onMessage: { addListener: (f) => listeners.push(f) }, onInstalled: { addListener: (f) => installed.push(f) }, getManifest: () => ({ version: "9.9.9" }), lastError: null },
    storage: { local: { get: (k, cb) => cb(Object.fromEntries([].concat(k).map((x) => [x, storage[x]]))), set: (o) => Object.assign(storage, o) }, onChanged: { addListener: (f) => changed.push(f) } }, scripting: {} } };
sandbox.self = sandbox;
sandbox.importScripts = (f) => { if (f === "firebase-config.js") throw new Error("not read in tests"); vm.runInContext(fs.readFileSync(path.join(dir, f), "utf8"), sandbox, { filename: f }); };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(dir, "background.js"), "utf8"), sandbox, { filename: "background.js" });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function send(msg) { return new Promise((resolve) => { listeners.forEach((f) => f(msg, {}, resolve)); }); }

// the rule: only an admin reads the list, each install writes only its own record and only these three fields
const rules = JSON.parse(fs.readFileSync(path.join(dir, "database.rules.json"), "utf8")).rules;
assert(/admins/.test(rules.installs[".read"]) && /\$uid === auth\.uid/.test(rules.installs.$uid[".write"]) && rules.installs.$uid.$other[".validate"] === false, "installs rules");

// pure numbers
const now = new Date(2026, 11, 3, 12).getTime(), day = 864e5;
const st = sandbox.adminStatsFrom({
  a: { first: now - 1000, last: now, v: "7.1.3", fresh: true },
  b: { first: now - 3 * day, last: now - 2 * day, v: "7.1.2", fresh: true },
  c: { first: now - 40 * day, last: now - 20 * day, v: "7.1.2" },
  d: { first: now - 2000, last: now - 90 * day, v: "<b>" },   // first counted today but not a fresh install: not new
  e: "junk",
}, {
  u1: { coins: 5, updatedAt: now, cls: "5D-TWE" }, u2: { coins: 9, updatedAt: now - 3 * day, cls: "5D-TWE" },
  u3: { coins: 1, updatedAt: now - 30 * day, cls: "", cheatAt: 5 }, u4: { coins: 1e15, unlimited: 1, cheatAt: 5, updatedAt: 0 },
}, now);
assert.deepStrictEqual([st.installs.total, st.installs.today, st.installs.week, st.installs.month, st.installs.newToday, st.installs.newWeek], [4, 1, 2, 3, 1, 2], "install counts");
assert.strictEqual(st.installs.perDay.length, 14); assert.strictEqual(st.installs.perDay[13], 1, "today's new install is the last bar"); assert.strictEqual(st.installs.perDay[10], 1, "three days ago");
assert.strictEqual(JSON.stringify(st.installs.versions), JSON.stringify({ "7.1.3": 1, "7.1.2": 2, "?": 1 }), "versions (junk becomes ?)");
assert.deepStrictEqual([st.users.total, st.users.today, st.users.week, st.users.withCls, st.users.classes, st.users.cheat], [4, 1, 2, 2, 1, 1], "user counts (unlimited is no cheat)");
assert.strictEqual(sandbox.adminStatsFrom(null, {}, now).installs, null, "no install list (rules not deployed): null, not zeros");
// a whole top-bar text saved as the class by an older version is no class; a class code inside it is kept
assert.deepStrictEqual(["5D-TWE", "Doneer Emiel Kestes profielinstellingen", "Doneer X Profielinstellingen 5D-TWE", "Klas onbekend", ""].map(sandbox.tidyClass), ["5D-TWE", "", "5D-TWE", "Klas onbekend", ""], "tidyClass");
assert.strictEqual(sandbox.adminStatsFrom({}, { a: { cls: "Doneer Emiel Kestes profielinstellingen" }, b: { cls: "5D-TWE" } }, now).users.classes, 1, "a top-bar text is not a class");

(async () => {
  await wait(30);
  // the startup ping: one record with only first, last and v
  const rec = dbGet(["installs", "uid-1"]);
  assert(rec && rec.v === "9.9.9" && typeof rec.first === "number" && typeof rec.last === "number", "the ping writes the record");
  assert.strictEqual(Object.keys(rec).sort().join(), "first,last,v", "nothing but first, last and v");
  assert.strictEqual(storage.sscInstallPing.day, new Date().toISOString().slice(0, 10), "remembers the day");
  // the same day: no second write
  dbSet(["installs", "uid-1", "last"], 1);
  sandbox.installPing(); await wait(30);
  assert.strictEqual(dbGet(["installs", "uid-1", "last"]), 1, "once a day only");
  // the switch off: the record is removed
  storage.sscSettings = { usageCount: false };
  changed.forEach((f) => f({ sscSettings: {} }, "local")); await wait(30);
  assert.strictEqual(dbGet(["installs", "uid-1"]), null, "switching off removes the record");
  // a real install (Edge: reason "install") is written as fresh, with the install time; an update is not
  storage.sscSettings = {}; delete storage.sscInstallPing; dbSet(["installs", "uid-1"], null);
  installed[0]({ reason: "update" }); await wait(30);
  assert.strictEqual(dbGet(["installs", "uid-1", "fresh"]), null, "an update is not a new install");
  storage.sscInstallPing = { first: dbGet(["installs", "uid-1", "first"]) }; dbSet(["installs", "uid-1"], null);
  const t0 = Date.now();
  delete storage.sscInstallPing; installed[0]({ reason: "install" }); await wait(60);
  const fr = dbGet(["installs", "uid-1"]);
  assert(fr && fr.fresh === true && fr.first >= t0 && Object.keys(fr).sort().join() === "first,fresh,last,v", "a fresh install is written with fresh: true: " + JSON.stringify(fr));
  dbSet(["installs", "uid-1", "last"], 1); storage.sscInstallPing.day = "2000-01-01"; sandbox.installPing(); await wait(60);
  assert.strictEqual(dbGet(["installs", "uid-1", "fresh"]), true, "the daily ping keeps the fresh mark");
  assert.strictEqual(dbGet(["installs", "uid-1", "first"]), fr.first, "and the install time");
  dbSet(["installs", "uid-1"], null);
  // the whole economies list is downloaded once for the three requests the board makes when it opens; a write or "fresh" asks again
  econGets = 0;
  await Promise.all([send({ type: "ssc:economyList" }), send({ type: "ssc:adminClasses" }), send({ type: "ssc:adminStats" })]);
  assert.strictEqual(econGets, 1, "one download of economies for three requests, got " + econGets);
  await send({ type: "ssc:economyList" }); assert.strictEqual(econGets, 1, "and the next one within 8 seconds shares it too");
  await send({ type: "ssc:economyList", fresh: true }); assert.strictEqual(econGets, 2, "fresh asks again");
  await sandbox.rtdbRequest("PUT", ["economies", "u9"], { coins: 1 });
  await send({ type: "ssc:economyList" }); assert.strictEqual(econGets, 3, "a write to economies clears the shared copy");
  // the admin message
  dbSet(["economies", "u1"], { coins: 5, updatedAt: Date.now(), cls: "5D-TWE" });
  dbSet(["installs", "x"], { first: Date.now(), last: Date.now(), v: "7.1.3" });
  const r = await send({ type: "ssc:adminStats" });
  assert(r.ok && r.installs.total === 1 && r.users.total === 1 && r.installsError === "", "the overview message");
  console.log("admin-stats: ok");
})().catch((e) => { console.error(e); process.exit(1); });
