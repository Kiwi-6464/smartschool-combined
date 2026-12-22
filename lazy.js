/**
 * Smartschool Combined — on-demand modules.
 *
 * The heavy parts (Ultimate Team + league, the TI-84 link, the start-page
 * widgets) are not in the manifest's content script list. They are injected
 * the first time something needs them: background.js runs
 * chrome.scripting.executeScript into this tab and frame, which puts them in
 * the same isolated world as every other content script, so they see the
 * same `window.ssc*` globals.
 *
 *   window.sscLoadModule("team").then(function () { window.sscTeamOpen(); });
 *
 * A module that is already there (the test harness loads everything up
 * front) resolves at once without a message.
 */
(function () {
  "use strict";

  if (window.sscSkipPage) return;
  if (window.sscLoadModule) return;

  var MODULES = {
    // The grade reveals (~230 KB): only loaded when a cutscene is about to play (walkout.js, the team manager).
    cutscene: {
      files: ["fifa-card.js", "backdrop.js", "cutscene.js", "tunnel.js", "cutscene-styles.js"],
      // cutscene-styles.js is the last file and sets this flag (true, not a function) once it wrapped sscPlayCutscene.
      ready: function () { return window.sscPlayCutsceneStyled === true; },
    },
    team: {
      needs: ["cutscene"],
      files: ["league.js", "team.js"],
      ready: function () { return typeof window.sscTeamRender === "function"; },
    },
    ti84: {
      files: ["ti84.js"],
      ready: function () { return !!window.sscTi84; },
    },
    widgets: {
      files: ["widget-games.js", "widget-3d.js", "widgets.js", "widget-system.js"],
      ready: function () { return typeof window.sscWidgetSystemStart === "function"; },
    },
    hub: {
      files: ["hub-games.js", "hub.js"],
      ready: function () { return typeof window.sscHubOpen === "function"; },
    },
    // The settings window: only when the gear is clicked (content.js renderSettings).
    settingswin: {
      files: ["settings-window.js"],
      ready: function () { return !!window.sscSettingsWindow; },
    },
    // The Hub's home: one themed 3D planet per place (hub-world.js), its CC0 models in world-models.js.
    world: {
      needs: ["three"],
      files: ["world-models.js", "hub-world.js"],
      ready: function () { return !!window.sscHubWorld; },
    },
    welcome: {
      files: ["welcome.js"],
      ready: function () { return !!window.sscWelcome; },
    },
    // Owner only: the admin board, and the popup for messages the owner sends.
    admin: {
      files: ["admin.js"],
      ready: function () { return typeof window.sscAdminOpen === "function"; },
    },
    announce: {
      files: ["announce.js"],
      ready: function () { return typeof window.sscAnnounceShow === "function"; },
    },
    // Cube Dash (Geometry Dash style) and Poker, opened from the Arcade.
    arcade2: {
      files: ["hub-geometry.js", "hub-poker.js"],
      ready: function () { return !!(window.sscHubGames && window.sscHubGames.geometry && window.sscHubGames.poker); },
    },
    // The puzzle games of the Arcade, one module each (the map and word lists only load for the game that needs them).
    "pz-wordle": { files: ["puzzles/kit.js", "puzzles/words.js", "puzzles/wordle.js"], ready: function () { return !!(window.sscHubGames && window.sscHubGames.wordle); } },
    // Dino and Blokken, opened from the Arcade.
    arcade3: {
      files: ["arcade-art.js", "hub-arcade3.js"],
      ready: function () { var g = window.sscHubGames; return !!(g && g.dino && g.blocks && g.sweeper && g.fladder && g.oversteek); },
    },
    // Oversteek in 3D: three.js (vendor, MIT) plus the 3D views; the rules come from arcade3.
    // three.js (vendor, MIT) on its own, so Oversteek 3D and the world share one copy
    three: {
      files: ["vendor/three.min.js"],
      ready: function () { return !!window.THREE; },
    },
    arcade3d: {
      needs: ["arcade3", "three"],
      files: ["arcade-models.js", "hub-arcade3d.js"],
      ready: function () { var g = window.sscHubGames; return !!(g && g.oversteek && g.oversteek.is3d); },
    },
    // Forum for class 5D-TWE: levels for Cube Dash and complete themes, with votes; the owner approves themes.
    forum: {
      files: ["forum.js"],
      ready: function () { return typeof window.sscForumOpen === "function"; },
    },
    chess: {
      files: ["chess-engine.js", "chess-bot.js", "hub-chess.js"],
      ready: function () { return !!window.sscHubChess; },
    },
    // The farm game (farm/, copied from ../../farm-game) plus hub-farm.js, which plugs it into the Hub.
    farm: {
      files: ["farm/assets/atlas.js", "farm/assets/masks.js", "farm/data.js", "farm/css.js", "farm/game.js", "hub-farm.js"],
      ready: function () { return !!window.sscHubFarm; },
    },
  };

  var pending = {};

  /**
   * False once the extension was reloaded or updated after this page loaded: the page keeps running the old scripts,
   * which can no longer reach the extension, so every button that needs a module silently did nothing.
   */
  function alive() {
    try { return !!(chrome.runtime && chrome.runtime.id); } catch (e) { return false; }
  }
  var staleShown = false;
  function staleNotice() {
    if (staleShown) return;
    staleShown = true;
    notice("Smartschool Combined is bijgewerkt. Herlaad de pagina om verder te gaan.", true);
  }
  /** A small message at the bottom of the page (6 s, or until reloaded when `reload`). */
  function notice(text, reload) {
    if (!document.documentElement) return;
    var old = document.getElementById("ssc-lazy-notice");
    if (old) old.remove();
    var box = document.createElement("div"), b = document.createElement("button");
    box.id = "ssc-lazy-notice";
    box.setAttribute("role", "alert");
    box.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483646;display:flex;gap:12px;align-items:center;" +
      "padding:12px 14px 12px 18px;border-radius:14px;background:#1b2430;color:#fff;font:600 14px/1.3 system-ui,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,.35)";
    box.textContent = text;
    b.type = "button";
    b.textContent = reload ? "Herladen" : "OK";
    b.style.cssText = "border:0;border-radius:9px;padding:8px 14px;background:#fff;color:#1b2430;font:700 13px system-ui,sans-serif;cursor:pointer";
    b.addEventListener("click", function () { if (reload) location.reload(); else box.remove(); });
    box.appendChild(b);
    document.documentElement.appendChild(box);
    if (!reload) setTimeout(function () { box.remove(); }, 6000);
  }
  /** One injection; gives up after 10 s, so a lost reply can never block the module (and its button) for the rest of the visit. */
  function injectOnce(files) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () { if (!done) { done = true; reject(new Error("inject timeout")); } }, 10000);
      try {
        chrome.runtime.sendMessage({ type: "ssc:inject", files: files }, function (res) {
          var err = chrome.runtime.lastError;
          if (done) return;
          done = true;
          clearTimeout(timer);
          if (err || !res || !res.ok) reject(new Error((err && err.message) || (res && res.error) || "inject failed"));
          else resolve();
        });
      } catch (e) {
        done = true;
        clearTimeout(timer);
        reject(e);
      }
    });
  }

  function sscLoadModule(name) {
    var mod = MODULES[name];
    if (!mod) return Promise.reject(new Error("unknown module " + name));
    if (mod.ready()) return Promise.resolve(true);
    if (pending[name]) return pending[name];
    if (!alive()) { staleNotice(); return Promise.reject(new Error("extension was reloaded")); }

    pending[name] = Promise.all((mod.needs || []).map(sscLoadModule))
      .then(function () {
        // one retry: the service worker may have been asleep or restarting (the files guard against a second run)
        return injectOnce(mod.files).catch(function (e) {
          if (!alive()) throw e;
          return injectOnce(mod.files);
        });
      })
      .then(function () {
        delete pending[name];
        if (!mod.ready()) throw new Error("inject failed");
        return true;
      }, function (e) {
        delete pending[name];
        if (!alive()) staleNotice();
        throw e;
      });
    return pending[name];
  }

  window.sscLoadModule = sscLoadModule;
  window.sscExtAlive = alive;
  window.sscNotice = notice;
})();
