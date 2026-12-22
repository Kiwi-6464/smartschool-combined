/**
 * Smartschool Combined — Texas Hold'em for the Arcade (lazy module "arcade2", lazy.js).
 *
 *   window.sscHubGames.poker(stage, side, api)   same contract as Roulette / Blackjack (see hub-games.js)
 *   window.sscHubGames.pokerTest                 the pure engine for tests/poker.js
 *
 * Play money only: the arcade coins. You buy in with api.take(), your stack is paid back with api.give() when you
 * stand up or leave. Three AI players estimate their chances with a quick Monte-Carlo simulation (own personalities).
 *
 * SERVER OPTION (off by default): when the owner has a server, a WebSocket URL can be saved in the side panel
 * (chrome.storage.local "sscPokerServer"). "Online" then drives the same table from server snapshots. Protocol:
 *   client -> server  {t:"join", name, buyIn, stake}  {t:"act", a:"fold"|"check"|"call"|"raise", to:number}  {t:"leave"}
 *   server -> client  {t:"state", view:{ seats:[{name,stack,bet,folded,allIn,dealer,toAct,me,cards:[{r,s}|null,..],win,label}],
 *                      board:[{r,s}], pot, stage, handNo, legal:null|{canCheck,call,minTo,maxTo}, msg }}  {t:"error", msg}
 * The server must deal and judge the cards (never trust the client); coins are settled locally for now (see POKER-SERVER.md).
 * Nothing connects anywhere unless the player saves a URL and presses "Verbind".
 */
(function () {
  "use strict";

  if (window.sscSkipPage) return;
  window.sscHubGames = window.sscHubGames || {};
  if (window.sscHubGames.poker) return;

  /* ====================================================================== */
  /* Engine (pure)                                                           */
  /* ====================================================================== */

  var SUITS = ["♠", "♥", "♦", "♣"];
  var RANKS = { 11: "J", 12: "Q", 13: "K", 14: "A" };
  function rankName(r) { return RANKS[r] || String(r); }
  var HAND_NAMES = ["Hoge kaart", "Paar", "Twee paar", "Drie gelijke", "Straat", "Kleur", "Full house", "Carré", "Straight flush"];

  function rnd(n) {
    if (window.crypto && window.crypto.getRandomValues) {
      var a = new Uint32Array(1);
      window.crypto.getRandomValues(a);
      return a[0] % n;
    }
    return Math.floor(Math.random() * n);
  }

  function newDeck() {
    var d = [];
    for (var s = 0; s < 4; s++) for (var r = 2; r <= 14; r++) d.push({ r: r, s: s });
    for (var i = d.length - 1; i > 0; i--) { var j = rnd(i + 1), t = d[i]; d[i] = d[j]; d[j] = t; }
    return d;
  }

  /** Score of exactly five cards: category * 15^5 + tiebreakers packed in base 15. */
  function score5(c) {
    var counts = {}, i, flush = true;
    for (i = 0; i < 5; i++) { counts[c[i].r] = (counts[c[i].r] || 0) + 1; if (c[i].s !== c[0].s) flush = false; }
    var groups = Object.keys(counts).map(Number).sort(function (a, b) { return counts[b] - counts[a] || b - a; });
    var shape = groups.map(function (r) { return counts[r]; }).join("");
    var top = groups[0], straight = false;
    if (groups.length === 5) {
      var hi = Math.max.apply(null, groups), lo = Math.min.apply(null, groups);
      if (hi - lo === 4) { straight = true; top = hi; }
      else if (hi === 14 && groups.indexOf(5) !== -1 && groups.indexOf(4) !== -1 && groups.indexOf(3) !== -1 && groups.indexOf(2) !== -1) { straight = true; top = 5; }
    }
    var cat;
    if (straight && flush) cat = 8;
    else if (shape === "41") cat = 7;
    else if (shape === "32") cat = 6;
    else if (flush) cat = 5;
    else if (straight) cat = 4;
    else if (shape === "311") cat = 3;
    else if (shape === "221") cat = 2;
    else if (shape === "2111") cat = 1;
    else cat = 0;
    var tb = straight ? [top] : groups;
    var v = cat;
    for (i = 0; i < 5; i++) v = v * 15 + (tb[i] || 0);
    return v;
  }

  /** Best five of up to seven cards. */
  function best7(cards) {
    var n = cards.length, best = -1;
    if (n < 5) return -1;
    for (var a = 0; a < n - 4; a++) for (var b = a + 1; b < n - 3; b++) for (var c = b + 1; c < n - 2; c++) for (var d = c + 1; d < n - 1; d++) for (var e = d + 1; e < n; e++) {
      var sc = score5([cards[a], cards[b], cards[c], cards[d], cards[e]]);
      if (sc > best) best = sc;
    }
    return best;
  }

  function handName(score) {
    var cat = Math.floor(score / 759375);
    if (cat === 8 && Math.floor(score / 50625) % 15 === 14) return "Royal flush";
    return HAND_NAMES[cat] || "";
  }

  /** Main pot and side pots from what everybody put in. players: [{ total, folded }] */
  function sidePots(players) {
    var levels = [];
    players.forEach(function (p) { if (p.total > 0 && levels.indexOf(p.total) === -1) levels.push(p.total); });
    levels.sort(function (a, b) { return a - b; });
    var pots = [], prev = 0;
    levels.forEach(function (L) {
      var amount = 0, elig = [];
      players.forEach(function (p, i) {
        amount += Math.max(0, Math.min(p.total, L) - prev);
        if (!p.folded && p.total >= L) elig.push(i);
      });
      prev = L;
      if (amount <= 0) return;
      if (!elig.length && pots.length) pots[pots.length - 1].amount += amount;
      else pots.push({ amount: amount, elig: elig });
    });
    return pots;
  }

  function Table(cfg) {
    this.sb = cfg.sb;
    this.bb = cfg.bb;
    this.p = cfg.seats.map(function (s) {
      return { name: s.name, stack: s.stack, human: !!s.human, bet: 0, total: 0, folded: true, allIn: false, out: s.stack <= 0, hole: [], acted: false, won: 0, label: "" };
    });
    this.button = -1;
    this.board = [];
    this.stage = "idle";
    this.cur = -1;
    this.curBet = 0;
    this.minRaise = cfg.bb;
    this.handNo = 0;
    this.results = [];
    this.deck = [];
    this.log = [];
  }

  Table.prototype = {
    pot: function () {
      var t = 0;
      this.p.forEach(function (p) { t += p.total; });
      return t;
    },
    nextIdx: function (i, pred) {
      var n = this.p.length;
      for (var k = 1; k <= n; k++) { var j = (i + k) % n; if (pred(this.p[j], j)) return j; }
      return -1;
    },
    inHand: function (p) { return !p.out && !p.folded; },
    canAct: function (p) { return !p.out && !p.folded && !p.allIn; },
    count: function (pred) { var n = 0; this.p.forEach(function (p) { if (pred(p)) n++; }); return n; },
    say: function (t) { this.log.push(t); if (this.log.length > 40) this.log.shift(); },

    post: function (i, amt) {
      var p = this.p[i], a = Math.min(amt, p.stack);
      p.stack -= a; p.bet += a; p.total += a;
      if (p.stack === 0) p.allIn = true;
      return a;
    },

    /** Deals a new hand. False when fewer than two players have chips. */
    start: function () {
      var self = this;
      this.p.forEach(function (p) { p.out = p.stack <= 0; });
      if (this.count(function (p) { return !p.out; }) < 2) return false;
      this.handNo++;
      this.board = []; this.results = []; this.curBet = 0; this.minRaise = this.bb;
      this.p.forEach(function (p) { p.bet = 0; p.total = 0; p.folded = p.out; p.allIn = false; p.acted = false; p.hole = []; p.won = 0; p.label = ""; });
      this.deck = newDeck();
      this.button = this.nextIdx(this.button, function (p) { return !p.out; });
      var active = this.count(function (p) { return !p.out; });
      var sb = active === 2 ? this.button : this.nextIdx(this.button, function (p) { return !p.out; });
      var bb = this.nextIdx(sb, function (p) { return !p.out; });
      for (var r = 0; r < 2; r++) this.p.forEach(function (p) { if (!p.out) p.hole.push(self.deck.pop()); });
      this.post(sb, this.sb); this.post(bb, this.bb);
      this.curBet = this.bb;
      this.stage = "preflop";
      this.say("Nieuwe hand #" + this.handNo + ". Blinds " + this.sb + "/" + this.bb + ".");
      this.cur = this.nextIdx(bb, function (p) { return self.canAct(p); });
      if (this.count(function (p) { return self.canAct(p); }) < 2) this.cur = -1;
      return true;
    },

    legal: function () {
      var p = this.p[this.cur];
      if (!p) return null;
      var toCall = Math.max(0, this.curBet - p.bet), self = this;
      var others = this.count(function (q) { return q !== p && self.canAct(q); });
      var maxTo = p.bet + p.stack, minTo = Math.min(maxTo, this.curBet + this.minRaise);
      return { canCheck: toCall === 0, call: Math.min(toCall, p.stack), toCall: toCall, canRaise: p.stack > toCall && others > 0, minTo: minTo, maxTo: maxTo, pot: this.pot() };
    },

    /** a = "fold" | "check" | "call" | "raise" (raise has `to`, the total bet this round). */
    act: function (a, to) {
      if (this.cur < 0 || this.stage === "done") return false;
      var p = this.p[this.cur], L = this.legal();
      if (a === "check" && !L.canCheck) a = "call";
      if (a === "call" && L.toCall === 0) a = "check";
      if (a === "fold") { p.folded = true; this.say(p.name + " past."); }
      else if (a === "check") this.say(p.name + " checkt.");
      else if (a === "call") { var paid = this.post(this.cur, L.toCall); this.say(p.name + (p.allIn ? " gaat all-in met " : " gaat mee met ") + paid + "."); }
      else if (a === "raise") {
        if (!L.canRaise) return this.act("call");
        to = Math.floor(Math.max(this.curBet + 1, Math.min(L.maxTo, to)));
        if (to < L.minTo && to < L.maxTo) to = L.minTo;
        var size = to - this.curBet;
        this.post(this.cur, to - p.bet);
        if (size >= this.minRaise) {
          this.minRaise = size;
          var self = this, me = p;
          this.p.forEach(function (q) { if (q !== me) q.acted = false; });
        }
        this.curBet = Math.max(this.curBet, p.bet);
        this.say(p.name + (p.allIn ? " gaat all-in tot " : " verhoogt naar ") + p.bet + ".");
      } else return false;
      p.acted = true;
      this.advance();
      return true;
    },

    needsAction: function (p) {
      var self = this;
      if (!this.canAct(p)) return false;
      if (this.count(function (q) { return self.canAct(q); }) === 1 && p.bet >= this.curBet) return false;
      return !p.acted || p.bet < this.curBet;
    },

    advance: function () {
      var self = this;
      if (this.count(function (p) { return self.inHand(p); }) === 1) { this.finish(true); return; }
      var next = this.nextIdx(this.cur, function (p) { return self.needsAction(p); });
      if (next === -1) { this.cur = -1; this.streetDone = true; return; }
      this.cur = next;
    },

    /** Next street (or showdown). Called by the UI when cur === -1 so each street can be animated. */
    proceed: function () {
      var self = this;
      if (this.stage === "done") return;
      this.streetDone = false;
      this.p.forEach(function (p) { p.bet = 0; p.acted = false; });
      this.curBet = 0; this.minRaise = this.bb;
      var d = this.deck;
      if (this.stage === "preflop") { d.pop(); this.board.push(d.pop(), d.pop(), d.pop()); this.stage = "flop"; }
      else if (this.stage === "flop") { d.pop(); this.board.push(d.pop()); this.stage = "turn"; }
      else if (this.stage === "turn") { d.pop(); this.board.push(d.pop()); this.stage = "river"; }
      else { this.finish(false); return; }
      this.say(this.stage === "flop" ? "Flop." : this.stage === "turn" ? "Turn." : "River.");
      this.cur = this.nextIdx(this.button, function (p) { return self.canAct(p); });
      if (this.count(function (p) { return self.canAct(p); }) < 2) { this.cur = -1; this.streetDone = true; }
    },

    finish: function (uncontested) {
      var self = this, pots = sidePots(this.p);
      this.results = [];
      if (uncontested) {
        var w = this.nextIdx(-1, function (p) { return self.inHand(p); });
        pots.forEach(function (pt) { self.p[w].stack += pt.amount; self.p[w].won += pt.amount; });
        this.results.push({ winners: [w], amount: this.pot(), hand: "" });
        this.say(this.p[w].name + " wint " + this.pot() + " (iedereen past).");
      } else {
        var scores = {};
        this.p.forEach(function (p, i) { if (self.inHand(p)) { scores[i] = best7(p.hole.concat(self.board)); p.label = handName(scores[i]); } });
        pots.forEach(function (pt) {
          var best = -1, win = [];
          pt.elig.forEach(function (i) { if (scores[i] > best) { best = scores[i]; win = [i]; } else if (scores[i] === best) win.push(i); });
          var share = Math.floor(pt.amount / win.length), extra = pt.amount - share * win.length;
          win.sort(function (a, b) { return ((a - self.button + self.p.length - 1) % self.p.length) - ((b - self.button + self.p.length - 1) % self.p.length); });
          win.forEach(function (i, k) { var g = share + (k < extra ? 1 : 0); self.p[i].stack += g; self.p[i].won += g; });
          self.results.push({ winners: win, amount: pt.amount, hand: handName(best) });
          self.say(win.map(function (i) { return self.p[i].name; }).join(" & ") + " wint " + pt.amount + " met " + handName(best).toLowerCase() + ".");
        });
      }
      this.stage = "done";
      this.cur = -1;
      this.p.forEach(function (p) { p.bet = 0; });
    },
  };

  /** Chance (0..1) that `hole` wins against `opps` random hands, by sampling. */
  function equity(hole, board, opps, iters) {
    var used = {};
    hole.concat(board).forEach(function (c) { used[c.r * 4 + c.s] = 1; });
    var rest = [];
    for (var s = 0; s < 4; s++) for (var r = 2; r <= 14; r++) if (!used[r * 4 + s]) rest.push({ r: r, s: s });
    var need = 5 - board.length, win = 0;
    for (var it = 0; it < iters; it++) {
      var n = need + opps * 2;
      for (var i = 0; i < n; i++) { var j = i + rnd(rest.length - i), t = rest[i]; rest[i] = rest[j]; rest[j] = t; }
      var full = board.concat(rest.slice(0, need)), mine = best7(hole.concat(full)), beaten = 0, tied = 0;
      for (var o = 0; o < opps; o++) {
        var sc = best7([rest[need + o * 2], rest[need + o * 2 + 1]].concat(full));
        if (sc > mine) { beaten = -1; break; }
        if (sc === mine) tied++;
      }
      if (beaten === 0) win += tied ? 1 / (tied + 1) : 1;
    }
    return win / iters;
  }

  var PERSONAS = [
    { name: "Jules", face: "J", aggr: 1.25, loose: 1.15 },
    { name: "Nora", face: "N", aggr: 0.8, loose: 0.9 },
    { name: "Bas", face: "B", aggr: 1.0, loose: 1.0 },
  ];

  /** The AI: returns { a, to }. */
  function decide(tbl, i, persona) {
    var p = tbl.p[i], L = tbl.legal(), opps = tbl.count(function (q) { return q !== p && tbl.inHand(q); });
    var eq = equity(p.hole, tbl.board, Math.max(1, opps), 140);
    var pot = L.pot, odds = L.toCall / (pot + L.toCall || 1), noise = (rnd(1000) / 1000 - 0.5) * 0.08;
    var s = eq + noise, r = rnd(1000) / 1000;
    var pr = persona || PERSONAS[2];
    function raiseTo(frac) { return Math.round(tbl.curBet + Math.max(tbl.bb, pot * frac)); }
    if (L.toCall === 0) {
      if (L.canRaise && (s > 0.62 / pr.aggr && r < 0.75 || r < 0.06 * pr.aggr)) return { a: "raise", to: raiseTo(s > 0.8 ? 0.9 : 0.55) };
      return { a: "check" };
    }
    if (s < odds * 0.95 / pr.loose && r > 0.07 * pr.loose) return { a: "fold" };
    if (L.canRaise && s > 0.74 / pr.aggr && r < 0.55 * pr.aggr) return { a: "raise", to: raiseTo(s > 0.88 ? 1.1 : 0.7) };
    return { a: "call" };
  }

  window.sscHubGames.pokerTest = { score5: score5, best7: best7, handName: handName, sidePots: sidePots, Table: Table, decide: decide, equity: equity, PERSONAS: PERSONAS };

  /* ====================================================================== */
  /* UI                                                                      */
  /* ====================================================================== */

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
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }

  /** The Arcade's playing cards (hub-games.js); `card` is null for a card nobody may see. */
  function cardNode(card, down) {
    return window.sscHubCard(card ? rankName(card.r) : "", card ? SUITS[card.s] : "", down, true);
  }
  function fx() { return window.sscHubFx; }

  /** Drawn faces for the seats (own art): skin, hair and shirt per player. */
  var LOOKS = [
    { skin: "#f3c9a0", hair: "#5a3a22", shirt: "#3d7be0", back: "#cfe0ff", style: "cap" },
    { skin: "#f0c39a", hair: "#2b2320", shirt: "#e08a2e", back: "#ffe3bd", style: "short" },
    { skin: "#d99f73", hair: "#8d3b1f", shirt: "#2aa57f", back: "#c5f0e0", style: "long" },
    { skin: "#f6d2b0", hair: "#d8a93c", shirt: "#c0405f", back: "#ffd0da", style: "beard" },
  ];
  function faceSvg(i) {
    var L = LOOKS[i % 4], s = '<rect width="64" height="64" fill="' + L.back + '"/>';
    if (L.style === "long") s += '<path d="M15 30c0-26 34-26 34 0v22H15z" fill="' + L.hair + '"/>';
    s += '<path d="M8 66c0-14 11-19 24-19s24 5 24 19z" fill="' + L.shirt + '"/><path d="M26 40h12v10c-3 4-9 4-12 0z" fill="' + L.skin + '"/><path d="M26 44c4 3 8 3 12 0v3c-4 3-8 3-12 0z" fill="#000" opacity=".12"/>' +
      '<ellipse cx="32" cy="30" rx="12.500" ry="14.500" fill="' + L.skin + '"/>';
    if (L.style === "beard") s += '<path d="M19.500 30c0 20 25 20 25 0-3 5-7 6-12.500 6s-9.500-1-12.500-6z" fill="' + L.hair + '"/>';
    s += '<path d="M' + (L.style === "long" ? "19 29c1-10 8-13 13-13s13 4 13 13c-5-1-9-4-12-8-3 4-8 7-14 8z" : "19 27c-1-16 27-16 26 0-3-6-8-7-13-7s-10 1-13 7z") + '" fill="' + L.hair + '"/>';
    if (L.style === "cap") s += '<path d="M18 23c0-15 28-15 28 0z" fill="#23407c"/><path d="M42 20c7 0 11 2 13 4l-14 1z" fill="#1a3060"/>';
    return '<svg viewBox="0 0 64 64" aria-hidden="true">' + s + '<circle cx="27" cy="30" r="1.700" fill="#241a16"/><circle cx="37" cy="30" r="1.700" fill="#241a16"/><path d="M28 37.500c2.500 2 5.500 2 8 0" stroke="#8a3d30" stroke-width="1.600" fill="none" stroke-linecap="round"/></svg>';
  }

  var CSS = [
    ".hg-scene--poker [hidden], .hg-side [hidden] { display: none !important; }",
    ".hub .hg-scene--poker { padding: 12px 14px 14px; gap: 10px; background: radial-gradient(80% 70% at 50% 25%, #4b2f3f, #241826 60%, #150f1a); }",
    ".pk-room { flex: 1; min-height: 0; display: grid; place-items: center; container-type: size; }",
    ".pk-felt { --u: min(1cqw, 1.75cqh); position: relative; width: calc(var(--u) * 100); height: calc(var(--u) * 57); font-size: max(11px, calc(var(--u) * 1.75)); color: #fff; }",
    // rail (leather), a gold line, then the cloth
    ".pk-felt::before { content: ''; position: absolute; inset: 7% 5% 9%; border-radius: 999px; background: radial-gradient(ellipse at 50% 38%, #1f8f62, #0f613f 55%, #08402a); box-shadow: inset 0 0 0 3px #d9b45a, inset 0 0 60px rgb(0 0 0 / .4), 0 0 0 calc(var(--u) * 2.4) #3a2018, 0 0 0 calc(var(--u) * 2.75) #7d5238, 0 calc(var(--u) * 3) 40px calc(var(--u) * 2) rgb(0 0 0 / .55); }",
    ".pk-felt::after { content: ''; position: absolute; inset: 17% 14% 19%; border-radius: 999px; border: 2px solid rgb(255 255 255 / .11); pointer-events: none; }",
    ".pk-mid { position: absolute; left: 50%; top: 45.500%; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; gap: calc(var(--u) * 1.1); z-index: 1; }",
    ".pk-pot { display: flex; align-items: center; gap: .6em; padding: .3em 1em; border-radius: 99px; background: rgb(3 22 13 / .62); font-weight: 800; font-variant-numeric: tabular-nums; font-size: 1.1em; transition: transform .25s; } .pk-pot[data-bump='1'] { transform: scale(1.14); }",
    ".pk-pot .hg-stack { transform: scale(.8); margin: -4px 0 0 -6px; }",
    ".pk-board { display: flex; gap: calc(var(--u) * .9); --cw: calc(var(--u) * 7.4); min-height: calc(var(--cw) * 1.4); } .pk-slot { width: var(--cw); height: calc(var(--cw) * 1.4); border-radius: 8px; box-shadow: inset 0 0 0 2px rgb(255 255 255 / .13); position: relative; }",
    ".pk-slot .hg-card { position: absolute; inset: 0; } .hg-card[data-best] { translate: 0 -9%; } .hg-card[data-best] .hg-card-face { box-shadow: 0 0 0 3px #ffd35c, 0 6px 16px rgb(0 0 0 / .5); } .hg-card[data-rest] { filter: brightness(.55); }",
    ".pk-seat { position: absolute; display: flex; flex-direction: column; align-items: center; width: calc(var(--u) * 19); transform: translate(-50%, -50%); transition: opacity .3s; z-index: 2; }",
    ".pk-seat[data-fold='1'] { opacity: .45; } .pk-seat[data-fold='1'] .pk-hole { visibility: hidden; }",
    ".pk-seat[data-s='0'] { left: 50%; top: 82%; } .pk-seat[data-s='1'] { left: 11%; top: 45%; } .pk-seat[data-s='2'] { left: 50%; top: 13%; } .pk-seat[data-s='3'] { left: 89%; top: 45%; }",
    ".pk-hole { --cw: calc(var(--u) * 5.2); display: flex; height: calc(var(--cw) * 1.05); } .pk-hole .hg-card + .hg-card { margin-left: calc(var(--cw) * -.3); transform: rotate(7deg); } .pk-hole .hg-card:first-child { transform: rotate(-7deg); }",
    ".pk-seat[data-s='0'] .pk-hole { --cw: calc(var(--u) * 8.4); height: calc(var(--cw) * 1.26); }",
    ".pk-plate { position: relative; z-index: 2; display: flex; align-items: center; gap: .6em; min-width: calc(var(--u) * 15); padding: .28em 1em .28em .3em; border-radius: 99px; background: #15101c; box-shadow: 0 0 0 2px rgb(255 255 255 / .2), 0 5px 12px rgb(0 0 0 / .45); transition: box-shadow .2s, background .2s; }",
    ".pk-seat[data-turn='1'] .pk-plate { box-shadow: 0 0 0 3px #ffd35c, 0 0 24px rgb(255 211 92 / .55); } .pk-seat[data-win='1'] .pk-plate { background: #7a5510; box-shadow: 0 0 0 3px #ffd35c, 0 0 34px #ffd35c; }",
    ".pk-face { width: 2.900em; height: 2.900em; flex: none; border-radius: 50%; overflow: hidden; } .pk-face svg { display: block; width: 100%; height: 100%; }",
    ".pk-seat[data-turn='1'] .pk-face { box-shadow: 0 0 0 2px #ffd35c; }",
    ".pk-who { display: flex; flex-direction: column; line-height: 1.2; min-width: 0; } .pk-who b { font-size: 1.02em; white-space: nowrap; } .pk-who span { font-weight: 700; color: #ffd98a; font-variant-numeric: tabular-nums; white-space: nowrap; }",
    ".pk-tag { position: relative; z-index: 3; margin-top: -.35em; padding: .1em .8em; border-radius: 99px; font-size: .92em; font-weight: 800; white-space: nowrap; color: #1a1206; background: #ffe6a6; } .pk-tag:empty { visibility: hidden; } .pk-tag::before { content: '\\200b'; }",
    ".pk-bet { position: absolute; display: flex; align-items: center; gap: .3em; font-size: 1.08em; font-weight: 800; font-variant-numeric: tabular-nums; text-shadow: 0 1px 4px #000; transition: transform .42s cubic-bezier(.4, 0, .3, 1), opacity .4s; white-space: nowrap; } .pk-bet .hg-stack { transform: scale(.72); transform-origin: 50% 100%; margin: 0 -4px; }",
    ".pk-bet[data-sweep='1'] { transform: translate(var(--tx), var(--ty)); opacity: 0; } .pk-bet[data-new] { animation: pk-bet .22s ease-out; } @keyframes pk-bet { from { transform: translateY(18px); opacity: 0; } }",
    ".pk-seat[data-s='0'] .pk-bet { right: 98%; top: 22%; } .pk-seat[data-s='1'] .pk-bet { left: 100%; top: 52%; } .pk-seat[data-s='2'] .pk-bet { left: 100%; top: 58%; } .pk-seat[data-s='3'] .pk-bet { right: 100%; top: 52%; }",
    ".pk-dealer { position: absolute; right: -.7em; top: -.5em; width: 1.7em; height: 1.7em; border-radius: 50%; display: grid; place-items: center; font-size: .95em; font-weight: 900; color: #15101c; background: #fff; box-shadow: 0 2px 5px rgb(0 0 0 / .5); z-index: 3; }",
    ".pk-float { position: absolute; left: 50%; top: 10%; z-index: 6; font-weight: 900; font-size: 2em; color: #ffd35c; text-shadow: 0 2px 8px #000; animation: pk-up 1.7s ease-out forwards; pointer-events: none; } @keyframes pk-up { from { transform: translate(-50%, 10px); } 70% { opacity: 1; } to { transform: translate(-50%, -52px); opacity: 0; } }",
    ".pk-msg { min-height: 24px; text-align: center; font-size: 17px; font-weight: 700; color: #ffeccc; }",
    // the buttons you play with, right under your cards
    ".pk-bar { display: flex; justify-content: center; align-items: stretch; gap: 10px; min-height: 58px; }",
    ".hub .pk-b { display: flex; align-items: center; justify-content: center; gap: 9px; min-width: 104px; height: 54px; padding: 0 14px; white-space: nowrap; border: 0; border-radius: 14px; font: inherit; font-size: 17px; font-weight: 800; cursor: pointer; color: #10281c; background: #57d99a; box-shadow: 0 4px 0 #1f8a57; transition: opacity .15s; }",
    ".hub .pk-b--fold { background: #ff8b86; box-shadow: 0 4px 0 #b14440; color: #3b0d0c; } .hub .pk-b--raise { background: #ffc83d; box-shadow: 0 4px 0 #b57d0d; color: #3a2500; } .hub .pk-b--next { min-width: 220px; }",
    ".hub .pk-b:hover:not(:disabled) { filter: brightness(1.08); } .hub .pk-b:active:not(:disabled) { transform: translateY(3px); box-shadow: none; } .hub .pk-b:disabled { opacity: .3; cursor: default; }",
    ".pk-b kbd { font: inherit; font-size: 12px; padding: 1px 7px; border-radius: 6px; background: rgb(0 0 0 / .13); }",
    ".pk-raise { display: flex; align-items: center; gap: 9px; padding: 0 10px 0 14px; height: 58px; border-radius: 14px; background: rgb(255 255 255 / .09); transition: opacity .15s; } .pk-raise[data-off] { opacity: .3; }",
    ".pk-raise input[type=range] { width: 96px; accent-color: #ffc83d; } .pk-raise input[type=number] { width: 66px; height: 36px; border: 0; border-radius: 9px; font: inherit; font-size: 17px; font-weight: 800; text-align: center; color: #fff; background: rgb(0 0 0 / .35); font-variant-numeric: tabular-nums; appearance: textfield; -moz-appearance: textfield; } .pk-raise input::-webkit-inner-spin-button { -webkit-appearance: none; }",
    ".pk-quick { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; } .hub .pk-quick button { height: 24px; min-width: 50px; padding: 0 8px; border: 0; border-radius: 7px; font: inherit; font-size: 12.500px; font-weight: 700; color: #fff; background: rgb(255 255 255 / .14); cursor: pointer; } .hub .pk-quick button:hover:not(:disabled) { background: rgb(255 255 255 / .26); }",
    ".pk-log { max-height: 190px; overflow: auto; font-size: 13px; line-height: 1.45; color: var(--muted); display: flex; flex-direction: column; gap: 3px; } .pk-log div:last-child { color: var(--ink); font-weight: 700; }",
    ".pk-help { font-size: 13px; line-height: 1.5; color: var(--muted); } .pk-help summary { cursor: pointer; font-weight: 700; color: var(--ink); padding: 3px 0; } .pk-help ol { margin: 6px 0 0; padding-left: 20px; }",
    ".pk-url { width: 100%; font: inherit; font-size: 13px; padding: 9px 10px; margin: 8px 0; border: 0; border-radius: 10px; color: var(--ink); background: var(--hb-field); box-shadow: inset 0 0 0 1px var(--line); outline: none; }",
    "@media (max-width: 860px) { .pk-bar { flex-wrap: wrap; } } @media (max-width: 640px) { .pk-room { min-height: 300px; } .hub .pk-b { min-width: 96px; height: 46px; padding: 0 12px; font-size: 15px; } .pk-b kbd { display: none; } }",
  ].join("\n");

  var STAKES = [["1/2", 1, 2, 100], ["5/10", 5, 10, 500], ["25/50", 25, 50, 2500]];

  function poker(stage, side, api) {
    var alive = true, timers = [];
    var stakeIdx = 0, tbl = null, human = 0, buyIn = 0, startCoins = 0, mode = "local", ws = null, online = null;
    var st = h("style"); st.textContent = CSS; stage.appendChild(st);

    function later(fn, ms) { var t = setTimeout(function () { if (alive) fn(); }, ms); timers.push(t); return t; }

    /* ---------- table DOM ---------- */
    stage.classList.add("hg-scene", "hg-scene--poker");
    var room = h("div", "pk-room"), felt = h("div", "pk-felt");
    room.appendChild(felt);
    var mid = h("div", "pk-mid");
    var potEl = h("div", "pk-pot"), potChips = h("span"), potTxt = h("span", null, "Pot 0");
    potEl.appendChild(potChips); potEl.appendChild(potTxt);
    var boardEl = h("div", "pk-board");
    mid.appendChild(potEl); mid.appendChild(boardEl); felt.appendChild(mid);
    var msgEl = h("div", "pk-msg", "Kies een inzet en ga zitten.");
    msgEl.setAttribute("role", "status");
    var seatEls = [];
    for (var i = 0; i < 4; i++) {
      var seat = h("div", "pk-seat"); seat.setAttribute("data-s", String(i));
      var hole = h("div", "pk-hole");
      var plate = h("div", "pk-plate");
      var face = h("div", "pk-face"); face.innerHTML = faceSvg(i);
      var who = h("div", "pk-who"); var nm = h("b", null, i === 0 ? "Jij" : PERSONAS[i - 1].name); var sk = h("span", null, "");
      who.appendChild(nm); who.appendChild(sk);
      plate.appendChild(face); plate.appendChild(who);
      var tag = h("div", "pk-tag");
      var bet = h("div", "pk-bet"); bet.hidden = true; var betChips = h("span"); bet.appendChild(betChips); var betTxt = h("span"); bet.appendChild(betTxt);
      var dealer = h("div", "pk-dealer", "D"); dealer.title = "Deler"; dealer.hidden = true;
      seat.appendChild(hole); seat.appendChild(plate); seat.appendChild(tag); seat.appendChild(bet); plate.appendChild(dealer);
      felt.appendChild(seat);
      seatEls.push({ el: seat, hole: hole, name: nm, stack: sk, tag: tag, bet: bet, betChips: betChips, betTxt: betTxt, dealer: dealer, hand: -1, last: 0 });
      seat.hidden = true;
    }
    function clearBoard() {
      boardEl.textContent = "";
      for (var k = 0; k < 5; k++) boardEl.appendChild(h("div", "pk-slot"));
    }
    clearBoard();
    stage.appendChild(room);
    stage.appendChild(msgEl);
    var boardCount = 0, boardHand = -1;

    /* ---------- side panel ---------- */
    var setup = h("div", "hg-field");
    setup.appendChild(h("span", "hg-label", "Kleine en grote blind"));
    var stakeRow = h("div", "hg-seg");
    var stakeBtns = STAKES.map(function (s, k) {
      var b = btn("hg-seg-btn", s[0]); b.setAttribute("data-on", k === 0 ? "1" : "0");
      b.addEventListener("click", function () { stakeIdx = k; stakeBtns.forEach(function (x, j) { x.setAttribute("data-on", j === k ? "1" : "0"); }); paintBuy(); });
      stakeRow.appendChild(b); return b;
    });
    setup.appendChild(stakeRow);
    var sit = btn("hg-main", "Ga zitten");
    var buyNote = h("div", "pk-help", "");
    setup.appendChild(buyNote); setup.appendChild(sit);
    if (fx()) side.appendChild(fx().button());
    side.appendChild(setup);

    var play = h("div", "hg-field"); play.hidden = true;
    var stats = h("div", "hg-stats");
    function statLine(label) { var row = h("div", "hg-stat"); row.appendChild(h("span", null, label)); var v = h("b", null, "–"); row.appendChild(v); stats.appendChild(row); return v; }
    var stackV = statLine("Jouw stapel"), profitV = statLine("Winst of verlies"), handV = statLine("Hand nummer");
    play.appendChild(stats);
    var leave = btn("hg-ghost", "Opstaan en uitbetalen"); play.appendChild(leave);
    play.appendChild(h("span", "hg-label", "Verloop"));
    var logEl = h("div", "pk-log"); play.appendChild(logEl);
    side.appendChild(play);

    // the action bar under the table
    var bar = h("div", "pk-bar"); bar.hidden = true;
    function act(cls, text, key) { var b = btn("pk-b " + cls), t = h("span", null, text); b.appendChild(t); b.appendChild(h("kbd", null, key)); b._t = t; bar.appendChild(b); return b; }
    var bFold = act("pk-b--fold", "Passen", "P"), bCall = act("", "Checken", "C");
    var raiseBox = h("div", "pk-raise"), quick = h("div", "pk-quick");
    var rng = h("input"); rng.type = "range"; rng.setAttribute("aria-label", "Verhogen naar");
    var rin = h("input"); rin.type = "number"; rin.inputMode = "numeric"; rin.setAttribute("aria-label", "Verhogen naar");
    var qb = [["½ pot", 0.5], ["¾ pot", 0.75], ["Pot", 1], ["All-in", 99]].map(function (q) { var b = btn("", q[0]); b.addEventListener("click", function () { setRaise(q[1]); }); quick.appendChild(b); return b; });
    raiseBox.appendChild(rng); raiseBox.appendChild(rin); raiseBox.appendChild(quick);
    bar.appendChild(raiseBox);
    var bRaise = act("pk-b--raise", "Verhogen", "R");
    var nextBtn = act("pk-b--next", "Volgende hand", "Spatie"); nextBtn.hidden = true;
    stage.appendChild(bar);

    var help = h("details", "pk-help");
    help.appendChild(h("summary", null, "Welke hand wint?"));
    var order = h("ol");
    ["Royal flush", "Straight flush (vijf op een rij, één kleur)", "Carré (vier gelijke)", "Full house (drie en twee gelijke)", "Kleur (vijf van één soort)", "Straat (vijf op een rij)", "Drie gelijke", "Twee paar", "Paar", "Hoge kaart"].forEach(function (t) { order.appendChild(h("li", null, t)); });
    help.appendChild(order);
    side.appendChild(help);

    var net = h("details", "pk-help");
    net.appendChild(h("summary", null, "Online (eigen server)"));
    var urlIn = h("input", "pk-url"); urlIn.placeholder = "wss://jouw-server.example/poker"; urlIn.spellcheck = false;
    var netBtn = btn("hg-ghost", "Verbind"); var netNote = h("div", "pk-help", "Geen server ingesteld. Dit is uit tot jij een URL opslaat.");
    net.appendChild(netNote); net.appendChild(urlIn); net.appendChild(netBtn);
    side.appendChild(net);

    /* ---------- helpers ---------- */
    function paintBuy() {
      var s = STAKES[stakeIdx];
      buyNote.textContent = "Je koopt in voor " + fmt(s[3]) + " munten. Als je opstaat, krijg je terug wat er dan nog voor je ligt.";
      sit.disabled = api.coins() < s[3];
    }
    paintBuy();

    function say(t) { msgEl.textContent = t; }

    function setRaise(frac) {
      var L = tbl && tbl.cur === human ? tbl.legal() : null;
      if (!L) return;
      var to = frac >= 99 ? L.maxTo : Math.round(tbl.curBet + Math.max(tbl.bb, (L.pot + L.toCall) * frac));
      to = Math.max(L.minTo, Math.min(L.maxTo, to));
      rin.value = String(to); rng.value = String(to);
      paintRaise();
    }
    function paintRaise() { bRaise._t.textContent = Number(rin.value) >= Number(rng.max) ? "All-in" : "Verhogen naar " + fmt(Number(rin.value) || 0); }
    rng.addEventListener("input", function () { rin.value = rng.value; paintRaise(); });
    rin.addEventListener("input", function () { rng.value = rin.value; paintRaise(); });

    function sweepBets() {
      seatEls.forEach(function (s, idx) {
        if (s.bet.hidden) return;
        var b = s.bet;
        var cx = felt.clientWidth / 2 - (s.el.offsetLeft + b.offsetLeft), cy = felt.clientHeight * 0.5 - (s.el.offsetTop + b.offsetTop);
        b.style.setProperty("--tx", cx + "px"); b.style.setProperty("--ty", cy + "px");
        b.removeAttribute("data-new");
        b.setAttribute("data-sweep", "1");
      });
      if (fx()) fx().chip();
      potEl.setAttribute("data-bump", "1");
      later(function () { potEl.removeAttribute("data-bump"); }, 300);
    }

    /** A card comes sliding from the middle of the table. */
    function fly(node, wait) {
      if (!node.animate) return;
      var a = felt.getBoundingClientRect(), b = node.getBoundingClientRect();
      node.animate([{ transform: "translate(" + (a.left + a.width / 2 - b.left - b.width / 2) + "px," + (a.top + a.height * 0.2 - b.top) + "px) rotate(80deg)", opacity: 0 }, { opacity: 1, offset: 0.2 }, {}], { duration: 340, delay: wait, easing: "cubic-bezier(.2,.75,.3,1)", fill: "backwards" });
    }
    /** After a showdown the five cards of the winning hand stand out. */
    function showBest(t) {
      var w = t.results[0] && t.results[0].winners[0];
      if (w === undefined || !t.results[0].hand || t.board.length < 5) return;
      var all = t.p[w].hole.concat(t.board), want = best7(all), use = null;
      for (var a = 0; a < 6 && !use; a++) for (var b = a + 1; b < 7 && !use; b++) {
        var five = all.filter(function (c, k) { return k !== a && k !== b; });
        if (score5(five) === want) use = five;
      }
      if (!use) return;
      var nodes = Array.prototype.slice.call(seatEls[w].hole.children).concat(Array.prototype.map.call(boardEl.children, function (n) { return n.firstChild; }));
      nodes.forEach(function (n, k) { if (n) n.setAttribute(use.indexOf(all[k]) !== -1 ? "data-best" : "data-rest", "1"); });
    }

    /* ---------- render from a view model ---------- */
    function render(v) {
      potTxt.textContent = "Pot " + fmt(v.pot);
      potChips.textContent = "";
      if (v.pot > 0 && fx()) potChips.appendChild(fx().chips(v.pot));
      if (boardHand !== v.handNo) { clearBoard(); boardCount = 0; boardHand = v.handNo; }
      while (boardCount < v.board.length) {
        var cn = cardNode(v.board[boardCount], true);
        (boardEl.children[boardCount] || boardEl).appendChild(cn);
        fly(cn, 0);
        (function (node, k) { later(function () { node.removeAttribute("data-down"); if (fx()) fx().card(); }, 260 + k * 160); })(cn, boardCount % 3);
        boardCount++;
      }
      v.seats.forEach(function (sv, idx) {
        var s = seatEls[idx];
        s.el.hidden = !sv;
        if (!sv) return;
        s.el.setAttribute("data-fold", sv.folded ? "1" : "0");
        s.el.setAttribute("data-turn", sv.toAct ? "1" : "0");
        s.el.setAttribute("data-win", sv.win ? "1" : "0");
        s.name.textContent = sv.name;
        s.stack.textContent = sv.allIn ? "All-in" : fmt(sv.stack);
        s.dealer.hidden = !sv.dealer;
        s.tag.textContent = sv.label || "";
        if (sv.bet > 0) {
          if (s.last !== sv.bet || s.bet.hidden) {
            s.betChips.textContent = "";
            if (fx()) { s.betChips.appendChild(fx().chips(sv.bet)); fx().chip(); }
            s.bet.removeAttribute("data-new"); void s.bet.offsetWidth; s.bet.setAttribute("data-new", "1");
            s.last = sv.bet;
          }
          s.bet.hidden = false; s.bet.removeAttribute("data-sweep"); s.betTxt.textContent = fmt(sv.bet);
        } else if (!s.bet.hidden && !s.bet.hasAttribute("data-sweep")) { s.bet.hidden = true; }
        if (s.hand !== v.handNo) {
          s.hole.textContent = "";
          s.hand = v.handNo;
          s.bet.hidden = sv.bet <= 0;
          sv.cards.forEach(function (c, k) {
            var n = cardNode(c, true), wait = (k * 4 + idx) * 75;
            s.hole.appendChild(n);
            fly(n, wait);
            if (fx()) later(fx().card, wait);
            if (sv.faceUp) later(function () { n.removeAttribute("data-down"); }, 620 + k * 120);
          });
        } else if (v.stage === "done" || !sv.faceUp) {
          Array.prototype.forEach.call(s.hole.children, function (n) { if (sv.faceUp) n.removeAttribute("data-down"); else n.setAttribute("data-down", "1"); });
        }
      });
    }

    /* ---------- local game ---------- */
    function viewOf(t) {
      var showdown = t.stage === "done" && t.results.length && t.count(function (p) { return t.inHand(p); }) > 1;
      var winners = {};
      t.results.forEach(function (r) { r.winners.forEach(function (w) { winners[w] = 1; }); });
      return {
        handNo: t.handNo, pot: t.pot() + 0, board: t.board, stage: t.stage,
        seats: t.p.map(function (p, i) {
          var persona = i === human ? null : PERSONAS[i - 1];
          return {
            name: i === human ? "Jij" : p.name, face: i === human ? "Ik" : persona.face, stack: p.stack, bet: p.bet, folded: p.folded && !p.out, allIn: p.allIn,
            dealer: t.button === i, toAct: t.cur === i, win: !!winners[i] && t.stage === "done",
            cards: p.hole.length ? p.hole : [null, null], faceUp: i === human ? p.hole.length > 0 : !!showdown && !p.folded,
            label: p.out ? "Weg" : (t.stage === "done" && p.won ? "+" + fmt(p.won) + (p.label ? " · " + p.label : "") : (p.folded ? "Past" : (showdown && p.label ? p.label : i === human && p.hole.length && t.board.length ? handName(best7(p.hole.concat(t.board))) : ""))),
          };
        }),
      };
    }

    function floatWin(idx, n) {
      var f = h("div", "pk-float", "+" + fmt(n));
      seatEls[idx].el.appendChild(f);
      later(function () { f.remove(); }, 1700);
    }

    function paintPanel() {
      var me = tbl.p[human], L = tbl.cur === human && tbl.stage !== "done" ? tbl.legal() : null;
      stackV.textContent = fmt(me.stack);
      var prof = me.stack + (me.folded ? 0 : 0) - buyIn;
      profitV.textContent = (prof >= 0 ? "+" : "") + fmt(prof);
      handV.textContent = "#" + tbl.handNo;
      bFold.disabled = !L;
      bCall.disabled = !L;
      bCall._t.textContent = L && !L.canCheck ? "Meegaan " + fmt(L.call) : "Checken";
      var can = !!(L && L.canRaise);
      bRaise.disabled = rin.disabled = rng.disabled = !can;
      qb.forEach(function (b) { b.disabled = !can; });
      if (can) {
        rng.min = String(L.minTo); rng.max = String(L.maxTo); rng.step = "1";
        if (!rin.value || Number(rin.value) < L.minTo || Number(rin.value) > L.maxTo) { rin.value = String(L.minTo); rng.value = String(L.minTo); }
        paintRaise();
      } else bRaise._t.textContent = "Verhogen";
      raiseBox.toggleAttribute("data-off", !can);
      var over = tbl.stage === "done";
      [bFold, bCall, raiseBox, bRaise].forEach(function (n) { n.hidden = over; });
      nextBtn.hidden = tbl.stage !== "done";
      nextBtn._t.textContent = me.stack <= 0 ? "Opnieuw inkopen" : "Volgende hand";
      logEl.textContent = "";
      tbl.log.slice(-9).forEach(function (t) { logEl.appendChild(h("div", null, t)); });
      logEl.scrollTop = logEl.scrollHeight;
    }

    function tick() {
      if (!alive || !tbl || mode !== "local") return;
      render(viewOf(tbl));
      paintPanel();
      if (tbl.stage === "done") { finishUi(); return; }
      if (tbl.streetDone && tbl.cur === -1) {
        sweepBets();
        later(function () { tbl.proceed(); tick(); }, tbl.count(function (p) { return tbl.canAct(p); }) < 2 ? 1100 : 650);
        say(tbl.count(function (p) { return tbl.inHand(p); }) > 1 ? "…" : "");
        return;
      }
      if (tbl.cur === human) { say("Jij bent aan de beurt."); if (fx()) fx().tone(740, 0.12, "sine", 0.04); return; }
      var i = tbl.cur, persona = PERSONAS[i - 1];
      say(persona.name + " denkt na…");
      later(function () {
        if (tbl.cur !== i || tbl.stage === "done") return;
        var d = decide(tbl, i, persona);
        tbl.act(d.a, d.to);
        tick();
      }, 700 + rnd(700));
    }

    function finishUi() {
      var t = tbl, myWin = t.p[human].won;
      seatEls.forEach(function (s) { if (!s.bet.hidden) s.bet.hidden = true; });
      t.p.forEach(function (p, i) { if (p.won > 0) floatWin(i, p.won); });
      var main = t.results[0];
      say(main ? (main.winners.map(function (w) { return w === human ? "Jij" : t.p[w].name; }).join(" & ") + " wint " + fmt(t.results.reduce(function (a, r) { return a + r.amount; }, 0)) + (main.hand ? " met " + main.hand.toLowerCase() : "")) : "");
      paintPanel();
      showBest(t);
      if (fx()) { if (myWin > 0) fx().win(myWin >= buyIn); else fx().lose(); if (myWin >= STAKES[stakeIdx][2] * 20) fx().confetti(stage, 110); }
      if (myWin > 0) {
        var prof = t.p[human].stack - buyIn;
        if (prof > 0) api.record(prof);
      }
    }

    function newHand() {
      if (!tbl) return;
      // bots that went broke are bought back in by the house, so the table keeps going
      tbl.p.forEach(function (p, i) { if (i !== human && p.stack <= 0) p.stack = STAKES[stakeIdx][3]; });
      if (tbl.p[human].stack <= 0) { rebuy(); return; }
      seatEls.forEach(function (s) { s.bet.hidden = true; s.bet.removeAttribute("data-sweep"); });
      if (tbl.start()) tick();
    }

    function rebuy() {
      var s = STAKES[stakeIdx];
      if (!api.take(s[3])) { say("Te weinig munten om opnieuw in te kopen."); cashOut(true); return; }
      tbl.p[human].stack = s[3]; buyIn += s[3];
      tbl.p[human].out = false;
      seatEls.forEach(function (x) { x.bet.hidden = true; x.bet.removeAttribute("data-sweep"); });
      if (tbl.start()) tick();
    }

    sit.addEventListener("click", function () {
      var s = STAKES[stakeIdx];
      if (!api.take(s[3])) return;
      buyIn = s[3]; startCoins = api.coins();
      var seats = [{ name: "Jij", stack: s[3], human: true }].concat(PERSONAS.map(function (pp) { return { name: pp.name, stack: s[3] }; }));
      tbl = new Table({ sb: s[1], bb: s[2], seats: seats });
      human = 0; mode = "local";
      setup.hidden = true; play.hidden = false; bar.hidden = false;
      newHand();
    });
    nextBtn.addEventListener("click", newHand);

    function humanAct(a, to) {
      if (!tbl || tbl.cur !== human || tbl.stage === "done" || mode !== "local") return;
      tbl.act(a, to);
      tick();
    }
    bFold.addEventListener("click", function () { humanAct("fold"); });
    bCall.addEventListener("click", function () { humanAct("call"); });
    bRaise.addEventListener("click", function () { humanAct("raise", Number(rin.value) || 0); });

    function onKey(e) {
      var tg = (e.composedPath && e.composedPath()[0]) || e.target; // the hub is a shadow root: e.target is only its host
      if (!felt.isConnected || e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA)$/.test(tg.tagName)) return;
      var k = e.key.toLowerCase();
      if (k === "p" || k === "f") humanAct("fold"); else if (k === "c") humanAct("call"); else if (k === "r" && !bRaise.disabled) humanAct("raise", Number(rin.value) || 0);
      else if ((k === "enter" || k === " ") && tbl && tbl.stage === "done" && mode === "local") { e.preventDefault(); e.stopPropagation(); newHand(); }
    }
    document.addEventListener("keydown", onKey, true);

    var paidOut = false;
    function cashOut(silent) {
      if (!tbl || paidOut) return;
      paidOut = true;
      var left = tbl.p[human].stack;
      if (left > 0) api.give(left);
      if (!silent) {
        timers.forEach(clearTimeout);
        say("Uitbetaald: " + fmt(left) + " munten (" + (left - buyIn >= 0 ? "+" : "") + fmt(left - buyIn) + ").");
      }
      tbl.stage = "done"; tbl = null;
      play.hidden = true; bar.hidden = true; setup.hidden = false; paidOut = false;
      seatEls.forEach(function (s) { s.el.hidden = true; s.hand = -1; s.last = 0; });
      clearBoard(); boardCount = 0; boardHand = -1; potTxt.textContent = "Pot 0"; potChips.textContent = "";
      paintBuy();
    }
    leave.addEventListener("click", function () { cashOut(false); });

    /* ---------- online (prepared; needs the owner's server) ---------- */
    try {
      chrome.storage.local.get("sscPokerServer", function (r) {
        if (r && typeof r.sscPokerServer === "string") { urlIn.value = r.sscPokerServer; netNote.textContent = "Opgeslagen: " + r.sscPokerServer; }
      });
    } catch (e) { /* no storage */ }
    netBtn.addEventListener("click", function () {
      var url = urlIn.value.trim();
      if (!/^wss?:\/\/[^\s]+$/i.test(url)) { netNote.textContent = "Geef een geldige ws:// of wss:// URL op."; return; }
      try { chrome.storage.local.set({ sscPokerServer: url }); } catch (e) { /* ignore */ }
      if (ws) { try { ws.close(); } catch (e) { /* ignore */ } }
      netNote.textContent = "Verbinden met " + url + "…";
      try { ws = new WebSocket(url); } catch (e) { netNote.textContent = "Kon niet verbinden: " + e.message; return; }
      ws.onopen = function () {
        netNote.textContent = "Verbonden.";
        var s = STAKES[stakeIdx];
        if (!api.take(s[3])) { netNote.textContent = "Te weinig munten voor inkoop."; ws.close(); return; }
        buyIn = s[3]; mode = "online"; refunded = false;
        setup.hidden = true; play.hidden = false; nextBtn.hidden = true;
        ws.send(JSON.stringify({ t: "join", name: "Speler", buyIn: s[3], stake: s[0] }));
      };
      ws.onmessage = function (ev) {
        var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m && m.t === "state" && m.view && Array.isArray(m.view.seats)) { online = m.view; render(online); say(String(m.view.msg || "").slice(0, 120)); }
        else if (m && m.t === "error") netNote.textContent = String(m.msg || "Serverfout").slice(0, 120);
      };
      ws.onerror = function () { netNote.textContent = "Verbinding mislukt. Staat je server aan?"; };
      ws.onclose = function () { if (mode === "online") { refundOnline(); mode = "local"; setup.hidden = false; play.hidden = true; netNote.textContent = "Verbinding gesloten."; } };
    });

    // Settlement with a server is not decided yet, so a closed connection simply returns the buy-in.
    var refunded = false;
    function refundOnline() { if (!refunded && buyIn > 0) { refunded = true; api.give(buyIn); } }
    api.onDispose(function () {
      alive = false;
      if (mode === "online") refundOnline();
      timers.forEach(clearTimeout);
      document.removeEventListener("keydown", onKey, true);
      if (ws) { try { ws.send(JSON.stringify({ t: "leave" })); ws.close(); } catch (e) { /* ignore */ } }
      if (tbl && !paidOut) { var left = tbl.p[human].stack; if (left > 0) api.give(left); }
    });
  }

  window.sscHubGames.poker = poker;
})();
