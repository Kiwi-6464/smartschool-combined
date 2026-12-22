// Student levels from the forum are untrusted: levelFromData must clamp, refuse junk and still give beatable levels. node tests/forum.js
// Also checks that database.rules.json is valid JSON and that the forum rules exist.
const fs = require("fs"), path = require("path"), assert = require("assert");
const win = { sscHubGames: {} };
new Function("window", "document", fs.readFileSync(path.join(__dirname, "..", "hub-geometry.js"), "utf8"))(win, {});
const T = win.sscHubGames.geometryTest, F = T.levelFromData;

const SAMPLE = "s6,0;s14,0;s15,0;b22,0;b23,0;s24,0;t32,9;t33,9;t34,9;b42,0;b43,0;b43,1;b44,0;b44,1;b44,2;s46,0;s47,0;s48,0;p58,0;s61,0;o66,1;s70,0;s71,0";
const good = { v: 2, o: SAMPLE, p: 2 };   // the same sample the editor's "Voorbeeld" button loads
const lv = F(good, "Test");
assert(lv && lv.custom && lv.reward === 0 && lv.name === "Test", "a normal level loads, gives no coins");
assert(lv.pits.length === 1 && lv.pits[0].w === 3, "three pit columns become one pit");
assert(lv.blocks.some((b) => b.w === 2 && b.h === 1) && lv.blocks.some((b) => b.w === 3 && b.h === 1), "block cells in a row become one block");
const tall = F({ v: 2, o: "b5,0;b5,1;b5,2;s9,0;s12,0;s15,0" }, "t");
assert(tall.blocks.length === 1 && tall.blocks[0].h === 3 && tall.blocks[0].w === 1, "block cells above each other become one tall block");
assert(T.solve(lv).ok, "the sample level is beatable");
assert.strictEqual(win.sscHubGames.geometryFromData, F, "forum.js reaches the same function");

// junk is refused, never thrown
[null, 5, {}, { v: 1, o: SAMPLE }, { v: 2 }, { v: 2, o: "" }, { v: 2, o: 5 }, { v: 2, o: "x1,1;s2,0;s3,0;s4,0" }, { v: 2, o: "s1,9;s2,0;s3,0" }, { v: 2, o: "t1,3;s2,0;s3,0" },
  { v: 2, o: "C1,0;s2,0;s3,0" }, { v: 2, o: "s999,0;s2,0;s3,0" }, { v: 2, o: "s400,0;s2,0;s3,0" }, { v: 2, o: "s1,0;;s3,0" }, { v: 2, o: "s1,0;s2,0" },
  { v: 2, o: "s1,0;s2,0;s3,0;" + "s1,1;".repeat(1600) },
  { v: 2, o: "__proto__" }, { v: 2, o: ["s1,0", "s2,0", "s3,0"] },
].forEach((d, i) => assert.strictEqual(F(d, "x"), null, "junk #" + i + " must be refused"));
assert(F({ v: 2, o: "s1,0;s1,0;s2,0;s3,0" }, "x"), "a doubled cell is ignored, not refused");
assert(F({ v: 2, o: SAMPLE, p: -7 }, "A".repeat(500)).name.length <= 40, "a long name is cut");
const prev = win.sscHubGames.geometryPreview;
assert.strictEqual(typeof prev, "function", "forum preview exists");

// rules
const rules = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "database.rules.json"), "utf8")).rules;
assert(rules.forum && rules.forum.levels && rules.forum.themes && rules.forum.themeImages && rules.forum.votes, "forum rules exist");
assert(rules.forum[".read"] && !rules[".read"], "forum is readable for signed-in users only; the root stays closed");

// the service-worker side: run background.js against a fake Realtime Database
const vm = require("vm");
const db = {};
function dbPath(url) { return decodeURIComponent(new URL(url).pathname).replace(/^\/|\.json$/g, "").split("/").filter(Boolean); }
function dbGet(parts) { let n = db; for (const k of parts) { if (n == null || typeof n !== "object") return null; n = n[k]; } return n === undefined ? null : n; }
function dbSet(parts, v) { let n = db; parts.slice(0, -1).forEach((k) => { if (typeof n[k] !== "object" || n[k] === null) n[k] = {}; n = n[k]; }); if (v === null) delete n[parts[parts.length - 1]]; else n[parts[parts.length - 1]] = v; }
let push = 0;
const fakeFetch = async (url, init) => {
  const u = String(url), res = (status, body) => ({ ok: status < 300, status, text: async () => JSON.stringify(body), json: async () => body });
  if (u.indexOf("identitytoolkit") !== -1) return res(200, { idToken: "tok", refreshToken: "ref", localId: "uid-1", expiresIn: "3600" });
  const parts = dbPath(u), body = init.body ? JSON.parse(init.body) : undefined;
  if (init.method === "GET") return res(200, dbGet(parts));
  if (init.method === "POST") { const id = "-P" + String(++push).padStart(5, "0"); dbSet(parts.concat(id), body); return res(200, { name: id }); }
  if (init.method === "PUT") { dbSet(parts, body); return res(200, body); }
  if (init.method === "DELETE") { dbSet(parts, null); return res(200, null); }
  return res(400, null);
};
const listeners = [], storage = {};
const sandbox = { console, JSON, Promise, Date, Math, Object, Array, String, Number, isFinite, setTimeout, clearTimeout, URL, encodeURIComponent, decodeURIComponent, fetch: fakeFetch,
  chrome: { runtime: { onMessage: { addListener: (f) => listeners.push(f) }, onInstalled: { addListener() {} }, lastError: null }, storage: { local: { get: (k, cb) => cb(Object.fromEntries([].concat(k).map((x) => [x, storage[x]]))), set: (o) => Object.assign(storage, o) } }, scripting: {} } };
sandbox.self = sandbox;
sandbox.importScripts = (f) => { if (f === "firebase-config.js") throw new Error("not read in tests"); vm.runInContext(fs.readFileSync(path.join(__dirname, "..", f), "utf8"), sandbox, { filename: f }); };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "background.js"), "utf8"), sandbox, { filename: "background.js" });
const send = (msg) => new Promise((resolve) => { let handled = false; listeners.forEach((l) => { if (l(msg, {}, resolve) === true) handled = true; }); if (!handled) resolve("unhandled"); });

(async () => {
  const lvl = { kind: "levels", userId: "u1", className: "5D-TWE", name: "Emma", title: "Spike party", data: good };
  let r = await send(Object.assign({ type: "ssc:forumPost" }, lvl)); assert(r.ok && r.id, "a TWE student can post a level");
  assert.strictEqual((await send(Object.assign({ type: "ssc:forumPost" }, lvl, { className: "3A" }))).error, "not_allowed", "other classes are refused");
  assert.strictEqual((await send(Object.assign({ type: "ssc:forumPost" }, lvl, { className: "5D tweede" }))).error, "not_allowed", "'tweede' is not TWE");
  assert.strictEqual((await send(Object.assign({ type: "ssc:forumPost" }, lvl, { data: { v: 2, o: "x1,1" } }))).error, "bad_level", "unknown op refused");
  const r3 = await send(Object.assign({ type: "ssc:forumPost" }, lvl, { title: "Kleuren", data: { v: 3, o: "h5,0;s10,0;s20,0;K8,2", p: 1 } }));
  assert(r3.ok && JSON.parse(dbGet(["forum", "levels", r3.id]).data).v === 3, "a v3 level (half block, colour trigger) is stored as v3");
  assert.strictEqual((await send(Object.assign({ type: "ssc:forumPost" }, lvl, { data: { v: 3, o: "s5,0;s10,0;s20,0;K8,7" } }))).error, "bad_level", "colour outside the palettes refused");
  dbSet(["forum", "levels", r3.id], null);
  const r4 = await send(Object.assign({ type: "ssc:forumPost" }, lvl, { title: "Nieuw spul", data: { v: 4, o: "m5,0;s10,0;q20,0;y30,2;X40,9;e44,3", p: 2 } }));
  assert(r4.ok && JSON.parse(dbGet(["forum", "levels", r4.id]).data).v === 4, "a level with 7.1.1 parts is stored as v4");
  const r5 = await send(Object.assign({ type: "ssc:forumPost" }, lvl, { title: "Oud", data: { v: 4, o: "s5,0;s10,0;s20,0", p: 2 } }));
  assert(r5.ok && JSON.parse(dbGet(["forum", "levels", r5.id]).data).v === 2, "a plain level is stored as v2 even when sent as v4");
  dbSet(["forum", "levels", r4.id], null); dbSet(["forum", "levels", r5.id], null);
  assert.strictEqual((await send(Object.assign({ type: "ssc:forumPost" }, lvl, { title: "x".repeat(41) }))).error, "bad_request", "long title refused");
  const stored = dbGet(["forum", "levels", r.id]);
  assert(stored.authUid === "uid-1" && stored.title === "Spike party" && typeof stored.data === "string", "the post is stored with the anonymous uid");

  // a bad record that someone wrote straight into the database never reaches a player
  dbSet(["forum", "levels", "-Pevil"], { userId: "x", name: "x", title: "evil", data: JSON.stringify({ v: 2, o: "x1,1" }), createdAt: 1, authUid: "u2" });
  let list = await send({ type: "ssc:forumList", kind: "levels" });
  assert(list.ok && list.items.length === 1 && list.items[0].title === "Spike party" && list.items[0].own === true, "list drops junk and marks my own post");

  // votes: one per install, a second click on the same side takes it back
  assert((await send({ type: "ssc:forumVote", kind: "levels", id: r.id, v: 1 })).ok, "vote up");
  list = await send({ type: "ssc:forumList", kind: "levels" }); assert(list.items[0].up === 1 && list.items[0].mine === 1, "vote counted");
  await send({ type: "ssc:forumVote", kind: "levels", id: r.id, v: -1 });
  list = await send({ type: "ssc:forumList", kind: "levels" }); assert(list.items[0].up === 0 && list.items[0].down === 1, "changing a vote replaces it");
  assert.strictEqual((await send({ type: "ssc:forumVote", kind: "levels", id: r.id, v: 5 })).error, "bad_request", "only +1/-1/0");
  assert.strictEqual((await send({ type: "ssc:forumVote", kind: "levels", id: "../x", v: 1 })).error, "bad_request", "id is checked");

  // themes: colours checked, image kept apart, starts unapproved, approve + delete
  const th = { type: "ssc:forumPost", kind: "themes", userId: "u1", className: "5D-TWE", name: "Noor", title: "Mint", colors: { bg: "#e9fff5", card: "#ffffff", text: "#0b3d2e", accent: "#17b978", border: "#bfeedd" }, image: "data:image/jpeg;base64,/9j/4AAQ" };
  assert.strictEqual((await send(Object.assign({}, th, { colors: Object.assign({}, th.colors, { bg: "red" }) }))).error, "bad_theme", "colours must be #rrggbb");
  assert.strictEqual((await send(Object.assign({}, th, { image: "data:image/svg+xml;base64,AAAA" }))).error, "bad_image", "only jpeg data URLs");
  const t = await send(th); assert(t.ok);
  assert(dbGet(["forum", "themes", t.id]).approved === false && dbGet(["forum", "themes", t.id]).hasImage === true && dbGet(["forum", "themeImages", t.id]) === th.image, "new theme is unapproved, image stored apart");
  list = await send({ type: "ssc:forumList", kind: "themes" }); assert(list.items[0].approved === false && !("image" in list.items[0]), "list carries no image");
  assert((await send({ type: "ssc:forumApprove", id: t.id })).ok && dbGet(["forum", "themes", t.id, "approved"]) === true, "approve");
  assert.strictEqual((await send({ type: "ssc:forumImage", id: t.id })).image, th.image, "image fetched on demand");
  assert((await send({ type: "ssc:forumDelete", kind: "themes", id: t.id })).ok && dbGet(["forum", "themes", t.id]) === null && dbGet(["forum", "themeImages", t.id]) === null, "delete removes post and image");
  assert.strictEqual((await send({ type: "ssc:forumList", kind: "nope" })).error, "bad_request", "kind is checked");
  console.log("forum: ok");
})().catch((e) => { console.error(e); process.exit(1); });
