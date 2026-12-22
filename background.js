/**
 * Smartschool Combined — service worker.
 *
 * Fetches grades on behalf of the content script. The service worker has no
 * page origin of its own, so the school's origin is taken from the sender.
 */
"use strict";

var PAGE_SIZE = 50;

function originFromSender(sender) {
  if (sender && sender.tab && sender.tab.url) {
    try {
      return new URL(sender.tab.url).origin;
    } catch (e) {
      /* fall through */
    }
  }
  if (sender && sender.origin && /^https:\/\//.test(sender.origin)) return sender.origin;
  return null;
}

function fetchPage(origin, n) {
  var url =
    origin + "/results/api/v1/evaluations/?pageNumber=" + n + "&itemsOnPage=" + PAGE_SIZE;
  return fetch(url, {
    credentials: "include",
    headers: { Accept: "application/json" },
  }).then(function (r) {
    if (!r.ok) throw new Error("HTTP " + r.status + " on page " + n);
    return r.json();
  });
}

/*
 * Pages come in waves of four requests at once instead of one after the other
 * (a student with 150+ grades used to wait for 4+ round trips in a row). A page
 * past the end may answer with an error: that is only ignored when an earlier
 * page of the same wave was already short, i.e. the list really ended there.
 */
function paginate(fetchPage) {
  var WAVE = 4;
  var all = [];
  function wave(start, size) {
    var jobs = [];
    for (var i = 0; i < size; i++) {
      jobs.push(fetchPage(start + i).then(function (rows) { return { rows: rows }; }, function (err) { return { err: err }; }));
    }
    return Promise.all(jobs).then(function (pages) {
      for (var j = 0; j < pages.length; j++) {
        if (pages[j].err) throw pages[j].err; // every earlier page was full, so this one should exist
        var rows = Array.isArray(pages[j].rows) ? pages[j].rows : [];
        all = all.concat(rows);
        if (rows.length < PAGE_SIZE) return all;
      }
      return wave(start + size, WAVE);
    });
  }
  return wave(1, 1); // most students fit on page 1: do not spend 3 more requests on them
}

function fetchAll(origin) {
  return paginate(function (n) {
    return fetchPage(origin, n);
  });
}

/* ---------- online league (Realtime Database REST, no SDK) ---------- */

// A fork has no firebase-config.js (it is git-ignored): fall back to the dummy example
// so the worker still registers. The online league then fails with a normal network error.
try {
  importScripts("firebase-config.js");
} catch (e) {
  importScripts("firebase-config.example.js");
}
importScripts("league.js");

// Every path is <databaseURL>/<path>.json; bodies are plain JSON.
var RTDB_BASE = self.sscFirebaseConfig.databaseURL.replace(/\/+$/, "");

/**
 * Everything in a league message comes from a content script, i.e. from a
 * web page's process. Checked here before it goes into a URL or the
 * database: ids and class names become path keys, and a Realtime Database
 * key may not contain . $ # [ ] / (or control characters), so those are
 * refused; lengths are bounded; the team code is Base64 and capped.
 */
var RTDB_KEY_FORBIDDEN = /[.$#\[\]\/\\\u0000-\u001f\u007f]/;
var ID_RX = /^[A-Za-z0-9_-]{1,80}$/;

/** A stored class as the admin board shows it. Older versions sometimes saved a whole top-bar text ("Doneer <name> Profielinstellingen")
    as the class: only a class code in it is kept, otherwise it counts as no class (the student's next sync stores the right one). */
function tidyClass(n) {
  n = typeof n === "string" ? n.trim().slice(0, 40) : "";
  if (n.length <= 16 && !/\s\S+\s/.test(n)) return n;
  var m = n.match(/\b\d\s*[A-Za-z]{1,2}\s*-\s*[A-Za-z]{2,6}\b/);
  return m ? m[0].replace(/\s+/g, "").toUpperCase() : "";
}

function validClassName(className) {
  return typeof className === "string" && !!className && className.length <= 40 && !RTDB_KEY_FORBIDDEN.test(className);
}

function cleanLeagueInput(msg) {
  var userId = typeof msg.userId === "string" ? msg.userId.trim() : "";
  var className = typeof msg.className === "string" ? msg.className.trim() : "";
  var displayName = typeof msg.displayName === "string" ? msg.displayName.trim() : "";
  var teamData = typeof msg.teamData === "string" ? msg.teamData.trim() : "";
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(userId)) return { error: "bad_user" };
  if (!validClassName(className)) return { error: "bad_class" };
  if (!self.sscLeague.classAllowed(className)) return { error: "not_allowed" };
  if (!teamData || teamData.length > 8000 || !/^[A-Za-z0-9+/=]+$/.test(teamData)) return { error: "bad_team" };
  return {
    userId: userId,
    className: className,
    displayName: (displayName || "Speler").slice(0, 40),
    teamData: teamData,
  };
}

/* ---------- anonymous sign-in (Firebase Auth REST, no SDK) ---------- */

/**
 * The database rules need to know WHO writes, and the Smartschool id alone
 * proves nothing (any request can claim any id). So every browser signs in
 * to Firebase anonymously once and keeps that account: its uid is stored on
 * the member node it creates, and the rules only let that same uid change
 * the node again. The TI-84 programs may only be written by the uid stored
 * on the host's member node.
 *
 * Needs "Anonymous" switched on under Authentication → Sign-in method. Until
 * it is, sign-in fails and requests go out without a token, which still
 * works while the database is in test mode.
 */
var AUTH_KEY = "sscFirebaseAuth";
var API_KEY = self.sscFirebaseConfig.apiKey;
var authCache = null;
var authPending = null;
var authRetryAt = 0;
var authLastError = "";   // why the last sign-in failed (a Google error code such as TOO_MANY_ATTEMPTS_TRY_LATER, or "Failed to fetch"), shown by the forum

function authFrom(d) {
  return {
    uid: d.localId || d.user_id,
    idToken: d.idToken || d.id_token,
    refreshToken: d.refreshToken || d.refresh_token,
    expiresAt: Date.now() + (Number(d.expiresIn || d.expires_in) || 3600) * 1000,
  };
}

function authPost(url, contentType, body) {
  return fetch(url, { method: "POST", headers: { "Content-Type": contentType }, body: body }).then(function (r) {
    return r.json().catch(function () {
      return {};
    }).then(function (d) {
      if (r.ok && (d.idToken || d.id_token)) return authFrom(d);
      var code = (d && d.error && d.error.message) || "HTTP " + r.status;
      var err = new Error(code);
      // A refresh token that is gone for good; anything else (offline, 5xx)
      // must NOT create a new account, or the old member node is lost.
      err.dead = /TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|USER_NOT_FOUND|USER_DISABLED/.test(code);
      throw err;
    });
  });
}

function signUpAnonymous() {
  return authPost(
    "https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=" + API_KEY,
    "application/json",
    JSON.stringify({ returnSecureToken: true })
  );
}

function refreshAuth(saved) {
  return authPost(
    "https://securetoken.googleapis.com/v1/token?key=" + API_KEY,
    "application/x-www-form-urlencoded",
    "grant_type=refresh_token&refresh_token=" + encodeURIComponent(saved.refreshToken)
  );
}

/** Resolves { uid, idToken } or null (sign-in unavailable right now). */
/** `force`: ignore the cached token and the 5-minute pause, and get a new one (the server refused the old one). */
function authToken(force) {
  if (!force && authCache && authCache.expiresAt - Date.now() > 60000) return Promise.resolve(authCache);
  if (!force && Date.now() < authRetryAt) return Promise.resolve(null);
  if (authPending) return authPending;

  authPending = new Promise(function (resolve) {
    chrome.storage.local.get([AUTH_KEY], function (res) {
      resolve((res && res[AUTH_KEY]) || null);
    });
  })
    .then(function (saved) {
      if (!force && saved && saved.idToken && saved.expiresAt - Date.now() > 60000) return saved;
      if (saved && saved.refreshToken) {
        return refreshAuth(saved).catch(function (e) {
          if (e.dead) return signUpAnonymous();
          throw e;
        });
      }
      return signUpAnonymous();
    })
    .then(function (auth) {
      authCache = auth;
      authLastError = "";
      var payload = {};
      payload[AUTH_KEY] = auth;
      chrome.storage.local.set(payload);
      return auth;
    })
    .catch(function (e) {
      console.warn("[SSC] Firebase-aanmelding mislukt (" + e.message + "). Staat 'Anonymous' aan onder Authentication → Sign-in method?");
      authLastError = String((e && e.message) || "").replace(/[^A-Za-z0-9 _:.\-]/g, "").slice(0, 60);
      authRetryAt = Date.now() + 5 * 60 * 1000;
      return null;
    })
    .then(function (auth) {
      authPending = null;
      return auth;
    });
  return authPending;
}

/** For something the user just asked for (post, vote): a sign-in that failed a moment ago (5 minute pause) is tried again once, now. */
function authForAction() {
  return authToken().then(function (auth) { return auth || authToken(true); });
}

function rtdbUrl(path, auth) {
  return RTDB_BASE + "/" + path.map(encodeURIComponent).join("/") + ".json" +
    (auth && auth.idToken ? "?auth=" + encodeURIComponent(auth.idToken) : "");
}

/**
 * The admin board asks for the whole economies list from three places at once (class list, student list, overview). One shared download,
 * kept for 8 seconds; a write to economies clears it, and `fresh` skips it (the refresh buttons). Failures are never kept.
 */
var econCache = null;
function economiesNow(fresh) {
  if (!fresh && econCache && Date.now() - econCache.at < 8000) return econCache.p;
  var p = rtdbRequest("GET", ["economies"]), mine = { at: Date.now(), p: p };
  econCache = mine;
  p.then(function (res) { if (!res.ok && econCache === mine) econCache = null; }, function () { if (econCache === mine) econCache = null; });
  return p;
}

function rtdbRequest(method, path, body) {
  if (method !== "GET" && path[0] === "economies") econCache = null;
  return authToken().then(function (auth) {
    return rtdbFetch(method, path, body, auth).then(function (res) {
      // 401: the token expired or was revoked, or an earlier sign-in failed and we asked without one. Sign in again once and retry
      // (a 401 means nothing was written, so a retry is safe); a real "not allowed" simply comes back as 401 a second time.
      if (res.status !== 401) return res;
      return authToken(true).then(function (fresh) {
        return fresh && (!auth || fresh.idToken !== auth.idToken) ? rtdbFetch(method, path, body, fresh) : res;
      });
    });
  });
}

function rtdbFetch(method, path, body, auth) {
  var init = { method: method, headers: { Accept: "application/json" } };
  if (body !== undefined) {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  return fetch(rtdbUrl(path, auth), init).then(function (r) {
    return r.text().then(function (text) {
      var data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch (e) {
        data = null;
      }
      return { status: r.status, ok: r.ok, data: data };
    });
  });
}

/**
 * Join = PUT leagues/{class}/members/{userId}. PUT writes the whole member,
 * so joining again simply replaces the team. A GET first tells a new member
 * from an update, only for the message the user sees.
 */
function leagueJoin(m) {
  var path = ["leagues", m.className, "members", m.userId];
  var member = {
    userId: m.userId,
    displayName: m.displayName,
    className: m.className,
    teamData: m.teamData,
    lastUpdated: Math.floor(Date.now() / 1000),
  };
  var existed = false;
  var auth = null;
  return authToken()
    .then(function (a) {
      auth = a;
      // The rules let only this uid change the node from now on.
      if (auth) member.authUid = auth.uid;
      return rtdbFetch("GET", path, undefined, auth);
    })
    .then(function (res) {
      if (!res.ok) return res;
      existed = res.data !== null;
      return rtdbFetch("PUT", path, member, auth);
    })
    .then(function (res) {
      if (res.ok) return { ok: true, updated: existed, className: m.className };
      return { ok: false, error: "http", status: res.status };
    }, function () {
      return { ok: false, error: "network" };
    });
}
/** The whole class league in one read: { members, matches }. */
function leagueGet(className) {
  return rtdbRequest("GET", ["leagues", className]).then(function (res) {
    if (!res.ok) return { ok: false, error: "http", status: res.status };
    var data = res.data && typeof res.data === "object" ? res.data : {};
    return { ok: true, members: data.members || {}, matches: data.matches || {}, penalties: data.penalties || {} };
  }, function () {
    return { ok: false, error: "network" };
  });
}

/**
 * A simulated weekend, rebuilt field by field from what the content script
 * sent: only known keys, ids that are valid database keys, scores 0..11,
 * at most 11 cards per lineup. Null when anything does not fit.
 */
function cleanWeekend(weekId, data) {
  if (!/^\d{4}-W\d{2}$/.test(weekId) || !data || typeof data !== "object") return null;
  if (data.weekend !== weekId || typeof data.matches !== "object" || !data.matches) return null;
  var keys = Object.keys(data.matches);
  if (!keys.length || keys.length > 100) return null;
  // The weekend must be the current or the previous one: start is its Saturday, weekId must be that Saturday's ISO week.
  var start = Number(data.start) || 0, DAY_MS = 86400000, nowMs = Date.now();
  if (start < nowMs - 14 * DAY_MS || start > nowMs + 7 * DAY_MS || self.sscLeague.weekId(new Date(start)) !== weekId) return null;
  var seenUsers = {};
  var out = {
    weekend: weekId,
    start: start,
    simulatedAt: nowMs,
    matches: {},
  };
  if (data.bye !== undefined) {
    if (!ID_RX.test(String(data.bye))) return null;
    out.bye = String(data.bye);
  }
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    var m = data.matches[k];
    if (!/^m\d{1,3}$/.test(k) || !m) return null;
    if (!ID_RX.test(String(m.user1)) || !ID_RX.test(String(m.user2)) || m.user1 === m.user2) return null;
    if (seenUsers[m.user1] || seenUsers[m.user2] || (out.bye !== undefined && (out.bye === m.user1 || out.bye === m.user2))) return null; // one match per player
    seenUsers[m.user1] = seenUsers[m.user2] = 1;
    var s1 = Number(m.score1);
    var s2 = Number(m.score2);
    if (!(s1 >= 0 && s1 <= 11 && s1 % 1 === 0 && s2 >= 0 && s2 <= 11 && s2 % 1 === 0 && s1 + s2 <= 11)) return null;
    var lineups = [m.lineup1 || {}, m.lineup2 || {}].map(function (l) {
      var ids = Object.keys(l);
      if (ids.length > 11) return null;
      var clean = {};
      for (var j = 0; j < ids.length; j++) {
        if (!ID_RX.test(ids[j]) || !(Number(l[ids[j]]) > 0) || Number(l[ids[j]]) > start + 10 * DAY_MS) return null; // a card rests until start + 9 days
        clean[ids[j]] = Number(l[ids[j]]);
      }
      return clean;
    });
    if (!lineups[0] || !lineups[1]) return null;
    out.matches[k] = {
      user1: String(m.user1),
      user2: String(m.user2),
      score1: s1,
      score2: s2,
      weekend: weekId,
      lineup1: lineups[0],
      lineup2: lineups[1],
    };
  }
  return out;
}

/**
 * Stores a weekend exactly once. The Realtime Database's conditional write:
 * GET with X-Firebase-ETag gives the ETag of the (still empty) node, PUT
 * with if-match only succeeds while it is still that value. Two classmates
 * pressing "Simuleer Weekend" at once: one write wins, the other gets 412
 * and is told the weekend is already played (and both computed the same
 * result anyway).
 */
function leagueSaveWeekend(className, weekId, data) {
  var url = "";
  return authToken()
    .then(function (auth) {
      url = rtdbUrl(["leagues", className, "matches", weekId], auth);
      return fetch(url, { headers: { "X-Firebase-ETag": "true" } });
    })
    .then(function (r) {
      var etag = r.headers.get("ETag");
      return r.text().then(function (text) {
        return { ok: r.ok, status: r.status, etag: etag, exists: text && text !== "null" };
      });
    })
    .then(function (head) {
      if (!head.ok) return { ok: false, error: "http", status: head.status };
      if (head.exists) return { ok: false, error: "exists" };
      return fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "if-match": head.etag || "" },
        body: JSON.stringify(data),
      }).then(function (r) {
        if (r.status === 412) return { ok: false, error: "exists" };
        if (!r.ok) return { ok: false, error: "http", status: r.status };
        return { ok: true };
      });
    })
    .catch(function () {
      return { ok: false, error: "network" };
    });
}

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || (msg.type !== "ssc:leagueGet" && msg.type !== "ssc:leagueSaveWeekend")) return;
  var className = typeof msg.className === "string" ? msg.className.trim() : "";
  if (!validClassName(className)) {
    sendResponse({ ok: false, error: "bad_class" });
    return;
  }
  if (!self.sscLeague.classAllowed(className)) {
    sendResponse({ ok: false, error: "not_allowed" });
    return;
  }
  if (msg.type === "ssc:leagueGet") {
    leagueGet(className).then(sendResponse);
    return true;
  }
  var weekId = typeof msg.weekId === "string" ? msg.weekId : "";
  var clean = cleanWeekend(weekId, msg.data);
  if (!clean) {
    sendResponse({ ok: false, error: "bad_weekend" });
    return;
  }
  leagueSaveWeekend(className, weekId, clean).then(sendResponse);
  return true;
});

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || msg.type !== "ssc:leagueJoin") return;
  var clean = cleanLeagueInput(msg);
  if (clean.error) {
    sendResponse({ ok: false, error: clean.error });
    return;
  }
  leagueJoin(clean).then(sendResponse);
  return true; // async reply
});

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || msg.type !== "ssc:fetchGrades") return;

  var origin = originFromSender(sender);
  if (!origin) {
    sendResponse({ ok: false, error: "no_origin" });
    return; // synchronous reply, no need for true
  }

  fetchAll(origin)
    .then(function (raw) {
      sendResponse({ ok: true, raw: raw });
    })
    .catch(function (err) {
      sendResponse({ ok: false, error: String((err && err.message) || err) });
    });

  return true; // keep the message port open for the async reply
});

/* ---------- TI-84 programs (leagues/{class}/calculatorPrograms) ---------- */

/**
 * Everyone in the class reads the list; only the host adds and removes.
 * The host check here is for a clear message — the real lock is the
 * database rule, which only accepts writes from the anonymous uid stored on
 * the host's own member node.
 */
var PROGRAM_ID_RX = /^p[a-z0-9]{4,24}$/;
var PROGRAM_MAX_B64 = 360000; // 256 kB file as Base64, with room to spare
// A TI-84 variable name: a capital letter, then up to 7 capitals or digits.
var CALC_NAME_RX = /^[A-Z][A-Z0-9]{0,7}$/;

function isCalcHost(userId) {
  return (self.sscCalcHostIds || []).indexOf(userId) !== -1;
}

function cleanProgram(p) {
  if (!p || typeof p !== "object") return null;
  if (!PROGRAM_ID_RX.test(String(p.id || ""))) return null;
  if (["8xp", "8xv", "py"].indexOf(p.kind) === -1) return null;
  var data = typeof p.data === "string" ? p.data : "";
  if (!data || data.length > PROGRAM_MAX_B64 || !/^[A-Za-z0-9+/=]+$/.test(data)) return null;
  var size = Number(p.size);
  if (!(size > 0 && size <= 262144)) return null;
  var title = String(p.title || "").trim().slice(0, 60);
  if (!title) return null;
  var clean = {
    id: String(p.id),
    title: title,
    description: String(p.description || "").trim().slice(0, 300),
    fileName: String(p.fileName || "").slice(0, 80),
    kind: p.kind,
    size: size,
    data: data,
    addedAt: Number(p.addedAt) || Date.now(),
  };
  // The name it gets on the calculator, chosen by the host.
  if (CALC_NAME_RX.test(String(p.calcName || ""))) clean.calcName = String(p.calcName);
  // Set when the host replaced the code: students see "nieuwe versie".
  if (Number(p.updatedAt) > 0) clean.updatedAt = Number(p.updatedAt);
  return clean;
}

function programsGet(className) {
  return rtdbRequest("GET", ["leagues", className, "calculatorPrograms"]).then(function (res) {
    if (!res.ok) return { ok: false, error: "http", status: res.status };
    var data = res.data && typeof res.data === "object" ? res.data : {};
    var list = Object.keys(data).map(function (k) {
      return Object.assign({}, data[k], { id: k });
    }).filter(function (p) {
      return p && typeof p.data === "string" && typeof p.title === "string";
    }).sort(function (a, b) {
      return (a.addedAt || 0) - (b.addedAt || 0);
    });
    return { ok: true, programs: list };
  }, function () {
    return { ok: false, error: "network" };
  });
}

function programWrite(method, className, id, body) {
  return rtdbRequest(method, ["leagues", className, "calculatorPrograms", id], body).then(function (res) {
    if (res.ok) return { ok: true };
    if (res.status === 401 || res.status === 403) return { ok: false, error: "denied", status: res.status };
    return { ok: false, error: "http", status: res.status };
  }, function () {
    return { ok: false, error: "network" };
  });
}

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || typeof msg.type !== "string" || msg.type.indexOf("ssc:calc") !== 0) return;

  if (msg.type === "ssc:calcInfo") {
    authToken().then(function (auth) {
      sendResponse({ ok: true, hosts: (self.sscCalcHostIds || []).slice(), authUid: auth ? auth.uid : null });
    });
    return true;
  }

  var className = typeof msg.className === "string" ? msg.className.trim() : "";
  if (!validClassName(className)) {
    sendResponse({ ok: false, error: "bad_class" });
    return;
  }
  if (msg.type === "ssc:calcProgramsGet") {
    programsGet(className).then(sendResponse);
    return true;
  }

  var userId = typeof msg.userId === "string" ? msg.userId : "";
  if (!isCalcHost(userId)) {
    sendResponse({ ok: false, error: "not_host" });
    return;
  }
  if (msg.type === "ssc:calcProgramAdd") {
    var clean = cleanProgram(msg.program);
    if (!clean) {
      sendResponse({ ok: false, error: "bad_program" });
      return;
    }
    var id = clean.id;
    delete clean.id;
    programWrite("PUT", className, id, clean).then(sendResponse);
    return true;
  }
  if (msg.type === "ssc:calcProgramDelete") {
    if (!PROGRAM_ID_RX.test(String(msg.id || ""))) {
      sendResponse({ ok: false, error: "bad_program" });
      return;
    }
    programWrite("DELETE", className, String(msg.id)).then(sendResponse);
    return true;
  }
  sendResponse({ ok: false, error: "unknown" });
});

/* ---------- plant and pet widgets (plants/{userId}, pets/{userId}) ---------- */

/**
 * The 3D plant and the pet belong to the Smartschool account, not to this
 * browser, so a reinstall finds them again. Only the fields each widget
 * uses go in: numbers as finite numbers, the few strings checked.
 */
var STATE_USER_RX = /^[A-Za-z0-9_-]{1,64}$/;
var STATE_KINDS = {
  plant: {
    node: "plants",
    required: "plantedAt",
    numbers: ["v", "plantedAt", "growthDays", "lastGrowAt", "water", "waterAt", "lastWaterAt", "sunDays", "updatedAt"],
    strings: { lastSunDay: /^(\d{4}-\d{2}-\d{2})?$/, authUid: /^[A-Za-z0-9_-]{0,64}$/ },
  },
  pet: {
    node: "pets",
    required: "adoptedAt",
    numbers: ["v", "adoptedAt", "honger", "energie", "humeur", "band", "tickAt", "sleepingSince", "pettedAt", "updatedAt"],
    strings: { species: /^(cat|dog)$/, name: /^[^\u0000-\u001f]{1,16}$/ },
  },
};

// The arcade coins and what the farm bought with them, one node per user.
STATE_KINDS.economy = {
  node: "economies",
  required: "updatedAt",
  numbers: ["coins", "peak", "barn", "toys", "fert", "updatedAt", "adminSetAt", "unlimited", "credit", "cheatAt", "cheatSum"],
  // authUid: the anonymous Firebase account that owns the balance; only that account (or an admin) may change it (see database.rules.json).
  // cls / name: the student's class and display name, so the admin board can list every class (not only the league classes).
  strings: { authUid: /^[A-Za-z0-9_-]{0,64}$/, cls: /^[^.$#\[\]\/\u0000-\u001f]{0,40}$/, name: /^[^\u0000-\u001f]{0,40}$/ },
};
// The farm game: one JSON string per user (the game keeps its own shape, the string is capped).
STATE_KINDS.farm = {
  node: "farms",
  required: "updatedAt",
  numbers: ["level", "updatedAt"],
  strings: { data: /^[sS]{2,60000}$/, authUid: /^[A-Za-z0-9_-]{0,64}$/ },
};
// A second animal (a cat and a dog can live on the farm together): same shape, its own node.
STATE_KINDS.pet2 = Object.assign({}, STATE_KINDS.pet, { node: "pets2" });

// The owner's school on Smartschool (Don Bosco Halle). Only balances saved from a page of this school keep the class and display name
// (for the admin board); for every other school both are emptied, so nothing about them is stored. The school itself is never stored.
var OWN_SCHOOL_HOST = "dbh.smartschool.be";
/** True when the message came from a page of the owner's school. Chrome fills in sender.url itself, a page cannot fake it. */
function fromOwnSchool(sender) {
  try { return new URL((sender && sender.url) || (sender && sender.tab && sender.tab.url) || "").hostname === OWN_SCHOOL_HOST; } catch (e) { return false; }
}

function cleanState(kind, value) {
  var spec = STATE_KINDS[kind];
  if (!spec || !value || typeof value !== "object") return null;
  var out = {};
  spec.numbers.forEach(function (k) {
    var v = Number(value[k]);
    out[k] = isFinite(v) && v >= 0 ? Math.min(v, 1e15) : 0;
  });
  if (kind === "economy" && !isFinite(Number(value.credit))) delete out.credit; // older clients send none: the rules treat that as a full bucket
  if (!(out[spec.required] > 0)) return null;
  var ok = true;
  Object.keys(spec.strings).forEach(function (k) {
    var v = typeof value[k] === "string" ? value[k] : "";
    if (!spec.strings[k].test(v)) ok = false;
    out[k] = v;
  });
  if (!ok) return null;
  if (!out.updatedAt) out.updatedAt = Date.now();
  return out;
}

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || (msg.type !== "ssc:stateGet" && msg.type !== "ssc:stateSave")) return;
  var spec = STATE_KINDS[msg.kind];
  var userId = typeof msg.userId === "string" ? msg.userId.trim() : "";
  if (!spec || !STATE_USER_RX.test(userId)) {
    sendResponse({ ok: false, error: "bad_request" });
    return;
  }
  var request;
  if (msg.type === "ssc:stateGet") {
    request = rtdbRequest("GET", [spec.node, userId]).then(function (res) {
      return res.ok ? { ok: true, state: res.data || null } : { ok: false, error: "http", status: res.status };
    });
  } else {
    var clean = cleanState(msg.kind, msg.state);
    if (!clean) {
      sendResponse({ ok: false, error: "bad_state" });
      return;
    }
    // another school: no class, no name (the owner's own corrections from the admin board keep what is there)
    if (msg.kind === "economy" && msg.keepOwner !== true && !fromOwnSchool(sender)) { clean.cls = ""; clean.name = ""; }
    // A balance belongs to the anonymous account that saves it. Only the admin board (keepOwner) may write somebody else's balance and
    // leaves the owner as it was; the database rules refuse anybody else who tries that.
    // plants, pets and farms are owned the same way (rules: records without an owner stay open for older versions until their owner saves once).
    var owned = authToken().then(function (auth) {
      if (msg.kind === "economy" && msg.keepOwner === true) { if (!clean.authUid) delete clean.authUid; }
      else if (auth && auth.uid) clean.authUid = auth.uid;
      else delete clean.authUid;
      return clean;
    });
    request = owned.then(function (body) { return rtdbRequest("PUT", [spec.node, userId], body); }).then(function (res) {
      return res.ok ? { ok: true } : { ok: false, error: "http", status: res.status };
    });
  }
  request.then(sendResponse, function () {
    sendResponse({ ok: false, error: "network" });
  });
  return true;
});

/*
 * Admin: list every economy record (the rules only let an admin uid read the whole node) so the board can spot tampered balances,
 * and put a visible point penalty on a league member (leagues/{class}/penalties/{userId}, admin write only; 0 points withdraws it).
 */
chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || msg.type !== "ssc:economyList") return;
  economiesNow(msg.fresh === true).then(function (res) {
    if (!res.ok) return { ok: false, error: "http", status: res.status };
    var out = {}, data = res.data && typeof res.data === "object" ? res.data : {};
    Object.keys(data).slice(0, 5000).forEach(function (id) {
      var v = data[id];
      if (!STATE_USER_RX.test(id) || !v || typeof v !== "object") return;
      out[id] = { coins: Number(v.coins) || 0, peak: Number(v.peak) || 0, unlimited: v.unlimited ? 1 : 0, updatedAt: Number(v.updatedAt) || 0,
        adminSetAt: Number(v.adminSetAt) || 0, cheatAt: Number(v.cheatAt) || 0, cheatSum: Number(v.cheatSum) || 0,
        cls: tidyClass(v.cls), name: typeof v.name === "string" ? v.name.slice(0, 40) : "" };
    });
    return { ok: true, items: out };
  }).then(sendResponse, function () { sendResponse({ ok: false, error: "network" }); });
  return true;
});

/*
 * Admin: every class we know of, for the class picker of the admin board: the classes in the economy records (each student's own
 * class, sent with the balance) and the league classes. Reading all economies is admin-only in the rules, so this fails for others.
 */
chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || msg.type !== "ssc:adminClasses") return;
  var leagues = authToken().then(function (auth) {
    var u = rtdbUrl(["leagues"], auth);
    return fetch(u + (u.indexOf("?") < 0 ? "?" : "&") + "shallow=true").then(function (r) { return r.ok ? r.json() : null; });
  }).catch(function () { return null; });
  Promise.all([economiesNow(msg.fresh === true), leagues]).then(function (r) {
    if (!r[0].ok) return { ok: false, error: "http", status: r[0].status };
    var byClass = {}, eco = r[0].data && typeof r[0].data === "object" ? r[0].data : {};
    function add(name) {
      name = String(name || "").trim().slice(0, 40);
      if (!validClassName(name)) return null;
      return (byClass[name] = byClass[name] || { name: name, students: 0, league: false });
    }
    // other schools (and students on an older version) send no class: one group "Klas onbekend", so the owner can still reach every balance
    var total = 0, withCls = 0;
    Object.keys(eco).forEach(function (id) { var v = eco[id]; if (!v || typeof v !== "object") return; total++; var c = tidyClass(v.cls); if (add(c)) withCls++; var k = add(c) || add("Klas onbekend"); if (k) k.students++; });
    Object.keys(r[1] && typeof r[1] === "object" ? r[1] : {}).forEach(function (name) { var k = add(name); if (k) k.league = true; });
    // counts for the admin's status line: how many balances exist, how many carry a class
    return { ok: true, classes: Object.keys(byClass).map(function (k) { return byClass[k]; }), total: total, withCls: withCls };
  }).then(sendResponse, function () { sendResponse({ ok: false, error: "network" }); });
  return true;
});

/*
 * Install counter for the owner's admin board. Once a day (and after an update) every install writes
 * installs/{anonymous Firebase id} = { first, last, v }: the time it was first counted, the time it was last seen and the extension
 * version. Nothing else: no Smartschool id, no name, no class, no school. Only an admin can read the list (database.rules.json).
 * The switch "Meetellen in de gebruikersteller" (sscSettings.usageCount === false) stops it and removes the record.
 */
var INSTALL_KEY = "sscInstallPing";
var INSTALL_VERSION = (chrome.runtime.getManifest ? chrome.runtime.getManifest().version : "") || "?";
var installBusy = false, installAgain = false;
/** Read-change-write of the stored ping state, so two overlapping pings never overwrite each other's fields. */
function installState(fn) {
  chrome.storage.local.get(INSTALL_KEY, function (r) {
    var cur = (r && r[INSTALL_KEY]) || {}, o = {};
    fn(cur);
    o[INSTALL_KEY] = cur;
    chrome.storage.local.set(o);
  });
}
function installPing() {
  if (installBusy) { installAgain = true; return; }
  installBusy = true;
  chrome.storage.local.get(["sscSettings", INSTALL_KEY], function (r) {
    var off = !!(r && r.sscSettings && r.sscSettings.usageCount === false), st = (r && r[INSTALL_KEY]) || {};
    var today = new Date().toISOString().slice(0, 10), job;
    if (off) {
      job = !st.uid ? null : rtdbRequest("DELETE", ["installs", st.uid]).then(function (res) {
        if (!res.ok) return;
        installState(function (cur) {
          var keep = { first: cur.first, freshAt: cur.freshAt };
          Object.keys(cur).forEach(function (k) { delete cur[k]; });
          if (keep.first) cur.first = keep.first;
          if (keep.freshAt) cur.freshAt = keep.freshAt;
        });
      });
    } else if ((st.day !== today || st.v !== INSTALL_VERSION || (st.freshAt && !st.freshSent)) && !(st.retryAt > Date.now())) {
      job = authToken().then(function (auth) {
        if (!auth) return;
        // "fresh": Edge said this was a real install (not an update), at freshAt. Only those count as new in the admin board.
        var fresh = !!st.freshAt, first = Number(st.freshAt) || Number(st.first) || Date.now();
        var rec = { first: first, last: Date.now(), v: INSTALL_VERSION };
        if (fresh) rec.fresh = true;
        return rtdbRequest("PUT", ["installs", auth.uid], rec).then(function (res) {
          installState(function (cur) {
            cur.first = first; cur.uid = auth.uid;
            if (res.ok) { cur.day = today; cur.v = INSTALL_VERSION; cur.freshSent = fresh; delete cur.retryAt; }
            // refused (the installs rules are not in Firebase yet) or no network: ask again in 6 hours, not at every wake-up of the service worker
            else cur.retryAt = Date.now() + 6 * 36e5;
          });
        });
      });
    }
    Promise.resolve(job).catch(function () {}).then(function () {
      installBusy = false;
      if (installAgain) { installAgain = false; installPing(); }
    });
  });
}
if (chrome.runtime.onInstalled) chrome.runtime.onInstalled.addListener(function (d) {
  if (!d || d.reason !== "install") { installPing(); return; }
  installState(function (cur) { if (!cur.freshAt) { cur.freshAt = Date.now(); cur.freshSent = false; } });
  installPing();
});
if (chrome.runtime.onStartup) chrome.runtime.onStartup.addListener(installPing);
if (chrome.storage.onChanged) chrome.storage.onChanged.addListener(function (ch, area) { if (area === "local" && ch.sscSettings) installPing(); });
installPing();   // a service worker that woke up for anything else also counts the day (cheap: one local read when already sent today)

/** The numbers of the admin overview from the raw records. Pure, so tests/admin-stats.js can check it. */
function adminStatsFrom(installs, eco, now) {
  var day = 864e5, d0 = new Date(now); d0.setHours(0, 0, 0, 0);
  var today0 = d0.getTime(), out = { at: now, installs: null, users: null };
  if (installs) {
    var ins = { total: 0, today: 0, week: 0, month: 0, newToday: 0, newWeek: 0, perDay: [], versions: {} };
    for (var i = 0; i < 14; i++) ins.perDay.push(0);
    Object.keys(installs).forEach(function (id) {
      var v = installs[id];
      if (!v || typeof v !== "object") return;
      var first = Number(v.first) || 0, last = Number(v.last) || 0;
      ins.total++;
      if (last >= today0) ins.today++;
      if (last >= now - 7 * day) ins.week++;
      if (last >= now - 30 * day) ins.month++;
      // only a fresh install (Edge's onInstalled reason "install", recorded as fresh: true) is new; an existing install that was counted for the first time is not
      var fresh = v.fresh === true;
      if (fresh && first >= today0) ins.newToday++;
      if (fresh && first >= now - 7 * day) ins.newWeek++;
      var ago = Math.floor((today0 + day - 1 - first) / day);   // 0 = today
      if (fresh && first > 0 && ago >= 0 && ago < 14) ins.perDay[13 - ago]++;
      var ver = typeof v.v === "string" && /^[\d.]{1,16}$/.test(v.v) ? v.v : "?";
      ins.versions[ver] = (ins.versions[ver] || 0) + 1;
    });
    out.installs = ins;
  }
  var us = { total: 0, today: 0, week: 0, withCls: 0, classes: 0, cheat: 0 }, cls = {};
  Object.keys(eco || {}).forEach(function (id) {
    var v = eco[id];
    if (!v || typeof v !== "object") return;
    var at = Number(v.updatedAt) || 0;
    us.total++;
    if (at >= today0) us.today++;
    if (at >= now - 7 * day) us.week++;
    var c = tidyClass(v.cls);
    if (c) { us.withCls++; cls[c] = 1; }
    if (Number(v.cheatAt) > 0 && !v.unlimited) us.cheat++;
  });
  us.classes = Object.keys(cls).length;
  out.users = us;
  return out;
}

/* Admin: the live overview (installs, students, classes, forum). Installs and economies are admin-only in the rules. */
chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || msg.type !== "ssc:adminStats") return;
  function shallow(path) {
    return authToken().then(function (auth) {
      var u = rtdbUrl(path, auth);
      return fetch(u + (u.indexOf("?") < 0 ? "?" : "&") + "shallow=true").then(function (r) { return r.ok ? r.json() : null; });
    }).catch(function () { return null; });
  }
  function size(o) { return o && typeof o === "object" ? Object.keys(o).length : 0; }
  Promise.all([rtdbRequest("GET", ["installs"]), economiesNow(msg.fresh === true), shallow(["leagues"]), shallow(["forum", "levels"]), shallow(["forum", "themes"])]).then(function (r) {
    if (!r[1].ok) return { ok: false, error: "http", status: r[1].status };
    var st = adminStatsFrom(r[0].ok ? (r[0].data && typeof r[0].data === "object" ? r[0].data : {}) : null, r[1].data && typeof r[1].data === "object" ? r[1].data : {}, Date.now());
    st.ok = true;
    st.installsError = r[0].ok ? "" : "http " + r[0].status;
    st.leagues = size(r[2]); st.levels = size(r[3]); st.themes = size(r[4]);
    return st;
  }).then(sendResponse, function () { sendResponse({ ok: false, error: "network" }); });
  return true;
});

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || msg.type !== "ssc:adminPenalty") return;
  var className = typeof msg.className === "string" ? msg.className.trim() : "";
  var userId = typeof msg.userId === "string" ? msg.userId.trim() : "";
  var points = Number(msg.points);
  var reason = typeof msg.reason === "string" ? msg.reason.trim().slice(0, 80) : "";
  if (!validClassName(className) || !self.sscLeague.classAllowed(className) || !STATE_USER_RX.test(userId) || !(points >= 0 && points <= 100 && points % 1 === 0)) {
    sendResponse({ ok: false, error: "bad_request" });
    return;
  }
  var path = ["leagues", className, "penalties", userId];
  (points === 0 ? rtdbRequest("DELETE", path) : rtdbRequest("PUT", path, { points: points, at: Date.now(), reason: reason })).then(function (res) {
    return res.ok ? { ok: true } : { ok: false, error: "http", status: res.status };
  }).then(sendResponse, function () { sendResponse({ ok: false, error: "network" }); });
  return true;
});

/*
 * Admin: correct one match score of a league weekend. The database rules only let an admin uid
 * (/admins/{uid}) change an existing weekend, so this is refused for everybody else.
 */
chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || msg.type !== "ssc:adminSetMatch") return;
  var className = typeof msg.className === "string" ? msg.className.trim() : "";
  var s1 = Number(msg.score1), s2 = Number(msg.score2);
  var okScores = s1 >= 0 && s2 >= 0 && s1 % 1 === 0 && s2 % 1 === 0 && s1 + s2 <= 11;
  if (!validClassName(className) || !self.sscLeague.classAllowed(className) || !/^\d{4}-W\d{2}$/.test(msg.weekId || "") || !/^m\d{1,3}$/.test(msg.key || "") || !okScores) {
    sendResponse({ ok: false, error: "bad_request" });
    return;
  }
  var base = ["leagues", className, "matches", msg.weekId, "matches", msg.key];
  rtdbRequest("GET", base).then(function (cur) {
    if (!cur.ok || !cur.data || typeof cur.data !== "object") return { ok: false, error: "missing" };
    return rtdbRequest("PUT", base.concat("score1"), s1).then(function (a) {
      if (!a.ok) return { ok: false, error: "http", status: a.status };
      return rtdbRequest("PUT", base.concat("score2"), s2).then(function (b) {
        return b.ok ? { ok: true } : { ok: false, error: "http", status: b.status };
      });
    });
  }).then(sendResponse, function () {
    sendResponse({ ok: false, error: "network" });
  });
  return true;
});

/* ---------- announcements: popups the owner sends to everyone or to chosen students ----------
 * Database: announcements/{pushId} = { title, body, createdAt, toAll, toIds: { userId: true } }.
 * The rules only let an admin uid (/admins/{uid}) write; any signed-in client may read. The client asks for the ones
 * it has not seen (announceGet, filtered here for the asking student); the admin board lists, sends and withdraws.
 */
function annItems(data) {
  var out = [];
  Object.keys(data || {}).forEach(function (id) {
    var v = data[id];
    if (!v || typeof v !== "object" || typeof v.title !== "string" || typeof v.body !== "string") return;
    out.push({ id: id, title: v.title.slice(0, 80), body: v.body.slice(0, 600), createdAt: Number(v.createdAt) || 0, toAll: v.toAll === true, toIds: Object.keys(v.toIds || {}), seen: v.seen && typeof v.seen === "object" ? v.seen : {} });
  });
  return out.sort(function (a, b) { return a.createdAt - b.createdAt; });
}

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || (msg.type !== "ssc:announceGet" && msg.type !== "ssc:announceList")) return;
  var userId = typeof msg.userId === "string" ? msg.userId.trim() : "";
  if (msg.type === "ssc:announceGet" && !STATE_USER_RX.test(userId)) {
    sendResponse({ ok: false, error: "bad_request" });
    return;
  }
  var since = Number(msg.since) || 0;
  // ids this device already closed (or is showing in another tab): never sent again, so nothing depends on clocks agreeing
  var skip = {};
  (Array.isArray(msg.skip) ? msg.skip : []).slice(0, 500).forEach(function (id) { if (typeof id === "string" && id.length <= 40) skip[id] = 1; });
  rtdbRequest("GET", ["announcements"]).then(function (res) {
    if (!res.ok) return { ok: false, error: "http", status: res.status };
    var all = annItems(res.data);
    if (msg.type === "ssc:announceList") {
      // Receipts live in announcementSeen/{id}/{userId} (admin-read only); old ones stay under announcements/{id}/seen.
      return rtdbRequest("GET", ["announcementSeen"]).then(function (seenRes) {
        var extra = seenRes.ok && seenRes.data && typeof seenRes.data === "object" ? seenRes.data : {};
        all.forEach(function (it) { if (extra[it.id] && typeof extra[it.id] === "object") it.seen = Object.assign({}, it.seen, extra[it.id]); });
        return { ok: true, items: all.slice(-50).reverse() };
      });
    }
    var mine = all.filter(function (it) {
      return it.createdAt > since && !skip[it.id] && (it.toAll || it.toIds.indexOf(userId) !== -1);
    }).slice(0, 20).map(function (it) { return { id: it.id, title: it.title, body: it.body, createdAt: it.createdAt }; });
    return { ok: true, items: mine };
  }).then(sendResponse, function () {
    sendResponse({ ok: false, error: "network" });
  });
  return true;
});

/* Delivery receipt: this student's extension got the message (announcementSeen/{id}/{userId} = time, written once). */
chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || msg.type !== "ssc:announceSeen") return;
  if (typeof msg.id !== "string" || !/^[-A-Za-z0-9_]{1,40}$/.test(msg.id) || typeof msg.userId !== "string" || !STATE_USER_RX.test(msg.userId)) {
    sendResponse({ ok: false, error: "bad_request" });
    return;
  }
  rtdbRequest("PUT", ["announcementSeen", msg.id, msg.userId], Date.now()).then(function (res) {
    return res.ok ? { ok: true } : { ok: false, error: "http", status: res.status };
  }).then(sendResponse, function () { sendResponse({ ok: false, error: "network" }); });
  return true;
});

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || (msg.type !== "ssc:announceSend" && msg.type !== "ssc:announceDelete")) return;
  if (msg.type === "ssc:announceDelete") {
    if (typeof msg.id !== "string" || !/^[-A-Za-z0-9_]{1,40}$/.test(msg.id)) {
      sendResponse({ ok: false, error: "bad_request" });
      return;
    }
    rtdbRequest("DELETE", ["announcementSeen", msg.id]).catch(function () {});
    rtdbRequest("DELETE", ["announcements", msg.id]).then(function (res) {
      return res.ok ? { ok: true } : { ok: false, error: "http", status: res.status };
    }).then(sendResponse, function () { sendResponse({ ok: false, error: "network" }); });
    return true;
  }
  var title = typeof msg.title === "string" ? msg.title.trim() : "";
  var text = typeof msg.body === "string" ? msg.body.trim() : "";
  var ids = Array.isArray(msg.toIds) ? msg.toIds : [];
  var idsOk = ids.length <= 300 && ids.every(function (i) { return typeof i === "string" && STATE_USER_RX.test(i); });
  if (!title || title.length > 80 || !text || text.length > 600 || typeof msg.toAll !== "boolean" || !idsOk || (!msg.toAll && !ids.length)) {
    sendResponse({ ok: false, error: "bad_request" });
    return;
  }
  var toIds = {};
  ids.forEach(function (i) { toIds[i] = true; });
  var payload = { title: title, body: text, createdAt: Date.now(), toAll: msg.toAll };
  if (!msg.toAll) payload.toIds = toIds;
  rtdbRequest("POST", ["announcements"], payload).then(function (res) {
    return res.ok ? { ok: true } : { ok: false, error: "http", status: res.status };
  }).then(sendResponse, function () { sendResponse({ ok: false, error: "network" }); });
  return true;
});

/* ---------- forum: levels and full themes made by students ----------
 * Database: forum/levels/{pushId} and forum/themes/{pushId} (the post), forum/themeImages/{pushId} (the wallpaper of a theme, apart so
 * the list stays small), forum/votes/{kind}/{pushId}/{firebase uid} = 1 | -1 (one vote per install, not per typed user id).
 * Only class "TWE" posts: the rules cannot know a class, so that is checked here and in forum.js, like the league. A theme is
 * shown to others once an admin sets approved = true (the rules refuse anyone else). Every level is re-cleaned on the way in and
 * out, and the game clamps it once more (hub-geometry.js levelFromData).
 */
var FORUM_ID_RX = /^[-A-Za-z0-9_]{1,40}$/;
var FORUM_HEX_RX = /^#[0-9a-fA-F]{6}$/;
var FORUM_IMG_RX = /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/;
var FORUM_TOKEN_RX = /^([sdbtpoCSBUNFWhKmuqgyaeXL])(\d{1,3}),(\d)$/;
var FORUM_COLORS = ["bg", "card", "text", "accent", "border"];

function forumTwe(c) {
  return /(^|[^a-z])twe([^a-z]|$)/i.test(String(c || ""));
}

/** A level as the JSON text we store ({ v: 2, 3 or 4, o: "s12,0;b20,1;...", p }), or null when anything in it is not allowed. Same rules as hub-geometry.js parseObjects. */
function forumCleanLevel(raw) {
  var d;
  try { d = JSON.parse(raw); } catch (e) { return null; }
  if (!d || (d.v !== 2 && d.v !== 3 && d.v !== 4) || typeof d.o !== "string" || d.o.length < 4 || d.o.length > 14000) return null;
  var parts = d.o.split(";");
  if (parts.length > 1500) return null;
  var out = [], seen = {};
  for (var i = 0; i < parts.length; i++) {
    var m = FORUM_TOKEN_RX.exec(parts[i]);
    if (!m) return null;
    var column = m[1] === "t" || "CSBUNFWXL".indexOf(m[1]) !== -1, key = m[1] === "K" ? m[2] + "K" : m[2] + "," + m[3];
    if (+m[2] >= 400 || (m[1] === "K" ? +m[3] >= 6 : column ? +m[3] !== 9 : +m[3] >= 9)) return null;
    if (seen[key]) continue;
    seen[key] = 1;
    out.push(parts[i]);
  }
  var p = Math.floor(Number(d.p));
  var o = out.join(";");
  // the lowest version that holds it (v4: the 7.1.1 parts, v3: half blocks or colour triggers), so older extension versions keep reading plain levels
  return JSON.stringify({ v: /(^|;)[mugqyaeXL]/.test(o) ? 4 : /(^|;)[hK]/.test(o) ? 3 : 2, o: o, p: p >= 0 && p < 6 ? p : 0 });
}

function forumFail(res) {
  if (res.status === 401 || res.status === 403) return { ok: false, error: "denied", status: res.status };
  return { ok: false, error: "http", status: res.status };
}

function forumList(kind) {
  return authToken().then(function (auth) {
    return Promise.all([rtdbRequest("GET", ["forum", kind]), rtdbRequest("GET", ["forum", "votes", kind])]).then(function (r) {
      if (!r[0].ok) return forumFail(r[0]);
      var posts = r[0].data && typeof r[0].data === "object" ? r[0].data : {};
      var votes = r[1].ok && r[1].data && typeof r[1].data === "object" ? r[1].data : {};
      var items = [];
      Object.keys(posts).forEach(function (id) {
        var v = posts[id];
        if (!FORUM_ID_RX.test(id) || !v || typeof v !== "object" || typeof v.title !== "string") return;
        var vs = votes[id] && typeof votes[id] === "object" ? votes[id] : {};
        var up = 0, down = 0;
        Object.keys(vs).forEach(function (u) { if (vs[u] === 1) up++; else if (vs[u] === -1) down++; });
        var it = {
          id: id, title: v.title.slice(0, 40), name: typeof v.name === "string" ? v.name.slice(0, 40) : "Leerling",
          createdAt: Number(v.createdAt) || 0, up: up, down: down,
          mine: auth && vs[auth.uid] === 1 ? 1 : auth && vs[auth.uid] === -1 ? -1 : 0,
          own: !!auth && v.authUid === auth.uid,
        };
        if (kind === "levels") {
          var clean = typeof v.data === "string" ? forumCleanLevel(v.data) : null;
          if (!clean) return;
          it.data = clean;
        } else {
          var okColors = FORUM_COLORS.every(function (k) { return typeof v[k] === "string" && FORUM_HEX_RX.test(v[k]); });
          if (!okColors) return;
          FORUM_COLORS.forEach(function (k) { it[k] = v[k]; });
          it.approved = v.approved === true;
          it.hasImage = v.hasImage === true;
        }
        items.push(it);
      });
      return { ok: true, items: items.slice(0, 300) };
    });
  });
}

function forumPost(m) {
  var kind = m.kind;
  var userId = typeof m.userId === "string" ? m.userId.trim() : "";
  var name = typeof m.name === "string" ? m.name.trim().slice(0, 40) : "";
  var title = typeof m.title === "string" ? m.title.trim() : "";
  if (!STATE_USER_RX.test(userId) || !title || title.length > 40) return Promise.resolve({ ok: false, error: "bad_request" });
  if (!forumTwe(m.className)) return Promise.resolve({ ok: false, error: "not_allowed" });
  var rec = { userId: userId, name: name || "Leerling", title: title, createdAt: Date.now() };
  if (kind === "levels") {
    var data = null;
    try { data = forumCleanLevel(JSON.stringify(m.data)); } catch (e) { data = null; }
    if (!data || data.length > 14000) return Promise.resolve({ ok: false, error: "bad_level" });
    rec.data = data;
  } else {
    var c = m.colors || {};
    for (var i = 0; i < FORUM_COLORS.length; i++) {
      if (typeof c[FORUM_COLORS[i]] !== "string" || !FORUM_HEX_RX.test(c[FORUM_COLORS[i]])) return Promise.resolve({ ok: false, error: "bad_theme" });
      rec[FORUM_COLORS[i]] = c[FORUM_COLORS[i]];
    }
    if (m.image !== undefined && m.image !== null && m.image !== "" && (typeof m.image !== "string" || m.image.length > 140000 || !FORUM_IMG_RX.test(m.image))) {
      return Promise.resolve({ ok: false, error: "bad_image" });
    }
    rec.approved = false;
    rec.hasImage = !!m.image;
  }
  return authForAction().then(function (auth) {
    if (!auth) return { ok: false, error: "network", detail: authLastError };
    rec.authUid = auth.uid;
    return rtdbRequest("POST", ["forum", kind], rec).then(function (res) {
      if (!res.ok) return forumFail(res);
      var id = res.data && res.data.name;
      if (kind !== "themes" || !rec.hasImage) return { ok: true, id: id };
      return rtdbRequest("PUT", ["forum", "themeImages", id], m.image).then(function (r2) {
        if (r2.ok) return { ok: true, id: id };
        return rtdbRequest("DELETE", ["forum", "themes", id]).then(function () { return forumFail(r2); });
      });
    });
  });
}

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || typeof msg.type !== "string" || msg.type.indexOf("ssc:forum") !== 0) return;
  var kind = msg.kind;
  var id = msg.id;
  var kindOk = kind === "levels" || kind === "themes";
  var idOk = typeof id === "string" && FORUM_ID_RX.test(id);
  var job = null;
  if (msg.type === "ssc:forumList" && kindOk) job = forumList(kind);
  else if (msg.type === "ssc:forumPost" && kindOk) job = forumPost(msg);
  else if (msg.type === "ssc:forumVote" && kindOk && idOk && (msg.v === 1 || msg.v === -1 || msg.v === 0)) {
    job = authForAction().then(function (auth) {
      if (!auth) return { ok: false, error: "network", detail: authLastError };
      var path = ["forum", "votes", kind, id, auth.uid];
      return (msg.v === 0 ? rtdbRequest("DELETE", path) : rtdbRequest("PUT", path, msg.v)).then(function (res) { return res.ok ? { ok: true } : forumFail(res); });
    });
  } else if (msg.type === "ssc:forumApprove" && idOk) {
    job = rtdbRequest("PUT", ["forum", "themes", id, "approved"], true).then(function (res) { return res.ok ? { ok: true } : forumFail(res); });
  } else if (msg.type === "ssc:forumDelete" && kindOk && idOk) {
    var first = kind === "themes" ? rtdbRequest("DELETE", ["forum", "themeImages", id]) : Promise.resolve(null);
    job = first.then(function () { return rtdbRequest("DELETE", ["forum", kind, id]); }).then(function (res) { return res.ok ? { ok: true } : forumFail(res); });
  } else if (msg.type === "ssc:forumImage" && idOk) {
    job = rtdbRequest("GET", ["forum", "themeImages", id]).then(function (res) {
      if (!res.ok) return forumFail(res);
      return { ok: true, image: typeof res.data === "string" && FORUM_IMG_RX.test(res.data) ? res.data : "" };
    });
  }
  if (!job) {
    sendResponse({ ok: false, error: "bad_request" });
    return;
  }
  job.then(sendResponse, function () { sendResponse({ ok: false, error: "network" }); });
  return true;
});

/* ---------- on-demand modules (lazy.js) ---------- */

/**
 * Injects one of the heavy modules into the asking tab and frame, into the
 * same isolated world as the manifest's content scripts. Only these files;
 * anything else in the message is refused.
 */
var INJECTABLE = ["fifa-card.js", "backdrop.js", "cutscene.js", "tunnel.js", "cutscene-styles.js", "league.js", "team.js", "ti84.js", "widget-games.js", "widget-3d.js", "widgets.js", "widget-system.js", "hub-games.js", "hub-geometry.js", "hub-poker.js", "arcade-art.js", "hub-arcade3.js", "vendor/three.min.js", "arcade-models.js", "hub-arcade3d.js", "world-models.js", "hub-world.js", "puzzles/kit.js", "puzzles/words.js", "puzzles/wordle.js", "hub.js", "farm/assets/atlas.js", "farm/assets/masks.js", "farm/data.js", "farm/css.js", "farm/game.js", "hub-farm.js", "chess-engine.js", "chess-bot.js", "hub-chess.js", "welcome.js", "settings-window.js", "admin.js", "announce.js", "forum.js"];

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || msg.type !== "ssc:inject") return;
  var files = Array.isArray(msg.files) ? msg.files : [];
  var okFiles = files.length > 0 && files.every(function (f) {
    return INJECTABLE.indexOf(f) !== -1;
  });
  if (!okFiles || !sender || !sender.tab || typeof sender.tab.id !== "number") {
    sendResponse({ ok: false, error: "bad_inject" });
    return;
  }
  chrome.scripting
    .executeScript({ target: { tabId: sender.tab.id, frameIds: [sender.frameId || 0] }, files: files })
    .then(function () {
      sendResponse({ ok: true });
    }, function (e) {
      sendResponse({ ok: false, error: String((e && e.message) || e) });
    });
  return true;
});
