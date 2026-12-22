/**
 * Smartschool Combined - welcome and donate modals (lazy module "welcome").
 *
 *   window.sscWelcome.showWelcome(done, tab)   what is new, features, privacy and credits (tab: "new" | "all" | "privacy" | "credits");
 *                                              shown once per version, and again from Instellingen > Over
 *   window.sscWelcome.showDonate()    "Steun de ontwikkeling" with the donate link
 *
 * Own shadow host, so no Smartschool style touches it. Colours come from the
 * active theme's --ssc-* properties, with the browser's system colours as the
 * fallback (same approach as hub.js).
 */
(function () {
  "use strict";

  if (window.sscSkipPage) return;
  if (window.sscWelcome) return;

  /* The ONLY place the donation links live; nothing else in the extension needs to change. */
  var DONATE_URL = "https://ko-fi.com/smartschoolcombined";
  var PAYPAL_URL = "https://paypal.me/smartschoolcombined";

  var PRIVACY_URL = "https://github.com/Kiwi-6464/smartschool-combined/blob/main/PRIVACY.md";
  var CONTACT = "smartschool.combined@outlook.com";

  /* What changed in this version line (8.0.x). Keep it short: the full list is in CHANGELOG.md. */
  var WHATS_NEW = [
    ["Alle spellen vernieuwd", "Roulette, Plinko, Mines, Blackjack, Poker, 2048, Dino, Blokken, Mijnenveger en Wordle hebben een nieuw uiterlijk en spelen vlotter."],
    ["Echte beweging", "De bal in Roulette stuitert en rolt uit in zijn vakje, en in Plinko botst elke bal echt tegen de pinnen."],
    ["Beter spelen", "Splits bij Blackjack, zet in op meerdere nummers bij Roulette en zie bij Poker meteen welke kaarten winnen."],
    ["Cube Dash en forum", "Meer onderdelen in de editor, vloeiender spelen, en met Remix maak je je eigen versie van een level."],
    ["Privacy", "De schakelaar \u201cMeetellen in de gebruikersteller\u201d staat onder Instellingen \u203a Privacy."],
  ];

  /* The league and the calculator are only for one class; everyone else must not read about them. */
  function features(access) {
    return [
      ["Thema's en live achtergronden", "Kies een stijl, ook met bewegende wallpaper."],
      ["Hub", "Eén hub met Arcade, School, Stadion, Boerderij, Schaken" + (access.calc ? " en je rekentoestel." : " en meer.")],
      ["Ultimate Team", "Verzamel kaarten, bouw je team en bekijk de walkout-animaties."],
      access.league && ["Competitie", "Vergelijk je team met je klas in een echte ranglijst."],
      ["Schaken", "Tegen bots met klok en analyse, of samen op één scherm."],
      ["Arcade", "Cube Dash met level-editor en forum, Oversteek, Snake, 2048, Mines, Plinko, Roulette, Blackjack en meer."],
      ["Puzzels", "Dagelijkse woord- en kaartpuzzels."],
      ["Widgets", "Zet je eigen blokken op de startpagina en schik ze zoals jij wilt."],
    ].filter(Boolean);
  }

  /* Short version of PRIVACY.md; the link opens the full text. Must stay in line with PRIVACY.md and the code. */
  var PRIVACY = [
    ["In je browser", "Je instellingen, thema's, widgets en spelscores blijven op je eigen toestel."],
    ["Online (Firebase)", "De extensie meldt zich anoniem aan. Je munten, boerderij, huisdieren en planten worden online bewaard; de competitie alleen als je meedoet, het forum alleen als je iets post."],
    ["Gebruikersteller", "Eén keer per dag: wanneer de extensie voor het eerst en laatst gezien is en de versie. Geen naam, geen Smartschool-id. Uit te zetten onder Instellingen \u203a Privacy."],
    ["Berichten van de maker", "De extensie vraagt met je Smartschool-id of er een bericht voor jou is en noteert wanneer het bij je aankwam."],
    ["Don Bosco Halle", "Gebruik je Smartschool van die school, dan staan ook je klas en naam bij je munten, zodat de maker de klassen kan beheren."],
    ["Weer", "Alleen de stad die je in de weerwidget typt, gaat naar Open-Meteo."],
    ["Geen reclame", "Geen advertenties, geen tracking door derden, niets wordt verkocht."],
    ["Inzien of wissen", "Mail " + CONTACT + " met je naam en klas."],
  ];

  /* From NOTICE.md: who and what this extension builds on. No licence is claimed here that NOTICE.md does not state. */
  var CREDITS = [
    ["Smartschool++", "sprksoft", "Basis voor het instellingenvenster, de iconen bovenaan, de aanpak van de thema's en de originele achtergronden.", "https://github.com/sprksoft/smpp"],
    ["CijferReveal", "js664", "Kaarteffecten bij het onthullen van je punten (PolyForm Noncommercial 1.0.0).", "https://github.com/js664/CijferReveal"],
    ["Kenney", "kenney.nl", "3D-modellen voor de boerderij en de arcade (CC0).", "https://kenney.nl"],
    ["three.js", "MIT", "De 3D-weergave in de arcade en de wereld.", "https://threejs.org"],
    ["OpenTaal", "opentaal.org", "De Nederlandse woordenlijst van de puzzels.", "https://www.opentaal.org"],
    ["world-atlas en Natural Earth", "Mike Bostock", "Landkaarten voor de puzzels.", "https://github.com/topojson/world-atlas"],
    ["Open-Meteo", "open-meteo.com", "Weerdata voor de weerwidget.", "https://open-meteo.com"],
  ];

  function classAccess() {
    var none = { calc: false, league: false };
    var ask = typeof window.sscClassAccess === "function" ? window.sscClassAccess() : Promise.resolve(none);
    return Promise.race([
      ask.then(function (a) { return a || none; }, function () { return none; }),
      new Promise(function (resolve) { setTimeout(function () { resolve(none); }, 2000); }),
    ]);
  }

  var host = null;
  var returnFocus = null;

  var CSS = [
    ":host { all: initial; }",
    ".wl { --bg: var(--ssc-base00, Canvas); --ink: var(--ssc-text, CanvasText); --acc: var(--ssc-accent, Highlight);",
    "  --muted: color-mix(in srgb, var(--ink) 62%, transparent); --line: color-mix(in srgb, var(--ink) 14%, transparent);",
    "  position: fixed; inset: 0; z-index: 2147483600; display: grid; place-items: center; padding: 16px;",
    "  font-family: system-ui, -apple-system, 'Segoe UI Variable Display', 'Segoe UI', Roboto, sans-serif; letter-spacing: -0.011em; color: var(--ink);",
    "  background: color-mix(in srgb, black 34%, transparent); backdrop-filter: blur(14px) saturate(140%); -webkit-backdrop-filter: blur(14px) saturate(140%);",
    "  opacity: 0; transition: opacity .35s cubic-bezier(0.175, 0.885, 0.32, 1.275); }",
    ".wl[data-open='1'] { opacity: 1; }",
    ".wl *, .wl *::before, .wl *::after { box-sizing: border-box; }",
    /* themed thin scrollbars everywhere in the window: no light default bar */
    ".wl * { scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--ink) 26%, transparent) transparent; }",
    ".wl-card { position: relative; display: flex; flex-direction: column; width: min(580px, 100%); max-height: calc(100vh - 32px); overflow-x: hidden; overflow-y: auto; padding: 28px 26px 20px; border-radius: 30px;",
    "  background: color-mix(in srgb, var(--bg) 80%, transparent); backdrop-filter: blur(24px) saturate(180%); -webkit-backdrop-filter: blur(24px) saturate(180%);",
    "  border: 1px solid color-mix(in srgb, white 34%, transparent);",
    "  box-shadow: inset 0 1.5px 0 color-mix(in srgb, white 55%, transparent), 0 2px 6px color-mix(in srgb, black 18%, transparent), 0 40px 80px -24px color-mix(in srgb, black 55%, transparent);",
    "  transform: translateY(26px) scale(.94); transition: transform .55s cubic-bezier(0.175, 0.885, 0.32, 1.275); }",
    ".wl[data-open='1'] .wl-card { transform: none; }",
    ".wl-glow { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; opacity: .55;",
    "  background: radial-gradient(120% 60% at 50% -10%, color-mix(in srgb, var(--acc) 38%, transparent), transparent 60%); }",
    ".wl-kicker { position: relative; font-size: 11px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: var(--acc); margin: 0 0 6px; }",
    ".wl-title { position: relative; margin: 0 0 6px; font-size: 28px; line-height: 1.12; font-weight: 800; letter-spacing: -0.03em; }",
    ".wl-sub { position: relative; margin: 0 0 18px; font-size: 14.5px; line-height: 1.45; color: var(--muted); }",
    ".wl-list { position: relative; list-style: none; margin: 0 0 20px; padding: 4px 0; border-radius: 18px; background: color-mix(in srgb, var(--ink) 6%, transparent);",
    "  border: 1px solid var(--line); }",
    ".wl-list li { padding: 11px 16px; } .wl-list li + li { border-top: 1px solid var(--line); }",
    ".wl-list b { display: block; font-size: 14.5px; font-weight: 700; } .wl-list span { display: block; margin-top: 1px; font-size: 13px; color: var(--muted); }",
    ".wl-row { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 12px; }",
    ".wl-btn { font: inherit; font-weight: 700; font-size: 15px; letter-spacing: -0.011em; color: inherit; cursor: pointer; border: 0; border-radius: 99px; padding: 12px 22px;",
    "  text-decoration: none; display: inline-flex; align-items: center; justify-content: center;",
    "  transition: transform .4s cubic-bezier(0.175, 0.885, 0.32, 1.275), box-shadow .3s ease, background .2s ease; }",
    ".wl-btn:hover { transform: translateY(-2px) scale(1.03); } .wl-btn:active { transform: scale(.95); }",
    ".wl-btn:focus-visible, .wl-quiet:focus-visible { outline: 2px solid var(--acc); outline-offset: 3px; }",
    ".wl-btn--main { color: var(--bg); background: var(--acc); box-shadow: 0 10px 24px -10px var(--acc), inset 0 1px 0 color-mix(in srgb, white 45%, transparent); }",
    ".wl-btn--soft { background: color-mix(in srgb, var(--ink) 9%, transparent); box-shadow: inset 0 0 0 1px var(--line); }",
    ".wl-pay { position: relative; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 4px; }",
    ".wl-pay .wl-btn { padding: 12px 14px; gap: 7px; }",
    ".wl-ic { display: inline-grid; place-items: center; width: 18px; height: 18px; flex: none; } .wl-ic svg { width: 100%; height: 100%; }",
    ".wl-ic--pp { padding: 2px; border-radius: 50%; background: #fff; }",
    ".wl-give { position: relative; display: flex; flex-direction: column; gap: 12px; margin: 0 0 18px; padding: 14px 16px; border-radius: 18px;",
    "  background: color-mix(in srgb, var(--acc) 12%, transparent); border: 1px solid color-mix(in srgb, var(--acc) 30%, transparent); }",
    ".wl-give p { flex: 1; margin: 0; font-size: 13px; line-height: 1.4; color: var(--muted); } .wl-give b { display: block; font-size: 14px; color: var(--ink); }",
    ".wl-give .wl-pay { margin: 0; gap: 8px; }",
    ".wl-give .wl-btn { padding: 9px 13px; font-size: 13.5px; }",
    ".wl-quiet { font: inherit; font-size: 12.5px; color: var(--muted); background: none; border: 0; padding: 6px 4px; cursor: pointer; border-radius: 8px;",
    "  transition: color .2s ease, transform .4s cubic-bezier(0.175, 0.885, 0.32, 1.275); }",
    ".wl-quiet:hover { color: var(--ink); transform: translateY(-1px); }",
    ".wl-x { position: absolute; top: 14px; right: 14px; width: 32px; height: 32px; display: grid; place-items: center; font-size: 18px; line-height: 1; z-index: 1;",
    "  border: 0; border-radius: 50%; cursor: pointer; color: var(--muted); background: color-mix(in srgb, var(--ink) 9%, transparent);",
    "  transition: transform .4s cubic-bezier(0.175, 0.885, 0.32, 1.275), background .2s ease; }",
    ".wl-x:hover { transform: scale(1.12); background: color-mix(in srgb, var(--ink) 16%, transparent); }",
    ".wl-note { position: relative; margin: 12px 0 0; font-size: 12px; text-align: center; color: var(--muted); }",
    ".wl-tabs { position: relative; display: flex; gap: 4px; padding: 4px; margin: 0 0 14px; border-radius: 14px; background: color-mix(in srgb, var(--ink) 7%, transparent); border: 1px solid var(--line); flex: none; }",
    ".wl-tab { flex: 1; min-width: 0; font: inherit; font-size: 13px; font-weight: 700; color: var(--muted); background: transparent; border: 0; border-radius: 10px; padding: 8px 6px; cursor: pointer;",
    "  transition: background .2s ease, color .2s ease; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }",
    ".wl-tab:hover { color: var(--ink); } .wl-tab[aria-selected='true'] { color: var(--ink); background: var(--bg); box-shadow: 0 1px 3px color-mix(in srgb, black 18%, transparent), inset 0 0 0 1px var(--line); }",
    ".wl-tab:focus-visible { outline: 2px solid var(--acc); outline-offset: 1px; }",
    ".wl-body { position: relative; flex: 1 1 auto; min-height: 120px; overflow-y: auto; margin: 0 -10px 16px; padding: 0 10px; }",
    ".wl-body .wl-list { margin-bottom: 12px; }",
    ".wl-list li { display: flex; gap: 12px; align-items: flex-start; } .wl-list .wl-txt { flex: 1; min-width: 0; }",
    ".wl-dot { flex: none; width: 8px; height: 8px; margin-top: 6px; border-radius: 50%; background: var(--acc); box-shadow: 0 0 0 4px color-mix(in srgb, var(--acc) 18%, transparent); }",
    ".wl-list small { font-size: 11.5px; font-weight: 600; color: var(--muted); margin-left: 6px; }",
    ".wl-a { flex: none; align-self: center; font-size: 12.5px; font-weight: 700; color: var(--acc); text-decoration: none; padding: 5px 10px; border-radius: 99px; background: color-mix(in srgb, var(--acc) 12%, transparent); }",
    ".wl-a:hover { background: color-mix(in srgb, var(--acc) 22%, transparent); } .wl-a:focus-visible { outline: 2px solid var(--acc); outline-offset: 2px; }",
    ".wl-link { display: inline-flex; margin: 2px 0 4px; } .wl-fine { margin: 0 0 4px; font-size: 12px; line-height: 1.45; color: var(--muted); }",
    ".wl-foot { position: relative; flex: none; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding-top: 14px; border-top: 1px solid var(--line); }",
    ".wl-foot .wl-pay { display: flex; margin: 0; gap: 6px; } .wl-foot .wl-pay .wl-btn { padding: 8px 12px; font-size: 13px; }",
    ".wl-foot .wl-give-t { flex: 1 1 auto; min-width: 0; font-size: 12.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .wl-foot .wl-sp { display: none; flex: 1; }",
    ".wl-foot .wl-btn--main { flex: none; margin-left: auto; }",
    "@media (max-width: 520px) { .wl-foot .wl-give-t { display: none; } .wl-foot .wl-sp { display: block; } .wl-tab { font-size: 12px; } }",
    "@media (prefers-reduced-motion: reduce) { .wl, .wl-card, .wl-btn, .wl-quiet, .wl-x { transition-duration: .01ms !important; } }",
  ].join("\n");

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function close() {
    if (!host) return;
    var h = host;
    host = null;
    document.removeEventListener("keydown", onKey, true);
    var layer = h.shadowRoot && h.shadowRoot.querySelector(".wl");
    if (layer) layer.removeAttribute("data-open");
    setTimeout(function () { if (h.parentNode) h.parentNode.removeChild(h); }, 380);
    if (returnFocus && returnFocus.focus) { try { returnFocus.focus(); } catch (e) { /* gone */ } }
    returnFocus = null;
  }

  function onKey(e) {
    if (e.key === "Escape") { e.stopPropagation(); close(); }
  }

  /** Builds the shared shell: layer, card, close button. */
  function open(label) {
    if (host) close();
    returnFocus = document.activeElement;
    host = document.createElement("div");
    host.setAttribute("data-ssc-welcome-host", "1");
    var shadow = host.attachShadow({ mode: "open" });
    var style = document.createElement("style");
    style.textContent = CSS;
    shadow.appendChild(style);
    var layer = el("div", "wl");
    layer.setAttribute("role", "dialog");
    layer.setAttribute("aria-modal", "true");
    layer.setAttribute("aria-label", label);
    var card = el("div", "wl-card");
    card.appendChild(el("div", "wl-glow"));
    var x = el("button", "wl-x", "×");
    x.type = "button";
    x.setAttribute("aria-label", "Sluiten");
    x.addEventListener("click", close);
    card.appendChild(x);
    layer.appendChild(card);
    layer.addEventListener("pointerdown", function (e) { if (e.target === layer) close(); });
    shadow.appendChild(layer);
    document.documentElement.appendChild(host);
    document.addEventListener("keydown", onKey, true);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { layer.setAttribute("data-open", "1"); });
    });
    return { card: card, layer: layer, x: x };
  }

  function showDonate() {
    var m = open("Steun de ontwikkeling van Smartschool Combined");
    m.card.appendChild(el("p", "wl-kicker", "Doneer"));
    m.card.appendChild(el("h2", "wl-title", "Steun de ontwikkeling van Smartschool Combined"));
    m.card.appendChild(el("p", "wl-sub", "Smartschool Combined is gratis en blijft gratis. Wil je de ontwikkeling toch steunen, dan helpt elke bijdrage om het te blijven verbeteren."));
    var pay = payLinks("wl-btn--main");
    m.card.appendChild(pay);
    m.card.appendChild(el("p", "wl-note", "Kies Ko-fi (trakteer op een koffie) of PayPal. Je verlaat Smartschool."));
    pay.firstChild.focus();
  }

  /* Inline marks (no network): a coffee cup in the text colour, and the PayPal "P" in its brand blues. */
  var CUP_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9z"/><path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 3c-.6.8-.6 1.7 0 2.5M12 3c-.6.8-.6 1.7 0 2.5"/></svg>';
  var PAYPAL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<path fill="#003087" d="M8.3 21.5H4.6a.5.5 0 0 1-.5-.6L6.9 3.3a.7.7 0 0 1 .7-.6h6.1c3.5 0 5.4 1.8 4.9 4.9-.6 3.7-3 5.4-6.6 5.4H10a.7.7 0 0 0-.7.6l-1 7.9z"/>' +
    '<path fill="#009cde" d="M19.6 8.2c-.6 3.8-3.1 5.6-6.8 5.6h-1.5a.7.7 0 0 0-.7.6l-.9 6.3a.5.5 0 0 1-.5.4H7.6l-.1.4a.4.4 0 0 0 .4.5h3a.6.6 0 0 0 .6-.5l.6-4a.6.6 0 0 1 .6-.5h1c3.3 0 5.6-1.5 6.2-5 .3-1.7 0-3-.9-3.8z"/></svg>';

  /** Ko-fi and PayPal side by side; Ko-fi gets `kofiCls`, PayPal the soft style. */
  function payLinks(kofiCls) {
    var wrap = el("div", "wl-pay");
    [["Koffie via Ko-fi", DONATE_URL, kofiCls, CUP_SVG], ["PayPal", PAYPAL_URL, "wl-btn--soft", PAYPAL_SVG]].forEach(function (p) {
      var a = el("a", "wl-btn " + p[2]);
      var ic = el("span", p[3] === PAYPAL_SVG ? "wl-ic wl-ic--pp" : "wl-ic");
      ic.innerHTML = p[3]; // fixed markup from this file, never user data
      a.appendChild(ic);
      a.appendChild(document.createTextNode(p[0]));
      a.href = p[1];
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      wrap.appendChild(a);
    });
    return wrap;
  }

  function showWelcome(done, tab) {
    classAccess().then(function (access) {
      renderWelcome(access, done, tab);
    });
  }

  /** A list of [title, text] rows, each with a dot; an optional link per row ([title, by, text, url] for credits). */
  function list(rows, credits) {
    var ul = el("ul", "wl-list");
    rows.forEach(function (f) {
      var li = el("li"), tx = el("div", "wl-txt"), b = el("b", null, f[0]);
      if (credits) b.appendChild(el("small", null, f[1]));
      tx.appendChild(b);
      tx.appendChild(el("span", null, credits ? f[2] : f[1]));
      li.appendChild(el("i", "wl-dot"));
      li.appendChild(tx);
      if (credits) li.appendChild(link("Bron", f[3]));
      ul.appendChild(li);
    });
    return ul;
  }
  function link(text, url, cls) {
    var a = el("a", cls || "wl-a", text);
    a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
    return a;
  }

  var TABS = [["new", "Nieuw"], ["all", "Functies"], ["privacy", "Privacy"], ["credits", "Credits"]];

  function renderWelcome(access, done, first) {
    var version = chrome.runtime.getManifest().version;
    var m = open("Welkom bij Smartschool Combined");
    m.card.appendChild(el("p", "wl-kicker", "Versie " + version));
    m.card.appendChild(el("h2", "wl-title", "Welkom bij Smartschool Combined"));
    m.card.appendChild(el("p", "wl-sub", "Open de Hub-knop bovenaan om te beginnen. Hieronder zie je wat er nieuw is, wat de extensie allemaal kan, wat ze bewaart en op wie ze bouwt."));
    var bar = el("div", "wl-tabs"), body = el("div", "wl-body"), btns = {};
    bar.setAttribute("role", "tablist");
    body.setAttribute("role", "tabpanel");
    body.id = "wl-panel";
    body.tabIndex = 0;
    function fill(id) {
      body.textContent = "";
      if (id === "new") {
        body.appendChild(list(WHATS_NEW));
      } else if (id === "all") {
        body.appendChild(list(features(access)));
      } else if (id === "privacy") {
        body.appendChild(list(PRIVACY));
        body.appendChild(link("Volledige privacyverklaring", PRIVACY_URL, "wl-a wl-link"));
      } else {
        body.appendChild(list(CREDITS, true));
        body.appendChild(el("p", "wl-fine", "Alle rechten op die onderdelen blijven bij hun makers. Smartschool Combined is onofficieel: niet verbonden met, gesteund door of goedgekeurd door Smartschool. Vragen of opmerkingen: " + CONTACT + "."));
      }
      body.scrollTop = 0;
    }
    function pick(id, focus) {
      TABS.forEach(function (t) {
        var on = t[0] === id;
        btns[t[0]].setAttribute("aria-selected", on ? "true" : "false");
        btns[t[0]].tabIndex = on ? 0 : -1;
      });
      fill(id);
      if (focus) btns[id].focus();
    }
    TABS.forEach(function (t, i) {
      var b = el("button", "wl-tab", t[1]);
      b.type = "button";
      b.setAttribute("role", "tab");
      b.setAttribute("aria-controls", "wl-panel");
      b.addEventListener("click", function () { pick(t[0]); });
      b.addEventListener("keydown", function (e) {
        var d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        pick(TABS[(i + d + TABS.length) % TABS.length][0], true);
      });
      btns[t[0]] = b;
      bar.appendChild(b);
    });
    m.card.appendChild(bar);
    m.card.appendChild(body);
    var foot = el("div", "wl-foot");
    foot.appendChild(el("span", "wl-give-t", "Gratis. Steun met een koffie:"));
    foot.appendChild(payLinks("wl-btn--soft"));
    foot.appendChild(el("span", "wl-sp"));
    var go = el("button", "wl-btn wl-btn--main", "Aan de slag");
    go.type = "button";
    go.title = "Later terug te vinden onder Instellingen \u203a Over";
    go.addEventListener("click", close);
    foot.appendChild(go);
    m.card.appendChild(foot);
    pick(btns[first] ? first : "new");
    go.focus();
    if (typeof done === "function") done();
  }

  window.sscWelcome = { showWelcome: showWelcome, showDonate: showDonate, DONATE_URL: DONATE_URL, PAYPAL_URL: PAYPAL_URL };
})();
