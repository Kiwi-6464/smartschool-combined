/**
 * Smartschool Combined — the Hub.
 *
 * A full-screen overlay opened from the topbar's hub button. A plain list of
 * options, each with a line icon:
 *
 *   Arcade        the game lobby (Snake, 2048, Mines, Plinko, Roulette, Blackjack)
 *   School        Smartschool's own Resultaten page
 *   Stadion       the Ultimate Team manager (team.js)
 *   Boerderij     the 3D farm: plant and pet on a grass field (hub-farm.js)
 *   Rekentoestel  the TI-84 programs, as a panel inside the hub (ti84.js)
 *
 * Snake and 2048 are the start page widgets themselves, rendered through
 * window.sscWidgetKit, so their high scores are the same ones. The farm reads
 * and writes the same sscPlantWidget_{userId} / sscPetWidget_{userId} saves as
 * the start page widgets. Mines, Plinko, Roulette and Blackjack come from
 * hub-games.js and share ONE play balance ("munten", in the per-user
 * sscUserEconomy_{userId} economy, never real money).
 *
 * Every colour is a theme variable (--ssc-*) with a system-colour fallback, so
 * a light theme gives a light hub, a dark one a dark hub, and a wallpaper
 * shows through the glass.
 *
 * Everything lives in one shadow root on <html>. Animations are transform and
 * opacity only; the overlay is display:none while closed, so nothing runs in
 * the background, and the browser holds rAF while the tab is hidden.
 *
 * Loaded lazily (lazy.js module "hub") on the first click on the button.
 */
(function () {
  "use strict";

  if (window.sscSkipPage) return;
  if (window.sscHubOpen) return;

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

  function fmt(n) {
    return Math.round(n).toLocaleString("nl-BE");
  }

  function storageGet(keys) {
    return new Promise(function (resolve) {
      try {
        chrome.storage.local.get(keys, function (res) {
          resolve(chrome.runtime.lastError ? {} : res || {});
        });
      } catch (e) {
        resolve({});
      }
    });
  }

  function storageRemove(key) {
    try {
      chrome.storage.local.remove(key);
    } catch (e) {
      /* Extension reloaded: nothing to remove from this page. */
    }
  }

  function storageSet(key, value) {
    try {
      var payload = {};
      payload[key] = value;
      chrome.storage.local.set(payload);
    } catch (e) {
      /* Extension reloaded: this page keeps its copy until the next load. */
    }
  }

  function loadModule(name) {
    if (typeof window.sscLoadModule !== "function") return Promise.resolve(false);
    return window.sscLoadModule(name).then(function () {
      return true;
    }, function () {
      return false;
    });
  }

  var ARROW_LEFT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ARROW_RIGHT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var CLOSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';

  function icon(markup) {
    var s = h("span", "hub-ico");
    s.innerHTML = markup;
    return s;
  }

  /* Island art: 3D renders (Blender, poly.pizza CC-BY models, see assets/islands/CREDITS.md) in assets/islands/<id>.webp. */
  /*
   * The stadium and the calculator keep their original hand-drawn SVG islands;
   * the other four use the 3D renders (assets/islands, see CREDITS.md).
   */
  function islandSvg(id, top, object) {
    var g = "hub" + id;
    return (
      '<svg viewBox="0 0 240 205" aria-hidden="true"><defs>' +
      '<linearGradient id="' + g + 't" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + top[0] + '"/><stop offset="1" stop-color="' + top[1] + '"/></linearGradient>' +
      '<linearGradient id="' + g + 'r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a6a52"/><stop offset=".55" stop-color="#5b4334"/><stop offset="1" stop-color="#2e2119"/></linearGradient>' +
      '<radialGradient id="' + g + 'h" cx=".38" cy=".3" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
      "</defs>" +
      '<path d="M24 118C30 146 70 160 96 176c12 8 16 22 24 23 8-1 14-15 26-24 26-15 64-29 70-57z" fill="url(#' + g + 'r)"/>' +
      '<path d="M120 199c8-1 14-15 26-24 26-15 64-29 70-57l-48 24-30 30z" fill="#000" opacity=".22"/>' +
      '<path d="M24 118c6 28 46 42 72 58l-14-36z" fill="#fff" opacity=".07"/>' +
      '<path d="M96 176l24 23 18-27-20-20z" fill="#000" opacity=".1"/>' +
      '<path d="M24 118a96 28 0 0 0 192 0v9a96 28 0 0 1-192 0z" fill="' + top[2] + '"/>' +
      '<ellipse cx="120" cy="118" rx="96" ry="28" fill="url(#' + g + 't)"/>' +
      '<ellipse cx="120" cy="118" rx="96" ry="28" fill="url(#' + g + 'h)"/>' +
      '<path d="M40 128l3 9 4-7M190 130l2 8 4-6M80 140l3 7 3-6" fill="' + top[2] + '"/>' +
      '<path d="M26 170l9-7 9 4-2 9-10 3z" fill="#6b5241"/><path d="M35 163l9 4-2 9z" fill="#000" opacity=".25"/>' +
      '<path d="M196 158l7-5 7 3-1 7-8 2z" fill="#6b5241"/>' +
      object +
      "</svg>"
    );
  }

  var SVG_ART = {
    stadion: function () {
      return islandSvg("t", ["#7be08e", "#33a552", "#26803f"],
        '<defs><linearGradient id="hubtw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e5e7eb"/><stop offset="1" stop-color="#9ca3af"/></linearGradient>' +
        '<linearGradient id="hubtp" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#22c55e"/><stop offset=".5" stop-color="#4ade80"/><stop offset="1" stop-color="#16a34a"/></linearGradient>' +
        '<linearGradient id="hubtl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff7c2" stop-opacity=".75"/><stop offset="1" stop-color="#fff7c2" stop-opacity="0"/></linearGradient></defs>' +
        '<path d="M60 52l-14 52h28zM180 52l-14 52h28z" fill="url(#hubtl)"/>' +
        '<ellipse cx="120" cy="116" rx="72" ry="14" fill="#000" opacity=".16"/>' +
        '<path d="M50 96a70 25 0 0 0 140 0v12a70 25 0 0 1-140 0z" fill="#6b7280"/>' +
        '<ellipse cx="120" cy="96" rx="70" ry="25" fill="url(#hubtw)"/>' +
        '<ellipse cx="120" cy="96" rx="61" ry="20" fill="none" stroke="#fff" stroke-opacity=".55" stroke-dasharray="3 3"/>' +
        '<ellipse cx="120" cy="97" rx="50" ry="15" fill="url(#hubtp)"/>' +
        '<ellipse cx="120" cy="97" rx="40" ry="10.5" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.2"/>' +
        '<path d="M120 86.5v21" stroke="#fff" stroke-opacity=".85" stroke-width="1.2"/>' +
        '<ellipse cx="120" cy="97" rx="6" ry="2.6" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.1"/>' +
        '<circle cx="128" cy="99" r="2.2" fill="#fff"/>' +
        '<path d="M60 104V52M180 104V52" stroke="#4b5563" stroke-width="2.5"/>' +
        '<rect x="52" y="46" width="16" height="8" rx="2" fill="#374151"/><rect x="172" y="46" width="16" height="8" rx="2" fill="#374151"/>' +
        '<circle class="hub-lamp" cx="56" cy="50" r="2" fill="#fffbe0"/><circle class="hub-lamp" cx="64" cy="50" r="2" fill="#fffbe0"/>' +
        '<circle class="hub-lamp" cx="176" cy="50" r="2" fill="#fffbe0"/><circle class="hub-lamp" cx="184" cy="50" r="2" fill="#fffbe0"/>' +
        '<path d="M96 72l4-12M140 72l-4-12" stroke="#ef4444" stroke-width="2"/><path d="M100 60l8 2-8 3zM136 60l-8 2 8 3z" fill="#ef4444"/>'
      );
    },
    calc: function () {
      var keys = "";
      var colors = ["#3b4556", "#3b4556", "#3b4556", "#5b7fa8"];
      for (var r = 0; r < 5; r++) {
        for (var c = 0; c < 4; c++) {
          var fill = r === 0 ? "#7dd3fc" : c === 3 ? colors[3] : colors[c];
          keys += '<rect x="' + (100 + c * 11) + '" y="' + (70 + r * 8) + '" width="8" height="5" rx="1.6" fill="' + fill + '"/>';
        }
      }
      return islandSvg("c", ["#c7d2e0", "#8fa0b8", "#6b7a92"],
        '<defs><linearGradient id="hubcb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a4558"/><stop offset="1" stop-color="#121722"/></linearGradient>' +
        '<linearGradient id="hubcs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d7f5e9"/><stop offset="1" stop-color="#9fd8c3"/></linearGradient></defs>' +
        '<ellipse cx="124" cy="121" rx="38" ry="8" fill="#000" opacity=".2"/>' +
        '<g transform="rotate(-6 120 70)">' +
        '<path d="M148 22l8 4v92l-8 2z" fill="#0b0f17"/>' +
        '<rect x="94" y="18" width="56" height="102" rx="9" fill="url(#hubcb)"/>' +
        '<rect x="94.5" y="18.5" width="55" height="101" rx="8.5" fill="none" stroke="#fff" stroke-opacity=".14"/>' +
        '<rect x="100" y="26" width="44" height="32" rx="3" fill="url(#hubcs)"/>' +
        '<path d="M102 46h40M122 28v28" stroke="#1d4d3f" stroke-opacity=".3" stroke-width=".8"/>' +
        '<path class="hub-graph" d="M102 50c5 0 6-18 12-18s7 22 13 22 7-14 13-14 3 4 4 4" fill="none" stroke="#0f5132" stroke-width="1.6" stroke-linecap="round"/>' +
        '<text x="100" y="66" font-size="5" font-weight="800" fill="#cbd5e1" font-family="system-ui, sans-serif">TI-84 Plus CE</text>' +
        keys +
        '<circle cx="122" cy="114" r="3" fill="#2a3242"/>' +
        "</g>"
      );
    },
  };

  /* c1 / c2 tint each island from the theme's own palette. */
  var ISLANDS = [
    { id: "arcade", kicker: "Spellen", title: "Arcade", sub: "Elf spellen, één speelhal. Verbreek je records.", c1: "var(--hb-acc)", c2: "var(--hb-red)" },
    { id: "school", kicker: "Resultaten", title: "School", sub: "Je punten en evaluaties.", c1: "var(--hb-blue)", c2: "var(--hb-acc)" },
    { id: "stadion", kicker: "Ultimate Team", title: "Stadion", sub: "Je team en de competitie.", c1: "var(--hb-green)", c2: "var(--hb-gold)" },
    { id: "farm", kicker: "Bouw & oogst", title: "Boerderij", sub: "Zaai, oogst, bak en lever bestellingen.", c1: "var(--hb-orange)", c2: "var(--hb-red)" },
    { id: "chess", kicker: "Denksport", title: "Schaken", sub: "Tegen bots of een vriend.", c1: "var(--hb-ink)", c2: "var(--hb-acc)" },
    { id: "calc", kicker: "TI-84", title: "Rekentoestel", sub: "Programma's op je rekenmachine.", c1: "var(--hb-blue)", c2: "var(--hb-ink)" },
  ];

  /* ================================================================ */
  /* Arcade data                                                       */
  /* ================================================================ */

  /*
   * One economy per Smartschool user: sscUserEconomy_{userId} ("local" when anonymous).
   * It holds the arcade balance (munten, never real money) and what the farm bought
   * with it. The numbers (not the per-game records) also sync to economies/{userId}.
   */
  var ARCADE_KEY = "sscUserEconomy";
  var OLD_KEY = "sscArcade";
  var arcadeKey = ARCADE_KEY;
  var START_COINS = 1000;
  /*
   * adminSetAt: set only by the admin panel when it edits a balance. A server value with a newer
   * adminSetAt always wins over this device, even when this device has a newer updatedAt; the
   * device echoes the value back and never raises it (the database rules enforce that).
   */
  var arcade = { coins: START_COINS, best: {}, peak: START_COINS, barn: 0, toys: 0, fert: 0, updatedAt: 0, adminSetAt: 0, unlimited: 0, cheatAt: 0, cheatSum: 0 };
  var arcadeLoaded = null;
  var coinListeners = [];
  var economyUid = "";

  function num(v, fallback) {
    v = Number(v);
    return isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
  }

  function takeEconomy(v) {
    if (!v || typeof v !== "object") return;
    arcade.coins = num(v.coins, START_COINS);
    arcade.best = v.best && typeof v.best === "object" ? v.best : arcade.best;
    arcade.peak = num(v.peak, arcade.coins) || arcade.coins;
    arcade.barn = Math.min(3, num(v.barn, 0));
    arcade.toys = num(v.toys, 0) & 7;
    arcade.fert = num(v.fert, 0);
    arcade.updatedAt = num(v.updatedAt, 0);
    // the coin-script mark is never lost to an older copy; only the owner's admin board clears it (a newer adminSetAt)
    var adminEdit = num(v.adminSetAt, 0) > arcade.adminSetAt;
    arcade.cheatAt = adminEdit ? num(v.cheatAt, 0) : Math.max(arcade.cheatAt, num(v.cheatAt, 0));
    arcade.cheatSum = adminEdit ? num(v.cheatSum, 0) : Math.max(arcade.cheatSum, num(v.cheatSum, 0));
    arcade.adminSetAt = num(v.adminSetAt, arcade.adminSetAt);
    arcade.unlimited = num(v.unlimited, 0) ? 1 : 0;   // only the owner's admin board sets this (the database rules refuse anyone else)
  }

  /*
   * Coins can only be changed through coinTake / coinGive. Winning needs a real (trusted) click or key in the last two minutes, so a script
   * that fires synthetic events cannot farm coins. The database rules (database.rules.json, "economies") tie a balance to one anonymous
   * account and let it grow through a credit bucket (CREDIT_CAP, refilled 1 coin per 10 ms): a big honest win fits in the bucket, repeating
   * it does not. A balance is NEVER cut back here: what the database does not accept yet stays on this device and is synced in steps as the
   * bucket refills. A browser extension runs on the player's own computer, so this makes cheating bounded, it cannot make it impossible.
   */
  var lastGesture = 0;
  ["pointerdown", "keydown", "click"].forEach(function (t) {
    document.addEventListener(t, function (e) { if (e.isTrusted) lastGesture = Date.now(); }, true);
  });
  function coinTake(n) {
    n = Math.floor(n);
    if (!(n > 0)) return false;
    if (arcade.unlimited) return true;
    if (n > arcade.coins) return false;
    arcade.coins -= n;
    saveArcade();
    return true;
  }
  function coinGive(n) {
    n = Math.floor(n);
    if (!(n > 0) || arcade.unlimited || Date.now() - lastGesture > 120000) return false;
    arcade.coins += n;
    arcade.peak = Math.max(arcade.peak, arcade.coins);
    saveArcade();
    return true;
  }
  /*
   * window.sscHubEconomy.give is how the chess game, the grade guess and the home widgets pay: at most a few hundred thousand coins a
   * minute. The coin script calls it from the console to fill a balance up to 1e300 at once. More than SCRIPT_GIVE coins through it in
   * one minute marks the balance (cheatAt, cheatSum); the owner's admin board (Straffen) lists marked balances.
   */
  var SCRIPT_GIVE = 100000000, outsideGives = [];   // 100 million a minute: far above any honest payout through this door
  function giveFromOutside(n) {
    n = Math.floor(Number(n));
    var now = Date.now();
    outsideGives = outsideGives.filter(function (g) { return now - g.t < 60000; });
    if (n > 0) outsideGives.push({ t: now, n: n });
    var sum = outsideGives.reduce(function (s, g) { return s + g.n; }, 0);
    if (!coinGive(n)) return false;
    if (sum > SCRIPT_GIVE) {
      if (!arcade.cheatAt) arcade.cheatAt = now;
      arcade.cheatSum = Math.max(arcade.cheatSum, Math.min(sum, 1e15));
    }
    return true;
  }
  function coinText(n) {
    return arcade.unlimited ? "∞" : fmt(n);
  }
  /* The last record the database accepted for this account (coins, updatedAt, credit); null while there is none. */
  var syncBase = null;
  var CREDIT_CAP = 5000000;
  function takeBase(server) {
    syncBase = server ? { coins: num(server.coins, 0), updatedAt: num(server.updatedAt, 0), credit: server.credit === undefined || server.credit === null ? undefined : num(server.credit, 0) } : null;
  }
  /** The credit the rules give at `updatedAt`: what was left + 1 coin per 10 ms since the last accepted write (at most an hour), never above the cap. */
  function creditAt(updatedAt) {
    var left = syncBase && syncBase.credit !== undefined ? syncBase.credit : CREDIT_CAP;
    var dt = syncBase ? Math.max(0, Math.min(3600000, updatedAt - syncBase.updatedAt)) : 0;
    return Math.min(CREDIT_CAP, left + dt / 10);
  }
  /** What to send: the whole balance when the database takes it, otherwise as much as the credit allows now (the rest follows later). */
  function economyToSend() {
    var coins = arcade.coins, credit = CREDIT_CAP;
    if (!syncBase) {
      if (!arcade.unlimited) coins = Math.min(coins, 200000);
    } else {
      var av = creditAt(arcade.updatedAt), grow = arcade.unlimited ? 0 : Math.max(0, coins - syncBase.coins);
      if (grow > av) { grow = Math.floor(av); coins = syncBase.coins + grow; }
      credit = Math.floor(av - grow);
    }
    sentWho = myClass + "|" + myName();
    return { coins: coins, peak: arcade.peak, barn: arcade.barn, toys: arcade.toys, fert: arcade.fert, updatedAt: arcade.updatedAt, adminSetAt: arcade.adminSetAt, unlimited: arcade.unlimited, credit: credit,
      cheatAt: arcade.cheatAt, cheatSum: arcade.cheatSum, cls: myClass, name: myName() };
  }
  // The class and name go with the balance, so the owner's admin board can show every class. Cleaned to what the database accepts.
  var myClass = "", sentWho = null;
  function myName() {
    var node = document.querySelector(".js-btn-profile .hlp-vert-box span");
    return ((node && (node.getAttribute("data-ssc-orig-name") || node.textContent)) || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40);
  }

  /** True when the server copy was changed by an admin after this device last saw it. */
  function adminNewer(server) {
    return !!server && num(server.adminSetAt, 0) > arcade.adminSetAt;
  }

  /** A message to background.js; null on any error, and after 6 s at most (a slow network must never freeze the Arcade). */
  function askBackground(msg) {
    return new Promise(function (resolve) {
      var t = setTimeout(function () { resolve(null); }, 6000);
      try {
        chrome.runtime.sendMessage(msg, function (res) {
          clearTimeout(t);
          resolve(chrome.runtime.lastError ? null : res);
        });
      } catch (e) {
        clearTimeout(t);
        resolve(null);
      }
    });
  }

  // Only students of the owner's school are listed in the admin board (background.js empties class and name for other schools too).
  var OWN_SCHOOL = typeof location !== "undefined" && location.hostname === "dbh.smartschool.be";
  function loadArcade() {
    if (!arcadeLoaded) {
      // the class is looked up next to the coins (never waited for: the lobby and the games wait on loadArcade)
      var classKnown = typeof window.sscClassAccess === "function"
        ? Promise.resolve(window.sscClassAccess()).then(function (a) { myClass = String((a && a.className) || "").replace(/[.$#\[\]\/\u0000-\u001f]/g, "").trim().slice(0, 40); }, function () {})
        : Promise.resolve();
      arcadeLoaded = userKeySuffix().then(function (uid) {
        economyUid = uid;
        arcadeKey = ARCADE_KEY + "_" + uid;
        var oldKey = OLD_KEY + "_" + uid;
        return storageGet([arcadeKey, oldKey, OLD_KEY]);
      }).then(function (res) {
        var v = res[arcadeKey];
        // The arcade-only balance (sscArcade_{userId}, or the even older shared one) moves in once.
        if (!v) {
          v = res[OLD_KEY + "_" + economyUid] || res[OLD_KEY];
          if (v && typeof v === "object") storageSet(arcadeKey, v);
        }
        takeEconomy(v);
        if (economyUid === "local") return null;
        return askBackground({ type: "ssc:stateGet", kind: "economy", userId: economyUid }).then(function (reply) {
          var server = reply && reply.ok && reply.state;
          if (reply && reply.ok) takeBase(server);
          if (server && (num(server.updatedAt, 0) > arcade.updatedAt || adminNewer(server))) {
            takeEconomy(Object.assign({ best: arcade.best }, server));
            storageSet(arcadeKey, snapshot());
          } else if (reply && reply.ok && arcade.updatedAt) {
            pushEconomy();
          }
          if (!reply || !reply.ok) return;
          // once the class is known (students of the owner's school only): make sure the admin board lists this student
          classKnown.then(function () {
            if (!OWN_SCHOOL || !myClass) return;
            var me = myClass + "|" + myName();
            if (!server && !arcade.updatedAt) {
              // a new student who never played: nothing here and nothing online, so a starting balance is stored.
              // Never done when either side has coins (that would overwrite them).
              arcade.updatedAt = Date.now();
              storageSet(arcadeKey, snapshot());
              pushEconomy();
            } else if (sentWho !== me && (!server || (server.cls || "") + "|" + (server.name || "") !== me)) {
              // the online copy (or what was just sent before the class was known) misses the class or name: send it along
              pushEconomy();
            }
          });
        });
      }).catch(function (e) {
        // never leave a rejected promise behind: the lobby and every game wait on it; the next open tries again
        console.error("[SSC] arcade load", e);
        arcadeLoaded = null;
      });
    }
    return arcadeLoaded;
  }

  function snapshot() {
    return { coins: arcade.coins, best: arcade.best, peak: arcade.peak, barn: arcade.barn, toys: arcade.toys, fert: arcade.fert, updatedAt: arcade.updatedAt, adminSetAt: arcade.adminSetAt, unlimited: arcade.unlimited, cheatAt: arcade.cheatAt, cheatSum: arcade.cheatSum };
  }

  var lastAdminCheck = 0;
  function pushEconomy() {
    if (!economyUid || economyUid === "local") return;
    var send = function () {
      var state = economyToSend();
      askBackground({ type: "ssc:stateSave", kind: "economy", userId: economyUid, state: state }).then(function (reply) {
        if (reply && reply.ok) takeBase(state);
        // The rules refuse a write that would overwrite an admin edit: read it and take it.
        else if (reply && reply.ok === false && reply.error === "http") adoptAdmin();
      });
    };
    var adoptAdmin = function () {
      return askBackground({ type: "ssc:stateGet", kind: "economy", userId: economyUid }).then(function (reply) {
        var server = reply && reply.ok && reply.state;
        if (reply && reply.ok) takeBase(server);
        if (!adminNewer(server)) return false;
        takeEconomy(Object.assign({ best: arcade.best }, server));
        storageSet(arcadeKey, snapshot());
        coinListeners.forEach(function (fn) { fn(arcade.coins); });
        return true;
      });
    };
    // Compare before overwrite: if an admin edited the balance after this device last read it, take
    // that value instead of pushing ours over it. Checked at most every 20 s to spare the database.
    if (Date.now() - lastAdminCheck < 20000) { send(); return; }
    lastAdminCheck = Date.now();
    adoptAdmin().then(function (adopted) { if (!adopted) send(); });
  }

  var saveTimer = 0;
  function saveArcade() {
    clearTimeout(saveTimer);
    arcade.updatedAt = Date.now();
    saveTimer = setTimeout(function () {
      storageSet(arcadeKey, snapshot());
      pushEconomy();
    }, 250);
    coinListeners.forEach(function (fn) {
      fn(arcade.coins);
    });
  }

  /* The farm spends the same coins the arcade wins: window.sscHubEconomy. */
  window.sscHubEconomy = {
    ready: function () {
      return loadArcade();
    },
    coins: function () {
      return arcade.coins;
    },
    take: function (n) {
      return coinTake(n);
    },
    /** True for an account the admin set to unlimited: the farm shows the infinity sign. */
    unlimited: function () {
      return !!arcade.unlimited;
    },
    /** Adds coins. The farm never calls this: coins are won in the arcade and only spent on the farm. */
    give: function (n) {
      giveFromOutside(n);
    },
    /** The Smartschool user the economy belongs to, and the per-user storage the farm game saves in. */
    uid: function () {
      return economyUid || "local";
    },
    load: function (key) {
      return storageGet([key]).then(function (res) {
        return res[key] || null;
      });
    },
    save: function (key, value) {
      storageSet(key, value);
    },
    ask: askBackground,
    farm: function () {
      return { barn: arcade.barn, toys: arcade.toys, fert: arcade.fert };
    },
    setFarm: function (patch) {
      if (patch.barn !== undefined) arcade.barn = Math.max(0, Math.min(3, Math.floor(patch.barn)));
      if (patch.toys !== undefined) arcade.toys = Math.floor(patch.toys) & 7;
      if (patch.fert !== undefined) arcade.fert = Math.max(0, Math.floor(patch.fert));
      saveArcade();
    },
    onChange: function (fn) {
      coinListeners.push(fn);
      return function () {
        coinListeners = coinListeners.filter(function (f) {
          return f !== fn;
        });
      };
    },
  };

  /* The widget games keep their records in the widget data. */
  function widgetBest() {
    return storageGet(["sscWidgetData"]).then(function (res) {
      var d = res.sscWidgetData || {};
      return {
        snake: Number((d.snake || {}).best) || 0,
        g2048: Number((d.g2048 || {}).best) || 0,
      };
    });
  }

  /* ================================================================ */
  /* Shell                                                             */
  /* ================================================================ */

  var host = null;
  var shadow = null;
  var root = null;
  var stageEl = null;
  var clockEl = null;
  var greetEl = null;
  var viewDispose = [];
  var view = "home";
  var subBack = null; // what Escape does inside a sub view
  var goneTimer = 0;
  var clockTimer = 0;

  function greeting() {
    var hr = new Date().getHours();
    return hr < 6 ? "Goedenacht" : hr < 12 ? "Goedemorgen" : hr < 18 ? "Goedemiddag" : "Goedenavond";
  }

  function paintClock() {
    if (!clockEl) return;
    var d = new Date();
    var two = function (n) {
      return (n < 10 ? "0" : "") + n;
    };
    clockEl.textContent = d.toLocaleDateString("nl-BE", { weekday: "long", day: "numeric", month: "long" }) + " · " + two(d.getHours()) + ":" + two(d.getMinutes());
    greetEl.textContent = greeting();
  }

  function build() {
    if (host) return;
    host = document.createElement("div");
    host.id = "ssc-hub-host";
    shadow = host.attachShadow({ mode: "open" });
    var style = document.createElement("style");
    var kit = window.sscWidgetKit && window.sscWidgetKit.CSS ? window.sscWidgetKit.CSS : "";
    style.textContent = CSS + "\n" + (window.sscHubGamesCss || "");
    shadow.appendChild(style);
    // The widget card styles arrive with the widgets module, later.
    var kitStyle = document.createElement("style");
    kitStyle.setAttribute("data-kit", "1");
    kitStyle.textContent = kit;
    shadow.appendChild(kitStyle);

    root = h("div", "hub");
    root.setAttribute("data-open", "0");
    root.setAttribute("data-gone", "1");
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-label", "Hub");

    var bg = h("div", "hub-bg");
    bg.appendChild(h("span", "hub-blob hub-blob--a"));
    bg.appendChild(h("span", "hub-blob hub-blob--b"));
    bg.appendChild(h("span", "hub-blob hub-blob--c"));
    bg.appendChild(h("span", "hub-grid-lines"));
    root.appendChild(bg);

    var shell = h("div", "hub-shell");
    var top = h("header", "hub-top");
    var brand = h("div", "hub-brand");
    var logo = h("img", "hub-logo");
    try {
      logo.src = chrome.runtime.getURL("assets/icons/logo.svg");
    } catch (e) {
      logo.hidden = true;
    }
    logo.alt = "";
    brand.appendChild(logo);
    var words = h("div", "hub-brand-words");
    greetEl = h("span", "hub-greet", greeting());
    words.appendChild(greetEl);
    words.appendChild(h("span", "hub-title", "Hub"));
    brand.appendChild(words);
    top.appendChild(brand);
    var right = h("div", "hub-top-right");
    clockEl = h("span", "hub-clock");
    right.appendChild(clockEl);
    var close = btn("hub-round");
    close.setAttribute("aria-label", "Sluiten");
    close.title = "Sluiten (Esc)";
    close.appendChild(icon(CLOSE));
    close.addEventListener("click", closeHub);
    // Forum of class 5D-TWE: levels and themes made by classmates. Shown on the home view for that class (and the owner) only.
    forumBtn = btn("hub-forum");
    forumBtn.hidden = true;
    forumBtn.appendChild(icon('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5.5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-4.5 3.5v-3.5H5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>')); forumBtn.appendChild(h("span", null, "Forum"));
    forumBtn.setAttribute("aria-label", "Forum van klas 5D-TWE: levels en thema's");
    forumBtn.addEventListener("click", function () {
      loadModule("forum").then(function () { window.sscForumOpen({ tab: "levels" }); });
    });
    right.insertBefore(forumBtn, clockEl.nextSibling);
    right.appendChild(close);
    top.appendChild(right);
    shell.appendChild(top);

    stageEl = h("main", "hub-stage");
    shell.appendChild(stageEl);
    root.appendChild(shell);
    shadow.appendChild(root);
  }

  function ensureKitCss() {
    var tag = shadow && shadow.querySelector("style[data-kit]");
    if (tag && !tag.textContent && window.sscWidgetKit && window.sscWidgetKit.CSS) tag.textContent = window.sscWidgetKit.CSS;
  }

  function clearView() {
    var list = viewDispose;
    viewDispose = [];
    list.forEach(function (fn) {
      try {
        fn();
      } catch (e) {
        /* One cleanup must not block the next view. */
      }
    });
    subBack = null;
    if (stageEl) stageEl.textContent = "";
  }

  function onKey(e) {
    if (!isOpen() || e.key !== "Escape") return;
    if (stageEl && stageEl.querySelector(".pzm")) return; // a dialog inside a game closes itself first
    e.stopPropagation();
    e.preventDefault();
    if (puzzleClose) puzzleClose();
    else if (subBack) subBack();
    else closeHub();
  }

  function isOpen() {
    return !!root && root.getAttribute("data-open") === "1";
  }

  function openHub(initial) {
    build();
    if (!host.isConnected) document.documentElement.appendChild(host);
    clearTimeout(goneTimer);
    root.removeAttribute("data-gone");
    void root.offsetWidth; // start the fade from the hidden state
    root.setAttribute("data-open", "1");
    document.addEventListener("keydown", onKey, true);
    paintClock();
    clearInterval(clockTimer);
    clockTimer = setInterval(paintClock, 20000);
    if (initial === "calc") {
      // The calculator only exists for its class; anyone else lands on the home view.
      homeAccess().then(function (a) {
        if (!isOpen()) return;
        if (a.calc) showCalc();
        else showHome();
      });
    } else showHome();
    root.scrollTop = 0;
  }

  function closeHub() {
    if (!isOpen()) return;
    root.setAttribute("data-open", "0");
    document.removeEventListener("keydown", onKey, true);
    clearInterval(clockTimer);
    clearView();
    goneTimer = setTimeout(function () {
      root.setAttribute("data-gone", "1");
    }, 320);
  }

  /* ================================================================ */
  /* Home: the options                                                 */
  /* ================================================================ */


  function attachTilt(card, tilt, shine) {
    var frame = 0;
    var px = 0.5;
    var py = 0.5;
    function apply() {
      frame = 0;
      tilt.style.transform = "rotateX(" + ((0.5 - py) * 9).toFixed(2) + "deg) rotateY(" + ((px - 0.5) * 12).toFixed(2) + "deg)";
      shine.style.transform = "translate3d(" + (px * 100).toFixed(1) + "%, " + (py * 100).toFixed(1) + "%, 0)";
    }
    card.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch") return;
      var r = card.getBoundingClientRect();
      px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      py = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
      card.setAttribute("data-hover", "1");
      if (!frame) frame = requestAnimationFrame(apply);
    });
    card.addEventListener("pointerleave", function () {
      card.removeAttribute("data-hover");
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      tilt.style.transform = "";
    });
  }

  function islandCard(def, i) {
    var card = h("div", "isl isl--" + def.id);
    card.setAttribute("role", "button");
    card.setAttribute("tabindex", "0");
    card.setAttribute("aria-label", def.title + ": " + def.sub);
    card.style.setProperty("--i", String(i));
    card.style.setProperty("--c1", def.c1);
    card.style.setProperty("--c2", def.c2);

    var tilt = h("div", "isl-tilt");
    tilt.appendChild(h("div", "isl-glass"));
    var text = h("div", "isl-text");
    text.appendChild(h("span", "isl-kicker", def.kicker));
    text.appendChild(h("h3", "isl-title", def.title));
    text.appendChild(h("p", "isl-sub", def.sub));
    var meta = h("div", "isl-meta");
    text.appendChild(meta);
    tilt.appendChild(text);

    var art = h("div", "isl-art");
    var float = h("div", "isl-float");
    if (SVG_ART[def.id]) float.innerHTML = SVG_ART[def.id](); // fixed markup from this file
    else {
      var img = h("img");
      img.src = chrome.runtime.getURL("assets/islands/" + def.id + ".webp");
      img.alt = "";
      img.decoding = "async";
      img.draggable = false;
      float.appendChild(img);
    }
    art.appendChild(h("div", "isl-shadow"));
    art.appendChild(float);
    tilt.appendChild(art);

    var go = h("span", "isl-go");
    go.appendChild(icon(ARROW_RIGHT));
    tilt.appendChild(go);

    var shineWrap = h("div", "isl-shine");
    var shine = h("i");
    shineWrap.appendChild(shine);
    tilt.appendChild(shineWrap);
    card.appendChild(tilt);
    attachTilt(card, tilt, shine);

    function activate() {
      card.setAttribute("data-press", "1");
      setTimeout(function () {
        card.removeAttribute("data-press");
        // Esc or a second click during the press animation must not open a view twice or in a closed hub.
        if (isOpen() && view === "home" && card.isConnected) ACTIONS[def.id]();
      }, 140);
    }
    card.addEventListener("click", activate);
    // a head start: the island's code starts loading while the pointer is on it
    var PRELOAD = { stadion: "team", farm: "farm", chess: "chess" };
    if (PRELOAD[def.id]) card.addEventListener("pointerenter", function () { loadModule(PRELOAD[def.id]); }, { once: true });
    card.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        activate();
      }
    });
    return { node: card, meta: meta };
  }

  function chip(text, cls) {
    return h("span", "isl-chip" + (cls ? " " + cls : ""), text);
  }

  var homeToken = 0;
  var forumBtn = null;

  /** { calc, league } for this account; closed (both false) when unknown or slow, so other classes never see them. */
  function homeAccess() {
    var none = { calc: false, league: false };
    var ask = typeof window.sscClassAccess === "function" ? window.sscClassAccess() : Promise.resolve(none);
    return Promise.race([
      ask.then(function (a) { return a || none; }, function () { return none; }),
      new Promise(function (resolve) { setTimeout(function () { resolve(none); }, 2500); }),
    ]);
  }

  function showHome() {
    clearView();
    view = "home";
    var token = ++homeToken;
    homeAccess().then(function (access) {
      if (forumBtn) {
        forumBtn.hidden = !access.league;
        if (!access.league && typeof window.sscGetUserId === "function" && typeof window.sscIsAdminUi === "function") {
          Promise.resolve(window.sscGetUserId()).then(function (uid) { if (window.sscIsAdminUi(uid)) forumBtn.hidden = false; }, function () {});
        }
      }
      if (token === homeToken && isOpen() && view === "home") renderHome(access);
    });
  }

  /*
   * The calculator and the league are only for one class. Everyone else gets
   * no trace of them: no calculator island, no "competitie" on the stadium.
   * Chess then takes the small square and the calculator, when there, is the
   * wide bar at the bottom.
   */
  var lastWorldPlace = null;
  function renderHome(access) {
    renderList(access);
  }

  /** The planets (hub-world.js), full screen. Falls back to the list of islands when the module or WebGL is missing. */
  function renderWorld(access) {
    var box = h("div", "hub-world hub-view");
    stageEl.appendChild(box);
    var token = homeToken;
    loadModule("world").then(function (ok) {
      if (token !== homeToken || !isOpen() || view !== "home" || !box.isConnected) return;
      var W = window.sscHubWorld;
      if (!ok || !W || !W.supported()) {
        box.remove();
        renderList(access);
        return;
      }
      root.setAttribute("data-world", "1");
      viewDispose.push(function () { root.removeAttribute("data-world"); });
      // one planet per island; the calculator is a small button top right (only for the class that has it)
      var places = ISLANDS.filter(function (d) { return d.id !== "calc"; }).map(function (d) {
        return { id: d.id, title: d.title, sub: d.id === "stadion" && !access.league ? "Je team en je kaarten." : d.sub, cover: chrome.runtime.getURL("assets/games/world-" + d.id + "-thumb.jpg") };
      });
      var w = W.mount(box, {
        places: places,
        from: lastWorldPlace,
        onOpen: function (id) {
          lastWorldPlace = id;
          if (isOpen() && view === "home" && ACTIONS[id]) ACTIONS[id]();
        },
      });
      viewDispose.push(w.dispose);
      // top left: the greeting; top right: coins, forum and close (the Hub's header is hidden here)
      var hello = h("span", "wl-hello");
      hello.appendChild(h("b", null, greeting()));
      hello.appendChild(h("span", null, " · Hub"));
      w.corner.appendChild(hello);
      var coins = h("span", "wl-coins", "…");
      w.bar.appendChild(coins);
      loadArcade().then(function () { coins.textContent = coinText(arcade.coins) + " munten"; });
      if (forumBtn) {
        var forum = btn(null, "Forum");
        forum.type = "button";
        forum.hidden = forumBtn.hidden;
        forum.setAttribute("aria-label", forumBtn.getAttribute("aria-label") || "Forum");
        forum.addEventListener("click", function () { forumBtn.click(); });
        w.bar.appendChild(forum);
        // the owner's check is async: follow the header button
        var mo = typeof MutationObserver === "function" ? new MutationObserver(function () { forum.hidden = forumBtn.hidden; }) : null;
        if (mo) { mo.observe(forumBtn, { attributes: true, attributeFilter: ["hidden"] }); viewDispose.push(function () { mo.disconnect(); }); }
      }
      if (access.calc && ACTIONS.calc) {
        var calc = btn(null, "");
        calc.setAttribute("aria-label", "Rekentoestel");
        calc.title = "Rekentoestel";
        calc.appendChild(icon('<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="8" y="6" width="8" height="3.5" rx="1" fill="currentColor"/><path d="M8.5 13h1M12 13h1M15 13h.5M8.5 16.5h1M12 16.5h1M15 16.5h.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'));
        calc.addEventListener("click", function () { if (isOpen() && view === "home") ACTIONS.calc(); });
        w.bar.appendChild(calc);
      }
      var shut = btn(null, "");
      shut.type = "button";
      shut.setAttribute("aria-label", "Sluiten");
      shut.title = "Sluiten (Esc)";
      shut.appendChild(icon(CLOSE));
      shut.addEventListener("click", closeHub);
      w.bar.appendChild(shut);
    });
  }

  function renderList(access) {
    var grid = h("div", "hub-home hub-view");
    if (access.calc) grid.setAttribute("data-calc", "1");
    var metas = {};
    ISLANDS.filter(function (def) {
      return def.id !== "calc" || access.calc;
    }).forEach(function (def, i) {
      if (def.id === "stadion" && !access.league) def = Object.assign({}, def, { sub: "Je team en je kaarten." });
      var c = islandCard(def, i);
      metas[def.id] = c.meta;
      grid.appendChild(c.node);
    });
    stageEl.appendChild(grid);

    // Live facts on the islands.
    ["Snake", "2048", "Mines", "Plinko", "Roulette", "Blackjack"].forEach(function (n) {
      metas.arcade.appendChild(chip(n));
    });
    Promise.all([loadArcade(), widgetBest()]).then(function (out) {
      var coins = chip(coinText(arcade.coins) + " munten", "isl-chip--gold");
      metas.arcade.appendChild(coins);
      if (out[1].snake) metas.arcade.appendChild(chip("Snake-record " + fmt(out[1].snake)));
    });
    metas.school.appendChild(chip(/\/results/.test(location.pathname) ? "Je bent hier" : "Naar je punten"));
    metas.stadion.appendChild(chip(access.league ? "Team · competitie" : "Team"));
    if (metas.calc) metas.calc.appendChild(chip("Verbind via USB"));
    ["6 bots", "Klok", "Analyse"].forEach(function (n) {
      metas.chess.appendChild(chip(n));
    });
    farmFacts().then(function (facts) {
      facts.forEach(function (f) {
        metas.farm.appendChild(chip(f));
      });
    });
    var first = grid.querySelector(".isl");
    if (first) setTimeout(function () {
      if (isOpen() && view === "home") first.focus({ preventScroll: true });
    }, 60);
  }

  function userKeySuffix() {
    var get = window.sscGetUserId;
    return (typeof get === "function" ? Promise.resolve(get()) : Promise.resolve(null)).then(function (uid) {
      return uid && uid !== "anoniem" ? uid : "local";
    }, function () {
      return "local";
    });
  }

  function farmFacts() {
    return userKeySuffix().then(function (uid) {
      var fk = "sscFarm3_" + uid;
      return storageGet([fk]).then(function (res) {
        var f = res[fk];
        if (!f || !f.level) return ["Begin je boerderij"];
        return ["Niveau " + f.level, (Array.isArray(f.objs) ? f.objs.length : 0) + " dingen op je erf"];
      });
    });
  }

  var ACTIONS = {
    arcade: function () {
      showArcade();
    },
    farm: function () {
      showFarm();
    },
    school: function () {
      closeHub();
      if (!/^\/results/.test(location.pathname)) location.assign(location.origin + "/results");
    },
    stadion: function () {
      if (typeof window.sscTeamOpenSurfaces === "function") window.sscTeamOpenSurfaces();   // it closes the Hub once the team code is there
      else closeHub();
    },
    calc: function () {
      showCalc();
    },
    chess: function () {
      showChess();
    },
  };

  /* ================================================================ */
  /* Sub views: shared header                                          */
  /* ================================================================ */

  function subHead(kicker, title, onBack, backLabel) {
    var head = h("div", "hub-subhead");
    var back = btn("hub-back");
    back.appendChild(icon(ARROW_LEFT));
    back.appendChild(h("span", null, backLabel || "Hub"));
    back.addEventListener("click", onBack);
    head.appendChild(back);
    var words = h("div", "hub-subwords");
    words.appendChild(h("span", "hub-subkicker", kicker));
    words.appendChild(h("h2", "hub-subtitle", title));
    head.appendChild(words);
    head.appendChild(h("span", "hub-spacer"));
    subBack = onBack;
    return head;
  }

  /* ================================================================ */
  /* Puzzle: the only way to top up, +100 for a right answer          */
  /* ================================================================ */

  var PUZZLE_REWARD = 100;
  var lastPuzzle = 0;
  var puzzleClose = null;

  function pick(n) {
    return Math.floor(Math.random() * n);
  }
  function between(a, b) {
    return a + pick(b - a + 1);
  }

  /*
   * Reasoning puzzles, no calculator: each is generated at random, solved by
   * brute force here and only kept when it has exactly ONE solution, so the
   * answer is always deducible. A maker returns { q, s (monospace block), a }.
   */
  var NAMES = ["A", "B", "C", "D", "E"];

  function shuffled(n) {
    var a = [];
    for (var i = 0; i < n; i++) a.push(i);
    for (var j = n - 1; j > 0; j--) {
      var k = pick(j + 1);
      var t = a[j];
      a[j] = a[k];
      a[k] = t;
    }
    return a;
  }

  function perms(n) {
    var out = [];
    (function rec(cur, rest) {
      if (!rest.length) return out.push(cur);
      rest.forEach(function (x, i) {
        rec(cur.concat(x), rest.slice(0, i).concat(rest.slice(i + 1)));
      });
    })([], shuffled(n).sort());
    return out;
  }

  /** Five people stand in a row; clues are added until only one order fits. */
  function rowPuzzle() {
    var N = 5;
    var pos = shuffled(N); // pos[person] = place 0..4
    var all = perms(N).map(function (order) {
      var p = [];
      order.forEach(function (person, place) {
        p[person] = place;
      });
      return p;
    });
    function clue() {
      var x = pick(N), y = pick(N);
      if (x === y) return null;
      var t = pick(5);
      if (t === 0 && pos[x] < pos[y]) return { t: NAMES[x] + " staat ergens links van " + NAMES[y] + ".", ok: function (p) { return p[x] < p[y]; } };
      if (t === 1 && Math.abs(pos[x] - pos[y]) === 1) return { t: NAMES[x] + " staat direct naast " + NAMES[y] + ".", ok: function (p) { return Math.abs(p[x] - p[y]) === 1; } };
      if (t === 2) { var k = pick(N); if (pos[x] !== k) return { t: NAMES[x] + " staat niet op plek " + (k + 1) + ".", ok: function (p) { return p[x] !== k; } }; }
      if (t === 3 && pos[x] !== pos[y]) { var g = Math.abs(pos[x] - pos[y]) - 1; return { t: "Tussen " + NAMES[x] + " en " + NAMES[y] + (g === 1 ? " staat precies 1 persoon." : " staan precies " + g + " mensen."), ok: function (p) { return Math.abs(p[x] - p[y]) - 1 === g; } }; }
      if (t === 4 && (pos[x] === 0 || pos[x] === N - 1)) return { t: NAMES[x] + " staat helemaal aan een uiteinde.", ok: function (p) { return p[x] === 0 || p[x] === N - 1; } };
      return null;
    }
    var clues = [], left = all;
    for (var tries = 0; tries < 400 && left.length > 1; tries++) {
      var c = clue();
      if (!c || clues.some(function (d) { return d.t === c.t; })) continue;
      var nl = left.filter(c.ok);
      if (nl.length < left.length) { clues.push(c); left = nl; }
    }
    if (left.length !== 1 || clues.length > 9) return null;
    var who = pick(N);
    return {
      q: "Vijf mensen (A t/m E) staan naast elkaar op de plekken 1 t/m 5, van links naar rechts. Je weet:\n- " + clues.map(function (c) { return c.t; }).join("\n- ") + "\n\nOp welke plek (1-5) staat " + NAMES[who] + "?",
      a: pos[who] + 1,
    };
  }

  /** One of five did it; everybody makes a statement and exactly N statements are true. */
  function liarPuzzle() {
    var N = 5, culprit = pick(N), says = [];
    for (var i = 0; i < N; i++) {
      var p = pick(N);
      says.push({ p: p, not: pick(2) === 1 });
    }
    function trueCount(c) {
      return says.reduce(function (n, st) {
        return n + ((st.p === c) !== st.not ? 1 : 0);
      }, 0);
    }
    var want = trueCount(culprit);
    var fits = [0, 1, 2, 3, 4].filter(function (c) { return trueCount(c) === want; });
    if (fits.length !== 1 || want < 1 || want > 3) return null;
    return {
      q: "Eén van A t/m E heeft de koekjes gepakt. Iedereen zegt iets, en precies " + want + " van de 5 uitspraken " + (want === 1 ? "is" : "zijn") + " waar:\n- " +
        says.map(function (st, i) { return NAMES[i] + ": \"" + (st.not ? "Het was " + NAMES[st.p] + " niet." : "Het was " + NAMES[st.p] + ".") + "\""; }).join("\n- ") +
        "\n\nWie was het? Antwoord met een nummer: A=1, B=2, C=3, D=4, E=5.",
      a: culprit + 1,
    };
  }

  /** 4 × 4 sudoku (rows, columns and the four 2 × 2 blocks hold 1-4 once); one cell is asked. */
  function sudokuPuzzle() {
    function ok(g, i, v) {
      var r = (i / 4) | 0, c = i % 4;
      for (var k = 0; k < 4; k++) {
        if (g[r * 4 + k] === v || g[k * 4 + c] === v) return false;
      }
      var br = r - (r % 2), bc = c - (c % 2);
      for (var y = 0; y < 2; y++) for (var x = 0; x < 2; x++) if (g[(br + y) * 4 + bc + x] === v) return false;
      return true;
    }
    function solve(g, limit, keep) {
      var i = g.indexOf(0);
      if (i < 0) return 1;
      var n = 0, vals = keep ? shuffled(4).map(function (v) { return v + 1; }) : [1, 2, 3, 4];
      for (var k = 0; k < 4 && n < limit; k++) {
        if (ok(g, i, vals[k])) {
          g[i] = vals[k];
          n += solve(g, limit - n, keep);
          if (keep && n) return n; // keep the solved grid filled in
          g[i] = 0;
        }
      }
      return n;
    }
    var full = [];
    for (var z = 0; z < 16; z++) full.push(0);
    solve(full, 1, true);
    // The random first fill above only randomises the first cell; shuffle digits, rows and columns for variety.
    var map = shuffled(4).map(function (v) { return v + 1; });
    full = full.map(function (v) { return map[v - 1]; });
    var puzzle = full.slice(), order = shuffled(16), blanks = [];
    order.forEach(function (i) {
      var keep = puzzle[i];
      puzzle[i] = 0;
      if (solve(puzzle.slice(), 2, false) === 1 && blanks.length < 9) blanks.push(i);
      else puzzle[i] = keep;
    });
    if (blanks.length < 6) return null;
    var ask = blanks[pick(blanks.length)], rows = [];
    for (var r = 0; r < 4; r++) {
      var line = [];
      for (var c = 0; c < 4; c++) {
        var i = r * 4 + c;
        line.push(i === ask ? "?" : puzzle[i] ? String(puzzle[i]) : "·");
        if (c === 1) line.push("|");
      }
      rows.push(line.join(" "));
      if (r === 1) rows.push("- - + - -");
    }
    return {
      q: "Vul het sudoku-raster aan: in elke rij, kolom en elk blok van 2 × 2 staan de cijfers 1 t/m 4 precies één keer. Welk cijfer hoort op de plek van het vraagteken?",
      s: rows.join("\n"),
      a: full[ask],
    };
  }

  /*
   * Track puzzle: a PN × PN grid of straight and corner pieces. A random
   * self-avoiding walk from the left arrow to the right arrow is laid first,
   * the rest is filled with decoys, then every piece is turned at random. The
   * player clicks pieces to turn them (90° clockwise) until the track runs.
   * Sides are bits: N=1, E=2, S=4, W=8.
   */
  var PN = 5, P_N = 1, P_E = 2, P_S = 4, P_W = 8;
  var STEP = { 1: [-1, 0], 2: [0, 1], 4: [1, 0], 8: [0, -1] };

  function turnSides(m, k) {
    for (k = ((k % 4) + 4) % 4; k > 0; k--) m = ((m << 1) | (m >> 3)) & 15;
    return m;
  }

  /** Follows the track from the left arrow; ok when it leaves through the right arrow. */
  function pipeTrace(p) {
    var lit = {}, r = p.start, c = 0, from = P_W;
    for (var n = 0; n < PN * PN; n++) {
      var i = r * PN + c, m = turnSides(p.base[i], p.turns[i]);
      if (!(m & from) || lit[i]) break;
      lit[i] = true;
      var out = m & ~from, s = STEP[out];
      r += s[0];
      c += s[1];
      if (r < 0 || r >= PN || c < 0 || c >= PN) return { lit: lit, ok: out === P_E && r === p.exit };
      from = turnSides(out, 2);
    }
    return { lit: lit, ok: false };
  }

  function pipePuzzle() {
    var start = pick(PN), path = [[start, 0]], seen = {}, budget = 3000;
    seen[start * PN] = true;
    function walk(r, c) {
      if (c === PN - 1 && path.length >= 9) return true;
      if (--budget < 0) return false;
      var dirs = shuffled(4);
      for (var k = 0; k < 4; k++) {
        var s = STEP[1 << dirs[k]], nr = r + s[0], nc = c + s[1], key = nr * PN + nc;
        if (nr < 0 || nr >= PN || nc < 0 || nc >= PN || seen[key]) continue;
        seen[key] = true;
        path.push([nr, nc]);
        if (walk(nr, nc)) return true;
        seen[key] = false;
        path.pop();
      }
      return false;
    }
    if (!walk(start, 0)) return null;
    function side(a, b) {
      return b[0] < a[0] ? P_N : b[0] > a[0] ? P_S : b[1] > a[1] ? P_E : P_W;
    }
    var base = [];
    for (var i = 0; i < PN * PN; i++) base.push([5, 10, 3, 6, 12, 9][pick(6)]);
    path.forEach(function (p, j) {
      var inn = j === 0 ? P_W : turnSides(side(path[j - 1], p), 2);
      var out = j === path.length - 1 ? P_E : side(p, path[j + 1]);
      base[p[0] * PN + p[1]] = inn | out;
    });
    var puzzle = { kind: "pipe", base: base, start: start, exit: path[path.length - 1][0], turns: [] };
    do {
      puzzle.turns = base.map(function () { return pick(4); });
    } while (pipeTrace(puzzle).ok);
    return puzzle;
  }

  var PUZZLES = [rowPuzzle, liarPuzzle, sudokuPuzzle];

  function makePuzzle() {
    // Mostly the track puzzle; now and then one of the reasoning puzzles (each equally often).
    var make = Math.random() < 0.7 ? pipePuzzle : PUZZLES[pick(PUZZLES.length)];
    for (var i = 0; i < 400; i++) {
      var p = make();
      if (p) return p;
    }
    return { q: "Welk cijfer ontbreekt: 1, 2, 3, ? , 5", a: 4 };
  }

  function openPuzzle() {
    if (!root || puzzleClose) return;
    var layer = h("div", "pz-layer");
    var card = h("div", "pz-card");
    var title = h("div", "pz-title", "Puzzel");
    var q = h("div", "pz-q");
    var seqLine = h("div", "pz-seq");
    var input = h("input", "pz-input");
    input.type = "number";
    input.inputMode = "numeric";
    input.placeholder = "Jouw antwoord";
    var msg = h("div", "pz-msg");
    var go = btn("hub-refill pz-go", "Controleer");
    var closeBtn = btn("pz-close", "");
    closeBtn.appendChild(icon(CLOSE));
    closeBtn.setAttribute("aria-label", "Sluiten");
    card.appendChild(closeBtn);
    var board = h("div", "pz-board");
    [title, q, seqLine, board, input, msg, go].forEach(function (n) {
      card.appendChild(n);
    });
    layer.appendChild(card);
    root.appendChild(layer);

    var cur = null;
    var done = false;
    function reward() {
      if (Date.now() - lastPuzzle < 4000 || !coinGive(PUZZLE_REWARD)) { msg.textContent = arcade.unlimited ? "Je hebt oneindig veel munten." : "Even rustig, probeer het zo opnieuw."; return; }
      lastPuzzle = Date.now();
      msg.textContent = "Juist! +" + PUZZLE_REWARD + " munten.";
      msg.setAttribute("data-ok", "1");
      go.textContent = "Nieuwe puzzel";
    }
    function buildPipe() {
      board.textContent = "";
      board.removeAttribute("data-ok");
      board.style.setProperty("--pz-in", cur.start);
      board.style.setProperty("--pz-out", cur.exit);
      board.appendChild(h("span", "pz-mark pz-mark--in"));
      board.appendChild(h("span", "pz-mark pz-mark--out"));
      var grid = h("div", "pz-grid");
      board.appendChild(grid);
      var tiles = cur.base.map(function (m, i) {
        var t = btn("pz-tile", "");
        t.setAttribute("aria-label", "Draai stuk " + (((i / PN) | 0) + 1) + "-" + ((i % PN) + 1));
        var pipe = h("span", "pz-pipe");
        [P_N, P_E, P_S, P_W].forEach(function (d) {
          if (m & d) pipe.appendChild(h("span", "pz-arm pz-arm--" + d));
        });
        pipe.appendChild(h("span", "pz-dot"));
        t.appendChild(pipe);
        function paint() {
          pipe.style.transform = "rotate(" + cur.turns[i] * 90 + "deg)";
        }
        paint();
        t.addEventListener("click", function () {
          if (done) return;
          cur.turns[i]++;
          paint();
          light();
        });
        grid.appendChild(t);
        return t;
      });
      function light() {
        var tr = pipeTrace(cur);
        tiles.forEach(function (t, i) {
          t.toggleAttribute("data-on", !!tr.lit[i]);
        });
        if (tr.ok && !done) {
          done = true;
          board.setAttribute("data-ok", "1");
          reward();
        }
      }
      light();
    }
    function next() {
      cur = makePuzzle();
      done = false;
      var pipe = cur.kind === "pipe";
      q.textContent = pipe ? "Draai de stukken (klik erop) tot er één baan loopt van de pijl links naar de pijl rechts." : cur.q;
      seqLine.textContent = cur.s || "";
      seqLine.hidden = !cur.s;
      board.hidden = !pipe;
      input.hidden = pipe;
      input.value = "";
      input.disabled = false;
      msg.textContent = pipe ? "De baan licht op zover hij al loopt." : "Alleen een goed antwoord levert munten op. Je hebt één poging.";
      msg.removeAttribute("data-ok");
      go.textContent = pipe ? "Andere puzzel" : "Controleer";
      if (pipe) buildPipe();
      else input.focus();
    }
    function check() {
      if (done || cur.kind === "pipe") return next();
      if (input.value.trim() === "") return;
      done = true;
      input.disabled = true;
      if (Number(input.value) === cur.a) {
        reward();
        return;
      } else {
        msg.textContent = "Fout. Het antwoord was " + cur.a + ".";
        msg.setAttribute("data-ok", "0");
      }
      go.textContent = "Nieuwe puzzel";
    }
    function close() {
      puzzleClose = null;
      layer.remove();
    }
    puzzleClose = close;
    viewDispose.push(function () {
      if (puzzleClose === close) close();
    });
    go.addEventListener("click", check);
    closeBtn.addEventListener("click", close);
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") check();
    });
    layer.addEventListener("click", function (e) {
      if (e.target === layer) close();
    });
    next();
  }

  function coinPill() {
    var pill = h("div", "hub-coins");
    pill.appendChild(h("span", "hub-coin"));
    var value = h("b", null, coinText(arcade.coins));
    pill.appendChild(value);
    var refill = btn("hub-refill", "Puzzel +" + PUZZLE_REWARD);
    refill.title = "Los een puzzel goed op en verdien " + PUZZLE_REWARD + " munten";
    refill.addEventListener("click", openPuzzle);
    pill.appendChild(refill);
    function paint(n) {
      value.textContent = coinText(n);
      pill.removeAttribute("data-bump");
      void pill.offsetWidth;
      pill.setAttribute("data-bump", "1");
    }
    paint(arcade.coins);
    pill.removeAttribute("data-bump");
    coinListeners.push(paint);
    viewDispose.push(function () {
      coinListeners = coinListeners.filter(function (f) {
        return f !== paint;
      });
    });
    return pill;
  }

  /* ================================================================ */
  /* Arcade                                                            */
  /* ================================================================ */

  var GAMES = [
    { id: "snake", name: "Snake", tag: "Eet, groei, en bijt jezelf niet.", kind: "widget", widget: "snake", best: "snake", unit: "punten", c: "var(--hb-green)" },
    { id: "g2048", name: "2048", tag: "Schuif en combineer tot 2048.", kind: "widget", widget: "game2048", best: "g2048", unit: "punten", c: "var(--hb-orange)" },
    { id: "mines", name: "Mines", tag: "Diamanten zoeken tussen de mijnen.", kind: "hub", c: "var(--hb-blue)" },
    { id: "plinko", name: "Plinko", tag: "Zwaartekracht, pinnen en een multiplier.", kind: "hub", c: "var(--hb-acc)" },
    { id: "roulette", name: "Roulette", tag: "Rood of zwart? Zet je fiches.", kind: "hub", c: "var(--hb-red)" },
    { id: "blackjack", name: "Blackjack", tag: "Versla de bank, kom zo dicht mogelijk bij 21.", kind: "hub", c: "var(--hb-gold)" },
    { id: "poker", name: "Poker", tag: "Texas Hold'em tegen drie AI-spelers.", kind: "hub", module: "arcade2", c: "var(--hb-red)" },
    { id: "geometry", name: "Cube Dash", tag: "Spring, vlieg en ontwijk op het ritme.", kind: "hub", module: "arcade2", full: true, c: "var(--hb-blue)" },
    { id: "dino", name: "Dino", tag: "Ren, spring en duik onder de vogels.", kind: "hub", module: "arcade3", full: true, unit: "punten", c: "var(--hb-green)" },
    { id: "blocks", name: "Blokken", tag: "Schuif en draai, maak rijen vol.", kind: "hub", module: "arcade3", full: true, unit: "punten", c: "var(--hb-orange)" },
    { id: "sweeper", name: "Mijnenveger", tag: "Een cijfer telt de mijnen eromheen. Open de rest.", kind: "hub", module: "arcade3", full: true, unit: "punten", c: "var(--hb-blue)" },
    { id: "fladder", name: "Fladderuil", tag: "Tik om te fladderen. Vlieg tussen de buizen door.", kind: "hub", module: "arcade3", full: true, unit: "punten", c: "var(--hb-gold)" },
    { id: "oversteek", name: "Oversteek", tag: "Hup over wegen, rivieren en sporen. Niet blijven staan!", kind: "hub", module: "arcade3d", full: true, unit: "punten", c: "var(--hb-green)" },
    { id: "wordle", name: "Wordle", tag: "Raad het woord van 5 letters in 6 pogingen.", kind: "hub", module: "pz-wordle", full: true, unit: "punten", c: "var(--hb-green)" },
  ];

  /**
   * Lobby card art: one small full-bleed scene per game. All drawn here (own artwork: nothing copied from existing games).
   * viewBox 200x112 with "slice", so the scene fills the card at any width.
   */
  var GAME_IMG = { snake: "snake.jpg", geometry: "geometry.jpg", roulette: "roulette.jpg", blackjack: "blackjack.webp", mines: "mines.webp",
    g2048: "g2048.webp", poker: "poker.webp", blocks: "blocks.jpg" };

  function gameArt(id) {
    function svg(defs, body) {
      return '<svg viewBox="0 0 200 112" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + (defs ? "<defs>" + defs + "</defs>" : "") + body + "</svg>";
    }
    function grad(gid, a, b) { return '<linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient>'; }
    function glow(gid, a, b) { return '<radialGradient id="' + gid + '" cx=".5" cy=".4" r=".75"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></radialGradient>'; }
    function R(x, y, w, hh, fill, more) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + hh + '" fill="' + fill + '"' + (more || "") + "/>"; }
    function T(x, y, str, size, fill, more) { return '<text x="' + x + '" y="' + y + '" font-size="' + size + '" fill="' + fill + '" font-family="system-ui, sans-serif" font-weight="800"' + (more || "") + ">" + str + "</text>"; }
    function card(x, y, w, rank, suit, red, rot, cls) {
      var hh = Math.round(w * 1.4), col = red ? "#d1203f" : "#161b26";
      return '<g class="ga-card ' + (cls || "") + '" style="--r:' + (rot || 0) + 'deg">' + R(x + 1.5, y + 2.5, w, hh, "#000", ' rx="3.5" opacity=".3"') +
        R(x, y, w, hh, "#fbfaf6", ' rx="3.5" stroke="#0b1020" stroke-opacity=".25" stroke-width=".6"') +
        T(x + 3, y + w * 0.4, rank, w * 0.32, col) + T(x + w / 2, y + hh * 0.74, suit, w * 0.6, col, ' text-anchor="middle"') + "</g>";
    }
    function back(x, y, w, rot) {
      var hh = Math.round(w * 1.4);
      return '<g class="ga-card ga-card--b" style="--r:' + (rot || 0) + 'deg">' + R(x + 1.5, y + 2.5, w, hh, "#000", ' rx="3.5" opacity=".3"') +
        R(x, y, w, hh, "#fbfaf6", ' rx="3.5"') + R(x + 2.5, y + 2.5, w - 5, hh - 5, "#b3122e", ' rx="2.5"') +
        R(x + 5, y + 5, w - 10, hh - 10, "none", ' rx="1.5" stroke="#fff" stroke-opacity=".55" stroke-width=".8"') + "</g>";
    }
    function chip(x, y, c, r) {
      return '<circle cx="' + x + '" cy="' + (y + 1.6) + '" r="' + r + '" fill="#000" opacity=".32"/><circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"/>' +
        '<circle cx="' + x + '" cy="' + y + '" r="' + (r * 0.74).toFixed(2) + '" fill="none" stroke="#fff" stroke-width="' + (r * 0.26).toFixed(2) + '" stroke-dasharray="' + (r * 0.55).toFixed(2) + " " + (r * 0.62).toFixed(2) + '" opacity=".9"/>' +
        '<circle cx="' + x + '" cy="' + y + '" r="' + (r * 0.45).toFixed(2) + '" fill="' + c + '" stroke="#fff" stroke-opacity=".45" stroke-width=".6"/>';
    }
    function stack(x, y, c, n) { var o = ""; for (var k = 0; k < n; k++) o += chip(x, y - k * 2.6, c, 7); return o; }
    var FELT = glow("ga-felt", "#1f8a55", "#0b4a2c");

    if (id === "snake") {
      var g = "";
      for (var x = 0; x < 20; x++) for (var y = 0; y < 12; y++) g += R(x * 10, y * 10, 10, 10, (x + y) % 2 ? "#1f3324" : "#1a2c1f");
      var path = "M25 85H75V45H135V75H158";
      return svg("", g + '<path d="' + path + '" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 3)"/>' +
        '<path d="' + path + '" fill="none" stroke="#3ecf6a" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="' + path + '" fill="none" stroke="#b8f7c8" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" opacity=".45" transform="translate(0 -2.5)"/>' +
        '<circle cx="160" cy="71.5" r="3" fill="#fff"/><circle cx="160" cy="78.5" r="3" fill="#fff"/><circle cx="161.4" cy="71.5" r="1.5" fill="#111"/><circle cx="161.4" cy="78.5" r="1.5" fill="#111"/>' +
        '<circle cx="185" cy="36" r="7" fill="#e5322d"/><circle cx="182.5" cy="33" r="2" fill="#fff" opacity=".55"/><path d="M185 29c0-3 1-5 3-6" stroke="#8a5a2a" stroke-width="1.6" fill="none"/>' +
        '<path d="M187 26c3-2 6-1 7 1-3 2-5 1-7-1z" fill="#3c9a2e"/>');
    }
    if (id === "g2048") {
      var TC = { 2: ["#eee4da", "#776e65"], 4: ["#ede0c8", "#776e65"], 8: ["#f2b179", "#fff"], 16: ["#f59563", "#fff"], 32: ["#f67c5f", "#fff"], 64: ["#f65e3b", "#fff"],
        128: ["#edcf72", "#fff"], 256: ["#edcc61", "#fff"], 512: ["#edc850", "#fff"], 2048: ["#edc22e", "#fff"] };
      var o = R(0, 0, 200, 112, "#faf8ef") + R(22, 6, 156, 100, "#bbada0", ' rx="7"');
      [[2, 4, 0, 8], [0, 16, 32, 64], [128, 256, 512, 2048]].forEach(function (row, r) {
        row.forEach(function (v, c) {
          var x = 28 + c * 37.5, y = 12 + r * 31.3;
          if (!v) { o += R(x, y, 31.5, 26, "#cdc1b4", ' rx="4"'); return; }
          var t = String(v);
          o += '<g class="ga-tile" style="--d:' + ((r * 4 + c) * 0.12).toFixed(2) + 's">' + R(x, y, 31.5, 26, TC[v][0], ' rx="4"') +
            T(x + 15.75, y + 17.5, t, t.length > 3 ? 9 : t.length > 2 ? 11 : 14, TC[v][1], ' text-anchor="middle"') + "</g>";
        });
      });
      return svg("", o);
    }
    if (id === "mines") {
      var m = R(0, 0, 200, 112, "#0f1525");
      ["HGHHG", "GHHBH", "HHGHH"].forEach(function (row, r) {
        row.split("").forEach(function (k, c) {
          var x = 13 + c * 36, y = 8 + r * 34, cx = x + 15, cy = y + 14;
          if (k === "H") { m += R(x, y + 2, 30, 28, "#1b2136", ' rx="5"') + R(x, y, 30, 28, "#2f3754", ' rx="5"') + R(x + 3, y + 2, 24, 3, "#fff", ' rx="1.5" opacity=".08"'); return; }
          if (k === "G") {
            m += R(x, y, 30, 28, "#121a2c", ' rx="5" stroke="#3ee0c8" stroke-opacity=".55"') +
              '<g class="ga-gem"><path d="M' + (cx - 6) + " " + (cy - 6) + 'h12l4 5-10 10-10-10z" fill="#3ee0c8"/><path d="M' + (cx - 6) + " " + (cy - 6) + 'h12l-3 5h-6z" fill="#c9fff6" opacity=".85"/></g>';
            return;
          }
          m += R(x, y, 30, 28, "#d63a4f", ' rx="5" stroke="#ffb4a6" stroke-opacity=".8"') + '<circle cx="' + cx + '" cy="' + (cy + 1) + '" r="7" fill="#161a26"/>' +
            '<circle cx="' + (cx - 2.5) + '" cy="' + (cy - 1.5) + '" r="1.8" fill="#fff" opacity=".6"/><path d="M' + (cx + 4) + " " + (cy - 5) + 'c2-3 5-3 6-1" stroke="#f0d9a8" stroke-width="1.6" fill="none"/>' +
            '<circle cx="' + (cx + 10.5) + '" cy="' + (cy - 6.5) + '" r="2.2" fill="#ffd84a"/>';
        });
      });
      return svg("", m);
    }
    if (id === "plinko") {
      var pl = R(0, 0, 200, 112, "url(#ga-pl-bg)");
      for (var pr = 0; pr < 7; pr++) for (var pi = 0; pi < pr + 3; pi++) pl += '<circle cx="' + (100 + (pi - (pr + 2) / 2) * 16) + '" cy="' + (12 + pr * 10) + '" r="2.1" fill="#e9ecf5"/>';
      var cols = ["#ff3b5c", "#ff6b3d", "#ff9a2e", "#ffc22e", "#ffe15c", "#ffe15c", "#ffc22e", "#ff9a2e", "#ff6b3d", "#ff3b5c"];
      ["10", "3", "1,5", "1", ",5", ",5", "1", "1,5", "3", "10"].forEach(function (v, k) {
        var x = 100 + (k - 4.5) * 16 - 7;
        pl += R(x, 84, 14, 11, cols[k], ' rx="2.5"') + T(x + 7, 91.8, v + "×", 5.2, "#3a1020", ' text-anchor="middle"');
      });
      return svg(glow("ga-pl-bg", "#2a1a5e", "#0b0820"), pl +
        '<g class="ga-ball"><circle cx="100" cy="4" r="4.2" fill="#ff7ac3"/><circle cx="98.6" cy="2.6" r="1.3" fill="#fff" opacity=".7"/></g>');
    }
    if (id === "blackjack") {
      return svg(FELT + '<path id="ga-bj-arc" d="M30 64Q100 38 170 64"/>',
        R(0, 0, 200, 112, "url(#ga-felt)") + '<path d="M22 70Q100 40 178 70" fill="none" stroke="#e7c46b" stroke-opacity=".5" stroke-width="1"/>' +
        '<text font-size="5.4" font-weight="800" letter-spacing="1.1" fill="#e7c46b" fill-opacity=".8" font-family="system-ui, sans-serif"><textPath href="#ga-bj-arc" startOffset="50%" text-anchor="middle">BLACKJACK BETAALT 3 TEGEN 2</textPath></text>' +
        back(76, 6, 24, -4) + card(100, 6, 24, "7", "♣", false, 5) +
        card(72, 66, 26, "K", "♥", true, -7, "ga-card--b") + card(98, 66, 26, "A", "♠", false, 6) +
        '<circle cx="142" cy="82" r="9" fill="#0b1020" opacity=".75"/>' + T(142, 85.5, "21", 9, "#ffd84a", ' text-anchor="middle"') +
        stack(28, 94, "#c8102e", 3) + stack(46, 98, "#2f6fd6", 2) + stack(172, 96, "#f2b134", 4));
    }
    if (id === "poker") {
      return svg(FELT, R(0, 0, 200, 112, "#141926") + '<ellipse cx="100" cy="74" rx="118" ry="64" fill="#4a2410"/><ellipse cx="100" cy="74" rx="110" ry="57" fill="url(#ga-felt)"/>' +
        '<ellipse cx="100" cy="74" rx="96" ry="46" fill="none" stroke="#fff" stroke-opacity=".12"/>' +
        card(40, 30, 22, "A", "♠", false, 0) + card(65, 30, 22, "K", "♥", true, 0, "ga-card--b") + card(90, 30, 22, "Q", "♠", false, 0) +
        card(115, 30, 22, "J", "♦", true, 0, "ga-card--b") + card(140, 30, 22, "10", "♠", false, 0) +
        stack(84, 93, "#c8102e", 3) + stack(100, 96, "#f2b134", 4) + stack(116, 93, "#2f6fd6", 2) +
        T(100, 7.5, "POT 240", 6, "#fff", ' text-anchor="middle" opacity=".7" letter-spacing="1"'));
    }
    if (id === "geometry") {
      var gd = R(0, 0, 200, 112, "url(#ga-gd-sky)"), gx, gy;
      for (gx = 0; gx <= 200; gx += 20) gd += '<path d="M' + gx + ' 0V84" stroke="#fff" stroke-opacity=".07"/>';
      for (gy = 4; gy < 84; gy += 20) gd += '<path d="M0 ' + gy + 'H200" stroke="#fff" stroke-opacity=".07"/>';
      gd += R(0, 84, 200, 28, "url(#ga-gd-gr)");
      for (gx = 0; gx < 200; gx += 24) gd += R(gx + 1, 86, 22, 24, "none", ' stroke="#fff" stroke-opacity=".1"');
      gd += '<path d="M0 84H200" stroke="#bff1ff" stroke-width="1.6"/>';
      var spike = function (sx) { return '<path d="M' + sx + ' 84l9-18 9 18z" fill="#0b0f22" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/>'; };
      var block = function (bx, by) { return R(bx, by, 18, 18, "#0b0f22", ' stroke="#fff" stroke-width="1.4"') + R(bx + 4, by + 4, 10, 10, "none", ' stroke="#fff" stroke-opacity=".35"'); };
      gd += spike(96) + spike(114) + block(140, 66) + block(158, 66) + block(158, 48) + block(176, 66) + block(176, 48) + block(176, 30);
      gd += R(22, 60, 8, 8, "#7dff1f", ' opacity=".15"') + R(34, 50, 10, 10, "#7dff1f", ' opacity=".28"');
      gd += '<g class="ga-card" style="--r:-20deg">' + R(50, 34, 22, 22, "#7dff1f", ' stroke="#0b0f22" stroke-width="2"') +
        R(55, 39, 12, 12, "#2fb84a", ' stroke="#0b0f22" stroke-width="1.4"') + R(58, 42, 6, 6, "#c9ffa8") + "</g>";
      return svg(grad("ga-gd-sky", "#3a6cf0", "#1c3cb4") + grad("ga-gd-gr", "#1f47c9", "#0f2780"), gd);
    }
    if (id === "dino") {
      // pixel look like the in-game runner (grey on light); own bitmaps, # = ink
      var px = function (rows, ox, oy, sz, fill) {
        var o = "";
        rows.forEach(function (row, y) { row.split("").forEach(function (k, x) { if (k === "#") o += R(ox + x * sz, oy + y * sz, sz, sz, fill); }); });
        return o;
      };
      var DINO = ["......#####.", ".....##.####", ".....#######", ".....####...", "#...######..", "##.#######..", "#########.#.", ".########...",
        "..######....", "...##.##....", "...#...##..."];
      var CACT = ["..#..", "#.#..", "#.#.#", "###.#", "..###", "..#..", "..#..", "..#.."];
      var BIRD = ["..#.....", ".###....", "########", "...####.", "...#...."];
      return svg("", R(0, 0, 200, 112, "#f4f6f9") +
        '<g fill="#c9d1dc"><rect x="20" y="20" width="24" height="5"/><rect x="26" y="16" width="12" height="5"/><rect x="104" y="30" width="20" height="4"/><rect x="109" y="27" width="10" height="4"/></g>' +
        '<path d="M0 87H200" stroke="#2b3340" stroke-width="1.5"/>' +
        '<g fill="#2b3340"><rect x="12" y="91" width="5" height="1.5"/><rect x="60" y="95" width="3" height="1.5"/><rect x="118" y="92" width="7" height="1.5"/><rect x="170" y="97" width="4" height="1.5"/></g>' +
        px(CACT, 124, 55, 4, "#2b3340") + px(BIRD, 160, 40, 3, "#2b3340") +
        '<g class="ga-card" style="--r:0deg">' + px(DINO, 22, 53, 3, "#2b3340") + R(43, 56, 2, 2, "#f4f6f9") + "</g>" +
        '<text x="194" y="11" text-anchor="end" font-size="7" font-weight="700" fill="#2b3340" font-family="ui-monospace, Consolas, monospace">HI 00980  00420</text>');
    }
    if (id === "fladder") {
      // pixel look: a soft green sky, stepped hills, a faint town, bushy grass and a big pixel owl (own bitmap) mid-flight
      var fp = function (rows, ox, oy, sz, pal) {
        var o = "";
        rows.forEach(function (row, y) { row.split("").forEach(function (k, x) { if (pal[k]) o += R(ox + x * sz, oy + y * sz, sz + 0.05, sz + 0.05, pal[k]); }); });
        return o;
      };
      var OWL = ["..k..........k..", ".ktk........ktk.", ".kbtkkkkkkkktbk.", ".kbbbbbbbbbbbbk.", "kbbkkkkbbkkkkbbk", "kbkwwwwkkwwwwkbk", "kbkwwppkkwwppkbk", "kbkwwppkkwwppkbk", "kbbkkkkookkkkbbk", "kddblbkookblbddk", "kddllllllllllddk", ".kdlllllllllldk.", ".kkllllllllllkk.", "..kkbllllllbkk..", "...kkfkkkkfkk..."];
      var fl = R(0, 0, 200, 112, "url(#gaFl)"), fx;
      for (fx = 0; fx < 200; fx += 8) fl += R(fx, 34 + Math.round(10 * Math.sin(fx / 23) + 6 * Math.sin(fx / 9)) - 0, 8, 80, "#b4ecc4");
      for (fx = 0; fx < 200; fx += 8) fl += R(fx, 58 + Math.round(8 * Math.sin(fx / 17 + 2) + 4 * Math.sin(fx / 7)), 8, 60, "#97e0ab");
      [[10, 62, 16, 22], [30, 70, 12, 14], [140, 60, 18, 24], [162, 68, 14, 16], [182, 64, 12, 20]].forEach(function (b) {
        fl += R(b[0], b[1], b[2], b[3] + 30, "#84d39a");
        for (var wy = b[1] + 4; wy < b[1] + b[3]; wy += 6) fl += R(b[0] + 3, wy, 3, 3, "#a6e6b8") + R(b[0] + b[2] - 6, wy, 3, 3, "#a6e6b8");
      });
      for (fx = 0; fx < 200; fx += 6) fl += R(fx, 90 + (Math.round(fx / 6) % 3 === 1 ? -4 : Math.round(fx / 6) % 3 === 2 ? -2 : 0), 6, 30, "#4cc46a");
      for (fx = 0; fx < 200; fx += 6) fl += R(fx, 101 + (Math.round(fx / 6) % 2 ? -3 : 0), 6, 20, "#3aae58");
      var pal = { k: "#3a2a22", b: "#9a6438", d: "#7a4a28", t: "#6b4325", l: "#f3dcb4", w: "#ffffff", p: "#2a2030", o: "#f7a51e", f: "#f7a51e" };
      var shade = {}; Object.keys(pal).forEach(function (k) { shade[k] = "rgba(20,60,30,.22)"; });
      fl += fp(OWL, 67, 26, 4.4, shade);
      fl += '<g class="ga-card" style="--r:-6deg">' + fp(OWL, 63, 21, 4.4, pal) + "</g>";
      return svg(grad("gaFl", "#d2f5e2", "#8fdcaa"), fl);
    }
    if (id === "oversteek") {
      // a chunky pixel title (own 5x7 letters, the same as the in-game start screen) over a blocky 3D fox, on light blue
      var PXF = {
        O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"], V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
        E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"], R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
        S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"], T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
        K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
      };
      var cell = 3.3, tx0 = 100 - (53 * cell) / 2, ty0 = 12, d = "";
      "OVERSTEEK".split("").forEach(function (ch, i) {
        PXF[ch].forEach(function (row, r) { row.split("").forEach(function (b, k) { if (b === "1") d += "M" + (tx0 + (i * 6 + k) * cell).toFixed(1) + " " + (ty0 + r * cell).toFixed(1) + "h" + cell + "v" + cell + "h-" + cell + "z"; }); });
      });
      var logo = '<g transform="rotate(-6 100 24)">';
      for (var dd = 4; dd >= 1; dd--) logo += '<path d="' + d + '" fill="#16213a" stroke="#16213a" stroke-width="2" transform="translate(' + dd * 0.8 + " " + dd * 0.8 + ')"/>';
      logo += '<path d="' + d + '" fill="#fff" stroke="#16213a" stroke-width="2" paint-order="stroke"/></g>';
      // the fox from blocks in an isometric view: [x, y, z, w, h, d, top, left, right], drawn back to front
      var iso = function (x, y, z, w, hh, dz, top, lf, rt) {
        var S = 1.8, ox = 100, oy = 91, P = function (a, b, c) { return (ox + (a - c) * 0.866 * S).toFixed(1) + "," + (oy + (a + c) * 0.5 * S - b * S).toFixed(1); };
        var poly = function (pts, f) { return '<polygon points="' + pts.join(" ") + '" fill="' + f + '"/>'; };
        return poly([P(x, y + hh, z), P(x + w, y + hh, z), P(x + w, y + hh, z + dz), P(x, y + hh, z + dz)], top) +
          poly([P(x + w, y, z), P(x + w, y + hh, z), P(x + w, y + hh, z + dz), P(x + w, y, z + dz)], rt) +
          poly([P(x, y, z + dz), P(x + w, y, z + dz), P(x + w, y + hh, z + dz), P(x, y + hh, z + dz)], lf);
      };
      var OR = ["#ffab66", "#f5893d", "#cf6a26"], WH = ["#ffffff", "#f1f1f4", "#d9dae2"], DK = ["#4a3a33", "#3a2a22", "#2a1d17"];
      var fox = '<ellipse cx="100" cy="94" rx="23" ry="6" fill="rgba(10,40,70,.18)"/>';
      fox += iso(4, 6, -9, 5, 5, 4, WH[0], WH[1], WH[2]) + iso(4, 6, -5, 5, 5, 5, OR[0], OR[1], OR[2]);
      fox += iso(1, 0, 1, 3, 3, 3, DK[0], DK[1], DK[2]) + iso(9, 0, 1, 3, 3, 3, DK[0], DK[1], DK[2]);
      fox += iso(0, 3, 0, 13, 9, 11, OR[0], OR[1], OR[2]) + iso(1, 0, 8, 3, 3, 3, DK[0], DK[1], DK[2]) + iso(9, 0, 8, 3, 3, 3, DK[0], DK[1], DK[2]);
      fox += iso(3, 4, 10.6, 7, 6, 0.8, WH[0], WH[1], WH[2]);
      fox += iso(1, 12, 3, 11, 9, 9, OR[0], OR[1], OR[2]) + iso(1.5, 21, 4, 3, 3.5, 3, OR[1], OR[2], DK[1]) + iso(8.5, 21, 4, 3, 3.5, 3, OR[1], OR[2], DK[1]);
      fox += iso(3, 12, 12, 7, 4, 3, WH[0], WH[1], WH[2]) + iso(5.5, 15, 14.6, 2, 1.4, 0.6, DK[0], DK[1], DK[2]);
      fox += iso(2, 17, 11.9, 1.6, 1.8, 0.3, DK[0], DK[1], DK[2]) + iso(9, 17, 11.9, 1.6, 1.8, 0.3, DK[0], DK[1], DK[2]);
      return svg(grad("gaOs", "#8fe0f7", "#5cc6ea"), R(0, 0, 200, 112, "url(#gaOs)") + '<g class="ga-card" style="--r:0deg">' + fox + "</g>" + logo);
    }
    if (id === "sweeper") {
      // a field mid-game: opened area with numbers, raised closed tiles, two flags
      var map = ["1hhhhhhhhh", "21hhfhhhhh", ".2hhh1112h", ".1121.0.1h", "....0.0.1f", ".........."], ms = R(0, 0, 200, 112, "#e9edf4");
      var NC = { 1: "#2f6fd6", 2: "#2e9d4f", 3: "#d93f3f" };
      map.forEach(function (row, r) {
        row.split("").forEach(function (k, c) {
          var x = c * 20, y = r * 19 - 1;
          if (k === "h" || k === "f") {
            ms += R(x, y, 20, 19, "#93a0b8") + R(x + 1, y + 1, 18, 15, "#cfd8e8");
            if (k === "f") ms += '<path d="M' + (x + 7) + ' ' + (y + 4) + 'l8 3.5-8 3.5z" fill="#d93f3f"/>' + R(x + 6.5, y + 4, 1.5, 11, "#1b2430") + R(x + 4.5, y + 14, 9, 1.5, "#1b2430");
          } else {
            ms += R(x, y, 20, 19, "#d7dce5") + R(x + 0.5, y + 0.5, 19, 18, "#f7f8fb");
            if (NC[k]) ms += T(x + 10, y + 14, k, 12, NC[k], ' text-anchor="middle"');
          }
        });
      });
      return svg("", ms);
    }
    if (id === "blocks") {
      var PC = { 1: "#ef6f6c", 2: "#2bb3a3", 3: "#f2b134", 4: "#5b6ee1", 5: "#8cc63f", 6: "#e05fa8", 7: "#3fa7e0" };
      var cell = function (x, y, c, sz) {
        return R(x, y, sz, sz, c, ' rx="1.5"') + R(x + 1, y + 1, sz - 2, 2, "#fff", ' opacity=".35"') + R(x + 1, y + sz - 3, sz - 2, 2, "#000", ' opacity=".2"');
      };
      var bl = R(0, 0, 200, 112, "#0a0e1c") + R(50, 0, 100, 112, "#121830"), bx;
      for (bx = 60; bx < 150; bx += 10) bl += '<path d="M' + bx + ' 0V112" stroke="#fff" stroke-opacity=".04"/>';
      bl += R(48, 0, 2, 112, "#3a4466") + R(150, 0, 2, 112, "#3a4466");
      var rows = { 7: "........6.", 8: "2...333.66", 9: "22.4433.55", 10: "2244.33755" };
      Object.keys(rows).forEach(function (r) {
        rows[r].split("").forEach(function (k, c) { if (k !== ".") bl += cell(50 + c * 10, 2 + r * 10, PC[k], 10); });
      });
      [[4, 6], [5, 6], [6, 6], [5, 7]].forEach(function (q) { bl += R(50.5 + q[0] * 10, 2.5 + q[1] * 10, 9, 9, "none", ' rx="1.5" stroke="#e05fa8" stroke-opacity=".6"'); });
      bl += '<g class="ga-card" style="--r:0deg">' + cell(90, 12, "#e05fa8", 10) + cell(100, 12, "#e05fa8", 10) + cell(110, 12, "#e05fa8", 10) + cell(100, 22, "#e05fa8", 10) + "</g>";
      bl += R(8, 8, 34, 30, "#151b30", ' rx="4" stroke="#3a4466"') + cell(18, 16, "#f2b134", 7) + cell(25, 16, "#f2b134", 7) + cell(18, 23, "#f2b134", 7) + cell(25, 23, "#f2b134", 7);
      bl += R(158, 8, 34, 76, "#151b30", ' rx="4" stroke="#3a4466"');
      for (bx = 0; bx < 4; bx++) bl += cell(161 + bx * 7, 18, "#3fa7e0", 7);
      bl += cell(164, 42, "#5b6ee1", 7) + cell(171, 42, "#5b6ee1", 7) + cell(178, 42, "#5b6ee1", 7) + cell(178, 35, "#5b6ee1", 7);
      bl += cell(171, 62, "#8cc63f", 7) + cell(178, 62, "#8cc63f", 7) + cell(164, 69, "#8cc63f", 7) + cell(171, 69, "#8cc63f", 7);
      return svg("", bl);
    }
    // the five puzzle games: a small scene in each game's own style (own artwork)
    if (id === "wordle") {
      var wt = "", rows = [["draak", "yyxxx"], ["boord", "xgggg"], ["woord", "ggggg"]], col = { g: "#6aaa64", y: "#c9b458", x: "#787c7e" };
      rows.forEach(function (rw, r) {
        rw[0].split("").forEach(function (ch, c) {
          var x = 49 + c * 21, y = 22 + r * 23;
          wt += R(x, y, 18, 18, col[rw[1][c]]) + T(x + 9, y + 13.5, ch.toUpperCase(), 11, "#fff", ' text-anchor="middle"');
        });
      });
      return svg("", R(0, 0, 200, 112, "#f7f7f7") + R(0, 0, 200, 14, "#fff") + '<line x1="0" y1="14" x2="200" y2="14" stroke="#d3d6da"/>' +
        '<text x="100" y="11" font-size="10" font-weight="700" fill="#1a1a1b" text-anchor="middle" font-family="Georgia, serif">Wordle</text>' + wt +
        R(52, 92, 96, 9, "#d3d6da", ' rx="2"') + R(58, 103, 84, 6, "#d3d6da", ' rx="2"'));
    }
    // roulette
    var seg = "", n = 37, P = function (an, rr) { return (52 + Math.cos(an) * rr).toFixed(2) + " " + (56 + Math.sin(an) * rr).toFixed(2); };
    for (var s = 0; s < n; s++) {
      var a0 = s / n * Math.PI * 2, a1 = (s + 1) / n * Math.PI * 2;
      seg += '<path d="M' + P(a0, 28) + "L" + P(a0, 42) + "A42 42 0 0 1 " + P(a1, 42) + "L" + P(a1, 28) + "A28 28 0 0 0 " + P(a0, 28) + 'z" fill="' +
        (s === 0 ? "#0f9d58" : s % 2 ? "#c8102e" : "#1d212c") + '" stroke="#e7c46b" stroke-opacity=".5" stroke-width=".5"/>';
    }
    var red = { 1: 1, 3: 1, 5: 1, 7: 1, 9: 1, 12: 1 }, board = R(106, 20, 12, 72, "#0f9d58", ' stroke="#f3eedd" stroke-opacity=".7" stroke-width=".8"') + T(112, 60, "0", 10, "#fff", ' text-anchor="middle"');
    [[3, 6, 9, 12], [2, 5, 8, 11], [1, 4, 7, 10]].forEach(function (row, r) {
      row.forEach(function (v, c) {
        var x = 118 + c * 19.5, y = 20 + r * 24;
        board += R(x, y, 19.5, 24, red[v] ? "#c8102e" : "#1d212c", ' stroke="#f3eedd" stroke-opacity=".7" stroke-width=".8"') + T(x + 9.75, y + 16, v, 9, "#fff", ' text-anchor="middle"');
      });
    });
    board += chip(137, 56, "#2f6fd6", 6.5) + chip(176, 32, "#f2b134", 6.5);
    return svg(FELT + glow("ga-ro-w", "#8a4b22", "#3a1a08"), R(0, 0, 200, 112, "url(#ga-felt)") +
      '<circle cx="52" cy="58.5" r="50" fill="#000" opacity=".3"/><circle cx="52" cy="56" r="50" fill="url(#ga-ro-w)"/><circle cx="52" cy="56" r="46" fill="none" stroke="#e7c46b" stroke-width="1.2" opacity=".8"/>' +
      '<g class="ga-spin" style="transform-origin:52px 56px">' + seg + '<circle cx="52" cy="56" r="28" fill="#7a4220"/><path d="M52 31V81M27 56H77" stroke="#e7c46b" stroke-width="2.4" stroke-linecap="round"/></g>' +
      '<circle cx="52" cy="56" r="5" fill="#e7c46b"/><circle cx="52" cy="12" r="2.8" fill="#f8fafc"/>' + board);
  }

  function showArcade() {
    clearView();
    view = "arcade";
    var wrap = h("div", "hub-sub hub-view");
    var head = subHead("Arcade", "Speelhal", showHome);
    wrap.appendChild(head);
    stageEl.appendChild(wrap);
    var lobby = h("div", "arc-lobby");
    wrap.appendChild(lobby);
    Promise.all([loadArcade(), widgetBest()]).then(function (out) {
      if (view !== "arcade") return;
      head.appendChild(coinPill());
      var wbest = out[1];
      GAMES.forEach(function (g, i) {
        var card = h("button", "gc gc--" + g.id);
        card.type = "button";
        card.style.setProperty("--c", g.c);
        card.style.setProperty("--i", String(i));
        var art = h("div", "gc-art");
        art.innerHTML = gameArt(g.id);
        if (GAME_IMG[g.id]) {
          // picture supplied by the owner; the store build leaves assets/games out, then the drawn scene stays
          var pic = document.createElement("img");
          pic.className = "gc-img"; pic.alt = ""; pic.decoding = "async";
          pic.onload = function () { this.parentNode && this.parentNode.classList.add("gc-art--img"); };
          pic.onerror = function () { this.remove(); };
          pic.src = chrome.runtime.getURL("assets/games/" + GAME_IMG[g.id]);
          art.appendChild(pic);
        }
        card.appendChild(art);
        var info = h("div", "gc-info");
        info.appendChild(h("span", "gc-name", g.name));
        info.appendChild(h("span", "gc-tag", g.tag));
        var rec = g.kind === "widget" ? wbest[g.best] : Number(arcade.best[g.id]) || 0;
        info.appendChild(h("span", "gc-best", rec ? "Record: " + fmt(rec) + (g.kind === "widget" ? " punten" : g.unit ? " " + g.unit : " munten winst") : "Nog geen record"));
        card.appendChild(info);
        var play = h("span", "gc-play");
        play.appendChild(icon('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>'));
        card.appendChild(play);
        card.addEventListener("click", function () {
          showGame(g);
        });
        lobby.appendChild(card);
      });
    });
  }

  function showGame(g) {
    clearView();
    view = "game";
    var wrap = h("div", "hub-sub hub-view");
    var head = subHead("Arcade", g.name, showArcade, "Lobby");
    wrap.appendChild(head);
    stageEl.appendChild(wrap);

    if (g.kind === "hub") {
      Promise.all([loadArcade(), g.module ? loadModule(g.module) : true]).then(function () {
        if (view !== "game") return;
        head.appendChild(coinPill());
        // full: the game takes the whole stage like the farm (Cube Dash); the others keep the stage + side panel
        var layout = h("div", g.full ? "hg-full" : "hg-layout hg-layout--" + g.id);
        var stage = g.full ? layout : h("div", "hg-panel hg-stage");
        var side = g.full ? null : h("div", "hg-panel hg-side");
        var rec = h("div", "hg-record");
        function paintRec() {
          var v = Number(arcade.best[g.id]) || 0;
          rec.textContent = v ? "Record: +" + fmt(v) + " munten" : "Nog geen record";
        }
        paintRec();
        if (side) {
          side.appendChild(rec);
          layout.appendChild(stage);
          layout.appendChild(side);
        }
        wrap.appendChild(layout);
        var disposers = [];
        viewDispose.push(function () {
          disposers.forEach(function (fn) {
            fn();
          });
        });
        var games = window.sscHubGames || {};
        if (typeof games[g.id] !== "function") {
          stage.appendChild(h("div", "hub-empty", "Dit spel kon niet laden."));
          return;
        }
        games[g.id](stage, side, {
          coins: function () {
            return arcade.coins;
          },
          take: function (n) {
            return coinTake(n);
          },
          give: function (n) {
            coinGive(n);
          },
          record: function (n) {
            if (n > (Number(arcade.best[g.id]) || 0)) {
              arcade.best[g.id] = Math.floor(n);
              saveArcade();
              paintRec();
              rec.setAttribute("data-new", "1");
            }
          },
          onDispose: function (fn) {
            disposers.push(fn);
          },
        });
      });
      return;
    }

    // Snake and 2048: the start page widgets themselves.
    loadArcade().then(function () {
      if (view === "game") head.appendChild(coinPill()); // they pay coins now, so the balance shows here too
    });
    var holder = h("div", "arc-widget");
    holder.appendChild(h("div", "hub-loading", "Laden…"));
    wrap.appendChild(holder);
    renderWidget(g.widget, holder, function (card) {
      var focusable = card.querySelector("[tabindex], .ssc-gm-stage");
      if (focusable) focusable.focus({ preventScroll: true });
    });
  }

  /** Renders start page widget `id` into holder; the card is disposed with the view. */
  function renderWidget(id, holder, after) {
    var token = {};
    viewDispose.push(function () {
      token.dead = true;
    });
    loadModule("widgets").then(function (ok) {
      if (token.dead) return;
      holder.textContent = "";
      var kit = window.sscWidgetKit;
      if (!ok || !kit || typeof kit.render !== "function") {
        holder.appendChild(h("div", "hub-empty", "Dit onderdeel kon niet laden."));
        return;
      }
      ensureKitCss();
      var made = kit.render(id);
      holder.appendChild(made.node);
      viewDispose.push(made.dispose);
      if (after) setTimeout(function () {
        if (!token.dead) after(made.node);
      }, 80);
    });
  }

  /* ================================================================ */
  /* Rekentoestel: the TI-84 programs as a hub panel                   */
  /* ================================================================ */

  /*
   * No popup any more. content.js still owns the class check and its 24h
   * cache (window.sscCalcAccess); ti84.js renders the program list. This view
   * only hosts them, so Back / Esc return to the home view.
   */
  function showCalc() {
    clearView();
    view = "calc";
    var wrap = h("div", "hub-sub hub-view calc-view");
    wrap.appendChild(subHead("Rekentoestel", "TI-84 programma's", showHome));
    var panel = h("div", "hg-panel calc-panel");
    var body = h("div", "calc-body");
    panel.appendChild(body);
    wrap.appendChild(panel);
    stageEl.appendChild(wrap);
    var token = {};
    viewDispose.push(function () {
      token.dead = true;
    });

    function loading() {
      body.textContent = "";
      var row = h("div", "calc-state");
      row.appendChild(h("span", "calc-spin"));
      row.appendChild(h("span", null, "Controleren of je toegang hebt…"));
      body.appendChild(row);
    }

    function recheck() {
      var again = btn("calc-recheck", "Opnieuw controleren");
      again.addEventListener("click", function () {
        check(true);
      });
      body.appendChild(again);
    }

    function paint(entry) {
      body.textContent = "";
      if (entry && entry.granted) {
        var target = h("div", "calc-target");
        body.appendChild(target);
        loadModule("ti84").then(function (ok) {
          if (token.dead || !target.isConnected) return;
          if (ok && window.sscTi84 && typeof window.sscTi84.render === "function") {
            ensureTiCss();
            window.sscTi84.render(target, { className: entry.className });
          } else {
            target.appendChild(h("div", "ssc-calc-empty", "Er zijn nog geen programmas beschikbaar"));
          }
        });
      } else {
        body.appendChild(h("div", "calc-denied", "Dit is niet beschikbaar voor jouw klas."));
      }
      recheck();
    }

    function check(force) {
      loading();
      var ask = typeof window.sscCalcAccess === "function" ? window.sscCalcAccess(force) : Promise.resolve(null);
      ask.then(
        function (entry) {
          if (!token.dead) paint(entry);
        },
        function () {
          if (!token.dead) paint(null);
        }
      );
    }
    check(false);
  }

  function ensureTiCss() {
    if (!shadow || shadow.querySelector("style[data-ti]") || !window.sscTi84 || !window.sscTi84.CSS) return;
    var tag = document.createElement("style");
    tag.setAttribute("data-ti", "1");
    tag.textContent = window.sscTi84.CSS;
    shadow.appendChild(tag);
  }

  /* ================================================================ */
  /* Farm: the immersive 3D scene lives in hub-farm.js                 */
  /* ================================================================ */

  function showFarm() {
    clearView();
    view = "farm";
    var wrap = h("div", "hub-sub hub-view farm-wrap");
    wrap.appendChild(subHead("Boerderij", "Jouw boerderij", showHome));
    var holder = h("div", "farm-holder");
    holder.appendChild(h("div", "hub-loading", "Laden…"));
    wrap.appendChild(holder);
    stageEl.appendChild(wrap);
    var token = {};
    viewDispose.push(function () {
      token.dead = true;
    });
    loadModule("farm").then(function (ok) {
      if (token.dead) return;
      holder.textContent = "";
      if (!ok || !window.sscHubFarm || typeof window.sscHubFarm.mount !== "function") {
        holder.appendChild(h("div", "hub-empty", "De boerderij kon niet laden."));
        return;
      }
      ensureKitCss();
      var farm = window.sscHubFarm.mount(holder, shadow);
      viewDispose.push(farm.dispose);
    });
  }

  /* Chess: board, bots and review live in hub-chess.js */
  function showChess() {
    clearView();
    view = "chess";
    var wrap = h("div", "hub-sub hub-view");
    wrap.appendChild(subHead("Schaken", "Schaakbord", showHome));
    var holder = h("div", "chess-holder");
    holder.appendChild(h("div", "hub-loading", "Laden…"));
    wrap.appendChild(holder);
    stageEl.appendChild(wrap);
    var token = {};
    viewDispose.push(function () {
      token.dead = true;
    });
    loadModule("chess").then(function (ok) {
      if (token.dead) return;
      holder.textContent = "";
      if (!ok || !window.sscHubChess) {
        holder.appendChild(h("div", "hub-empty", "Schaken kon niet laden."));
        return;
      }
      viewDispose.push(window.sscHubChess.mount(holder, shadow).dispose);
    });
  }

  /* ================================================================ */
  /* Styles                                                            */
  /* ================================================================ */

  var CSS = [
    ":host { all: initial; }",
    /*
     * Every colour comes from the active theme through the custom properties
     * layout.js writes on <html> (--ssc-base00..03, --ssc-text, --ssc-accent and
     * the named palette). They inherit into this shadow root, so a theme switch
     * repaints the hub with no JS. The --hb-* layer below is the ONLY place a
     * fallback is named, and fallbacks are CSS system colours (Canvas,
     * CanvasText, Highlight) or colour names: with "Geen thema" the hub follows
     * the browser's own light/dark scheme. No hex colour exists in this sheet.
     */
    ".hub {",
    "  --hb-bg: var(--ssc-base00, Canvas);",
    "  --hb-bg2: var(--ssc-base01, color-mix(in srgb, Canvas 90%, CanvasText));",
    "  --hb-ink: var(--ssc-text, CanvasText);",
    "  --hb-acc: var(--ssc-accent, Highlight);",
    "  --hb-on-acc: var(--hb-bg);",
    "  --hb-red: var(--ssc-red, crimson);",
    "  --hb-green: var(--ssc-green, seagreen);",
    "  --hb-blue: var(--ssc-blue, royalblue);",
    "  --hb-orange: var(--ssc-orange, darkorange);",
    "  --hb-gold: var(--ssc-yellow, gold);",
    "  --hb-black: var(--ssc-black, black);",
    "  --ink: var(--hb-ink);",
    "  --muted: color-mix(in srgb, var(--hb-ink) 64%, transparent);",
    "  --line: color-mix(in srgb, var(--hb-ink) 14%, transparent);",
    "  --hb-fill: color-mix(in srgb, var(--hb-ink) 7%, transparent);",
    "  --hb-fill2: color-mix(in srgb, var(--hb-ink) 14%, transparent);",
    "  --hb-field: color-mix(in srgb, var(--hb-ink) 9%, transparent);",
    "  --hb-glass: color-mix(in srgb, var(--hb-bg) 58%, transparent);",
    "  --hb-glass2: color-mix(in srgb, var(--hb-bg) 74%, transparent);",
    "  --hb-hi: color-mix(in srgb, white 15%, transparent);",
    "  --hb-shade: color-mix(in srgb, black 42%, transparent);",
    "  position: fixed; inset: 0; z-index: 2147483050; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain;",
    "  font-family: ui-sans-serif, 'Segoe UI Variable Display', 'Segoe UI', system-ui, -apple-system, Roboto, sans-serif;",
    "  font-size: 14px; line-height: 1.45; color: var(--ink); -webkit-font-smoothing: antialiased;",
    // Glass: the theme's own base colour, see-through, over a blurred page and
    // wallpaper. A custom wallpaper therefore shows through the hub.
    "  background: color-mix(in srgb, var(--hb-bg) 62%, transparent); backdrop-filter: blur(22px) saturate(1.3); -webkit-backdrop-filter: blur(22px) saturate(1.3);",
    "  opacity: 0; transition: opacity .3s ease; }",
    ".hub[data-open='1'] { opacity: 1; }",
    ".hub[data-gone] { display: none; }",
    ".hub *, .hub *::before, .hub *::after { box-sizing: border-box; }",
    ":where(.hub) button { font: inherit; color: inherit; }", // :where keeps this below every button class rule
    ".hub-ico { display: inline-grid; place-items: center; width: 18px; height: 18px; flex: none; }",
    ".hub-ico svg { width: 100%; height: 100%; display: block; }",
    // :is() with the hub itself: it is the element that scrolls
    ":is(.hub, .hub *)::-webkit-scrollbar { width: 12px; height: 12px; } :is(.hub, .hub *)::-webkit-scrollbar-track { background: transparent; }",
    ":is(.hub, .hub *)::-webkit-scrollbar-thumb { border: 3px solid transparent; border-radius: 99px; background-clip: padding-box; background-color: var(--hb-fill2); }",
    ":is(.hub, .hub *)::-webkit-scrollbar-thumb:hover { background-color: color-mix(in srgb, var(--hb-acc) 60%, transparent); }",

    /* background */
    ".hub-bg { position: fixed; inset: 0; pointer-events: none; overflow: hidden; }",

    /* shell */
    ".hub-shell { position: relative; display: flex; flex-direction: column; gap: 22px; width: 100%; max-width: 1240px; min-height: 100%; margin: 0 auto; padding: 24px 32px 36px; }",
    ".hub-top { display: flex; align-items: center; justify-content: space-between; gap: 16px; }",
    ".hub-brand { display: flex; align-items: center; gap: 12px; }",
    ".hub-logo { width: 42px; height: 42px; border-radius: 12px; box-shadow: 0 10px 24px -8px var(--hb-shade); }",
    ".hub-brand-words { display: flex; flex-direction: column; }",
    ".hub-greet { font-size: 12px; font-weight: 600; color: var(--muted); letter-spacing: .02em; }",
    ".hub-title { font-size: 26px; font-weight: 800; letter-spacing: -.02em; line-height: 1.05;",
    "  background: linear-gradient(90deg, var(--hb-ink), var(--hb-acc)); -webkit-background-clip: text; background-clip: text; color: transparent; }",
    ".hub-top-right { display: flex; align-items: center; gap: 10px; }",
    ".hub-forum { display: inline-flex; align-items: center; gap: 8px; font: inherit; font-weight: 700; font-size: 14px; padding: 8px 14px; border: 0; border-radius: 10px; cursor: pointer; color: var(--hb-on-acc, #07101f); background: var(--hb-acc); }",
    ".hub-forum:hover { filter: brightness(1.08); } .hub-forum:focus-visible { outline: 2px solid var(--hb-ink); outline-offset: 3px; } .hub-forum[hidden] { display: none; }",
    ".hub-clock { font-size: 12.5px; font-weight: 600; color: var(--muted); padding: 8px 14px; border-radius: 99px; background: var(--hb-glass);",
    "  box-shadow: inset 0 0 0 1px var(--line); text-transform: capitalize; white-space: nowrap; }",
    ".hub-round { display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: 50%; cursor: pointer;",
    "  background: var(--hb-glass); box-shadow: inset 0 0 0 1px var(--line), 0 8px 18px -8px var(--hb-shade); transition: transform .2s ease, background .2s ease; }",
    ".hub-round:hover { background: var(--hb-fill2); transform: rotate(90deg); }",
    ".hub-stage { flex: 1; display: flex; flex-direction: column; min-height: 0; }",
    ".hub-view { animation: hub-view-in .5s cubic-bezier(.2,.9,.25,1) both; }",
    "@keyframes hub-view-in { from { opacity: 0; transform: translate3d(0, 16px, 0); } }",

    /* only when the calculator is allowed (set by hub.js): it becomes the wide bar underneath */

    /* the wide chess card: size the render by height so it never leaves the card */

    /* islands grid */
    ".hub-world { flex: 1; display: flex; min-height: 0; }",
    // the world is the Hub's home and fills the whole screen; sub views get the normal shell back
    ".hub[data-world] { overflow: hidden; } .hub[data-world] .hub-top, .hub[data-world] .hub-bg { display: none; }",
    ".hub[data-world] .hub-shell { max-width: none; padding: 0; gap: 0; height: 100%; }",
    ".hub[data-world] .wl { min-height: 100vh; min-height: 100dvh; border-radius: 0; }",
    ".wl-hello b { font-weight: 800; } .wl-hello span { opacity: .7; font-weight: 600; }",
    ".hub-home { flex: 1; display: grid; gap: 20px; grid-template-columns: repeat(4, minmax(0, 1fr));",
    "  grid-template-rows: repeat(2, minmax(260px, 1fr)); grid-template-areas: 'arcade arcade school stadion' 'arcade arcade farm chess'; }",
    /* only when the calculator is allowed (set by hub.js): it becomes the wide bar underneath */
    ".hub-home[data-calc] { grid-template-rows: repeat(2, minmax(260px, 1fr)) minmax(200px, auto);",
    "  grid-template-areas: 'arcade arcade school stadion' 'arcade arcade farm chess' 'calc calc calc calc'; }",
    ".isl--arcade { grid-area: arcade; } .isl--school { grid-area: school; } .isl--stadion { grid-area: stadion; }",
    ".isl--farm { grid-area: farm; } .isl--chess { grid-area: chess; } .isl--calc { grid-area: calc; min-height: 200px; }",
    "@media (max-width: 980px) { .hub-home, .hub-home[data-calc] { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: none; grid-auto-rows: minmax(250px, auto);",
    "  grid-template-areas: 'arcade arcade' 'school stadion' 'farm chess'; } .hub-home[data-calc] { grid-template-areas: 'arcade arcade' 'school stadion' 'farm chess' 'calc calc'; }",
    "  .hub-shell { padding: 18px 16px 28px; } .hub-clock { display: none; } }",
    "@media (max-width: 560px) { .hub-home, .hub-home[data-calc] { grid-template-columns: minmax(0, 1fr); grid-template-areas: 'arcade' 'school' 'stadion' 'farm' 'chess'; }",
    "  .hub-home[data-calc] { grid-template-areas: 'arcade' 'school' 'stadion' 'farm' 'chess' 'calc'; } .isl--arcade { min-height: 320px; } }",

    ".isl { position: relative; perspective: 1100px; cursor: pointer; outline: none; border-radius: 30px; min-height: 250px;",
    "  animation: isl-in .8s cubic-bezier(.2,.9,.25,1) both; animation-delay: calc(var(--i) * 70ms + 60ms); }",
    "@keyframes isl-in { from { opacity: 0; transform: translate3d(0, 46px, 0) scale(.94); } }",
    ".isl-tilt { position: absolute; inset: 0; transform-style: preserve-3d; transition: transform .7s cubic-bezier(.2,.9,.25,1); }",
    ".isl[data-hover] .isl-tilt { transition: transform .18s ease-out; }",
    ".isl[data-press] .isl-tilt { transform: scale(.97) !important; transition: transform .12s ease; }",
    ".isl-glass { position: absolute; inset: 0; border-radius: 30px;",
    "  background: linear-gradient(155deg, var(--hb-fill2), var(--hb-fill) 52%),",
    "    radial-gradient(110% 80% at 88% 100%, color-mix(in srgb, var(--c1) 40%, transparent), transparent 62%),",
    "    radial-gradient(80% 70% at 0% 0%, color-mix(in srgb, var(--c2) 24%, transparent), transparent 60%), var(--hb-glass);",
    "  box-shadow: inset 0 1px 0 var(--hb-hi), inset 0 0 0 1px var(--line),",
    "    0 34px 60px -26px var(--hb-shade), 0 14px 30px -18px color-mix(in srgb, var(--c1) 60%, transparent); }",
    ".isl-glass::after { content: ''; position: absolute; inset: 0; border-radius: inherit; opacity: 0; transition: opacity .3s ease;",
    "  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c1) 60%, var(--hb-hi)), 0 0 40px -6px color-mix(in srgb, var(--c1) 55%, transparent); }",
    ".isl:hover .isl-glass::after, .isl:focus-visible .isl-glass::after { opacity: 1; }",
    ".isl-text { position: absolute; left: 24px; top: 22px; right: 24px; transform: translateZ(28px); pointer-events: none; }",
    ".isl-kicker { display: inline-block; font-size: 10.5px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; padding: 4px 9px; border-radius: 99px;",
    "  color: var(--hb-ink); background: color-mix(in srgb, var(--c1) 22%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c1) 40%, transparent); }",
    ".isl-title { margin: 10px 0 2px; font-size: 25px; font-weight: 800; letter-spacing: -.02em; line-height: 1.1; color: var(--hb-ink); }",
    ".isl--arcade .isl-title { font-size: 40px; }",
    ".isl-sub { margin: 0; max-width: 62%; font-size: 13px; color: var(--muted); }",
    ".isl--arcade .isl-sub { max-width: 46%; font-size: 14.5px; }",
    ".isl-meta { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; max-width: 64%; }",
    ".isl--arcade .isl-meta { max-width: 46%; margin-top: 18px; }",
    ".isl-chip { font-size: 11px; font-weight: 700; padding: 4px 9px; border-radius: 99px; color: var(--hb-ink); background: var(--hb-fill2);",
    "  box-shadow: inset 0 0 0 1px var(--line); white-space: nowrap; animation: hub-view-in .4s ease both; }",
    ".isl-chip--gold { color: var(--hb-black); background: var(--hb-gold); box-shadow: none; }",
    ".isl-art { position: absolute; right: 3%; bottom: 4%; width: 54%; max-width: 230px; transform: translateZ(64px); pointer-events: none; }",
    ".isl--arcade .isl-art { right: 3%; bottom: 8%; width: 56%; max-width: 470px; }",
    /* the wide chess card: size the render by height so it never leaves the card */
    ".isl--calc .isl-art { width: auto; height: 86%; max-width: none; right: 4%; bottom: 6%; } .isl--calc .isl-float, .isl--calc .isl-float img { height: 100%; width: auto; }",
    ".isl-float { position: relative; animation: isl-bob 6.5s ease-in-out infinite; animation-delay: calc(var(--i) * -1.3s); will-change: transform; }",
    ".isl-float img { display: block; width: 100%; height: auto; user-select: none; }",
    ".isl-float svg { display: block; width: 100%; height: auto; overflow: visible; }",
    ".isl--stadion .isl-art { width: 64%; max-width: 270px; }",
    ".isl--calc .isl-float svg { height: 100%; width: auto; }",
    ".hub-lamp { animation: hub-lamp 3s ease-in-out infinite; } @keyframes hub-lamp { 50% { opacity: .55; } }",
    ".isl-shadow { position: absolute; left: 22%; right: 22%; bottom: -6%; height: 12%; border-radius: 50%;",
    "  background: radial-gradient(closest-side, var(--hb-shade), transparent); animation: isl-shadow 6.5s ease-in-out infinite; animation-delay: calc(var(--i) * -1.3s); }",
    "@keyframes isl-bob { 0%, 100% { transform: translate3d(0, 0, 0) rotate(-.7deg); } 50% { transform: translate3d(0, -12px, 0) rotate(.7deg); } }",
    "@keyframes isl-shadow { 0%, 100% { transform: scale(1); opacity: 1; } 50% { transform: scale(.8); opacity: .6; } }",
    ".isl:hover .isl-float { animation-duration: 3.2s; }",
    ".isl-go { position: absolute; left: 24px; bottom: 22px; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%;",
    "  transform: translateZ(40px); color: var(--hb-on-acc); background: var(--c1);",
    "  box-shadow: 0 10px 20px -8px var(--c1), inset 0 1px 0 var(--hb-hi); transition: transform .3s cubic-bezier(.3,1.6,.5,1); }",
    ".isl:hover .isl-go { transform: translateZ(40px) translateX(4px) scale(1.08); }",
    ".isl-shine { position: absolute; inset: 0; border-radius: 30px; overflow: hidden; pointer-events: none; transform: translateZ(1px); }",
    ".isl-shine i { position: absolute; left: -40%; top: -40%; width: 80%; height: 80%; border-radius: 50%; opacity: 0; transition: opacity .3s ease;",
    "  background: radial-gradient(closest-side, var(--hb-hi), transparent); }",
    ".isl[data-hover] .isl-shine i { opacity: 1; }",
    "@media (max-width: 980px) { .hub-shell { padding: 18px 16px 28px; } .hub-clock { display: none; } }",

    /* sub views */
    ".hub-sub { flex: 1; display: flex; flex-direction: column; gap: 18px; position: relative; }",
    ".hub-subhead { position: relative; z-index: 2; display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }",
    ".hub-back { display: inline-flex; align-items: center; gap: 6px; padding: 9px 14px 9px 10px; border: 0; border-radius: 99px; cursor: pointer;",
    "  font-size: 13px; font-weight: 700; background: var(--hb-glass); box-shadow: inset 0 0 0 1px var(--line); transition: background .2s, transform .2s; }",
    ".hub-back:hover { background: var(--hb-fill2); transform: translateX(-2px); }",
    ".hub-subwords { display: flex; flex-direction: column; }",
    ".hub-subkicker { font-size: 10.5px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: var(--muted); }",
    ".hub-subtitle { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -.02em; line-height: 1.1; }",
    ".hub-spacer { flex: 1; }",
    ".hub-coins { display: inline-flex; align-items: center; gap: 8px; padding: 6px 6px 6px 12px; border-radius: 99px;",
    "  background: var(--hb-glass); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--hb-gold) 45%, transparent); }",
    ".hub-coins[data-bump='1'] b { animation: hub-bump .35s ease; }",
    "@keyframes hub-bump { 40% { transform: scale(1.18); } }",
    ".hub-coins b { display: inline-block; font-size: 15px; font-variant-numeric: tabular-nums; min-width: 40px; }",
    ".hub-coin { width: 18px; height: 18px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, color-mix(in srgb, var(--hb-gold) 35%, white), var(--hb-gold) 45%, color-mix(in srgb, var(--hb-gold) 55%, black));",
    "  box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--hb-gold) 50%, black); }",
    ".hub-refill { border: 0; cursor: pointer; padding: 6px 11px; border-radius: 99px; font-size: 12px; font-weight: 800; color: var(--hb-black); background: var(--hb-gold); }",
    ".hub-refill[hidden] { display: none; }",
    ".pz-layer { position: absolute; inset: 0; z-index: 50; display: grid; place-items: center; padding: 16px; background: rgb(0 0 0 / .55); backdrop-filter: blur(6px); }",
    ".pz-card { position: relative; display: flex; flex-direction: column; gap: 12px; width: min(100%, 460px); padding: 22px; border-radius: 22px; color: var(--hb-ink); background-color: Canvas; background-image: linear-gradient(var(--hb-bg), var(--hb-bg));",
    "  box-shadow: 0 24px 60px rgb(0 0 0 / .45), inset 0 0 0 1px var(--line); }",
    ".pz-title { font-size: 12px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }",
    ".pz-q { font-size: 15px; font-weight: 600; line-height: 1.45; white-space: pre-line; max-height: 50vh; overflow: auto; }",
    ".pz-seq { font: 900 24px/1.35 ui-monospace, Menlo, Consolas, monospace; white-space: pre; text-align: center; }",
    ".pz-input { font: inherit; font-size: 18px; font-weight: 800; padding: 10px 12px; border-radius: 12px; border: 0; color: var(--hb-ink); background: var(--hb-field); box-shadow: inset 0 0 0 1px var(--line); outline: none; }",
    ".pz-msg { min-height: 20px; font-size: 13px; color: var(--muted); }",
    ".pz-msg[data-ok='1'] { color: var(--hb-green); font-weight: 800; } .pz-msg[data-ok='0'] { color: var(--hb-red); font-weight: 800; }",
    ".pz-go { padding: 11px 16px; font-size: 14px; }",
    ".pz-board { --pz-t: 52px; --pz-g: 5px; position: relative; align-self: center; padding: 0 20px; }",
    ".pz-board[hidden], .pz-input[hidden] { display: none; }",
    ".pz-grid { display: grid; grid-template-columns: repeat(5, var(--pz-t)); gap: var(--pz-g); }",
    ".pz-tile { position: relative; width: var(--pz-t); height: var(--pz-t); padding: 0; border: 0; border-radius: 12px; cursor: pointer; color: var(--hb-ink); background: var(--hb-field); box-shadow: inset 0 0 0 1px var(--line); }",
    ".pz-tile:not([data-on]) .pz-pipe { opacity: .45; }", // fade the whole pipe, a translucent color would stack where arms overlap
    ".pz-tile:focus-visible { outline: 2px solid var(--hb-acc); outline-offset: 2px; }",
    ".pz-tile[data-on] { color: var(--hb-gold); } .pz-board[data-ok] .pz-tile[data-on] { color: var(--hb-green); }",
    ".pz-pipe { position: absolute; inset: 0; transition: transform .18s cubic-bezier(.3,1.4,.5,1); }",
    ".pz-arm, .pz-dot { position: absolute; background: currentColor; }",
    ".pz-arm--1, .pz-arm--4 { left: calc(50% - 6px); width: 12px; height: 50%; } .pz-arm--1 { top: 0; } .pz-arm--4 { bottom: 0; }",
    ".pz-arm--2, .pz-arm--8 { top: calc(50% - 6px); height: 12px; width: 50%; } .pz-arm--2 { right: 0; } .pz-arm--8 { left: 0; }",
    ".pz-dot { left: calc(50% - 6px); top: calc(50% - 6px); width: 12px; height: 12px; }",
    ".pz-mark { position: absolute; width: 0; height: 0; border: 9px solid transparent; border-left: 13px solid var(--hb-acc); }",
    ".pz-mark--in { left: 4px; top: calc((var(--pz-t) + var(--pz-g)) * var(--pz-in) + var(--pz-t) / 2 - 9px); }",
    ".pz-mark--out { right: 4px; top: calc((var(--pz-t) + var(--pz-g)) * var(--pz-out) + var(--pz-t) / 2 - 9px); }",
    ".pz-board[data-ok] .pz-mark { border-left-color: var(--hb-green); }",
    "@media (prefers-reduced-motion: reduce) { .pz-pipe { transition: none; } }",
    ".pz-close { position: absolute; right: 12px; top: 12px; width: 30px; height: 30px; border: 0; border-radius: 50%; cursor: pointer; color: var(--hb-ink); background: var(--hb-fill2); }",
    ".hub-loading, .hub-empty { padding: 30px; text-align: center; color: var(--muted); }",

    /* arcade lobby: six games, three to a row */
    ".arc-lobby { display: grid; gap: 18px; grid-template-columns: repeat(3, minmax(0, 1fr)); }",
    ".gc { position: relative; display: flex; flex-direction: column; text-align: left; padding: 0; border: 0; cursor: pointer;",
    "  border-radius: 26px; overflow: hidden; background: linear-gradient(160deg, var(--hb-fill2), var(--hb-fill)), var(--hb-glass);",
    "  box-shadow: inset 0 1px 0 var(--hb-hi), inset 0 0 0 1px var(--line), 0 26px 50px -26px var(--hb-shade);",
    "  transition: transform .35s cubic-bezier(.2,.9,.25,1), box-shadow .35s ease; animation: hub-view-in .7s cubic-bezier(.2,.9,.25,1) both; animation-delay: calc(var(--i) * 60ms); }",
    ".gc:hover { transform: translate3d(0, -6px, 0); box-shadow: inset 0 1px 0 var(--hb-hi), inset 0 0 0 1px color-mix(in srgb, var(--c) 55%, transparent),",
    "  0 30px 60px -24px color-mix(in srgb, var(--c) 55%, black); }",
    ".gc-art { position: relative; height: 170px; display: grid; place-items: center;",
    "  background: radial-gradient(90% 120% at 50% 100%, color-mix(in srgb, var(--c) 38%, transparent), transparent 70%), var(--hb-bg2); }",
    ".gc-art svg { height: 82%; width: auto; max-width: 92%; transition: transform .5s cubic-bezier(.3,1.5,.5,1); }",
    ".gc:hover .gc-art svg { transform: scale(1.07) translate3d(0, -3px, 0); }",
    ".gc-info { display: flex; flex-direction: column; gap: 2px; padding: 16px 18px 18px; }",
    ".gc-name { font-size: 19px; font-weight: 800; letter-spacing: -.01em; }",
    ".gc-tag { font-size: 12.5px; color: var(--muted); }",
    ".gc-best { margin-top: 8px; font-size: 11.5px; font-weight: 800; color: color-mix(in srgb, var(--c) 70%, var(--hb-ink)); }",
    ".gc-play { position: absolute; right: 16px; top: 146px; display: grid; place-items: center; width: 46px; height: 46px; border-radius: 50%;",
    "  color: var(--hb-on-acc); background: var(--c); box-shadow: 0 12px 24px -8px var(--c), inset 0 1px 0 var(--hb-hi);",
    "  transition: transform .35s cubic-bezier(.3,1.6,.5,1); }",
    ".gc:hover .gc-play { transform: scale(1.12); }",
    ".ga-snake { stroke-dasharray: 140; animation: ga-snake 3s ease-in-out infinite alternate; }",
    "@keyframes ga-snake { from { stroke-dashoffset: 100; } to { stroke-dashoffset: 0; } }",
    ".ga-tile { transform-box: fill-box; transform-origin: center; animation: ga-tile 2.6s ease-in-out infinite; animation-delay: var(--d); }",
    "@keyframes ga-tile { 10% { transform: scale(1.1); } 20% { transform: scale(1); } }",
    ".ga-gem { transform-box: fill-box; transform-origin: center; animation: ga-tile 2.2s ease-in-out infinite; }",
    ".ga-ball { animation: ga-ball 2.4s cubic-bezier(.5,0,.8,1) infinite; }",
    "@keyframes ga-ball { 0% { transform: translate3d(0,0,0); } 25% { transform: translate3d(-6px,18px,0); } 50% { transform: translate3d(2px,34px,0); }",
    "  75% { transform: translate3d(-4px,50px,0); } 100% { transform: translate3d(0,62px,0); opacity: 0; } }",
    ".ga-wheel { transform-origin: 60px 40px; animation: ga-wheel 9s linear infinite; } @keyframes ga-wheel { to { transform: rotate(360deg); } }",
    ".ga-card { transform-box: fill-box; transform-origin: 50% 100%; animation: ga-card 3.4s ease-in-out infinite; } .ga-card--b { animation-delay: -1.7s; }",
    "@keyframes ga-card { 0%, 100% { transform: rotate(var(--r)) translate3d(0,0,0); } 50% { transform: rotate(var(--r)) translate3d(0,-4px,0); } }",
    "@media (max-width: 860px) { .arc-lobby { grid-template-columns: repeat(2, minmax(0, 1fr)); } }",
    "@media (max-width: 520px) { .arc-lobby { grid-template-columns: minmax(0, 1fr); } }",

    /* a game */
    /* a full-stage game fills the Hub down to its bottom edge, whatever the window height (no guessed 100vh, no page scroll) */
    ".hg-full { display: flex; flex: 1; min-height: 480px; }",
    ".hub-shell:has(> .hub-stage .hg-full) { height: 100%; padding-bottom: 24px; } .hub-shell:has(.hg-full) .hub-sub { min-height: 0; }",
    ".hg-full > * { min-height: 0 !important; }",
    ".hg-layout { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 18px; align-items: start; }",
    "@media (max-width: 860px) { .hg-layout { grid-template-columns: minmax(0, 1fr); } }",
    ".hg-panel { position: relative; border-radius: 26px; padding: 20px; background: linear-gradient(160deg, var(--hb-fill2), var(--hb-fill)), var(--hb-glass);",
    "  box-shadow: inset 0 1px 0 var(--hb-hi), inset 0 0 0 1px var(--line), 0 26px 50px -26px var(--hb-shade); }",
    ".hg-side { display: flex; flex-direction: column; gap: 14px; }",
    ".hg-record { font-size: 12px; font-weight: 800; color: color-mix(in srgb, var(--hb-gold) 70%, var(--hb-ink)); }",
    ".hg-record[data-new='1'] { animation: hub-bump .5s ease; }",
    ".arc-widget { display: flex; justify-content: center; }",
    /* The widget cards (Snake, 2048) keep the theme's own text and accent. */
    ".arc-widget .ssc-wg-card { width: min(100%, 540px); padding: 22px; border-radius: 28px; color: var(--hb-ink);",
    "  background: linear-gradient(160deg, var(--hb-fill2), var(--hb-fill)), var(--hb-glass);",
    "  box-shadow: inset 0 1px 0 var(--hb-hi), inset 0 0 0 1px var(--line), 0 30px 60px -28px var(--hb-shade); }",

    /* Snake and 2048 fill the height: a big square board with the numbers above it. */
    ".hub .arc-widget { flex: 1; align-items: stretch; } .hub .arc-widget .ssc-wg-card { --board: max(300px, min(100vh - 306px, 100vw - 110px)); width: calc(var(--board) + 44px); padding: 18px 22px 22px; }",
    ".hub .arc-widget:has(.ssc-gm-stage) .ssc-wg-head { display: none; } .hub .arc-widget .ssc-gm-stage { width: var(--board); height: var(--board); border-radius: 14px; }",
    ".hub .arc-widget .ssc-gm-hud { gap: 10px; margin-bottom: 14px; } .hub .arc-widget .ssc-gm-stat { min-width: 86px; padding: 6px 14px; border-radius: 11px; background: var(--hb-fill); box-shadow: none; }",
    ".hub .arc-widget .ssc-gm-stat-label { font-size: 12.5px; font-weight: 700; letter-spacing: 0; text-transform: none; } .hub .arc-widget .ssc-gm-stat-value { font-size: 21px; }",
    ".hub .arc-widget .ssc-gm-btn { width: 46px; height: 46px; border-radius: 12px; } .hub .arc-widget .ssc-gm-btn svg { width: 22px; height: 22px; } .hub .arc-widget .ssc-gm-veil-title { font-size: 38px; } .hub .arc-widget .ssc-gm-veil-sub { font-size: 16px; }",

    /* Rekentoestel: a panel of the hub, not a popup */
    ".calc-view { gap: 18px; }",
    ".calc-panel { padding: 24px 26px 18px; min-height: 380px; }",
    ".calc-intro { margin: 0 0 16px; font-size: 13px; color: var(--muted); }",
    ".calc-state { display: flex; align-items: center; justify-content: center; gap: 10px; padding: 60px 8px; color: var(--muted); }",
    ".calc-spin { flex: none; width: 18px; height: 18px; border-radius: 50%; border: 2px solid var(--line); border-top-color: var(--hb-acc); animation: calc-spin .8s linear infinite; }",
    "@keyframes calc-spin { to { transform: rotate(360deg); } }",
    ".calc-denied { padding: 56px 12px; text-align: center; color: var(--muted); }",
    ".calc-recheck { display: block; margin: 16px auto 0; padding: 5px 8px; border: 0; background: transparent; cursor: pointer; font-size: 11.5px;",
    "  color: var(--muted); } .calc-recheck:hover { color: var(--hb-ink); text-decoration: underline; }",
    ".ssc-calc-empty { padding: 24px 8px; text-align: center; font-style: italic; color: var(--muted); }",

    "/* liquid glass: the backdrop is bent by a noise displacement map, then frosted */",
    ".isl { animation: isl-in .8s cubic-bezier(.2,.9,.25,1) both, isl-bob 8s ease-in-out infinite;",
    "  animation-delay: calc(var(--i) * 70ms + 60ms), calc(var(--i) * -1.3s); }",
    "@keyframes isl-bob { 50% { translate: 0 -5px; } }",
    ".isl-tilt { transition: transform .7s cubic-bezier(.34,1.56,.64,1); }",
    ".isl-glass { background: linear-gradient(155deg, var(--hb-fill2), transparent 52%),",
    "    radial-gradient(110% 80% at 88% 100%, color-mix(in srgb, var(--c1) 40%, transparent), transparent 62%),",
    "    radial-gradient(80% 70% at 0% 0%, color-mix(in srgb, var(--c2) 24%, transparent), transparent 60%),",
    "    color-mix(in srgb, var(--hb-bg) 36%, transparent);",
    "  -webkit-backdrop-filter: blur(14px) saturate(1.7); backdrop-filter: blur(14px) saturate(1.7);",
    "  box-shadow: inset 0 1.5px 0 color-mix(in srgb, white 26%, transparent), inset 0 -1px 0 color-mix(in srgb, black 22%, transparent),",
    "    inset 0 0 0 1px var(--line), inset 0 0 26px -8px color-mix(in srgb, white 14%, transparent),",
    "    0 34px 60px -26px var(--hb-shade), 0 14px 30px -18px color-mix(in srgb, var(--c1) 60%, transparent); }",
    ".isl-glass::before { content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;",
    "  background: linear-gradient(125deg, color-mix(in srgb, white 12%, transparent), transparent 24%, transparent 76%, color-mix(in srgb, white 5%, transparent)); }",
    ".gc { transition: transform .5s cubic-bezier(.34,1.56,.64,1), box-shadow .35s ease; }",
    ".hub-view { animation: hub-view-in .55s cubic-bezier(.34,1.56,.64,1) both; }",
    ".hub-back, .hub-round { transition: background .2s ease, transform .45s cubic-bezier(.34,1.56,.64,1); }",
    ".pz-close { display: grid; place-items: center; }",
    ".isl-glass { box-shadow: inset 0 1.5px 0 color-mix(in srgb, white 30%, transparent), inset 0 -1px 0 color-mix(in srgb, black 22%, transparent),",
    "    inset 0 0 0 1px color-mix(in srgb, var(--c1) 55%, var(--hb-hi)), inset 0 0 34px -8px color-mix(in srgb, var(--c1) 45%, transparent),",
    "    0 0 38px -8px color-mix(in srgb, var(--c1) 70%, transparent), 0 34px 60px -26px var(--hb-shade); }",
    ".isl-glass::after { box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--c1) 80%, white), 0 0 60px -4px color-mix(in srgb, var(--c1) 85%, transparent); }",
    ".gc, .hg-panel { box-shadow: inset 0 1.5px 0 color-mix(in srgb, white 24%, transparent), inset 0 0 0 1px var(--line), inset 0 0 26px -10px color-mix(in srgb, white 12%, transparent), 0 26px 50px -26px var(--hb-shade); }",
    ".hub button { transition: translate .4s cubic-bezier(.34,1.56,.64,1), scale .4s cubic-bezier(.34,1.56,.64,1), background .2s ease, box-shadow .25s ease, opacity .15s ease; }",
    ".hub button:hover:not(:disabled) { translate: 0 -1px; } .hub button:active:not(:disabled) { scale: .96; }",
    ".hub-back, .hub-round, .hub-refill, .hg-mini, .hg-ghost { box-shadow: inset 0 1px 0 var(--hb-hi), inset 0 0 0 1px var(--line), 0 8px 16px -10px var(--hb-shade); }",
    "/* AAA lobby: a glowing border that sweeps around each game card (in its own colour), brighter on hover */",
    ".hub { font-family: system-ui, -apple-system, 'Segoe UI Variable Display', 'Segoe UI', Roboto, sans-serif; letter-spacing: -0.011em; }",
    ".gc::after { content: ''; position: absolute; inset: 0; border-radius: inherit; padding: 1.5px; pointer-events: none; z-index: 3;",
    "  background: linear-gradient(115deg, transparent 20%, var(--c) 38%, color-mix(in srgb, var(--c) 40%, white) 50%, var(--c) 62%, transparent 80%) 0 0 / 300% 100%;",
    "  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude;",
    "  opacity: .45; animation: gc-sweep 5s linear infinite; animation-delay: calc(var(--i) * -700ms); transition: opacity .4s cubic-bezier(0.175, 0.885, 0.32, 1.275); }",
    ".gc:hover::after, .gc:focus-visible::after { opacity: 1; animation-duration: 2.2s; }",
    ".gc:hover { transform: translate3d(0, -8px, 0) scale(1.015); }",
    ".gc { transition: transform .5s cubic-bezier(0.175, 0.885, 0.32, 1.275), box-shadow .35s ease; }",
    "@keyframes gc-sweep { from { background-position: 150% 0; } to { background-position: -150% 0; } }",
    "@media (prefers-reduced-motion: reduce) { .hub *:not(.hub-stage, .hub-stage *), .hub *:not(.hub-stage, .hub-stage *)::before, .hub *:not(.hub-stage, .hub-stage *)::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; }",
    "  .isl-tilt { transform: none !important; } }",
    /* Calm layer (last, so it wins): flat panels, one radius, no drifting colour blobs, no gradient text, no springy hover, no sweeping borders. */
    ".hub { background: color-mix(in srgb, var(--hb-bg) 90%, transparent); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); }",
    ".hub-logo { border-radius: 10px; box-shadow: none; }",
    ".hub-title { background: none; color: var(--hb-ink); -webkit-text-fill-color: currentColor; font-size: 30px; font-weight: 900; letter-spacing: -.03em; }",
    ".hub-clock, .hub-back, .hub-round, .hub-coins { border-radius: 10px; background: var(--hb-fill); box-shadow: inset 0 0 0 1px var(--line); }",
    ".hub-round:hover { transform: none; background: var(--hb-fill2); } .hub-back:hover { transform: none; }",
    ".hub-coins { padding: 5px 6px 5px 12px; box-shadow: inset 0 0 0 1px var(--line); }",
    ".hub-coin { background: var(--hb-gold); box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--hb-gold) 60%, black); }",
    ".hub-refill { border-radius: 8px; box-shadow: none; }",
    ".hub-view { animation: hub-view-in .25s ease-out both; } @keyframes hub-view-in { from { opacity: 0; } }",
    ".hub button, .hub button:hover:not(:disabled), .hub button:active:not(:disabled) { translate: none; scale: none; transition: background .15s ease, box-shadow .15s ease, opacity .15s ease; }",
    ".gc::after { display: none; }",
    ".gc:hover { transform: translate(-2px, -2px); box-shadow: inset 0 0 0 1.5px var(--c), 4px 4px 0 var(--c); }",
    ".arc-lobby { grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; } .gc-art { height: 112px; } .gc-art svg { height: 76%; } .gc-info { padding: 12px 14px 14px; } .gc-name { font-size: 16px; } .gc-play { top: 92px; right: 12px; width: 36px; height: 36px; }",
    ".gc-art { background: color-mix(in srgb, var(--c) 16%, var(--hb-bg2)); } .gc:hover .gc-art svg { transform: none; }",
    ".gc-play { border-radius: 10px; width: 40px; height: 40px; top: 150px; box-shadow: none; } .gc:hover .gc-play { transform: none; }",
    ".gc-name { font-size: 19px; font-weight: 800; letter-spacing: -.02em; }",
    ".hg-panel, .arc-widget .ssc-wg-card { border-radius: 14px; background: var(--hb-bg2); box-shadow: inset 0 0 0 1px var(--line); }",
    ".pz-card { border-radius: 14px; }",
    /* 5.3 design layer: one motion language for the whole Hub (rise in with a small spring, staggered by --i), press feedback,
       skeleton loading, a designed error state and the same focus ring everywhere. The reduced-motion rule above switches the motion off. */
    ".hub-view { animation: hub-sheet .32s cubic-bezier(.2, .8, .2, 1) both; }",
    "@keyframes hub-sheet { from { opacity: 0; transform: translate3d(0, 10px, 0); } }",
    ".gc { animation: hub-rise .46s cubic-bezier(.2, .9, .3, 1.18) both; animation-delay: calc(var(--i, 0) * 38ms + 60ms); }",
    "@keyframes hub-rise { from { opacity: 0; transform: translate3d(0, 14px, 0) scale(.98); } }",
    ".gc:active { transform: translate(0, 0) scale(.985); box-shadow: inset 0 0 0 1.5px var(--c); transition-duration: .06s; }",
    ".gc:hover .ga-card { animation-play-state: paused; }",
    ".gc-play { transition: transform .25s cubic-bezier(.3, 1.6, .5, 1), background .15s; } .gc:hover .gc-play { transform: scale(1.08); }",
    ".hub :focus-visible { outline: 2px solid var(--hb-acc); outline-offset: 2px; }",
    ".hub-loading { position: relative; min-height: 180px; margin: 4px 0; padding: 0; border-radius: 14px; color: transparent; overflow: hidden;",
    "  background: linear-gradient(100deg, var(--hb-fill) 20%, var(--hb-fill2) 40%, var(--hb-fill) 60%) 0 0 / 220% 100%; animation: hub-shimmer 1.3s linear infinite; }",
    ".hub-loading::before, .hub-loading::after { content: ''; position: absolute; left: 20px; height: 12px; border-radius: 6px; background: var(--hb-fill2); }",
    ".hub-loading::before { top: 22px; width: 38%; } .hub-loading::after { top: 46px; width: 22%; opacity: .7; }",
    "@keyframes hub-shimmer { to { background-position: -220% 0; } }",
    ".hub-empty { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 36px 20px; border-radius: 14px; background: var(--hb-fill); color: var(--muted); }",
    ".hub-empty::before { content: '!'; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; font-weight: 900; font-size: 18px;",
    "  color: var(--hb-red); background: color-mix(in srgb, var(--hb-red) 14%, transparent); }",
    /* 5.6 lobby art: full-bleed scenes instead of a small icon on a tinted field */
    ".gc-art { background: #0d1220; overflow: hidden; } .gc-art svg { display: block; width: 100%; height: 100%; max-width: none; transition: transform .5s cubic-bezier(.3, 1.5, .5, 1); }",
    ".gc:hover .gc-art svg { transform: scale(1.04); }",
    ".gc-art::after { content: ''; position: absolute; inset: 0; pointer-events: none; box-shadow: inset 0 -26px 28px -26px rgb(0 0 0 / .45); }",
    ".ga-spin { animation: ga-wheel 9s linear infinite; }",
    ".wa-float { animation: wa-float 4.5s ease-in-out infinite; } @keyframes wa-float { 50% { transform: translateY(-2.5px); } }",
    "@media (prefers-reduced-motion: reduce) { .wa-float { animation: none; } .isl-float { animation: none; } }",
    ".gc-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: transform .5s cubic-bezier(.3, 1.5, .5, 1); }",
    ".gc-art--img svg { visibility: hidden; } .gc:hover .gc-img { transform: scale(1.04); }",
    /* square logos (svg): shown whole, on top of the drawn colour scene */
    /* every card the same height: two lines of description at most, never under the play button */
    ".gc-info { padding-right: 70px; } .gc-tag { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.4; min-height: 2.8em; }",
    ".gc-name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }",
    ".gc-img[src$='.svg'] { object-fit: contain; padding: 6px 0; } .gc-art--img:has(.gc-img[src$='.svg']) svg { visibility: visible; } .gc-art--img .gc-pzname { visibility: hidden; }",
  ].join("\n");

  window.sscHubOpen = openHub;
  /** Open an Arcade game by id from outside the Hub (the forum uses it to play a level or open the level editor). */
  window.sscHubOpenGame = function (id) {
    var g = GAMES.filter(function (x) { return x.id === id; })[0];
    if (!g) return;
    if (!isOpen()) openHub();
    showGame(g);
  };
  window.sscHubClose = closeHub;
})();
