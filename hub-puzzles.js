/**
 * Smartschool Combined — four puzzle games for the Arcade, loaded lazily (lazy.js module "puzzles"):
 *   window.sscHubGames.wordle(stage, side, api)     "Wordle": guess the 5-letter word in 6 tries (Dutch or English)
 *   window.sscHubGames.krillion(stage, side, api)   "Krillion": 7 prompts, 25 seconds each; the rarer your answer, the more points
 *   window.sscHubGames.perceptle(stage, side, api)  "Perceptle": five quick perception tests (count, track, angle, tempo, split)
 *   window.sscHubGames.fermi(stage, side, api)      "Fermi": estimate "how many?" questions; closer (on a log scale) scores more
 *   window.sscHubGames.puzzlesTest                  the pure logic, for tests/puzzles.js
 * Same contract as the other Hub games (see hub-games.js). All code, word lists, prompts, rarity numbers and questions are written here;
 * nothing is copied from the sites that inspired the game ideas. The Krillion "share" numbers are ESTIMATES (no survey was run).
 * Coins: at the end the score becomes coins (at most 40 per game), like the other arcade games.
 */
(function () {
  "use strict";
  window.sscHubGames = window.sscHubGames || {};
  if (window.sscHubGames.wordle && window.sscHubGames.krillion && window.sscHubGames.perceptle && window.sscHubGames.fermi) return;

  /* ====================================================================== */
  /* Small helpers                                                          */
  /* ====================================================================== */
  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }
  function btn(cls, text) {
    var b = h("button", cls, text);
    b.type = "button";
    return b;
  }
  function pick(n) { return Math.floor(Math.random() * n); }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = pick(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  /** Timers and listeners of one game; all gone when the player leaves (api.onDispose). */
  function lifecycle(api) {
    var timers = [], offs = [], dead = false;
    api.onDispose(function () {
      dead = true;
      timers.forEach(function (t) { clearInterval(t); clearTimeout(t); });
      offs.forEach(function (f) { f(); });
    });
    return {
      dead: function () { return dead; },
      every: function (fn, ms) { var t = setInterval(function () { if (!dead) fn(); }, ms); timers.push(t); return t; },
      later: function (fn, ms) { var t = setTimeout(function () { if (!dead) fn(); }, ms); timers.push(t); return t; },
      on: function (target, ev, fn) { target.addEventListener(ev, fn); offs.push(function () { target.removeEventListener(ev, fn); }); },
    };
  }
  /** Score -> coins (at most 40 per game) and the record. */
  function pay(api, score, perCoin) {
    var coins = Math.min(40, Math.floor(score / perCoin));
    if (score > 0 && api.record) api.record(score);
    if (coins > 0 && api.give) api.give(coins);
    return coins;
  }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

  /* ====================================================================== */
  /* Wordle: logic                                                          */
  /* ====================================================================== */
  // Answer words: common 5-letter words, no accents. Guesses are NOT checked against a dictionary (shortcut: any 5 letters count).
  var WORDS_NL = (
    "aarde appel avond beker bezem bloem boter broek bruin buren daken drank droom eerst " +
    "enorm fiets flink fruit gazon geest gelei graag grond groep haven heren hoofd horen " +
    "jacht jager kaars kamer kapel karaf keuze klein koets koken komen koper krant kraan " +
    "kroon laden lepel leven licht lijst lopen maken markt modus motor muren nacht nagel " +
    "noten oever offer onder oogst opera paard paars pasta pauze peper piano plank plein " +
    "poort proef raket regen reeks rijst roman roest sfeer sjaal slaap smaak snoep spoor " +
    "sport stoel stoom storm strak stuur tafel taart tegel teken tekst trein trots vader " +
    "vlieg vloer vogel vorst vrede vrouw vuist water weken woord wraak zacht zegen zeven " +
    "zicht zonde zwart zwoel beest beide beter bezit bijna blauw bloot bocht bomen boven " +
    "braaf breed brood bruid buurt daden dwaas eigen enkel fabel forel gaten geven gerst " +
    "gewas glans grens grote haast halen heide helft hotel jaren juist kerel kleur knoop " +
    "koude laars lager lente lucht macht manen meest minst nieuw nooit noord paden plant " +
    "regel rente soort spijt staat steen stijl tegen thuis tocht wagen wegen weten wonen")
    .split(/\s+/);
  var WORDS_EN = ("about above actor adult after again agent agree ahead alarm album alive allow alone angle angry apple arena argue arise armor aside " +
    "audio avoid awake award bacon badge baker basic beach beard begin being below bench black blame blank blind block blood board boost brain brave " +
    "bread break brick bride brief bring broad brown brush build cabin cable candy carry catch cause chain chair chalk charm chart cheap check cheer " +
    "chess chest chief child chill choir civic claim class clean clear clerk click climb clock close cloud coach coast color couch could count court " +
    "cover craft crane crash crazy cream crime cross crowd crown cycle daily dance dealt death delay depth dozen draft drain drama dream dress drink " +
    "drive eager early earth eight elbow elite empty enjoy enter equal error event every exact exist extra faith false fancy fault feast fence fever " +
    "field fifth fifty fight final first flame flash fleet floor flour focus force forth forty frame fresh front fruit funny ghost giant given glass " +
    "globe glory grace grade grain grand grant grape grass great green greet group guard guess guest guide habit happy harsh heart heavy honey horse " +
    "hotel house human humor ideal image index inner input issue ivory jelly joint judge juice knife known label large laser later laugh layer learn " +
    "least leave legal lemon level light limit local logic loose lucky lunch magic major maker march match maybe mayor media metal might minor mixed " +
    "model money month moral motor mount mouse mouth movie music nerve never night noble noise north novel nurse ocean offer often olive onion opera " +
    "order other ought outer owner paint panel paper party pasta patch pause peace pearl phase phone photo piano piece pilot pitch pizza place plain " +
    "plane plant plate point pound power press price pride prime print prize proof proud pulse queen quick quiet radio raise range rapid ratio reach " +
    "ready relax reply rider right river robot rough round route royal rural salad scale scene score sense serve seven shade shake shape share sharp " +
    "sheep sheet shelf shell shift shine shirt shock shoot short shown sight silly since skill sleep slice small smart smile smoke snake solid solve " +
    "sound south space spare speak speed spend spice split spoke sport staff stage stair stamp stand start state steak steam steel stick still stone " +
    "store storm story strip study stuff style sugar suite sunny super sweet swing table taste teach thank their theme there thick thing think third " +
    "those three throw tiger tight title toast today tooth topic total touch tough towel tower trace track trade trail train treat trend trial tribe " +
    "trick tried truck truly trust truth twice uncle under union unity until upper urban usual valid value video virus visit vital vocal voice waste " +
    "watch water wheel where which while white whole whose woman world worry worth would write wrong young youth zebra")
    .split(/\s+/);
  function cleanWords(list) { return list.filter(function (w) { return /^[a-z]{5}$/.test(w); }); }
  var WORD_LISTS = { nl: cleanWords(WORDS_NL), en: cleanWords(WORDS_EN) };

  /** "g" right place, "y" in the word elsewhere, "x" not in the word (duplicates handled like the original rules). */
  function wordleMark(guess, answer) {
    var res = ["x", "x", "x", "x", "x"], left = {}, i;
    for (i = 0; i < 5; i++) {
      if (guess[i] === answer[i]) res[i] = "g";
      else left[answer[i]] = (left[answer[i]] || 0) + 1;
    }
    for (i = 0; i < 5; i++) {
      if (res[i] === "g") continue;
      if (left[guess[i]] > 0) { res[i] = "y"; left[guess[i]]--; }
    }
    return res.join("");
  }
  function wordleScore(tries, won) { return won ? 20 + (6 - tries) * 16 : 0; }   // 100 for a first-try win, 20 for the last try

  /* ====================================================================== */
  /* Krillion: logic and data                                               */
  /* ====================================================================== */
  /** One prompt: q and answers [names split by |, share in % of people who would say it]. The shares are estimates. */
  var KRIL = [
    { q: "Noem een fruit", a: [["appel", 24], ["banaan", 18], ["sinaasappel|appelsien", 10], ["aardbei", 9], ["peer", 6], ["druif|druiven", 5], ["citroen", 4], ["kiwi", 3], ["ananas", 3], ["mango", 3], ["framboos", 2], ["kers|kersen", 2], ["watermeloen|meloen", 2], ["perzik", 2], ["pruim", 1], ["braam", 1], ["granaatappel", 1], ["pompelmoes|grapefruit", 1], ["abrikoos", 1], ["passievrucht", 0.5], ["lychee", 0.3], ["kaki", 0.2], ["kruisbes|kruisbessen", 0.2]] },
    { q: "Noem een dier uit de dierentuin", a: [["leeuw", 20], ["olifant", 18], ["giraf", 14], ["aap", 8], ["zebra", 7], ["tijger", 6], ["neushoorn", 4], ["nijlpaard", 4], ["pinguin", 4], ["krokodil", 3], ["ijsbeer", 2], ["kameel", 2], ["panda", 2], ["kangoeroe", 1], ["gorilla", 1], ["flamingo", 1], ["luipaard", 1], ["wasbeer", 0.3], ["lemuur", 0.3], ["tapir", 0.2], ["okapi", 0.1]] },
    { q: "Noem een hoofdstad in Europa", a: [["parijs", 22], ["brussel", 15], ["amsterdam", 12], ["berlijn", 10], ["londen", 10], ["rome", 8], ["madrid", 6], ["wenen", 3], ["lissabon", 3], ["praag", 2], ["athene", 2], ["warschau", 1], ["boedapest", 1], ["stockholm", 1], ["kopenhagen", 1], ["oslo", 1], ["dublin", 0.8], ["helsinki", 0.4], ["reykjavik", 0.4], ["boekarest", 0.3], ["tallinn", 0.2], ["riga", 0.2], ["vilnius", 0.2], ["valletta", 0.1], ["vaduz", 0.05]] },
    { q: "Noem een kleur", a: [["rood", 22], ["blauw", 22], ["groen", 14], ["geel", 12], ["zwart", 6], ["wit", 5], ["oranje", 5], ["paars", 5], ["roze", 4], ["bruin", 2], ["grijs", 1.5], ["turkoois", 0.5], ["violet", 0.4], ["goud", 0.3], ["zilver", 0.3], ["magenta", 0.2], ["indigo", 0.2], ["beige", 0.2], ["bordeaux", 0.2], ["cyaan", 0.1], ["marineblauw", 0.1]] },
    { q: "Noem een sport", a: [["voetbal", 40], ["tennis", 10], ["basketbal", 7], ["zwemmen", 6], ["hockey", 4], ["volleybal", 4], ["atletiek", 3], ["wielrennen|fietsen", 3], ["turnen", 2], ["judo", 2], ["rugby", 2], ["golf", 2], ["boksen", 1], ["skieen|skien|skiën", 1], ["handbal", 1], ["badminton", 1], ["paardrijden", 1], ["darts", 0.5], ["schermen", 0.3], ["curling", 0.2], ["biatlon", 0.1], ["kegelen", 0.1]] },
    { q: "Noem een groente", a: [["wortel|wortels", 20], ["tomaat", 14], ["broccoli", 10], ["sla", 8], ["komkommer", 8], ["ui", 7], ["paprika", 6], ["spinazie", 5], ["bloemkool", 5], ["aardappel", 3], ["courgette", 3], ["prei", 3], ["spruitjes", 2], ["erwten|erwt", 2], ["mais", 2], ["aubergine", 2], ["radijs", 1], ["selder|selderij", 1], ["pompoen", 1], ["witloof", 1], ["venkel", 0.4], ["artisjok", 0.3], ["pastinaak", 0.2], ["koolrabi", 0.2], ["schorseneer", 0.1]] },
    { q: "Noem een automerk", a: [["bmw", 14], ["volkswagen|vw", 13], ["mercedes", 12], ["audi", 11], ["toyota", 9], ["ford", 7], ["opel", 5], ["renault", 4], ["peugeot", 4], ["volvo", 3], ["tesla", 3], ["fiat", 2], ["ferrari", 2], ["porsche", 2], ["skoda", 1.5], ["citroen", 1.5], ["seat", 1], ["mazda", 1], ["honda", 1], ["nissan", 1], ["lamborghini", 1], ["kia", 0.8], ["hyundai", 0.8], ["dacia", 0.7], ["mini", 0.5], ["suzuki", 0.4], ["alfa romeo|alfaromeo", 0.4], ["bugatti", 0.3], ["lada", 0.2], ["koenigsegg", 0.1], ["tatra", 0.05]] },
    { q: "Noem een schoolvak", a: [["wiskunde", 22], ["nederlands", 15], ["frans", 12], ["engels", 10], ["geschiedenis", 7], ["aardrijkskunde", 6], ["biologie", 5], ["lichamelijke opvoeding|lo|sport", 6], ["fysica|natuurkunde", 4], ["chemie|scheikunde", 4], ["informatica", 2], ["muziek", 2], ["godsdienst", 1.5], ["techniek", 1.5], ["economie", 1], ["tekenen|plastische opvoeding", 1], ["latijn", 0.8], ["duits", 0.8], ["wetenschappen", 0.5], ["filosofie", 0.3], ["grieks", 0.2]] },
    { q: "Noem een Belgische stad", a: [["brussel", 20], ["antwerpen", 18], ["gent", 14], ["brugge", 12], ["leuven", 8], ["luik", 4], ["mechelen", 3], ["hasselt", 3], ["oostende", 3], ["charleroi", 2], ["namen", 2], ["kortrijk", 2], ["aalst", 1], ["genk", 1], ["turnhout", 0.5], ["sint-niklaas|sintniklaas", 0.5], ["roeselare", 0.5], ["dendermonde", 0.3], ["bergen|mons", 0.3], ["doornik", 0.2], ["tongeren", 0.2], ["lokeren", 0.1], ["poperinge", 0.1], ["bastenaken", 0.05]] },
    { q: "Noem iets op een pizza", a: [["kaas|mozzarella", 20], ["ham", 16], ["salami", 12], ["champignons|champignon", 10], ["ananas", 7], ["ui", 6], ["paprika", 5], ["tonijn", 4], ["pepperoni", 4], ["olijven|olijf", 3], ["spek", 2], ["kip", 2], ["ansjovis", 1], ["rucola", 1], ["mais", 0.8], ["basilicum", 0.8], ["tomaat", 0.8], ["gorgonzola", 0.5], ["spinazie", 0.5], ["artisjok", 0.5], ["zeevruchten", 0.4], ["kappertjes", 0.3], ["ei", 0.3], ["truffel", 0.1]] },
    { q: "Noem een huisdier", a: [["hond", 35], ["kat|poes", 30], ["konijn", 8], ["hamster", 6], ["goudvis|vis", 5], ["cavia", 4], ["papegaai|vogel", 3], ["schildpad", 2], ["paard", 1], ["parkiet", 1], ["muis|rat", 1], ["fret", 0.5], ["slang", 0.4], ["kanarie", 0.3], ["vogelspin|spin", 0.2], ["egel", 0.1], ["kameleon", 0.1]] },
    { q: "Noem een beroep", a: [["leraar|leerkracht|juf|meester", 14], ["dokter|arts", 14], ["brandweerman|brandweer", 8], ["politieagent|agent|politie", 8], ["bakker", 5], ["verpleger|verpleegster|verpleegkundige", 5], ["kapper", 4], ["advocaat", 3], ["piloot", 3], ["boer|landbouwer", 3], ["ingenieur", 3], ["loodgieter", 3], ["kok", 3], ["schilder", 2], ["timmerman", 2], ["architect", 2], ["tandarts", 2], ["postbode", 2], ["kassier|kassierster", 1.5], ["bouwvakker", 1.5], ["wetenschapper", 1], ["astronaut", 1], ["journalist", 0.8], ["notaris", 0.5], ["tuinier", 0.5], ["vuilnisman", 0.5], ["imker", 0.3], ["dakdekker", 0.3], ["slotenmaker", 0.2], ["goudsmid", 0.1]] },
    { q: "Noem een ijsmaak", a: [["vanille", 22], ["chocolade", 18], ["aardbei", 14], ["stracciatella", 6], ["citroen", 5], ["mokka|koffie", 4], ["pistache", 4], ["framboos", 3], ["hazelnoot", 3], ["speculoos", 3], ["banaan", 2], ["bubblegum", 2], ["kokos", 2], ["mango", 2], ["caramel", 2], ["tiramisu", 1], ["kers", 1], ["munt", 1], ["yoghurt", 1], ["kaneel", 0.4], ["rozijn|rumrozijn", 0.4], ["walnoot", 0.3], ["lavendel", 0.2]] },
    { q: "Noem een muziekinstrument", a: [["gitaar", 22], ["piano", 20], ["viool", 10], ["drums|drum|slagwerk", 9], ["fluit|blokfluit", 8], ["trompet", 6], ["saxofoon", 4], ["cello", 3], ["harp", 2], ["klarinet", 2], ["accordeon", 1], ["trombone", 1], ["harmonica", 0.8], ["tuba", 0.5], ["xylofoon", 0.5], ["ukelele", 0.5], ["banjo", 0.4], ["contrabas", 0.3], ["hobo", 0.3], ["fagot", 0.2], ["doedelzak", 0.2], ["theremin", 0.05]] },
  ];
  function norm(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
  }
  /** True when a and b differ by at most one inserted, removed or changed letter (typo tolerance). */
  function within1(a, b) {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1) return false;
    var i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
    if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
    return a.slice(i) === b.slice(i + 1);
  }
  var UNKNOWN_SCORE = 45;   // an answer that is not on the list counts as fairly rare, but never as the rarest
  function krilEntries(p) {
    if (!p._e) p._e = p.a.map(function (x) { return { name: x[0].split("|")[0], keys: x[0].split("|").map(norm), share: x[1] }; });
    return p._e;
  }
  /** Rarer answer = more points: 1% -> 98, 10% -> 78, 40% or more -> 12. */
  function krilPoints(share) { return Math.round(100 - Math.min(share, 40) * 2.2); }
  function krilScore(p, text) {
    var n = norm(text), es = krilEntries(p), i, k;
    if (n.length < 2) return { score: 0, kind: "empty" };
    // the answer itself, or a plural ("aardbeien", "appels") without its ending
    var forms = [n];
    if (n.length > 4 && /en$/.test(n)) forms.push(n.slice(0, -2));
    if (n.length > 3 && /s$/.test(n)) forms.push(n.slice(0, -1));
    for (i = 0; i < es.length; i++) for (k = 0; k < forms.length; k++) {
      if (es[i].keys.indexOf(forms[k]) >= 0) return { score: krilPoints(es[i].share), kind: "hit", name: es[i].name, share: es[i].share };
    }
    if (n.length >= 5) {
      for (i = 0; i < es.length; i++) for (k = 0; k < es[i].keys.length; k++) {
        if (es[i].keys[k].length >= 5 && within1(n, es[i].keys[k])) return { score: krilPoints(es[i].share), kind: "hit", name: es[i].name, share: es[i].share };
      }
    }
    return { score: UNKNOWN_SCORE, kind: "unknown" };
  }

  /* ====================================================================== */
  /* Fermi: logic and data                                                  */
  /* ====================================================================== */
  /** Rounded, well-known figures. [question, unit, true value]. */
  var FERMI = [
    ["Hoeveel inwoners heeft België ongeveer?", "inwoners", 11800000],
    ["Hoeveel inwoners heeft Nederland ongeveer?", "inwoners", 17900000],
    ["Hoeveel mensen leven er ongeveer op aarde?", "mensen", 8100000000],
    ["Hoeveel km is het van Brussel naar Parijs over de weg?", "km", 310],
    ["Hoe hoog is de Eiffeltoren (met antenne)?", "meter", 330],
    ["Hoe hoog is het Atomium?", "meter", 102],
    ["Hoe hoog is de Mount Everest?", "meter", 8849],
    ["Hoe diep is de diepste plek van de oceaan (Marianentrog)?", "meter", 10935],
    ["Hoeveel botten heeft een volwassen mens?", "botten", 206],
    ["Hoeveel tanden heeft een volwassene (met verstandskiezen)?", "tanden", 32],
    ["Hoeveel liter bloed heeft een volwassene ongeveer?", "liter", 5],
    ["Hoeveel keer klopt een hart ongeveer per dag?", "keer", 100000],
    ["Hoeveel toetsen heeft een gewone piano?", "toetsen", 88],
    ["Hoeveel km is de gemiddelde afstand van de aarde tot de maan?", "km", 384400],
    ["Hoeveel km is de aarde van de zon verwijderd?", "km", 149600000],
    ["Hoeveel seconden doet licht erover om van de zon naar de aarde te reizen?", "seconden", 499],
    ["Hoeveel meter per seconde legt geluid af in lucht (20 °C)?", "m/s", 343],
    ["Hoe oud is de aarde ongeveer?", "jaar", 4540000000],
    ["Hoeveel minuten zitten er in een jaar van 365 dagen?", "minuten", 525600],
    ["Hoeveel liter water past er in een olympisch zwembad (50 m × 25 m × 2 m)?", "liter", 2500000],
    ["Hoe lang is een internationaal voetbalveld (gangbare maat)?", "meter", 105],
    ["Hoeveel gram suiker zit er in een blikje cola van 33 cl?", "gram", 35],
    ["Hoeveel km² is België groot?", "km²", 30689],
    ["Hoeveel km² is Nederland groot (land en water)?", "km²", 41500],
    ["Hoeveel km² is de Sahara groot?", "km²", 9200000],
    ["Hoeveel km is de Nijl lang?", "km", 6650],
  ];
  /** "1,5" "1.5" "1 500 000" "1.500.000" "2e6" -> number, or NaN. A lone "1.500" counts as fifteen hundred (Dutch style). */
  function parseNum(s) {
    s = String(s == null ? "" : s).trim().toLowerCase().replace(/\s+/g, "");
    if (!s) return NaN;
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
    else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
    else s = s.replace(",", ".");
    return /^\d*\.?\d+(e[+-]?\d+)?$/.test(s) ? parseFloat(s) : NaN;
  }
  /** Score by order of magnitude: exact 100, a factor of 1.5 off ~88, factor 2 ~80, factor 10 or more than ~30x off 0. */
  function fermiScore(guess, truth) {
    if (!(guess > 0) || !(truth > 0)) return 0;
    var e = Math.abs(Math.log10(guess / truth));
    return Math.round(100 * clamp01(1 - e / 1.5));
  }

  /* ====================================================================== */
  /* Perceptle: logic                                                       */
  /* ====================================================================== */
  /** Triangle-wave reflection: where a point that started at p (0..L) and moved d (any sign) ends up inside 0..L. */
  function reflect(p, L) {
    var m = 2 * L;
    p = ((p % m) + m) % m;
    return p > L ? m - p : p;
  }
  function ballAt(b, t) {
    var r = b.r;
    return { x: r + reflect(b.x - r + b.vx * t, b.w - 2 * r), y: r + reflect(b.y - r + b.vy * t, b.h - 2 * r) };
  }
  var PERC = {
    dots: function (guess, n) { return Math.round(100 * clamp01(1 - Math.abs(guess - n) / n / 0.5)); },          // 50% off = 0
    ball: function (dist, diag) { return Math.round(100 * clamp01(1 - dist / diag / 0.35)); },                    // 35% of the diagonal off = 0
    angle: function (deg) { return Math.round(100 * clamp01(1 - Math.abs(deg) / 25)); },                          // 25 degrees off = 0
    tempo: function (mean, want) { return Math.round(100 * clamp01(1 - Math.abs(mean - want) / want / 0.25)); }, // 25% off = 0
    split: function (dx, len) { return Math.round(100 * clamp01(1 - Math.abs(dx) / len / 0.2)); },                // 20% of the line off = 0
  };

  window.sscHubGames.puzzlesTest = {
    wordleMark: wordleMark, wordleScore: wordleScore, WORD_LISTS: WORD_LISTS, WORDS_NL: WORDS_NL, WORDS_EN: WORDS_EN,
    KRIL: KRIL, krilScore: krilScore, krilPoints: krilPoints, norm: norm, within1: within1, UNKNOWN_SCORE: UNKNOWN_SCORE,
    FERMI: FERMI, parseNum: parseNum, fermiScore: fermiScore, reflect: reflect, ballAt: ballAt, PERC: PERC,
  };

  /* ====================================================================== */
  /* More pure helpers: Wordle stats and share text, a rating label         */
  /* ====================================================================== */
  /** Stats after one Wordle game. s = { played, won, streak, maxStreak, dist[6] } (may be empty). */
  function wordleStats(s, tries, won) {
    s = s || {};
    var d = Array.isArray(s.dist) && s.dist.length === 6 ? s.dist.slice() : [0, 0, 0, 0, 0, 0];
    if (won && tries >= 1 && tries <= 6) d[tries - 1]++;
    var streak = won ? (s.streak || 0) + 1 : 0;
    return { played: (s.played || 0) + 1, won: (s.won || 0) + (won ? 1 : 0), streak: streak, maxStreak: Math.max(s.maxStreak || 0, streak), dist: d };
  }
  /** The coloured squares, without the word, to paste anywhere. */
  function wordleShare(marks, won, lang) {
    return "Wordle " + lang.toUpperCase() + " " + (won ? marks.length : "X") + "/6\n" +
      marks.map(function (m) { return m.replace(/g/g, "🟩").replace(/y/g, "🟨").replace(/x/g, "⬜"); }).join("\n");
  }
  /** A word for a share of the maximum score (0..1). */
  function rating(frac) {
    return frac >= 0.9 ? "Fenomenaal" : frac >= 0.75 ? "Heel sterk" : frac >= 0.55 ? "Goed bezig" : frac >= 0.35 ? "Niet slecht" : "Oefenen maar";
  }
  var T = window.sscHubGames.puzzlesTest;
  T.wordleStats = wordleStats; T.wordleShare = wordleShare; T.rating = rating;

  /* ====================================================================== */
  /* Local memory: Wordle stats and language, best score per game           */
  /* ====================================================================== */
  var SKEY = "sscPuzzles";
  function loadStore(cb) {
    try { chrome.storage.local.get(SKEY, function (r) { cb((r && r[SKEY]) || {}); }); } catch (e) { cb({}); }
  }
  function saveStore(mem) {
    try { var w = {}; w[SKEY] = mem; chrome.storage.local.set(w); } catch (e) { /* stats are a bonus */ }
  }
  /** Keeps the best score of game id in mem; returns the previous best. */
  function keepBest(mem, id, score) {
    mem.best = mem.best || {};
    var prev = Number(mem.best[id]) || 0;
    if (score > prev) { mem.best[id] = score; saveStore(mem); }
    return prev;
  }

  /* ====================================================================== */
  /* Shared look                                                            */
  /* ====================================================================== */
  var CSS = [
    ".pz { --pz-bg: var(--ssc-base01, #ffffff); --pz-ink: var(--ssc-text, #1b2430); --pz-mute: color-mix(in srgb, var(--pz-ink) 60%, transparent);",
    "  --pz-line: color-mix(in srgb, var(--pz-ink) 14%, transparent); --pz-fill: color-mix(in srgb, var(--pz-ink) 7%, transparent);",
    "  --pz-acc: var(--ssc-accent, #2f6fd6); --pz-on: var(--ssc-accent-ink, #ffffff); --pz-ok: #2e9d4f; --pz-warn: #d9a21b; --pz-bad: #d93f3f;",
    "  position: relative; flex: 1; display: flex; flex-direction: column; min-height: max(520px, calc(100vh - 190px)); border-radius: 18px; overflow: hidden;",
    "  background: var(--pz-bg); color: var(--pz-ink); box-shadow: inset 0 0 0 1px var(--pz-line); font: 600 14px/1.4 system-ui, -apple-system, 'Segoe UI', sans-serif; }",
    ".pz *, .pz *::before, .pz *::after { box-sizing: border-box; } .pz [hidden] { display: none !important; }",
    ".pz-bar { display: flex; align-items: center; gap: 12px; min-height: 58px; padding: 10px 14px; border-bottom: 1px solid var(--pz-line); flex-wrap: wrap; }",
    ".pz-t { font-size: 17px; font-weight: 900; letter-spacing: -.01em; } .pz-stat { font-size: 13px; color: var(--pz-mute); font-variant-numeric: tabular-nums; } .pz-sp { flex: 1; }",
    ".pz-b { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 38px; padding: 0 16px; border: 0; border-radius: 10px; font: inherit; font-weight: 700; cursor: pointer;",
    "  color: var(--pz-ink); background: var(--pz-fill); transition: background .15s, transform .12s cubic-bezier(.3, 1.6, .5, 1), box-shadow .15s; }",
    ".pz-b:hover { background: color-mix(in srgb, var(--pz-ink) 13%, transparent); } .pz-b:active { transform: scale(.95); }",
    ".pz-b:focus-visible, .pz-seg button:focus-visible, .wd-k:focus-visible, .pc-tap:focus-visible { outline: 2px solid var(--pz-acc); outline-offset: 2px; }",
    ".pz-b--go { background: var(--pz-acc); color: var(--pz-on); height: 46px; padding: 0 26px; font-weight: 800; font-size: 15px; box-shadow: 0 8px 20px -10px var(--pz-acc); }",
    ".pz-b--go:hover { background: color-mix(in srgb, var(--pz-acc) 86%, black); } .pz-b:disabled { opacity: .45; cursor: default; }",
    ".pz-seg { display: flex; padding: 3px; gap: 3px; border-radius: 11px; background: var(--pz-fill); }",
    ".pz-seg button { height: 32px; padding: 0 12px; border: 0; border-radius: 8px; font: inherit; font-size: 13px; color: var(--pz-mute); background: transparent; cursor: pointer; }",
    ".pz-seg button[aria-pressed='true'] { background: var(--pz-bg); color: var(--pz-ink); box-shadow: 0 1px 3px rgb(0 0 0 / .15); }",
    ".pz-body { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; padding: 22px 16px 28px; text-align: center; }",
    ".pz-step { display: flex; flex-direction: column; align-items: center; gap: 14px; width: 100%; animation: pz-up .32s cubic-bezier(.2, .9, .3, 1.12) both; }",
    "@keyframes pz-up { from { opacity: 0; transform: translateY(12px) scale(.985); } }",
    ".pz-kick { font-size: 12px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: var(--pz-mute); }",
    ".pz-big { font-size: clamp(22px, 3.4vw, 30px); font-weight: 900; line-height: 1.15; letter-spacing: -.015em; max-width: 680px; text-wrap: balance; }",
    ".pz-sub { font-size: 13.5px; color: var(--pz-mute); max-width: 540px; text-wrap: pretty; }",
    ".pz-hero { width: 96px; height: 96px; border-radius: 26px; box-shadow: 0 16px 36px -18px rgb(0 0 0 / .5); }",
    ".pz-in { width: min(340px, 100%); height: 48px; padding: 0 14px; border-radius: 12px; border: 0; font: inherit; font-size: 18px; font-weight: 800; text-align: center;",
    "  color: var(--pz-ink); background: color-mix(in srgb, var(--pz-ink) 8%, transparent); box-shadow: inset 0 0 0 1px var(--pz-line); transition: box-shadow .15s; }",
    ".pz-in:focus { outline: none; box-shadow: inset 0 0 0 2px var(--pz-acc); } .pz-in[data-bad] { box-shadow: inset 0 0 0 2px var(--pz-bad); animation: wd-shake .3s; }",
    ".pz-in::-webkit-outer-spin-button, .pz-in::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; } .pz-in[type=number] { -moz-appearance: textfield; }",
    ".pz-row { display: flex; gap: 8px; align-items: center; justify-content: center; flex-wrap: wrap; width: 100%; }",
    ".pz-hint { min-height: 19px; font-size: 13px; color: var(--pz-mute); font-variant-numeric: tabular-nums; } .pz-hint[data-bad] { color: var(--pz-bad); }",
    ".pz-good { color: var(--pz-ok); } .pz-mid { color: var(--pz-warn); } .pz-badc { color: var(--pz-bad); }",
    ".pz-pts { font-size: 46px; font-weight: 900; line-height: 1; font-variant-numeric: tabular-nums; letter-spacing: -.02em; }",
    /* progress pips in the top bar */
    ".pz-pips { display: flex; gap: 5px; } .pz-pips span { width: 22px; height: 7px; border-radius: 99px; background: color-mix(in srgb, var(--pz-ink) 13%, transparent); transition: background .25s, transform .25s; }",
    ".pz-pips span[data-s='now'] { background: var(--pz-acc); transform: scaleY(1.3); } .pz-pips span[data-s='hi'] { background: var(--pz-ok); }",
    ".pz-pips span[data-s='mid'] { background: var(--pz-warn); } .pz-pips span[data-s='lo'] { background: var(--pz-bad); }",
    /* timer bar */
    ".pz-time { width: min(440px, 100%); height: 8px; border-radius: 99px; background: color-mix(in srgb, var(--pz-ink) 10%, transparent); overflow: hidden; }",
    ".pz-time i { display: block; height: 100%; width: 100%; border-radius: 99px; background: var(--pz-acc); transition: width .1s linear, background .3s; } .pz-time i[data-low] { background: var(--pz-bad); }",
    /* results */
    ".pz-res { display: flex; flex-direction: column; align-items: center; gap: 12px; width: min(560px, 100%); animation: pz-up .4s cubic-bezier(.2, .9, .3, 1.12) both; }",
    ".pz-score { font-size: 72px; font-weight: 900; line-height: .95; font-variant-numeric: tabular-nums; letter-spacing: -.03em; }",
    ".pz-of { color: var(--pz-mute); font-size: 14px; margin-top: -4px; }",
    ".pz-meter { width: min(380px, 100%); height: 10px; border-radius: 99px; background: color-mix(in srgb, var(--pz-ink) 10%, transparent); overflow: hidden; }",
    ".pz-meter i { display: block; height: 100%; width: 0; border-radius: 99px; background: linear-gradient(90deg, var(--pz-acc), var(--pz-ok)); transition: width 1s cubic-bezier(.2, .8, .2, 1); }",
    ".pz-chip { display: inline-flex; align-items: center; height: 28px; padding: 0 11px; border-radius: 99px; font-size: 12.5px; font-weight: 800; background: var(--pz-fill); }",
    ".pz-chip--gold { background: #f5c542; color: #3a2a00; animation: pz-pop .5s .6s cubic-bezier(.3, 1.8, .5, 1) both; } .pz-chip--coin { background: color-mix(in srgb, var(--pz-ok) 16%, transparent); color: var(--pz-ok); }",
    "@keyframes pz-pop { from { transform: scale(.4); opacity: 0; } }",
    ".pz-list { width: 100%; display: flex; flex-direction: column; gap: 6px; text-align: left; font-size: 13.5px; }",
    ".pz-list > div { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-radius: 11px; background: color-mix(in srgb, var(--pz-ink) 5%, transparent); animation: pz-up .3s both; }",
    ".pz-list span { min-width: 0; } .pz-list small { display: block; color: var(--pz-mute); font-size: 12px; } .pz-list b { margin-left: auto; font-variant-numeric: tabular-nums; }",
    ".pz-toast { position: absolute; top: 68px; left: 50%; z-index: 3; padding: 9px 16px; border-radius: 11px; font-weight: 800; pointer-events: none;",
    "  color: var(--pz-bg); background: var(--pz-ink); box-shadow: 0 10px 30px -12px rgb(0 0 0 / .5); animation: pz-toast 1.7s ease both; }",
    "@keyframes pz-toast { 0% { opacity: 0; transform: translate(-50%, -8px); } 12%, 80% { opacity: 1; transform: translate(-50%, 0); } 100% { opacity: 0; transform: translate(-50%, -4px); } }",
    /* Wordle */
    ".wd-wrap { display: flex; flex-direction: column; align-items: center; gap: 18px; width: 100%; }",
    ".wd-grid { display: grid; grid-template-rows: repeat(6, 1fr); gap: 6px; perspective: 600px; } .wd-r { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }",
    ".wd-t { width: clamp(42px, 8vw, 60px); aspect-ratio: 1; display: flex; align-items: center; justify-content: center; font-size: clamp(22px, 4.4vw, 31px); font-weight: 900; text-transform: uppercase;",
    "  border-radius: 9px; box-shadow: inset 0 0 0 2px var(--pz-line); }",
    ".wd-t[data-f] { box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--pz-ink) 48%, transparent); } .wd-t[data-pop] { animation: wd-pop .13s ease; }",
    "@keyframes wd-pop { 50% { transform: scale(1.12); } }",
    ".wd-t[data-s] { color: #fff; box-shadow: none; animation: wd-flip .5s ease both; animation-delay: calc(var(--k) * .22s); }",
    ".wd-t[data-s='g'] { background: var(--pz-ok); } .wd-t[data-s='y'] { background: var(--pz-warn); } .wd-t[data-s='x'] { background: color-mix(in srgb, var(--pz-ink) 52%, var(--pz-bg)); }",
    ".wd-t[data-win] { animation: wd-flip .5s ease both, wd-jump .55s ease both; animation-delay: calc(var(--k) * .22s), calc(1.2s + var(--k) * .09s); }",
    "@keyframes wd-flip { 0% { transform: rotateX(0); } 45% { transform: rotateX(90deg); } 100% { transform: rotateX(0); } }",
    "@keyframes wd-jump { 0% { transform: none; } 40% { transform: translateY(-16px); } 70% { transform: translateY(3px); } 100% { transform: none; } }",
    ".wd-r[data-shake] { animation: wd-shake .35s; } @keyframes wd-shake { 20%, 60% { transform: translateX(-6px); } 40%, 80% { transform: translateX(6px); } }",
    ".wd-kb { display: flex; flex-direction: column; gap: 6px; align-items: center; width: min(520px, 100%); } .wd-kr { display: flex; gap: 5px; width: 100%; justify-content: center; }",
    ".wd-k { flex: 1 1 0; max-width: 44px; min-width: 0; height: 52px; padding: 0; border: 0; border-radius: 8px; font: inherit; font-size: 15px; font-weight: 800; text-transform: uppercase; cursor: pointer;",
    "  color: var(--pz-ink); background: color-mix(in srgb, var(--pz-ink) 12%, transparent); transition: background .3s, transform .1s; } .wd-k:active { transform: scale(.93); }",
    ".wd-k--w { flex: 1.6 1 0; max-width: 70px; font-size: 12px; } .wd-k[data-s='g'] { background: var(--pz-ok); color: #fff; } .wd-k[data-s='y'] { background: var(--pz-warn); color: #fff; }",
    ".wd-k[data-s='x'] { background: color-mix(in srgb, var(--pz-ink) 28%, var(--pz-bg)); color: var(--pz-mute); }",
    ".wd-end { display: flex; flex-direction: column; align-items: center; gap: 12px; width: min(420px, 100%); animation: pz-up .4s cubic-bezier(.2, .9, .3, 1.12) both; }",
    ".wd-word { display: inline-flex; gap: 4px; } .wd-word span { width: 30px; height: 30px; display: grid; place-items: center; border-radius: 6px; font-weight: 900; text-transform: uppercase; color: #fff; background: var(--pz-ok); }",
    ".wd-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; width: 100%; }",
    ".wd-stats div { display: flex; flex-direction: column; padding: 8px 4px; border-radius: 12px; background: color-mix(in srgb, var(--pz-ink) 5%, transparent); }",
    ".wd-stats b { font-size: 22px; font-weight: 900; font-variant-numeric: tabular-nums; } .wd-stats small { font-size: 11px; color: var(--pz-mute); }",
    ".wd-dist { width: 100%; display: flex; flex-direction: column; gap: 4px; } .wd-dist > div { display: grid; grid-template-columns: 14px 1fr; gap: 8px; align-items: center; font-size: 12px; font-weight: 800; }",
    ".wd-dist i { display: block; min-width: 26px; padding: 3px 7px; border-radius: 6px; text-align: right; font-style: normal; font-weight: 800; color: #fff;",
    "  background: color-mix(in srgb, var(--pz-ink) 42%, var(--pz-bg)); transform-origin: left; animation: kr-grow .6s cubic-bezier(.2, .8, .2, 1) both; } .wd-dist > div[data-me] i { background: var(--pz-ok); }",
    /* Krillion */
    ".kr-top { display: flex; align-items: center; gap: 12px; width: min(440px, 100%); } .kr-top .pz-time { flex: 1; }",
    ".kr-sec { min-width: 2.2ch; font-size: 18px; font-weight: 900; font-variant-numeric: tabular-nums; text-align: right; } .kr-sec[data-low] { color: var(--pz-bad); animation: kr-tick 1s infinite; }",
    "@keyframes kr-tick { 0%, 100% { transform: scale(1); } 10% { transform: scale(1.18); } }",
    ".kr-dist { width: min(480px, 100%); display: flex; flex-direction: column; gap: 6px; text-align: left; }",
    ".kr-bar { display: grid; grid-template-columns: minmax(90px, 32%) 1fr 48px; align-items: center; gap: 10px; font-size: 13px; }",
    ".kr-bar > span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
    ".kr-track { height: 12px; border-radius: 99px; background: color-mix(in srgb, var(--pz-ink) 8%, transparent); overflow: hidden; }",
    ".kr-track i { display: block; height: 100%; min-width: 4px; border-radius: 99px; background: color-mix(in srgb, var(--pz-ink) 32%, transparent); transform-origin: left; animation: kr-grow .7s cubic-bezier(.2, .8, .2, 1) both; }",
    ".kr-bar--me { color: var(--pz-acc); font-weight: 900; } .kr-bar--me .kr-track i { background: var(--pz-acc); } .kr-bar b { text-align: right; font-variant-numeric: tabular-nums; }",
    ".kr-gap { height: 1px; margin: 2px 0; background: var(--pz-line); }",
    "@keyframes kr-grow { from { transform: scaleX(0); } }",
    /* Fermi */
    ".fm-unit { font-size: 15px; font-weight: 800; color: var(--pz-mute); }",
    ".fm-ax { position: relative; width: min(480px, 100%); height: 70px; }",
    ".fm-line { position: absolute; left: 0; right: 0; top: 32px; height: 4px; border-radius: 99px; background: color-mix(in srgb, var(--pz-ink) 13%, transparent); }",
    ".fm-band { position: absolute; top: 28px; height: 12px; border-radius: 99px; background: color-mix(in srgb, var(--pz-ok) 28%, transparent); }",
    ".fm-dot { position: absolute; top: 27px; width: 14px; height: 14px; margin-left: -7px; border-radius: 50%; box-shadow: 0 0 0 3px var(--pz-bg); transition: left .8s cubic-bezier(.2, .8, .2, 1); }",
    ".fm-dot--t { background: var(--pz-ok); } .fm-dot--g { background: var(--pz-acc); }",
    ".fm-lab { position: absolute; transform: translateX(-50%); font-size: 11.5px; font-weight: 800; white-space: nowrap; transition: left .8s cubic-bezier(.2, .8, .2, 1); }",
    ".fm-lab--g { top: 6px; color: var(--pz-acc); } .fm-lab--t { top: 48px; color: var(--pz-ok); }",
    ".fm-ticks { display: flex; justify-content: space-between; width: min(480px, 100%); font-size: 11px; color: var(--pz-mute); margin-top: -6px; }",
    /* Perceptle */
    ".pc-cv { width: min(540px, 100%); aspect-ratio: 420 / 260; border-radius: 16px; background: color-mix(in srgb, var(--pz-ink) 5%, transparent); box-shadow: inset 0 0 0 1px var(--pz-line); touch-action: none; }",
    ".pc-cv[data-click] { cursor: crosshair; box-shadow: inset 0 0 0 2px var(--pz-acc); } .pc-range { width: min(380px, 100%); accent-color: var(--pz-acc); height: 28px; }",
    ".pc-deg { font-size: 40px; font-weight: 900; font-variant-numeric: tabular-nums; }",
    ".pc-tap { width: 150px; height: 150px; border-radius: 50%; border: 0; font: inherit; font-size: 20px; font-weight: 900; color: var(--pz-on); background: var(--pz-acc);",
    "  box-shadow: 0 14px 30px -14px var(--pz-acc); cursor: pointer; transition: transform .08s; touch-action: manipulation; } .pc-tap:active, .pc-tap[data-on] { transform: scale(.93); }",
    ".pc-beat { position: relative; width: 120px; height: 120px; display: grid; place-items: center; }",
    ".pc-beat::before { content: ''; position: absolute; inset: 0; border-radius: 50%; background: color-mix(in srgb, var(--pz-ink) 9%, transparent); transition: transform .06s, background .06s; }",
    ".pc-beat[data-on]::before { background: var(--pz-acc); transform: scale(1.12); } .pc-beat b { position: relative; font-size: 28px; font-weight: 900; }",
    ".pc-beat[data-on] b { color: var(--pz-on); }",
    ".pc-taps { display: flex; gap: 8px; } .pc-taps span { width: 12px; height: 12px; border-radius: 50%; background: color-mix(in srgb, var(--pz-ink) 15%, transparent); } .pc-taps span[data-on] { background: var(--pz-acc); }",
    "@media (max-width: 560px) { .pz-score { font-size: 56px; } .pz-bar { gap: 8px; } .wd-k { height: 48px; } }",
    "@media (prefers-reduced-motion: reduce) { .pz-step, .pz-res, .wd-end, .pz-list > div, .wd-t[data-s], .wd-t[data-win], .wd-t[data-pop], .wd-r[data-shake], .kr-track i, .wd-dist i, .pz-chip--gold, .kr-sec[data-low] { animation: none; } .pz-meter i, .fm-dot, .fm-lab { transition: none; } }",
  ].join("\n");

  /** The frame: top bar (title, status, extras, restart) and a centred body. */
  function frame(stage, o) {
    var st = h("style");
    st.textContent = CSS;
    stage.appendChild(st);
    var root = h("div", "pz pz--" + o.id);
    stage.appendChild(root);
    var bar = h("div", "pz-bar"), stat = h("span", "pz-stat"), spacer = h("span", "pz-sp"), again = btn("pz-b", "Opnieuw");
    again.title = "Opnieuw beginnen";
    bar.append(h("b", "pz-t", o.title), stat, spacer, again);
    var body = h("div", "pz-body");
    root.append(bar, body);
    return { root: root, body: body, bar: bar, stat: stat, again: again, spacer: spacer };
  }
  /** Replaces the body with a fresh step container (it slides in). */
  function step(f) {
    f.body.textContent = "";
    var s = h("div", "pz-step");
    f.body.appendChild(s);
    return s;
  }
  function toast(f, text) {
    var old = f.root.querySelector(".pz-toast");
    if (old) old.remove();
    var t = h("div", "pz-toast", text);
    t.setAttribute("role", "status");
    f.root.appendChild(t);
    setTimeout(function () { t.remove(); }, 1800);
  }
  /** Progress pips for n rounds; set(i, state) with state "now" | "hi" | "mid" | "lo" | "". */
  function pips(f, n) {
    var box = h("div", "pz-pips"), els = [];
    box.setAttribute("aria-hidden", "true");
    for (var i = 0; i < n; i++) { var s = h("span"); els.push(s); box.appendChild(s); }
    f.bar.insertBefore(box, f.spacer);
    return {
      reset: function () { els.forEach(function (e) { e.removeAttribute("data-s"); }); },
      set: function (i, s) { if (els[i]) { if (s) els[i].setAttribute("data-s", s); else els[i].removeAttribute("data-s"); } },
    };
  }
  function band(score) { return score >= 70 ? "hi" : score >= 35 ? "mid" : "lo"; }
  function tone(score) { return score >= 70 ? "pz-good" : score >= 35 ? "pz-mid" : "pz-badc"; }
  /** Counts el up from 0 to `to`. */
  function countUp(L, el, to, ms, prefix) {
    var t0 = performance.now();
    prefix = prefix || "";
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = prefix + to; return; }
    (function stepper() {
      if (L.dead() || !el.isConnected) return;
      var k = Math.min(1, (performance.now() - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      el.textContent = prefix + Math.round(to * e);
      if (k < 1) requestAnimationFrame(stepper);
    })();
  }
  /** The start screen: logo, title, how it works, best score, a play button. */
  function intro(f, o) {
    var s = step(f);
    var pic = null;
    try {
      // the logo (left out of the store build: then there is simply no picture)
      var url = chrome.runtime.getURL("assets/games/" + o.id + ".svg");
      pic = h("img", "pz-hero");
      pic.alt = ""; pic.decoding = "async";
      pic.onerror = function () { pic.remove(); };
      pic.src = url;
    } catch (e) { pic = null; }
    var best = h("div", "pz-hint", o.best ? "Je record: " + o.best + " punten" : "");
    var go = btn("pz-b pz-b--go", "Spelen");
    go.addEventListener("click", o.go);
    if (pic) s.appendChild(pic);
    s.append(h("div", "pz-big", o.title), h("div", "pz-sub", o.sub), best, go);
    go.focus({ preventScroll: true });
    return best;
  }
  /** The end screen: counting score, meter, rating, record and coins, the rounds, and play again. */
  function results(f, L, o) {
    var s = h("div", "pz-res");
    f.body.textContent = "";
    f.body.appendChild(s);
    var big = h("div", "pz-score", "0"), meter = h("div", "pz-meter"), fill = h("i"), chips = h("div", "pz-row");
    meter.appendChild(fill);
    chips.appendChild(h("span", "pz-chip", rating(o.score / o.max)));
    if (o.score > 0 && o.score > o.prev) chips.appendChild(h("span", "pz-chip pz-chip--gold", o.prev ? "Nieuw record!" : "Eerste record!"));
    else if (o.prev) chips.appendChild(h("span", "pz-chip", "Record " + o.prev));
    chips.appendChild(h("span", "pz-chip" + (o.coins ? " pz-chip--coin" : ""), o.coins ? "+" + o.coins + " munten" : "Geen munten"));
    s.append(h("div", "pz-kick", o.title), big, h("div", "pz-of", "van de " + o.max + " punten"), meter, chips);
    if (o.rows && o.rows.length) {
      var list = h("div", "pz-list");
      o.rows.forEach(function (r, i) {
        var d = h("div"), left = h("span", null, r[0]);
        if (r[1]) left.appendChild(h("small", null, r[1]));
        d.style.animationDelay = (0.25 + i * 0.05) + "s";
        d.append(left, h("b", tone(r[2]), "+" + r[2]));
        list.appendChild(d);
      });
      s.appendChild(list);
    }
    var again = btn("pz-b pz-b--go", "Nog een keer");
    again.addEventListener("click", o.again);
    s.appendChild(again);
    countUp(L, big, o.score, 900);
    L.later(function () { fill.style.width = Math.round(clamp01(o.score / o.max) * 100) + "%"; }, 40);
    again.focus({ preventScroll: true });
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function pctText(x) { return String(x >= 1 ? Math.round(x) : x).replace(".", ",") + "%"; }
  function fmt(n) { return n.toLocaleString("nl-BE", { maximumFractionDigits: 2 }); }

  /* ====================================================================== */
  /* Wordle: the view                                                       */
  /* ====================================================================== */
  function wordle(stage, side, api) {
    if (side) side.hidden = true;
    var L = lifecycle(api), f = frame(stage, { id: "wordle", title: "Wordle" });
    var mem = {}, lang = "nl", answer = "", rows = [], cur = "", over = false, keys = {}, busy = false;
    var seg = h("div", "pz-seg"), segB = [];
    seg.setAttribute("role", "group");
    seg.setAttribute("aria-label", "Taal");
    [["nl", "Nederlands"], ["en", "English"]].forEach(function (d) {
      var b = btn(null, d[1]);
      b.addEventListener("click", function () { if (lang !== d[0]) { lang = d[0]; mem.lang = lang; saveStore(mem); fresh(); } });
      segB.push(b);
      seg.appendChild(b);
    });
    f.bar.insertBefore(seg, f.again);
    f.again.textContent = "Nieuw woord";
    var wrap = h("div", "wd-wrap"), grid = h("div", "wd-grid"), kb = h("div", "wd-kb"), tiles = [], keyEls = {}, endBox = null;
    grid.setAttribute("aria-label", "Speelveld");
    wrap.append(grid, kb);
    f.body.appendChild(wrap);
    for (var r = 0; r < 6; r++) {
      var row = h("div", "wd-r"), rt = [];
      for (var c = 0; c < 5; c++) { var t = h("div", "wd-t"); rt.push(t); row.appendChild(t); }
      tiles.push({ row: row, t: rt });
      grid.appendChild(row);
    }
    ["qwertyuiop", "asdfghjkl", "+zxcvbnm-"].forEach(function (line) {
      var kr = h("div", "wd-kr");
      line.split("").forEach(function (ch) {
        var wide = ch === "+" || ch === "-";
        var b = btn("wd-k" + (wide ? " wd-k--w" : ""), ch === "+" ? "Enter" : ch === "-" ? "⌫" : ch);
        if (ch === "-") b.setAttribute("aria-label", "Wissen");
        if (!wide) keyEls[ch] = b;
        b.tabIndex = -1;   // the physical keyboard works anywhere; tabbing through 28 keys helps nobody
        b.addEventListener("click", function () { press(ch === "+" ? "Enter" : ch === "-" ? "Backspace" : ch); });
        kr.appendChild(b);
      });
      kb.appendChild(kr);
    });
    f.again.addEventListener("click", fresh);
    L.on(document, "keydown", function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey || !f.root.isConnected) return;
      var tag = e.target && e.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "Enter" && tag === "BUTTON" && !(e.target.classList && e.target.classList.contains("wd-k"))) return;   // Enter presses a focused button
      if (e.key === "Enter" || e.key === "Backspace" || /^[a-zA-Z]$/.test(e.key)) {
        e.preventDefault();
        press(e.key);
      }
    });

    function paintRow(i) {
      var word = i === rows.length ? cur : i < rows.length ? rows[i].word : "";
      tiles[i].t.forEach(function (t, k) {
        t.textContent = word[k] || "";
        if (i === rows.length && word[k]) t.setAttribute("data-f", "1"); else t.removeAttribute("data-f");
      });
    }
    function fresh() {
      var list = WORD_LISTS[lang];
      answer = list[pick(list.length)];
      rows = []; cur = ""; over = false; busy = false; keys = {};
      tiles.forEach(function (rw, i) {
        rw.t.forEach(function (t) { ["data-s", "data-f", "data-win", "data-pop"].forEach(function (a) { t.removeAttribute(a); }); t.style.removeProperty("--k"); });
        paintRow(i);
      });
      Object.keys(keyEls).forEach(function (k) { keyEls[k].removeAttribute("data-s"); });
      segB.forEach(function (b, i) { b.setAttribute("aria-pressed", String(["nl", "en"][i] === lang)); });
      if (endBox) { endBox.remove(); endBox = null; }
      kb.hidden = false;
      f.stat.textContent = "Poging 1 van 6";
    }
    function press(k) {
      if (over || busy) return;
      if (k === "Enter") { submit(); return; }
      if (k === "Backspace") { cur = cur.slice(0, -1); paintRow(rows.length); return; }
      k = k.toLowerCase();
      if (!/^[a-z]$/.test(k) || cur.length >= 5) return;
      cur += k;
      paintRow(rows.length);
      var t = tiles[rows.length].t[cur.length - 1];
      t.removeAttribute("data-pop"); void t.offsetWidth; t.setAttribute("data-pop", "1");
    }
    function submit() {
      var i = rows.length;
      if (cur.length < 5) {
        toast(f, "Nog niet genoeg letters");
        tiles[i].row.removeAttribute("data-shake"); void tiles[i].row.offsetWidth;
        tiles[i].row.setAttribute("data-shake", "1");
        return;
      }
      var mark = wordleMark(cur, answer);
      rows.push({ word: cur, mark: mark });
      tiles[i].t.forEach(function (t, k) { t.removeAttribute("data-f"); t.removeAttribute("data-pop"); t.style.setProperty("--k", String(k)); t.setAttribute("data-s", mark[k]); });
      cur.split("").forEach(function (ch, k) {
        var prev = keys[ch], s = mark[k];
        if (!prev || (prev === "x" && s !== "x") || (prev === "y" && s === "g")) keys[ch] = s;
      });
      cur = "";
      busy = true;   // no typing while the row turns over
      L.later(function () {
        busy = false;
        Object.keys(keys).forEach(function (ch) { if (keyEls[ch]) keyEls[ch].setAttribute("data-s", keys[ch]); });
      }, 1150);
      var won = mark === "ggggg";
      if (won) tiles[i].t.forEach(function (t) { t.setAttribute("data-win", "1"); });
      if (won || rows.length >= 6) {
        over = true;
        var score = wordleScore(rows.length, won), coins = pay(api, score, 3);
        mem.wordle = wordleStats(mem.wordle, rows.length, won);
        saveStore(mem);
        L.later(function () { end(won, score, coins); }, won ? 1900 : 1300);
      } else f.stat.textContent = "Poging " + (rows.length + 1) + " van 6";
    }
    function end(won, score, coins) {
      var st = mem.wordle, n = rows.length;
      f.stat.textContent = won ? "Geraden in " + n + (n === 1 ? " poging" : " pogingen") : "Niet geraden";
      kb.hidden = true;
      endBox = h("div", "wd-end");
      var word = h("div", "wd-word");
      answer.split("").forEach(function (ch) { word.appendChild(h("span", null, ch)); });
      endBox.append(h("div", "pz-big", won ? ["Genie!", "Briljant!", "Knap!", "Sterk!", "Goed zo!", "Net op tijd!"][n - 1] : "Helaas"), word,
        h("div", "pz-sub", won ? "+" + score + " punten · " + (coins ? "+" + coins + " munten" : "geen munten") : "Het woord was " + answer.toUpperCase() + ". Je reeks begint opnieuw."));
      var stats = h("div", "wd-stats");
      [[st.played, "Gespeeld"], [Math.round(st.won / st.played * 100) + "%", "Gewonnen"], [st.streak, "Reeks"], [st.maxStreak, "Beste reeks"]].forEach(function (x) {
        var d = h("div");
        d.append(h("b", null, x[0]), h("small", null, x[1]));
        stats.appendChild(d);
      });
      var dist = h("div", "wd-dist"), max = Math.max.apply(null, st.dist.concat([1]));
      st.dist.forEach(function (v, k) {
        var d = h("div"), bar = h("i", null, v);
        bar.style.width = Math.max(8, v / max * 100) + "%";
        bar.style.animationDelay = (k * 0.05) + "s";
        if (won && k === n - 1) d.setAttribute("data-me", "1");
        d.append(h("span", null, k + 1), bar);
        dist.appendChild(d);
      });
      var again = btn("pz-b pz-b--go", "Nieuw woord"), share = btn("pz-b", "Kopieer resultaat"), btns = h("div", "pz-row");
      again.addEventListener("click", fresh);
      share.addEventListener("click", function () {
        var text = wordleShare(rows.map(function (x) { return x.mark; }), won, lang);
        try {
          navigator.clipboard.writeText(text).then(function () { toast(f, "Gekopieerd"); }, function () { toast(f, "Kopiëren lukte niet"); });
        } catch (e) { toast(f, "Kopiëren lukte niet"); }
      });
      btns.append(again, share);
      endBox.append(stats, h("div", "pz-kick", "Verdeling"), dist, btns);
      wrap.appendChild(endBox);
      again.focus({ preventScroll: true });
    }
    fresh();
    loadStore(function (v) {
      mem = v || {};
      if ((mem.lang === "en" || mem.lang === "nl") && mem.lang !== lang && !rows.length && !cur) { lang = mem.lang; fresh(); }
    });
  }

  /* ====================================================================== */
  /* Krillion: the view                                                     */
  /* ====================================================================== */
  var KRIL_ROUNDS = 7, KRIL_MS = 25000;
  function krillion(stage, side, api) {
    if (side) side.hidden = true;
    var L = lifecycle(api), f = frame(stage, { id: "krillion", title: "Krillion" }), P = pips(f, KRIL_ROUNDS);
    var mem = {}, picks, idx, total, left, phase = "intro", log, input, bar, sec;
    f.again.addEventListener("click", start);

    function start() {
      picks = shuffle(KRIL).slice(0, KRIL_ROUNDS); idx = 0; total = 0; log = [];
      P.reset();
      ask();
    }
    function status() { f.stat.textContent = "Vraag " + (idx + 1) + " van " + KRIL_ROUNDS + " · " + total + " punten"; }
    function ask() {
      phase = "ask"; left = KRIL_MS;
      var p = picks[idx], s = step(f);
      P.set(idx, "now");
      status();
      var top = h("div", "kr-top"), tm = h("div", "pz-time"), fill = h("i");
      sec = h("span", "kr-sec", "25");
      tm.appendChild(fill);
      top.append(tm, sec);
      bar = fill;
      input = h("input", "pz-in");
      input.type = "text"; input.autocomplete = "off"; input.spellcheck = false; input.placeholder = "Jouw antwoord";
      input.setAttribute("aria-label", p.q);
      input.setAttribute("enterkeyhint", "send");
      var go = btn("pz-b pz-b--go", "Antwoord"), row = h("div", "pz-row");
      row.append(input, go);
      s.append(h("div", "pz-kick", "Vraag " + (idx + 1)), h("div", "pz-big", p.q), top, row, h("div", "pz-sub", "Kies niet het eerste antwoord dat opkomt: hoe zeldzamer, hoe meer punten."));
      go.addEventListener("click", answer);
      input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); answer(); } });
      input.focus({ preventScroll: true });
    }
    function answer() {
      if (phase !== "ask") return;
      phase = "show";
      var p = picks[idx], text = input.value.trim(), res = krilScore(p, text);
      total += res.score;
      log.push({ q: p.q, text: text || "(geen antwoord)", res: res });
      P.set(idx, band(res.score));
      status();
      var s = step(f), pts = h("div", "pz-pts " + tone(res.score), "+0");
      var line = res.kind === "hit" ? "Ongeveer " + pctText(res.share) + " van de mensen zegt dit" : res.kind === "unknown" ? "Staat niet in onze lijst: telt als " + UNKNOWN_SCORE + " punten" : "Geen antwoord, geen punten";
      s.append(h("div", "pz-kick", p.q), h("div", "pz-big", text ? "“" + text + "”" : "Geen antwoord"), pts, h("div", "pz-sub", line), dist(p, res));
      var next = btn("pz-b pz-b--go", idx + 1 < KRIL_ROUNDS ? "Volgende vraag" : "Bekijk je score");
      next.addEventListener("click", function () { if (idx + 1 < KRIL_ROUNDS) { idx++; ask(); } else end(); });
      s.appendChild(next);
      countUp(L, pts, res.score, 600, "+");
      next.focus({ preventScroll: true });
    }
    /** The most common answers as bars, with yours highlighted. */
    function dist(p, res) {
      var es = krilEntries(p).slice().sort(function (a, b) { return b.share - a.share; }), top = es.slice(0, 6), mine = null, box = h("div", "kr-dist");
      if (res.kind === "hit") es.forEach(function (e) { if (e.name === res.name) mine = e; });
      var maxShare = es[0].share;
      function barRow(label, share, me, i) {
        var r = h("div", "kr-bar" + (me ? " kr-bar--me" : "")), tr = h("span", "kr-track"), fi = h("i");
        fi.style.width = (share / maxShare * 100) + "%";
        fi.style.animationDelay = (i * 0.06) + "s";
        tr.appendChild(fi);
        r.append(h("span", null, label), tr, h("b", null, share === null ? "?" : pctText(share)));
        return r;
      }
      top.forEach(function (e, i) { box.appendChild(barRow(cap(e.name) + (e === mine ? " (jij)" : ""), e.share, e === mine, i)); });
      if (mine && top.indexOf(mine) < 0) { box.appendChild(h("div", "kr-gap")); box.appendChild(barRow(cap(mine.name) + " (jij)", mine.share, true, 6)); }
      if (res.kind === "unknown") {
        box.appendChild(h("div", "kr-gap"));
        var r = barRow("Jouw antwoord", 0, true, 6);
        r.lastChild.textContent = "–";
        box.appendChild(r);
      }
      return box;
    }
    function end() {
      phase = "end";
      var coins = pay(api, total, 14), prev = keepBest(mem, "krillion", total);
      f.stat.textContent = total + " punten";
      results(f, L, {
        title: "Krillion", score: total, max: KRIL_ROUNDS * 100, prev: prev, coins: coins, again: start,
        rows: log.map(function (l) { return [l.q, l.text + (l.res.kind === "hit" ? " · " + pctText(l.res.share) : l.res.kind === "unknown" ? " · niet in de lijst" : ""), l.res.score]; }),
      });
    }
    L.every(function () {
      if (phase !== "ask" || !bar) return;
      left -= 100;
      bar.style.width = Math.max(0, left / KRIL_MS * 100) + "%";
      var low = left <= 8000;
      sec.textContent = String(Math.max(0, Math.ceil(left / 1000)));
      if (low) { bar.setAttribute("data-low", "1"); sec.setAttribute("data-low", "1"); }
      if (left <= 0) answer();
    }, 100);
    var bestLine = intro(f, {
      id: "krillion", title: "Krillion", go: start,
      sub: "Zeven vragen, 25 seconden per vraag. Hoe minder mensen jouw antwoord zouden geven, hoe meer punten (tot 100 per vraag). Een antwoord dat niet in onze lijst staat, telt als " + UNKNOWN_SCORE + ". De percentages zijn schattingen.",
    });
    loadStore(function (v) { mem = v || {}; var b = mem.best && mem.best.krillion; if (b && bestLine.isConnected) bestLine.textContent = "Je record: " + b + " punten"; });
  }

  /* ====================================================================== */
  /* Fermi: the view                                                        */
  /* ====================================================================== */
  var FERMI_ROUNDS = 5;
  function fermi(stage, side, api) {
    if (side) side.hidden = true;
    var L = lifecycle(api), f = frame(stage, { id: "fermi", title: "Fermi" }), P = pips(f, FERMI_ROUNDS);
    var mem = {}, picks, idx, total, log;
    f.again.addEventListener("click", start);

    function start() { picks = shuffle(FERMI).slice(0, FERMI_ROUNDS); idx = 0; total = 0; log = []; P.reset(); ask(); }
    function status() { f.stat.textContent = "Vraag " + (idx + 1) + " van " + FERMI_ROUNDS + " · " + total + " punten"; }
    function ask() {
      var q = picks[idx], s = step(f);
      P.set(idx, "now");
      status();
      var input = h("input", "pz-in");
      input.type = "text"; input.inputMode = "decimal"; input.autocomplete = "off"; input.placeholder = "Jouw schatting";
      input.setAttribute("aria-label", q[0] + " (in " + q[1] + ")");
      input.setAttribute("enterkeyhint", "send");
      var go = btn("pz-b pz-b--go", "Schatten"), row = h("div", "pz-row"), hint = h("div", "pz-hint", " ");
      row.append(input, h("span", "fm-unit", q[1]), go);
      s.append(h("div", "pz-kick", "Vraag " + (idx + 1)), h("div", "pz-big", q[0]), row, hint,
        h("div", "pz-sub", "Zoek niets op. Punten, komma's en spaties mogen: 1.500.000, 1 500 000 en 1,5e6 zijn allemaal goed."));
      input.addEventListener("input", function () {
        var g = parseNum(input.value);
        input.removeAttribute("data-bad"); hint.removeAttribute("data-bad");
        hint.textContent = input.value.trim() === "" ? " " : g > 0 ? "= " + fmt(g) + " " + q[1] : "Dat lees ik niet als getal";
      });
      function submit() {
        var g = parseNum(input.value);
        if (!(g > 0)) {
          input.removeAttribute("data-bad"); void input.offsetWidth; input.setAttribute("data-bad", "1");
          hint.setAttribute("data-bad", "1"); hint.textContent = "Typ een getal groter dan 0";
          input.focus({ preventScroll: true });
          return;
        }
        reveal(q, g);
      }
      go.addEventListener("click", submit);
      input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); submit(); } });
      input.focus({ preventScroll: true });
    }
    /** Guess and truth on a log axis from 100x too low to 100x too high; the green band is "within a factor 2". */
    function axis(g, t) {
      var lo = Math.log10(t) - 2, span = 4, at = function (v) { return clamp01((Math.log10(v) - lo) / span) * 100; };
      var box = h("div", "fm-ax"), bandEl = h("i", "fm-band"), dt = h("i", "fm-dot fm-dot--t"), dg = h("i", "fm-dot fm-dot--g");
      var lt = h("span", "fm-lab fm-lab--t", "echt: " + fmt(t)), lg = h("span", "fm-lab fm-lab--g", "jij: " + fmt(g) + (at(g) <= 0 ? " ◂" : at(g) >= 100 ? " ▸" : ""));
      bandEl.style.left = at(t / 2) + "%"; bandEl.style.width = (at(t * 2) - at(t / 2)) + "%";
      dt.style.left = "50%"; lt.style.left = "50%";
      dg.style.left = "50%"; lg.style.left = "50%";
      box.append(h("i", "fm-line"), bandEl, dt, dg, lt, lg);
      L.later(function () { var x = Math.min(96, Math.max(4, at(g))); dg.style.left = at(g) + "%"; lg.style.left = x + "%"; }, 60);
      var ticks = h("div", "fm-ticks");
      ["÷100", "÷10", "juist", "×10", "×100"].forEach(function (x) { ticks.appendChild(h("span", null, x)); });
      var wrap = h("div", "pz-step");
      wrap.style.gap = "8px";
      wrap.append(box, ticks);
      return wrap;
    }
    function reveal(q, g) {
      var sc = fermiScore(g, q[2]), ratio = g / q[2];
      var off = Math.abs(Math.log10(ratio)) < 0.005 ? "Precies goed!" : ratio > 1 ? "×" + fmt(Math.round(ratio * 10) / 10) + " te hoog" : "×" + fmt(Math.round(10 / ratio) / 10) + " te laag";
      total += sc;
      log.push({ q: q[0], g: g, t: q[2], u: q[1], sc: sc });
      P.set(idx, band(sc));
      status();
      var s = step(f), pts = h("div", "pz-pts " + tone(sc), "+0");
      s.append(h("div", "pz-kick", q[0]), h("div", "pz-big", "Ongeveer " + fmt(q[2]) + " " + q[1]), pts, h("div", "pz-sub", "Jij zei " + fmt(g) + " " + q[1] + ". " + off), axis(g, q[2]));
      var next = btn("pz-b pz-b--go", idx + 1 < FERMI_ROUNDS ? "Volgende vraag" : "Bekijk je score");
      next.addEventListener("click", function () { if (idx + 1 < FERMI_ROUNDS) { idx++; ask(); } else end(); });
      s.appendChild(next);
      countUp(L, pts, sc, 600, "+");
      next.focus({ preventScroll: true });
    }
    function end() {
      var coins = pay(api, total, 12), prev = keepBest(mem, "fermi", total);
      f.stat.textContent = total + " punten";
      results(f, L, {
        title: "Fermi", score: total, max: FERMI_ROUNDS * 100, prev: prev, coins: coins, again: start,
        rows: log.map(function (l) { return [l.q, "Jij " + fmt(l.g) + " · echt " + fmt(l.t) + " " + l.u, l.sc]; }),
      });
    }
    var bestLine = intro(f, {
      id: "fermi", title: "Fermi", go: start,
      sub: "Vijf vragen over groottes en aantallen. Niets opzoeken: schatten. Hoe dichter bij het echte getal, hoe meer punten. Twee keer te hoog of te laag kost evenveel. De antwoorden zijn afgeronde, bekende cijfers.",
    });
    loadStore(function (v) { mem = v || {}; var b = mem.best && mem.best.fermi; if (b && bestLine.isConnected) bestLine.textContent = "Je record: " + b + " punten"; });
  }

  /* ====================================================================== */
  /* Perceptle: the view                                                    */
  /* ====================================================================== */
  var CW = 420, CH = 260;
  function perceptle(stage, side, api) {
    if (side) side.hidden = true;
    var L = lifecycle(api), f = frame(stage, { id: "perceptle", title: "Perceptle" }), P = pips(f, 5);
    var mem = {}, ti = 0, scores = [], details = [], audio = null;
    f.again.addEventListener("click", begin);
    var TESTS = [
      ["Tel de stippen", "Even verschijnen er stippen. Hoeveel zijn het ongeveer?", tDots],
      ["Volg de bal", "Kijk hoe de bal beweegt. Hij verdwijnt even: klik waar hij dan is.", tBall],
      ["Schat de hoek", "Hoeveel graden is deze hoek?", tAngle],
      ["Houd het tempo", "Luister naar vier tikken en tik daarna vier keer in hetzelfde tempo.", tTempo],
      ["Deel de lijn", "Klik op de plek die de lijn verdeelt zoals gevraagd.", tSplit],
    ];
    function sum() { return scores.reduce(function (a, b) { return a + b; }, 0); }
    function begin() { ti = 0; scores = []; details = []; P.reset(); run(); }
    function canvas() {
      var c = h("canvas", "pc-cv"), d = Math.min(3, window.devicePixelRatio || 1);
      c.width = Math.round(CW * d); c.height = Math.round(CH * d);
      c.getContext("2d").setTransform(d, 0, 0, d, 0, 0);
      return c;
    }
    function pos(c, e) {   // pointer -> canvas units
      var r = c.getBoundingClientRect();
      return { x: (e.clientX - r.left) * CW / r.width, y: (e.clientY - r.top) * CH / r.height };
    }
    function col(name, fallback) { var v = getComputedStyle(f.root).getPropertyValue(name).trim(); return v || fallback; }
    var INK = function () { return col("--pz-ink", "#1b2430"); }, ACC = function () { return col("--pz-acc", "#2f6fd6"); };
    var OK = "#2e9d4f", BAD = "#d93f3f", MUTE = "#8a93a3";   // fixed grey: a canvas may not understand color-mix()
    function dot(ctx, x, y, r, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); }
    function label(ctx, text, y, fill) { ctx.fillStyle = fill || INK(); ctx.font = "800 15px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText(text, CW / 2, y); }
    function run() {
      var s = step(f);
      P.set(ti, "now");
      f.stat.textContent = "Test " + (ti + 1) + " van 5 · " + sum() + " punten";
      s.append(h("div", "pz-kick", "Test " + (ti + 1) + " van 5"), h("div", "pz-big", TESTS[ti][0]), h("div", "pz-sub", TESTS[ti][1]));
      TESTS[ti][2](s, function (score, detail) {
        scores.push(score); details.push(detail);
        P.set(ti, band(score));
        f.stat.textContent = "Test " + (ti + 1) + " van 5 · " + sum() + " punten";
        var pts = h("div", "pz-pts " + tone(score), "+0"), next = btn("pz-b pz-b--go", ti < 4 ? "Volgende test" : "Bekijk je score");
        s.append(pts, h("div", "pz-sub", detail), next);
        next.addEventListener("click", function () { if (ti < 4) { ti++; run(); } else end(); });
        countUp(L, pts, score, 600, "+");
        next.focus({ preventScroll: true });
      });
    }
    function end() {
      var total = sum(), coins = pay(api, total, 12), prev = keepBest(mem, "perceptle", total);
      f.stat.textContent = total + " punten";
      results(f, L, {
        title: "Perceptle", score: total, max: 500, prev: prev, coins: coins, again: begin,
        rows: TESTS.map(function (t, i) { return [t[0], details[i], scores[i]]; }),
      });
    }
    /** A start button that hides itself; fn runs once. */
    function startBtn(box, fn) {
      var go = btn("pz-b pz-b--go", "Start");
      box.appendChild(go);
      go.addEventListener("click", function () { if (go.hidden) return; go.hidden = true; fn(); });
      go.focus({ preventScroll: true });
      return go;
    }

    /* 1: count the dots */
    function tDots(box, done) {
      var n = 25 + pick(66), c = canvas(), ctx = c.getContext("2d"), pts = [];
      box.appendChild(c);
      label(ctx, "Klaar? Je ziet de stippen 1,3 seconde.", CH / 2 + 5, MUTE);
      startBtn(box, function () {
        var tries = 0;
        while (pts.length < n && tries < 4000) {
          tries++;
          var p = { x: 14 + Math.random() * (CW - 28), y: 14 + Math.random() * (CH - 28) };
          if (pts.every(function (q) { return Math.hypot(q.x - p.x, q.y - p.y) > 15; })) pts.push(p);
        }
        n = pts.length;   // if the field was too crowded, the true count is what was drawn
        ctx.clearRect(0, 0, CW, CH);
        var ink = INK();
        pts.forEach(function (p) { dot(ctx, p.x, p.y, 4.5, ink); });
        L.later(function () {
          ctx.clearRect(0, 0, CW, CH);
          label(ctx, "Hoeveel stippen waren het?", CH / 2 + 5, MUTE);
          var input = h("input", "pz-in"), ok = btn("pz-b pz-b--go", "Klaar"), row = h("div", "pz-row");
          input.type = "text"; input.inputMode = "numeric"; input.autocomplete = "off"; input.placeholder = "Aantal stippen";
          input.setAttribute("aria-label", "Aantal stippen");
          row.append(input, ok);
          box.appendChild(row);
          input.focus({ preventScroll: true });
          function fin() {
            var g = parseInt(input.value, 10);
            if (!(g > 0)) { input.removeAttribute("data-bad"); void input.offsetWidth; input.setAttribute("data-bad", "1"); return; }
            row.remove();
            ctx.clearRect(0, 0, CW, CH);
            var acc = ACC();
            pts.forEach(function (p) { dot(ctx, p.x, p.y, 4.5, acc); });
            done(PERC.dots(g, n), "Het waren er " + n + ", jij zei " + g + ".");
          }
          ok.addEventListener("click", fin);
          input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); fin(); } });
        }, 1300);
      });
    }

    /* 2: follow the ball */
    function tBall(box, done) {
      var c = canvas(), ctx = c.getContext("2d"), sp = 140 + pick(60), a = Math.random() * 6.2832;
      var ball = { w: CW, h: CH, r: 10, x: 70 + Math.random() * 280, y: 60 + Math.random() * 140, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp };
      var SHOW = 2000, HIDE = 3200;   // visible until 2 s; the player clicks where it is at 3.2 s
      box.appendChild(c);
      var s0 = ballAt(ball, 0);
      dot(ctx, s0.x, s0.y, ball.r, ACC());
      startBtn(box, function () {
        var t0 = performance.now(), acc = ACC(), trail = [];
        (function frameLoop() {
          if (L.dead() || !c.isConnected) return;
          var t = performance.now() - t0;
          ctx.clearRect(0, 0, CW, CH);
          if (t < SHOW) {
            var b = ballAt(ball, t / 1000);
            trail.push(b);
            if (trail.length > 10) trail.shift();
            trail.forEach(function (q, i) { ctx.globalAlpha = (i + 1) / trail.length * 0.25; dot(ctx, q.x, q.y, ball.r * 0.8, acc); });
            ctx.globalAlpha = 1;
            dot(ctx, b.x, b.y, ball.r, acc);
            requestAnimationFrame(frameLoop);
          } else if (t < HIDE) {
            label(ctx, "…", CH / 2, MUTE);
            requestAnimationFrame(frameLoop);
          } else ready();
        })();
      });
      function ready() {
        c.setAttribute("data-click", "1");
        label(ctx, "Klik waar de bal nu is", 28);
        c.addEventListener("pointerdown", function once(e) {
          c.removeEventListener("pointerdown", once);
          c.removeAttribute("data-click");
          var p = pos(c, e), real = ballAt(ball, HIDE / 1000), d = Math.hypot(p.x - real.x, p.y - real.y);
          ctx.clearRect(0, 0, CW, CH);
          ctx.strokeStyle = MUTE; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(real.x, real.y); ctx.stroke(); ctx.setLineDash([]);
          dot(ctx, real.x, real.y, ball.r, OK);
          dot(ctx, p.x, p.y, 5, BAD);
          done(PERC.ball(d, Math.hypot(CW, CH)), "Groen is waar de bal was, rood is jouw klik.");
        });
      }
    }

    /* 3: estimate the angle */
    function tAngle(box, done) {
      var deg = 15 + pick(151), c = canvas(), ctx = c.getContext("2d"), cx = CW / 2 - 40, cy = 200, R = 150;
      var rad = function (d) { return d * Math.PI / 180; }, ink = INK();
      function ray(d, color, w, dash) {
        ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = "round"; ctx.setLineDash(dash || []);
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(rad(d)) * R, cy - Math.sin(rad(d)) * R); ctx.stroke(); ctx.setLineDash([]);
      }
      // the base ray turns randomly too, so the angle cannot be read off the screen edges
      var base = pick(2) ? 0 : 180 - deg;
      ray(base, ink, 4); ray(base + deg, ink, 4);
      ctx.strokeStyle = MUTE; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, 34, -rad(base), -rad(base + deg), true); ctx.stroke();
      dot(ctx, cx, cy, 4, ink);
      var rng = h("input", "pc-range"), lab = h("div", "pc-deg", "90°"), ok = btn("pz-b pz-b--go", "Klaar");
      rng.type = "range"; rng.min = "1"; rng.max = "179"; rng.value = "90";
      rng.setAttribute("aria-label", "Aantal graden");
      rng.addEventListener("input", function () { lab.textContent = rng.value + "°"; });
      box.append(c, lab, rng, ok);
      ok.addEventListener("click", function () {
        if (ok.hidden) return;
        ok.hidden = true; rng.disabled = true;
        var g = parseInt(rng.value, 10);
        ray(base + g, BAD, 3, [6, 5]);
        ray(base + deg, OK, 4);
        done(PERC.angle(g - deg), "De hoek was " + deg + "°, jij koos " + g + "° (rood).");
      });
      rng.focus({ preventScroll: true });
    }

    /* 4: keep the tempo */
    function beep(hi) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audio = audio || new AC();
        var o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
        o.frequency.value = hi ? 1046 : 784;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.14, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
        o.connect(g); g.connect(audio.destination);
        o.start(t); o.stop(t + 0.1);
      } catch (e) { /* the flash still shows the tempo */ }
    }
    function tTempo(box, done) {
      var want = 420 + pick(481), beat = h("div", "pc-beat"), num = h("b", null, "♪"), hint = h("div", "pz-hint", "Zet je geluid aan."), taps = [];
      var tap = btn("pc-tap", "Tik"), dots = h("div", "pc-taps");
      for (var i = 0; i < 4; i++) dots.appendChild(h("span"));
      beat.appendChild(num);
      box.append(beat, hint);
      startBtn(box, function () {
        hint.textContent = "Luister…";
        var k = 0;
        L.later(function tick() {
          k++;
          num.textContent = String(k);
          beat.setAttribute("data-on", "1"); beep(k === 1);
          L.later(function () { beat.removeAttribute("data-on"); }, 110);
          if (k < 4) L.later(tick, want);
          else L.later(function () {
            num.textContent = "♪";
            hint.textContent = "Nu jij: tik 4 keer in hetzelfde tempo (knop of spatiebalk).";
            box.append(dots, tap);
            tap.focus({ preventScroll: true });
          }, want * 0.6);
        }, 500);
      });
      function hit() {
        if (!tap.isConnected) return;
        taps.push(performance.now());
        dots.children[taps.length - 1].setAttribute("data-on", "1");
        num.textContent = String(taps.length);
        beat.setAttribute("data-on", "1"); beep(false);
        L.later(function () { beat.removeAttribute("data-on"); }, 90);
        if (taps.length === 4) {
          tap.remove(); hint.textContent = "";
          var mean = (taps[3] - taps[0]) / 3;
          done(PERC.tempo(mean, want), "Het tempo was " + want + " ms per tik, jij tikte gemiddeld " + Math.round(mean) + " ms.");
        }
      }
      tap.addEventListener("pointerdown", function (e) { e.preventDefault(); hit(); });
      tap.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); if (!e.repeat) hit(); } });
      L.on(document, "keydown", function (e) { if (e.code === "Space" && tap.isConnected) { e.preventDefault(); if (!e.repeat) hit(); } });
    }

    /* 5: split the line */
    function tSplit(box, done) {
      var c = canvas(), ctx = c.getContext("2d"), len = 160 + pick(190), x0 = 20 + pick(CW - len - 40), y = CH / 2 + 10, ink = INK();
      var ask = [[0.5, "het midden"], [1 / 3, "een derde (van links)"], [2 / 3, "twee derde (van links)"], [0.25, "een kwart (van links)"], [0.75, "drie kwart (van links)"]][pick(5)];
      ctx.strokeStyle = ink; ctx.lineWidth = 4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + len, y); ctx.stroke();
      [x0, x0 + len].forEach(function (x) { ctx.beginPath(); ctx.moveTo(x, y - 10); ctx.lineTo(x, y + 10); ctx.stroke(); });
      label(ctx, "Klik op " + ask[1], 40);
      c.setAttribute("data-click", "1");
      box.appendChild(c);
      c.addEventListener("pointerdown", function once(e) {
        c.removeEventListener("pointerdown", once);
        c.removeAttribute("data-click");
        var p = pos(c, e), want = x0 + len * ask[0];
        ctx.lineWidth = 3;
        ctx.strokeStyle = OK; ctx.beginPath(); ctx.moveTo(want, y - 24); ctx.lineTo(want, y + 24); ctx.stroke();
        ctx.strokeStyle = BAD; ctx.beginPath(); ctx.moveTo(p.x, y - 24); ctx.lineTo(p.x, y + 24); ctx.stroke();
        done(PERC.split(p.x - want, len), "Je zat " + Math.round(Math.abs(p.x - want) / len * 100) + "% van de lijn ernaast (groen is juist).");
      });
    }

    var bestLine = intro(f, {
      id: "perceptle", title: "Perceptle", go: begin,
      sub: "Vijf korte tests voor je ogen en oren: stippen tellen, een bal volgen, een hoek schatten, een tempo vasthouden en een lijn delen. Elke test is tot 100 punten waard.",
    });
    loadStore(function (v) { mem = v || {}; var b = mem.best && mem.best.perceptle; if (b && bestLine.isConnected) bestLine.textContent = "Je record: " + b + " punten"; });
  }

  window.sscHubGames.wordle = wordle;
  window.sscHubGames.krillion = krillion;
  window.sscHubGames.perceptle = perceptle;
  window.sscHubGames.fermi = fermi;
})();
