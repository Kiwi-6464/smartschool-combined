/**
 * Smartschool Combined — admin board (owner only), loaded on demand (lazy.js module "admin").
 *
 * Looks like the settings window: a sidebar with the pages and the content next to it.
 *   Leerlingen   coins of every student of the class, typed straight into a box
 *   Wedstrijden  league results, scores typed straight into boxes
 *   Overzicht    live counters: installs (active today / this week, new per day, versions), students with coins, classes, forum
 *   Straffen     balances filled with the coin script (console call of window.sscHubEconomy.give); you choose: coins to 0 or a league penalty
 *   Meldingen    popup messages to everyone or to chosen students, plus the ones already sent
 *   Info         the Firebase uid to put under /admins and what the database rules decide
 *
 * The button that opens this (content.js) is only shown to the owner, but that is only the interface: every
 * write is allowed or refused by the database rules (/admins/{uid}). It lives in its own shadow root so the
 * page and the theme cannot make it see-through.
 */
(function () {
  "use strict";

  if (window.sscAdminOpen) return;

  var CSS = [
    ":host { all: initial; }",
    "* { box-sizing: border-box; }",
    ".dim { position: fixed; inset: 0; background: rgba(8,10,16,.62); display: grid; place-items: center; padding: 3vh 3vw; font: 14px/1.45 system-ui, -apple-system, 'Segoe UI', sans-serif; color: var(--ssc-text, #1a1a2e); }",
    ".win { width: min(1180px, 100%); height: min(780px, 100%); display: flex; border-radius: 14px; overflow: hidden;",
    "  background: var(--ssc-base00, #f6f7fb); box-shadow: 0 24px 60px -24px rgba(0,0,0,.5), 0 0 0 1px rgba(128,128,128,.28); }",
    ".side { flex: none; width: 284px; padding: 16px; display: flex; flex-direction: column; gap: 10px; overflow: auto;",
    "  background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 5%, var(--ssc-base00, #f6f7fb)); border-right: 1px solid rgba(128,128,128,.22); }",
    ".card { padding: 12px 14px; border-radius: 10px; background: var(--ssc-base00, #fff); box-shadow: 0 0 0 1px rgba(128,128,128,.22) inset; }",
    ".card b { display: block; font-size: 15px; } .card span { font-size: 12px; opacity: .7; }",
    ".nav { display: flex; align-items: center; gap: 11px; padding: 9px 10px; border-radius: 10px; border: 0; background: transparent; cursor: pointer; font: inherit; font-weight: 600; color: inherit; text-align: left; width: 100%; transition: background .15s; }",
    ".nav:hover { background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 7%, transparent); }",
    ".nav[aria-current='page'] { background: color-mix(in srgb, var(--ssc-accent, #2b6cb0) 14%, transparent); color: var(--ssc-accent, #2b6cb0); }",
    ".ico { flex: none; width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 8%, transparent); color: inherit; }",
    ".nav[aria-current='page'] .ico { background: color-mix(in srgb, var(--ssc-accent, #2b6cb0) 18%, transparent); }",
    ".main { position: relative; flex: 1; min-width: 0; display: flex; flex-direction: column; }",
    ".top { display: flex; align-items: center; gap: 12px; padding: 18px 24px 14px; border-bottom: 1px solid rgba(128,128,128,.16); }",
    ".heads { flex: 1; min-width: 0; } .top h1 { margin: 0; font-size: 24px; letter-spacing: -.015em; line-height: 1.15; }",
    ".psub { font-size: 12.5px; opacity: .6; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }",
    ".find { display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 8px 0 12px; border-radius: 9px; border: 1px solid rgba(128,128,128,.3); font: inherit; font-size: 13px;",
    "  color: inherit; background: var(--ssc-base00, #fff); cursor: pointer; min-width: 0; width: min(340px, 38%); } .find span { flex: 1; text-align: left; opacity: .6; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }",
    ".find:hover { border-color: var(--ssc-accent, #2b6cb0); }",
    "kbd { font: 600 11px ui-monospace, Consolas, monospace; padding: 2px 6px; border-radius: 5px; background: rgba(128,128,128,.16); box-shadow: inset 0 -1px 0 rgba(128,128,128,.3); opacity: .8; white-space: nowrap; }",
    ".navsec { margin: 8px 10px 0; font-size: 10.5px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; opacity: .45; }",
    ".nav kbd { margin-left: 8px; opacity: 0; transition: opacity .15s; } .nav:hover kbd, .nav:focus-visible kbd { opacity: .7; } .nav .nbadge + kbd { margin-left: 6px; }",
    ".nav .nbadge:not([hidden]) ~ kbd { display: none; } .nav .lbl { flex: 1; }",
    ".toolbar { align-items: center; } .toolbar .sp { flex: 1; }",
    "th.sortable { cursor: pointer; user-select: none; } th.sortable:hover { opacity: 1; } th[aria-sort='ascending']::after { content: ' ▲'; font-size: 9px; } th[aria-sort='descending']::after { content: ' ▼'; font-size: 9px; }",
    "tr.flash td { animation: flash 1.6s ease; } @keyframes flash { 0%, 40% { background: color-mix(in srgb, var(--ssc-accent, #2b6cb0) 20%, transparent); } }",
    "tbody tr:hover td, table tr:not(:first-child):hover td { background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 3%, transparent); }",
    ".sline { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; } .delta { font-size: 11.5px; font-weight: 800; color: #1f8f55; } .delta.down { color: #c0392b; }",
    /* the command palette */
    ".pal { position: absolute; inset: 0; z-index: 10; display: flex; justify-content: center; align-items: flex-start; padding-top: 11vh; background: rgba(8,10,16,.4); animation: toast .15s ease both; }",
    ".pal[hidden] { display: none; }",
    ".palbox { width: min(620px, calc(100% - 32px)); border-radius: 14px; overflow: hidden; background: var(--ssc-base00, #fff); box-shadow: 0 30px 70px -20px rgba(0,0,0,.6), 0 0 0 1px rgba(128,128,128,.3); }",
    ".palbar { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-bottom: 1px solid rgba(128,128,128,.2); }",
    ".palbar input { flex: 1; border: 0 !important; outline: none !important; padding: 4px 0 !important; font-size: 15px !important; background: transparent !important; }",
    ".pallist { max-height: min(420px, 52vh); overflow-y: auto; padding: 6px; }",
    ".palit { display: flex; align-items: center; gap: 11px; width: 100%; padding: 8px 10px; border: 0; border-radius: 9px; font: inherit; color: inherit; background: transparent; text-align: left; cursor: pointer; }",
    ".palit[aria-selected='true'] { background: color-mix(in srgb, var(--ssc-accent, #2b6cb0) 13%, transparent); } .palit > svg { opacity: 0; } .palit[aria-selected='true'] > svg { opacity: .6; }",
    ".paltx { flex: 1; min-width: 0; } .paltx b { display: block; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
    ".paltx small { display: block; font-size: 12px; opacity: .6; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
    ".palempty { padding: 22px; text-align: center; opacity: .6; } .palfoot { padding: 8px 14px; font-size: 11.5px; opacity: .55; border-top: 1px solid rgba(128,128,128,.16); }",
    "@media (max-width: 760px) { .find span, .find kbd { display: none; } .find { width: auto; } }",
    ".x { width: 32px; height: 32px; border-radius: 8px; border: 0; cursor: pointer; display: grid; place-items: center; color: inherit; background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 9%, transparent); }",
    ".x:hover { background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 16%, transparent); }",
    /* notices float in the bottom right corner instead of pushing the page down */
    ".status { position: absolute; right: 20px; bottom: 20px; z-index: 5; max-width: min(440px, calc(100% - 40px)); padding: 11px 16px 11px 14px; border-radius: 10px; font-size: 13.5px; font-weight: 600;",
    "  color: #fff; background: #1d2433; box-shadow: 0 14px 34px -12px rgba(0,0,0,.55); border-left: 4px solid #6b7a99; cursor: pointer; animation: toast .22s ease both; }",
    ".status:empty { display: none; } .status[data-kind='ok'] { border-left-color: #2ecc71; } .status[data-kind='err'] { border-left-color: #ff5a4a; }",
    "@keyframes toast { from { opacity: 0; transform: translateY(8px); } }",
    ".body { flex: 1; overflow: auto; padding: 4px 24px 24px; }",
    "h2 { font-size: 16px; margin: 18px 0 8px; }",
    ".panel { border-radius: 10px; background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 4%, var(--ssc-base00, #fff)); padding: 6px 4px; box-shadow: 0 0 0 1px rgba(128,128,128,.16) inset; }",
    "table { border-collapse: collapse; width: 100%; } th { text-align: left; font-size: 12px; text-transform: uppercase; letter-spacing: .05em; opacity: .65; padding: 8px 12px; white-space: nowrap; }",
    "td { padding: 7px 12px; border-top: 1px solid rgba(128,128,128,.16); vertical-align: middle; } td.mut { opacity: .6; font-size: 12px; }",
    "select, input[type=text], input[type=number], input[type=search], textarea { font: inherit; color: inherit; background: var(--ssc-base00, #fff); border: 1px solid rgba(128,128,128,.4); border-radius: 8px; padding: 7px 10px; min-width: 0; }",
    "input:focus, textarea:focus { outline: 2px solid var(--ssc-accent, #2b6cb0); outline-offset: 1px; }",
    "input[type=number] { width: 96px; text-align: right; } textarea { width: 100%; min-height: 120px; resize: vertical; }",
    ".btn { font: inherit; font-weight: 600; color: var(--on-accent, #fff); background: var(--ssc-accent, #2b6cb0); border: 0; border-radius: 8px; padding: 8px 14px; cursor: pointer; }",
    ".btn:hover:not(:disabled) { filter: brightness(1.08); } .btn:disabled { opacity: .5; cursor: default; }",
    ".btn.ghost { color: inherit; background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 9%, transparent); }",
    ".btn.warn { background: #c0392b; color: #fff; } .btn.sm { padding: 5px 10px; font-size: 13px; }",
    ".row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; } .row + .row { margin-top: 10px; }",
    ".field { display: flex; flex-direction: column; gap: 5px; margin-bottom: 14px; } .field > label { font-weight: 700; font-size: 13px; }",
    ".hint { font-size: 12px; opacity: .65; } .count { font-size: 12px; opacity: .65; text-align: right; }",
    ".pick { max-height: 240px; overflow: auto; border-radius: 12px; border: 1px solid rgba(128,128,128,.3); padding: 4px 8px; background: var(--ssc-base00, #fff); }",
    ".pick label { display: flex; align-items: center; gap: 9px; padding: 5px 2px; cursor: pointer; }",
    ".seg { display: inline-flex; border-radius: 8px; overflow: hidden; border: 1px solid rgba(128,128,128,.4); align-self: flex-start; }",
    ".seg button { font: inherit; border: 0; padding: 8px 16px; cursor: pointer; color: inherit; background: transparent; }",
    ".seg button[aria-pressed='true'] { background: var(--ssc-accent, #2b6cb0); color: var(--on-accent, #fff); font-weight: 600; }",
    ".match { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-top: 1px solid rgba(128,128,128,.16); }",
    ".match .nm { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
    ".match input[type=number] { width: 64px; text-align: center; }",
    ".sent { display: flex; align-items: flex-start; gap: 12px; padding: 10px 12px; border-top: 1px solid rgba(128,128,128,.16); } .sent .t { flex: 1; min-width: 0; } .sent .t b { display: block; }",
    ".sent .t span { font-size: 12px; opacity: .65; } .sent p { margin: 3px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; }",
    "code { background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 10%, transparent); padding: 2px 6px; border-radius: 6px; user-select: all; overflow-wrap: anywhere; }",
    "ol { padding-left: 20px; } li { margin: 6px 0; }",
    /* polish: buttons never break, tables scroll instead of squeezing, one line per student */
    ".btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap; flex: none; line-height: 1.2; }",
    ".panel { overflow-x: auto; } table { min-width: 560px; } th, td { white-space: nowrap; }",
    "td.who { max-width: 360px; width: 99%; } td.who b { display: block; font-weight: 600; overflow: hidden; text-overflow: ellipsis; }",
    "td.who small { display: block; font-size: 11.5px; opacity: .55; font-family: ui-monospace, Consolas, monospace; overflow: hidden; text-overflow: ellipsis; }",
    "td.num { font-variant-numeric: tabular-nums; } td.act { width: 1%; } .acts { display: flex; gap: 6px; align-items: center; justify-content: flex-end; }",
    ".acts .btn.ghost { min-width: 64px; }",
    "input.coins { width: 140px; font-variant-numeric: tabular-nums; }",
    ".card .klabel { display: block; margin-top: 14px; font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; opacity: .6; }",
    ".classpick { display: flex; gap: 8px; margin-top: 6px; } .classpick select { flex: 1; min-width: 0; height: 38px; padding: 0 10px; font-size: 14px; font-weight: 600; }",
    ".classpick .btn { width: 38px; height: 38px; padding: 0; }",
    /* the chips fill the card in two equal columns, so every bubble is as wide as its column */
    /* themed thin scrollbars everywhere in the board: no light default bar */
    "* { scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--ssc-text, #1a1a2e) 26%, transparent) transparent; }",
    ".skel { height: 92px; border-radius: 12px; background: linear-gradient(90deg, rgba(128,128,128,.12) 25%, rgba(128,128,128,.24) 50%, rgba(128,128,128,.12) 75%); background-size: 200% 100%; animation: skel 1.2s linear infinite; }",
    "@keyframes skel { to { background-position: -200% 0; } } @media (prefers-reduced-motion: reduce) { .skel { animation: none; } }",
    ".chips { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; margin-top: 8px; max-height: 214px; overflow-y: auto; padding: 2px 4px 2px 0; }",
    ".chip { font: inherit; font-size: 12.5px; font-weight: 600; height: 32px; padding: 0 10px; border-radius: 999px; border: 1px solid rgba(128,128,128,.35); background: transparent; color: inherit; cursor: pointer;",
    "  display: flex; align-items: center; justify-content: center; gap: 5px; min-width: 0; white-space: nowrap; overflow: hidden; }",
    ".chip .n { overflow: hidden; text-overflow: ellipsis; } .chip .c { flex: none; font-size: 11px; opacity: .6; font-variant-numeric: tabular-nums; }",
    ".chip[aria-pressed='true'] .c { opacity: .85; }",
    ".card .cstats { display: block; white-space: pre-line; margin-top: 10px; padding-top: 8px; border-top: 1px solid rgba(128,128,128,.18); font-size: 11.5px; line-height: 1.5; opacity: .7; }",
    ".chip:hover { background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 7%, transparent); }",
    ".chip[aria-pressed='true'] { background: var(--ssc-accent, #2b6cb0); border-color: transparent; color: var(--on-accent, #fff); }",
    ".hit { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 16px; align-items: center; padding: 12px 14px; border-top: 1px solid rgba(128,128,128,.16); }",
    ".hit:first-child { border-top: 0; } .hit b { display: block; } .hit .why { font-size: 12.5px; opacity: .72; overflow-wrap: anywhere; }",
    ".hit .acts { flex-wrap: nowrap; } .hit .done { grid-column: 1 / -1; font-size: 12.5px; font-weight: 600; } .hit .done:empty { display: none; }",
    ".hit input[type=number] { width: 64px; }",
    ".intro { margin: 0 0 12px; max-width: 760px; }",
    /* the overview */
    ".nav { position: relative; } .nbadge { margin-left: auto; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 99px; background: #c0392b; color: #fff; font-size: 11.5px; font-weight: 800; display: grid; place-items: center; }",
    ".nbadge[hidden] { display: none; }",
    ".livebar { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-radius: 10px; background: color-mix(in srgb, #1f8f55 10%, transparent); font-size: 13px; font-weight: 600; }",
    ".livebar[data-err] { background: color-mix(in srgb, #c0392b 10%, transparent); } .livebar .sp { flex: 1; }",
    ".dot { width: 10px; height: 10px; border-radius: 50%; background: #1f8f55; box-shadow: 0 0 0 0 rgba(31,143,85,.6); animation: livepulse 1.8s ease-out infinite; flex: none; }",
    ".livebar[data-err] .dot { background: #c0392b; animation: none; }",
    "@keyframes livepulse { 0% { box-shadow: 0 0 0 0 rgba(31,143,85,.55); } 70% { box-shadow: 0 0 0 9px rgba(31,143,85,0); } 100% { box-shadow: 0 0 0 0 rgba(31,143,85,0); } }",
    ".stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(128px, 1fr)); gap: 12px; }",
    ".stat { font: inherit; color: inherit; text-align: left; border: 0; display: flex; flex-direction: column; gap: 4px; padding: 14px 16px; border-radius: 12px;",
    "  background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 4%, var(--ssc-base00, #fff)); box-shadow: 0 0 0 1px rgba(128,128,128,.18) inset; }",
    ".stat.click { cursor: pointer; transition: transform .15s, box-shadow .15s; } .stat.click:hover { transform: translateY(-2px); box-shadow: 0 0 0 1px var(--ssc-accent, #2b6cb0) inset, 0 10px 22px -16px rgba(0,0,0,.5); }",
    ".slab { display: flex; align-items: center; gap: 7px; font-size: 12.5px; font-weight: 700; opacity: .7; }",
    ".snum { font-size: clamp(24px, 2.6vw, 34px); font-weight: 800; letter-spacing: -.02em; line-height: 1.1; font-variant-numeric: tabular-nums; }",
    ".ssub { font-size: 12px; opacity: .65; }",
    ".stat.bump .snum { animation: bump .6s ease; } @keyframes bump { 30% { color: var(--ssc-accent, #2b6cb0); transform: scale(1.06); } }",
    ".charts { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 12px; margin-top: 12px; }",
    ".chart { padding: 14px 16px; border-radius: 12px; background: color-mix(in srgb, var(--ssc-text, #1a1a2e) 4%, var(--ssc-base00, #fff)); box-shadow: 0 0 0 1px rgba(128,128,128,.18) inset; }",
    ".chart > b { display: block; font-size: 13px; margin-bottom: 10px; }",
    ".chead { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 14px; } .chead b { font-size: 13px; } .chead span { font-size: 12px; opacity: .6; }",
    ".lchart { padding: 0 10px 0 30px; } .lplot { position: relative; height: 160px; }",
    ".lplot svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }",
    ".lline { fill: none; stroke: var(--ssc-accent, #2b6cb0); stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; }",
    ".larea { fill: var(--ssc-accent, #2b6cb0); opacity: .12; }",
    ".lgrid { position: absolute; left: 0; right: 0; border-top: 1px dashed rgba(128,128,128,.28); } .lgrid span { position: absolute; right: 100%; margin-right: 8px; transform: translateY(-50%); font-size: 10.5px; opacity: .55; font-variant-numeric: tabular-nums; }",
    ".lcross { position: absolute; top: 0; bottom: 0; width: 0; border-left: 1px solid color-mix(in srgb, var(--ssc-accent, #2b6cb0) 45%, transparent); pointer-events: none; } .lcross[hidden] { display: none; }",
    ".ldot { position: absolute; width: 24px; height: 24px; margin: -12px 0 0 -12px; padding: 0; border: 0; border-radius: 50%; background: transparent; cursor: pointer; z-index: 1; }",
    ".ldot::after { content: ''; position: absolute; inset: 7px; border-radius: 50%; background: var(--ssc-base00, #fff); box-shadow: 0 0 0 2.5px var(--ssc-accent, #2b6cb0); transition: transform .15s ease, background .15s ease; }",
    ".ldot.today::after { box-shadow: 0 0 0 2.5px #1f8f55; } .ldot:hover::after, .ldot.on::after { transform: scale(1.5); background: var(--ssc-accent, #2b6cb0); } .ldot.today.on::after, .ldot.today:hover::after { background: #1f8f55; }",
    ".ldot:focus-visible { outline: 2px solid var(--ssc-accent, #2b6cb0); outline-offset: 1px; }",
    ".ltip { position: absolute; z-index: 2; transform: translate(-50%, calc(-100% - 16px)); padding: 7px 11px; border-radius: 9px; background: #1d2433; color: #fff; font-size: 12px; white-space: nowrap; pointer-events: none; box-shadow: 0 10px 24px -10px rgba(0,0,0,.6); }",
    ".ltip[hidden] { display: none; } .ltip b { display: block; font-size: 17px; line-height: 1.1; } .ltip span { opacity: .75; }",
    ".ltip[data-edge='l'] { transform: translate(-14px, calc(-100% - 16px)); } .ltip[data-edge='r'] { transform: translate(calc(-100% + 14px), calc(-100% - 16px)); }",
    ".lx { position: relative; height: 16px; margin-top: 8px; } .lx span { position: absolute; transform: translateX(-50%); font-size: 10.5px; opacity: .6; white-space: nowrap; }",
    ".vrow { display: grid; grid-template-columns: 58px minmax(0, 1fr) 76px; gap: 8px; align-items: center; font-size: 12.5px; margin: 7px 0; }",
    ".vname { font-weight: 700; font-variant-numeric: tabular-nums; } .vnum { text-align: right; opacity: .7; font-variant-numeric: tabular-nums; }",
    ".vtrack { height: 10px; border-radius: 99px; background: rgba(128,128,128,.18); overflow: hidden; } .vtrack i { display: block; height: 100%; border-radius: inherit; background: var(--ssc-accent, #2b6cb0); transition: width .5s ease; }",
    "@media (max-width: 760px) { .charts { grid-template-columns: 1fr; } }",
    "@media (prefers-reduced-motion: reduce) { .dot { animation: none; } .stat.bump .snum { animation: none; } }",
    "@media (max-width: 760px) { .win { flex-direction: column; } .side { width: auto; flex-direction: row; overflow-x: auto; } .card { display: none; } .nav span.lbl { display: none; } .hit { grid-template-columns: 1fr; } .hit .acts { justify-content: flex-start; } }",
  ].join("\n");

  var PAGES = [
    { id: "overview", label: "Overzicht", icon: "chart", group: "Analyse" },
    { id: "students", label: "Leerlingen", icon: "coin", group: "Klas" },
    { id: "matches", label: "Wedstrijden", icon: "calendar", group: "Klas" },
    { id: "penalties", label: "Straffen", icon: "trophy", group: "Klas" },
    { id: "notify", label: "Meldingen", icon: "bell", group: "Communicatie" },
    { id: "info", label: "Info", icon: "info", group: "Systeem" },
  ];

  /* Line icons (24 px grid, 1.8 px round stroke, drawn in the text colour) so no window depends on the emoji font of the visitor's system. */
  var ICON_PATHS = {
    x: "M6.5 6.5l11 11M17.5 6.5l-11 11",
    check: "M5 12.5l4.5 4.5L19 7.5",
    refresh: "M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4",
    play: "M8.5 5.5v13l10-6.5z",
    thumb: "M8 10.5V20H4.5v-9.5zM8 10.5l3.6-6.4a1.7 1.7 0 0 1 3.1 1.3L14 9.5h5a1.8 1.8 0 0 1 1.8 2.1l-1.2 6.2A2.4 2.4 0 0 1 17.2 20H8",
    trophy: "M8 4.5h8V10a4 4 0 0 1-8 0zM8 6.5H5.2c0 2.2 1 3.6 3 4M16 6.5h2.8c0 2.2-1 3.6-3 4M12 14v3.5M8.5 20h7M9.5 17.5h5",
    chat: "M5 5.5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-4.5 3.5v-3.5H5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z",
    bell: "M6.5 16.5v-5a5.5 5.5 0 0 1 11 0v5l1.5 2h-14zM10 20.5a2 2 0 0 0 4 0",
    coin: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM14.6 9.4c-.5-.8-1.5-1.2-2.6-1.2-1.5 0-2.6.8-2.6 2 0 2.8 5.4 1.4 5.4 4.1 0 1.2-1.2 2-2.8 2-1.2 0-2.2-.5-2.7-1.3M12 6.5v1.7M12 15.8v1.7",
    calendar: "M5 6.5h14v13H5zM5 10.5h14M8.5 4v4M15.5 4v4",
    info: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 11v5M12 8h.01",
    search: "M10.5 4.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l4.5 4.5",
    file: "M6.5 3.5h7l4 4v13h-11zM13.5 3.5v4h4M9 13.5h6M9 16.5h6",
    arrow: "M5 12h14M13 6l6 6-6 6",
    chart: "M4.5 19.5h15M7 16v-4M11 16V7M15 16v-6M19 16V9",
    users: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19.5a5.5 5.5 0 0 1 11 0M16 5.5a3 3 0 0 1 0 5.5M17.5 14a5.5 5.5 0 0 1 3 5.5",
    download: "M12 4.5v10M7.5 10.5l4.5 4.5 4.5-4.5M5 19.5h14",
    alert: "M12 4.5l8.5 15h-17zM12 10.5v4M12 17h.01"
  };
  function icon(name, size) {
    var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", size || 18); s.setAttribute("height", size || 18); s.setAttribute("aria-hidden", "true");
    s.setAttribute("fill", name === "play" ? "currentColor" : "none"); s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "1.8");
    s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round"); s.style.flex = "none";
    p.setAttribute("d", ICON_PATHS[name === "thumbDown" ? "thumb" : name] || "");
    if (name === "thumbDown") p.setAttribute("transform", "rotate(180 12 12)");
    s.appendChild(p);
    return s;
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = String(text);
    return n;
  }

  function ask(msg) {
    return new Promise(function (resolve) {
      try {
        chrome.runtime.sendMessage(msg, function (res) {
          resolve(chrome.runtime.lastError ? null : res);
        });
      } catch (e) {
        resolve(null);
      }
    });
  }

  function why(r) {
    if (!r) return "Geen verbinding met de extensie.";
    if (r.error === "http") return "De database weigert dit (staat je uid onder /admins en zijn de rules gedeployed?)";
    if (r.error === "bad_request") return "Ongeldige invoer.";
    return "Mislukt (" + (r.error || "onbekend") + ").";
  }

  function open() {
    if (document.getElementById("ssc-admin")) return;

    var host = el("div");
    host.id = "ssc-admin";
    host.style.cssText = "position:fixed;inset:0;z-index:2147483000";
    var shadow = host.attachShadow({ mode: "open" });
    var dim = el("div", "dim");
    var win = el("div", "win");
    var side = el("div", "side");
    var main = el("div", "main");
    var top = el("div", "top");
    var title = el("h1", "", ""), subEl = el("div", "psub"), heads = el("div", "heads");
    heads.appendChild(title); heads.appendChild(subEl);
    var findBtn = el("button", "find"); findBtn.type = "button"; findBtn.appendChild(icon("search", 16)); findBtn.appendChild(el("span", "", "Zoek een leerling, pagina of actie"));
    findBtn.appendChild(el("kbd", "", "Ctrl K")); findBtn.title = "Zoeken (Ctrl+K of /)";
    var closeBtn = el("button", "x"); closeBtn.appendChild(icon("x", 18)); closeBtn.setAttribute("aria-label", "Sluiten");
    closeBtn.title = "Sluiten";
    var statusEl = el("div", "status");
    var body = el("div", "body");
    top.appendChild(heads); top.appendChild(findBtn); top.appendChild(closeBtn);
    main.appendChild(top); main.appendChild(statusEl); main.appendChild(body);
    win.appendChild(side); win.appendChild(main); dim.appendChild(win);
    shadow.appendChild(el("style", "", CSS)); shadow.appendChild(dim);
    document.documentElement.appendChild(host);
    // Text on the accent colour: dark on a light accent, white on a dark one (a fixed white was unreadable on light themes).
    var probe = el("span"); probe.style.color = "var(--ssc-accent, #2b6cb0)"; shadow.appendChild(probe);
    var rgb = (getComputedStyle(probe).color.match(/[\d.]+/g) || [43, 108, 176]).map(Number); probe.remove();
    var lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
    win.style.setProperty("--on-accent", lum > 0.58 ? "#111" : "#fff");

    function onKey(e) {
      var tgt = (e.composedPath && e.composedPath()[0]) || e.target, typing = !!(tgt && /^(INPUT|TEXTAREA|SELECT)$/.test(tgt.tagName));
      if (palette && !palette.hidden) { paletteKey(e); return; }
      if (e.key === "Escape") { e.stopPropagation(); close(); return; }
      if (((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) || (e.key === "/" && !typing)) { e.preventDefault(); e.stopPropagation(); openPalette(); return; }
      if (/^[1-6]$/.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey && !(tgt && /^(INPUT|TEXTAREA|SELECT)$/.test(tgt.tagName))) {
        e.preventDefault(); e.stopPropagation(); go(PAGES[+e.key - 1].id);
      }
    }
    function close() {
      clearInterval(liveTimer); clearTimeout(sayTimer);
      document.removeEventListener("keydown", onKey, true);
      host.remove();
    }
    closeBtn.addEventListener("click", close);
    dim.addEventListener("mousedown", function (e) { if (e.target === dim) close(); });
    document.addEventListener("keydown", onKey, true);

    /** A notice in the corner: an ok or info disappears by itself, an error stays until the next one (or a click). */
    var sayTimer = 0;
    function say(text, kind) {
      clearTimeout(sayTimer);
      statusEl.textContent = text || ""; statusEl.setAttribute("data-kind", kind || "");
      statusEl.setAttribute("role", kind === "err" ? "alert" : "status");
      if (text && kind !== "err") sayTimer = setTimeout(function () { statusEl.textContent = ""; }, /\.\.\.$|…$/.test(text) ? 15000 : 3500);
    }
    statusEl.addEventListener("click", function () { statusEl.textContent = ""; });

    /* ---------- sidebar ---------- */
    // every class, most relevant first (your own, then the same year and letter, the same year, the same course); .value works like the old text box
    var classIn = el("select"); classIn.setAttribute("aria-label", "Klas");
    var myClass = "5D-TWE";
    var who = el("div", "card");
    who.appendChild(el("b", "", "Beheer"));
    who.appendChild(el("span", "", "alleen voor de eigenaar"));
    var classRow = el("div", "classpick");
    var reload = el("button", "btn sm"); reload.type = "button"; reload.appendChild(icon("refresh", 16)); reload.title = "Klas opnieuw laden"; reload.setAttribute("aria-label", "Klas opnieuw laden");
    classRow.appendChild(classIn); classRow.appendChild(reload); who.appendChild(el("span", "klabel", "Klas")); who.appendChild(classRow);
    // every class as a chip, scrollable, the one you look at highlighted: a new class gets its own chip automatically
    var chips = el("div", "chips"); chips.setAttribute("role", "group"); chips.setAttribute("aria-label", "Klassen");
    who.appendChild(el("span", "klabel", "Alle klassen")); who.appendChild(chips);
    var countEl = el("span", "cstats");
    who.appendChild(countEl);
    side.appendChild(who);

    var navBtns = {}, lastGroup = "";
    PAGES.forEach(function (p) {
      if (p.group !== lastGroup) { lastGroup = p.group; side.appendChild(el("div", "navsec", p.group)); }
      var b = el("button", "nav"); b.type = "button";
      var ico = el("span", "ico"); ico.appendChild(icon(p.icon, 18));
      b.appendChild(ico); b.appendChild(el("span", "lbl", p.label));
      var bd = el("span", "nbadge"); bd.hidden = true; b.appendChild(bd); b.appendChild(el("kbd", "", String(PAGES.indexOf(p) + 1)));
      b.title = p.label + " (toets " + (PAGES.indexOf(p) + 1) + ")";
      b.addEventListener("click", function () { go(p.id); });
      navBtns[p.id] = b; side.appendChild(b);
    });

    /* ---------- data ---------- */
    var data = { members: {}, matches: {}, penalties: {}, uid: "", loaded: false };
    var page = "overview";

    function memberName(id) { return (data.members[id] && data.members[id].displayName) || id; }
    function sortedIds() {
      return Object.keys(data.members).sort(function (a, b) { return String(memberName(a)).localeCompare(String(memberName(b))); });
    }

    var classInfo = {};
    function parts(n) {
      var m = /^\s*(\d+)\s*([a-z]?)[\s._-]*(.*)$/i.exec(String(n || "")) || [];
      return { year: m[1] || "", letter: (m[2] || "").toUpperCase(), course: (m[3] || "").toUpperCase().replace(/[^A-Z0-9]/g, "") };
    }
    function relevance(n) {
      var a = parts(n), me = parts(myClass);
      if (n.toUpperCase().replace(/[^A-Z0-9]/g, "") === myClass.toUpperCase().replace(/[^A-Z0-9]/g, "")) return 0;
      if (a.year && a.year === me.year && a.letter && a.letter === me.letter) return 1;
      if (a.year && a.year === me.year && a.course && a.course === me.course) return 2;
      if (a.year && a.year === me.year) return 3;
      if (a.course && a.course === me.course) return 4;
      if (n === "Klas onbekend") return 6;
      return 5;
    }
    function fillClasses(list) {
      var keep = classIn.value || myClass;
      classInfo = {};
      list.forEach(function (k) { classInfo[k.name] = k; });
      if (!classInfo[myClass]) classInfo[myClass] = { name: myClass, students: 0, league: true };
      var names = Object.keys(classInfo).sort(function (a, b) {
        return relevance(a) - relevance(b) || classInfo[b].students - classInfo[a].students || a.localeCompare(b, "nl", { numeric: true });
      });
      classIn.textContent = "";
      var group = -1, og = null, LABELS = ["Jouw klas", "Jouw klasgroep", "Zelfde jaar en richting", "Zelfde jaar", "Zelfde richting", "Andere klassen", "Onbekend (andere school of oudere versie)"];
      names.forEach(function (n) {
        var r = relevance(n), k = classInfo[n];
        if (r !== group) { group = r; og = el("optgroup"); og.label = LABELS[r]; classIn.appendChild(og); }
        var o = el("option", "", n + (k.students ? " · " + k.students : "") + (k.league ? " · league" : ""));
        o.value = n; og.appendChild(o);
      });
      classIn.value = classInfo[keep] ? keep : myClass;
      chips.textContent = "";
      names.forEach(function (n) {
        var k = classInfo[n], b = el("button", "chip"), label = n === "Klas onbekend" ? "Onbekend" : n;
        b.appendChild(el("span", "n", label)); if (k.students) b.appendChild(el("span", "c", k.students));
        b.type = "button"; b.setAttribute("data-cls", n); b.title = label + (k.students ? " · " + k.students + " leerlingen" : "") + (k.league ? " · league" : "");
        b.addEventListener("click", function () { classIn.value = n; paintChips(); load(); });
        chips.appendChild(b);
      });
      paintChips();
    }
    function paintChips() {
      Array.prototype.forEach.call(chips.children, function (b) {
        var on = b.getAttribute("data-cls") === classIn.value;
        b.setAttribute("aria-pressed", on ? "true" : "false");
      });
    }
    function loadClasses() {
      return ask({ type: "ssc:adminClasses" }).then(function (r) {
        if (r && r.ok) {
          fillClasses(r.classes || []);
          // what the list is built from: every coin record, with or without a class (a class only appears once one of its students saved coins)
          countEl.textContent = typeof r.total === "number" ? r.total + " leerlingen met munten\n" + r.withCls + " met klas · " + (r.total - r.withCls) + " zonder klas" : "";
        }
        else { fillClasses([]); say("Klassenlijst niet geladen: " + why(r), "err"); countEl.textContent = "Klassenlijst niet geladen (" + why(r) + "): alleen je eigen klas staat erin."; }
      });
    }

    function load(fresh) {
      say("Laden...");
      var cls = classIn.value.trim(), info = classInfo[cls] || {};
      // a league class: members, weekends and penalties from the league; any other class: its students from the economy records
      var league = info.league ? ask({ type: "ssc:leagueGet", className: cls }) : Promise.resolve({ ok: true, members: {}, matches: {}, penalties: {} });
      return Promise.all([league, ask({ type: "ssc:economyList", fresh: fresh === true })]).then(function (r) {
        var L = r[0], E = r[1];
        if (!L || !L.ok) { say("Laden mislukt (" + ((L && L.error) || "geen verbinding") + ").", "err"); return; }
        data.members = L.members || {}; data.matches = L.matches || {}; data.penalties = L.penalties || {}; data.loaded = true; data.league = !!info.league;
        if (E && E.ok) Object.keys(E.items).forEach(function (id) {
          var it = E.items[id];
          if ((it.cls === cls || (cls === "Klas onbekend" && !it.cls)) && !data.members[id]) data.members[id] = { displayName: it.name || id, lastUpdated: it.updatedAt };
        });
        say(cls + ": " + Object.keys(data.members).length + " leerlingen" + (data.league ? ", " + Object.keys(data.matches).length + " weekends" : " (geen league)") + " geladen.", "ok");
        render();
      });
    }
    reload.addEventListener("click", function () { load(true); });
    classIn.addEventListener("change", function () { paintChips(); load(); });
    Promise.resolve(typeof window.sscClassAccess === "function" ? window.sscClassAccess() : null).then(function (a) {
      if (a && a.className) myClass = String(a.className).trim();
    }, function () {}).then(loadClasses);
    ask({ type: "ssc:calcInfo" }).then(function (r) { if (r && r.authUid) { data.uid = r.authUid; if (page === "info") render(); } });

    function go(id) { page = id; say(""); render(); }
    /** A small count on a sidebar button (0 hides it). */
    function navBadge(id, n) { var b = navBtns[id] && navBtns[id].querySelector(".nbadge"); if (b) { b.hidden = !(n > 0); b.textContent = n > 99 ? "99+" : String(n || ""); } }

    function render() {
      PAGES.forEach(function (p) { if (p.id === page) navBtns[p.id].setAttribute("aria-current", "page"); else navBtns[p.id].removeAttribute("aria-current"); });
      title.textContent = PAGES.filter(function (p) { return p.id === page; })[0].label;
      var cls = classIn.value || myClass;
      subEl.textContent = page === "overview" ? "Live cijfers van alle installaties, leerlingen en het forum"
        : page === "notify" ? "Berichten die als popup verschijnen bij leerlingen"
        : page === "info" ? "Je beheerdersaccount en de database"
        : "Klas " + cls + (data.loaded ? " · " + Object.keys(data.members).length + " leerlingen" + (data.league ? " · league" : "") : " · nog niet geladen");
      body.textContent = "";
      ({ overview: pageOverview, students: pageStudents, matches: pageMatches, penalties: pagePenalties, notify: pageNotify, info: pageInfo })[page]();
    }

    /** A big number as readable text (1,5 miljoen), or an infinity sign for an unlimited balance. */
    function shown(n, unlimited) {
      n = Number(n) || 0;
      if (unlimited) return "∞";
      if (n >= 1e12) { var e = n.toExponential(1).split("e+"); return e[0].replace(".", ",") + " × 10" + e[1].split("").map(function (d) { return "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]; }).join(""); }
      return n.toLocaleString("nl-BE");
    }

    function numberBox(value, max) {
      var i = el("input"); i.type = "number"; i.min = "0"; i.step = "1"; i.value = String(value);
      if (max !== undefined) i.max = String(max);
      return i;
    }

    /** A line through 14 days with a point per day; the point under the mouse (or keyboard focus) shows its day and number. */
    function lineChart(vals, at) {
      var top = Math.max.apply(null, vals.concat([1])), step = Math.pow(10, Math.floor(Math.log10(top))), max;
      // 2, 4 or 10 times a power of ten: the middle line is always a whole number
      max = [1, 2, 4, 10].map(function (m) { return m * step; }).filter(function (v) { return v >= top && (v / 2) % 1 === 0; })[0];
      var n = vals.length, X = function (i) { return i / (n - 1) * 100; }, Y = function (v) { return 100 - v / max * 100; };
      var box = el("div", "lchart"), plot = el("div", "lplot"), NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
      [max, max / 2, 0].forEach(function (v) { var gl = el("div", "lgrid"); gl.style.top = Y(v) + "%"; gl.appendChild(el("span", "", String(Math.round(v * 10) / 10))); plot.appendChild(gl); });
      svg.setAttribute("viewBox", "0 0 100 100"); svg.setAttribute("preserveAspectRatio", "none"); svg.setAttribute("aria-hidden", "true");
      var pts = vals.map(function (v, i) { return X(i).toFixed(2) + "," + Y(v).toFixed(2); });
      [["larea", "M0,100 L" + pts.join(" L") + " L100,100 Z"], ["lline", "M" + pts.join(" L")]].forEach(function (a) {
        var path = document.createElementNS(NS, "path"); path.setAttribute("class", a[0]); path.setAttribute("d", a[1]); svg.appendChild(path);
      });
      plot.appendChild(svg);
      var cross = el("div", "lcross"), tip = el("div", "ltip"); cross.hidden = true; tip.hidden = true;
      plot.appendChild(cross);
      var dots = vals.map(function (v, i) {
        var d = new Date(at - (n - 1 - i) * 864e5), dot = el("button", "ldot" + (i === n - 1 ? " today" : "")), label = i === n - 1 ? "Vandaag" : d.toLocaleDateString("nl-BE", { weekday: "short", day: "numeric", month: "short" });
        dot.type = "button"; dot.style.left = X(i) + "%"; dot.style.top = Y(v) + "%";
        dot.setAttribute("aria-label", label + ": " + v + " nieuwe installaties");
        function on() {
          hoverDay = i;
          dots.forEach(function (o, k) { o.classList.toggle("on", k === i); });
          tip.textContent = ""; tip.appendChild(el("b", "", v.toLocaleString("nl-BE"))); tip.appendChild(el("span", "", (v === 1 ? "nieuwe installatie · " : "nieuwe installaties · ") + label));
          tip.style.left = X(i) + "%"; tip.style.top = Y(v) + "%"; tip.setAttribute("data-edge", i < 2 ? "l" : i > n - 3 ? "r" : "");
          cross.style.left = X(i) + "%"; cross.hidden = false; tip.hidden = false;
        }
        function off() { if (hoverDay === i) hoverDay = -1; dot.classList.remove("on"); cross.hidden = true; tip.hidden = true; }
        dot.addEventListener("mouseenter", on); dot.addEventListener("focus", on);
        dot.addEventListener("mouseleave", off); dot.addEventListener("blur", off);
        dot.on = on;
        plot.appendChild(dot);
        return dot;
      });
      plot.appendChild(tip);
      box.appendChild(plot);
      var xs = el("div", "lx");
      vals.forEach(function (v, i) {
        if ((i % 2 && i !== n - 1) || i === n - 2) return;   // the day before today would run into "vandaag"
        var d = new Date(at - (n - 1 - i) * 864e5), t = el("span", "", i === n - 1 ? "vandaag" : d.getDate() + "/" + (d.getMonth() + 1));
        t.style.left = X(i) + "%"; xs.appendChild(t);
      });
      box.appendChild(xs);
      // the 20-second refresh rebuilds the chart: the point you are on stays open
      if (hoverDay >= 0 && dots[hoverDay]) dots[hoverDay].on();
      return box;
    }

    /* ---------- Ctrl+K: jump to any student (every class), page or action ---------- */
    var palette = null, palIn = null, palList = null, palItems = [], palSel = 0, allStudents = null, pendingFilter = "";
    function openPalette() {
      if (!palette) {
        palette = el("div", "pal"); palette.hidden = true;
        var box = el("div", "palbox"), bar = el("div", "palbar");
        palIn = el("input"); palIn.type = "text"; palIn.placeholder = "Zoek een leerling (alle klassen), een pagina of een actie…"; palIn.setAttribute("aria-label", "Zoeken");
        bar.appendChild(icon("search", 18)); bar.appendChild(palIn); bar.appendChild(el("kbd", "", "Esc"));
        palList = el("div", "pallist"); palList.setAttribute("role", "listbox");
        box.appendChild(bar); box.appendChild(palList);
        box.appendChild(el("div", "palfoot", "↑ ↓ kiezen · Enter openen · Esc sluiten"));
        palette.appendChild(box); win.appendChild(palette);
        palette.addEventListener("mousedown", function (e) { if (e.target === palette) closePalette(); });
        palIn.addEventListener("input", function () { palSel = 0; paintPalette(); });
      }
      palette.hidden = false; palIn.value = ""; palSel = 0; paintPalette();
      setTimeout(function () { palIn.focus(); }, 0);
      if (!allStudents) ask({ type: "ssc:economyList" }).then(function (r) {
        allStudents = [];
        if (r && r.ok) Object.keys(r.items).forEach(function (id) { var it = r.items[id]; allStudents.push({ id: id, name: it.name || id, cls: it.cls || "", coins: it.unlimited ? "∞" : shown(it.coins) }); });
        if (!palette.hidden) paintPalette();
      });
    }
    function closePalette() { if (palette) palette.hidden = true; }
    function paletteItems(q) {
      var out = [];
      function hit(t) { return !q || t.toLowerCase().indexOf(q) !== -1; }
      PAGES.forEach(function (p, i) { if (hit(p.label + " " + p.group)) out.push({ ic: p.icon, t: p.label, s: "Pagina · toets " + (i + 1), run: function () { go(p.id); } }); });
      [["Overzicht vernieuwen", "refresh", function () { go("overview"); loadStats(true); }],
       ["Klas opnieuw laden", "refresh", function () { load(); }],
       ["Scannen op het munten-script", "alert", function () { go("penalties"); }],
       ["Nieuwe melding sturen", "bell", function () { go("notify"); }],
       ["Leerlingenlijst: sorteren en CSV-export", "file", function () { go("students"); }]].forEach(function (a) { if (hit(a[0])) out.push({ ic: a[1], t: a[0], s: "Actie", run: a[2] }); });
      Object.keys(classInfo).forEach(function (c) { if (q && hit("klas " + c)) out.push({ ic: "calendar", t: "Klas " + c, s: (classInfo[c].students || 0) + " leerlingen" + (classInfo[c].league ? " · league" : ""), run: function () { classIn.value = c; paintChips(); load(); } }); });
      if (q && allStudents) {
        allStudents.filter(function (x) { return hit(x.name + " " + x.id + " " + x.cls); }).slice(0, 30).forEach(function (x) {
          out.push({ ic: "users", t: x.name, s: (x.cls || "Klas onbekend") + " · " + x.coins + " munten · " + x.id, run: function () { openStudent(x); } });
        });
      } else if (q && !allStudents) out.push({ ic: "search", t: "Leerlingen laden…", s: "", run: function () {} });
      return out.slice(0, 60);
    }
    function paintPalette() {
      var q = palIn.value.trim().toLowerCase();
      palItems = paletteItems(q);
      palSel = Math.max(0, Math.min(palSel, palItems.length - 1));
      palList.textContent = "";
      if (!palItems.length) { palList.appendChild(el("div", "palempty", "Niets gevonden voor “" + palIn.value + "”.")); return; }
      palItems.forEach(function (it, i) {
        var r = el("button", "palit"); r.type = "button"; r.setAttribute("role", "option"); r.setAttribute("aria-selected", i === palSel ? "true" : "false");
        var ic = el("span", "ico"); ic.appendChild(icon(it.ic, 16)); r.appendChild(ic);
        var tx = el("span", "paltx"); tx.appendChild(el("b", "", it.t)); if (it.s) tx.appendChild(el("small", "", it.s)); r.appendChild(tx);
        r.appendChild(icon("arrow", 14));
        r.addEventListener("mousemove", function () { if (palSel !== i) { palSel = i; mark(); } });
        r.addEventListener("click", function () { choose(i); });
        palList.appendChild(r);
      });
    }
    function mark() { Array.prototype.forEach.call(palList.children, function (r, i) { r.setAttribute("aria-selected", i === palSel ? "true" : "false"); if (i === palSel) r.scrollIntoView({ block: "nearest" }); }); }
    function choose(i) { var it = palItems[i]; if (!it) return; closePalette(); it.run(); }
    function paletteKey(e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closePalette(); return; }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); palSel = (palSel + (e.key === "ArrowDown" ? 1 : -1) + palItems.length) % Math.max(1, palItems.length); mark(); return; }
      if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); choose(palSel); }
    }
    /** A student from the palette: their class is loaded and the list is filtered on them. */
    function openStudent(x) {
      var cls = x.cls && classInfo[x.cls] ? x.cls : "Klas onbekend";
      var was = classIn.value;
      if (was !== cls) { classIn.value = cls; if (classIn.value !== cls) { classIn.value = was; say("De klas van " + x.name + " staat niet in de lijst.", "err"); return; } }
      pendingFilter = x.name !== x.id ? x.name : x.id;
      page = "students";
      if (was !== cls || !data.loaded) { paintChips(); load(); } else render();
    }
    findBtn.addEventListener("click", openPalette);

    /* ---------- Overzicht (live) ---------- */
    var stats = null, statsErr = "", liveTimer = 0, shownNum = {}, firstNum = {}, reduceMotion = false, hoverDay = -1;
    try { reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { /* fine */ }
    var statsBusy = null;
    /** One request at a time (a slow connection must not pile up a new one every 20 seconds); `fresh` skips the 8 second share in background.js. */
    function loadStats(fresh) {
      if (statsBusy) return statsBusy;
      var done = function () { statsBusy = null; };
      statsBusy = ask({ type: "ssc:adminStats", fresh: fresh === true }).then(function (r) {
        if (r && r.ok) { stats = r; statsErr = ""; navBadge("penalties", r.users ? r.users.cheat : 0); }
        else statsErr = why(r);
        if (page === "overview") paintOverview();
      }).then(done, done);
      return statsBusy;
    }
    // every 20 seconds while the overview is open and the tab is visible
    liveTimer = setInterval(function () { if (page === "overview" && document.visibilityState === "visible" && host.isConnected) loadStats(); }, 20000);
    /** A number that counts up (or down) to its new value, so a change catches the eye. */
    function countTo(node, key, n) {
      var from = shownNum[key] === undefined ? 0 : shownNum[key];
      shownNum[key] = n;
      if (reduceMotion || from === n) { node.textContent = n.toLocaleString("nl-BE"); return; }
      if (from !== 0) node.parentNode.classList.add("bump");
      var t0 = performance.now();
      (function step(t) {
        var k = Math.min(1, (t - t0) / 700), e = 1 - Math.pow(1 - k, 3);
        node.textContent = Math.round(from + (n - from) * e).toLocaleString("nl-BE");
        if (k < 1 && node.isConnected) requestAnimationFrame(step);
      })(t0);
    }
    var ovBox = null;
    function pageOverview() {
      ovBox = el("div", "ov");
      body.appendChild(ovBox);
      paintOverview();
      if (!stats) loadStats();
    }
    function paintOverview() {
      if (!ovBox || !ovBox.isConnected) return;
      ovBox.textContent = "";
      var head = el("div", "livebar"), dot = el("span", "dot"), upd = el("span", "", stats ? "Live · bijgewerkt om " + new Date(stats.at).toLocaleTimeString("nl-BE") + " · elke 20 s" : statsErr ? "Niet geladen" : "Laden…");
      var again = el("button", "btn sm ghost"); again.type = "button"; again.appendChild(icon("refresh", 15)); again.appendChild(document.createTextNode("Nu vernieuwen"));
      again.addEventListener("click", function () { again.disabled = true; loadStats(true).then(function () { again.disabled = false; }); });
      head.appendChild(dot); head.appendChild(upd); head.appendChild(el("span", "sp")); head.appendChild(again);
      if (statsErr) head.setAttribute("data-err", "1");
      ovBox.appendChild(head);
      if (statsErr) ovBox.appendChild(el("p", "hint intro", "Laden mislukt: " + statsErr));
      if (!stats) {
        // placeholders while the first numbers come in, so the page does not look empty or stuck
        if (!statsErr) { var sk = el("div", "stats"); for (var q = 0; q < 8; q++) sk.appendChild(el("div", "skel")); ovBox.appendChild(sk); }
        return;
      }
      var ins = stats.installs, us = stats.users || {};
      function card(grid, key, label, n, sub, ic, onClick) {
        var c = el(onClick ? "button" : "div", "stat" + (onClick ? " click" : ""));
        if (onClick) { c.type = "button"; c.addEventListener("click", onClick); }
        var top = el("div", "slab"); top.appendChild(icon(ic, 16)); top.appendChild(el("span", "", label)); c.appendChild(top);
        var num = el("div", "snum"), line = el("div", "sline");
        if (n === null) num.textContent = "–"; else countTo(num, key, n);
        line.appendChild(num);
        if (n !== null && firstNum[key] === undefined) firstNum[key] = n;
        var dlt = n === null ? 0 : n - firstNum[key];
        if (dlt) { var ch = el("span", "delta" + (dlt < 0 ? " down" : ""), (dlt > 0 ? "▲ " : "▼ ") + Math.abs(dlt).toLocaleString("nl-BE")); ch.title = "sinds je Beheer opende"; line.appendChild(ch); }
        c.appendChild(line);
        if (sub) c.appendChild(el("div", "ssub", sub));
        grid.appendChild(c);
      }
      ovBox.appendChild(el("h2", "", "Installaties"));
      var g1 = el("div", "stats");
      if (ins) {
        card(g1, "i.total", "Installaties", ins.total, "ooit gemeld, ook wie weg is", "download");
        card(g1, "i.today", "Actief vandaag", ins.today, ins.total ? Math.round(ins.today / ins.total * 100) + "% van alle installaties" : "", "users");
        card(g1, "i.week", "Actief deze week", ins.week, ins.month + " in de laatste 30 dagen", "users");
        card(g1, "i.new", "Nieuw deze week", ins.newWeek, ins.newToday + " vandaag (echte installaties)", "chart");
      } else {
        card(g1, "i.total", "Installaties", null, "", "download");
        g1.appendChild(el("p", "hint", "De installatieteller is nog niet leesbaar (" + (stats.installsError || "geen data") + "). Zet de nieuwe regels uit database.rules.json (de tak installs) in Firebase; daarna tellen alle installaties vanaf versie 7.1.3 mee."));
      }
      ovBox.appendChild(g1);
      if (ins) {
        var charts = el("div", "charts");
        // new installs per day, the last 14 days
        var c1 = el("div", "chart"), sum = ins.perDay.reduce(function (a, b) { return a + b; }, 0);
        var head = el("div", "chead"); head.appendChild(el("b", "", "Nieuwe installaties per dag")); head.appendChild(el("span", "", sum.toLocaleString("nl-BE") + " in 14 dagen"));
        c1.appendChild(head); c1.appendChild(lineChart(ins.perDay, stats.at)); charts.appendChild(c1);
        // versions in use
        var c2 = el("div", "chart"), vers = Object.keys(ins.versions).sort(function (a, b) { return ins.versions[b] - ins.versions[a]; }).slice(0, 6);
        c2.appendChild(el("b", "", "Versies in gebruik"));
        vers.forEach(function (v) {
          var row = el("div", "vrow"), track = el("div", "vtrack"), fill = el("i"), pct = ins.total ? ins.versions[v] / ins.total : 0;
          fill.style.width = Math.max(2, Math.round(pct * 100)) + "%"; track.appendChild(fill);
          row.appendChild(el("span", "vname", v)); row.appendChild(track); row.appendChild(el("span", "vnum", ins.versions[v] + " · " + Math.round(pct * 100) + "%"));
          c2.appendChild(row);
        });
        if (!vers.length) c2.appendChild(el("p", "hint", "Nog geen installaties geteld."));
        charts.appendChild(c2);
        ovBox.appendChild(charts);
      }
      ovBox.appendChild(el("h2", "", "Leerlingen en klassen"));
      var g2 = el("div", "stats");
      card(g2, "u.total", "Leerlingen met munten", us.total || 0, (us.withCls || 0) + " met klas", "coin", function () { go("students"); });
      card(g2, "u.week", "Speelden deze week", us.week || 0, (us.today || 0) + " vandaag", "users");
      card(g2, "u.cls", "Klassen", us.classes || 0, (stats.leagues || 0) + " met een league", "calendar");
      card(g2, "u.cheat", "Munten-script", us.cheat || 0, us.cheat ? "bekijk ze bij Straffen" : "niets gevonden", "alert", us.cheat ? function () { go("penalties"); } : null);
      ovBox.appendChild(g2);
      ovBox.appendChild(el("h2", "", "Forum"));
      var g3 = el("div", "stats");
      card(g3, "f.lv", "Levels", stats.levels || 0, "gemaakt in Cube Dash", "trophy");
      card(g3, "f.th", "Thema's", stats.themes || 0, "door leerlingen", "chat");
      ovBox.appendChild(g3);
      ovBox.appendChild(el("p", "hint", "Installaties tellen één keer per dag mee met een anoniem seintje (versie en datum, geen naam of Smartschool-id). Wie het uitzet onder Instellingen > Privacy telt niet mee. Als nieuw telt alleen een echte installatie (Edge meldt het) vanaf versie 7.1.6; bestaande installaties die voor het eerst meelden tellen niet als nieuw, dus dit hoort ongeveer te kloppen met het Edge-dashboard. Een map opnieuw laden in Edge telt wel als nieuwe installatie. Leerlingen zijn wie munten heeft."));
    }

    /* ---------- Leerlingen ---------- */
    function pageStudents() {
      if (!data.loaded) { body.appendChild(el("p", "hint", "Druk op Laden om de klas op te halen.")); return; }
      var filter = el("input"); filter.type = "search"; filter.placeholder = "Filter op naam of id…"; filter.setAttribute("aria-label", "Filter leerlingen");
      body.appendChild(el("p", "hint intro", "Typ een nieuw aantal munten (tot 1 biljard) en druk op Enter of Opslaan, of gebruik ∞ voor oneindig. Klik op een kolomtitel om te sorteren."));
      var row = el("div", "row toolbar"); row.appendChild(filter); filter.style.width = "260px";
      var countLbl = el("span", "hint"), csv = el("button", "btn sm ghost"); csv.type = "button"; csv.appendChild(icon("file", 15)); csv.appendChild(document.createTextNode("Exporteer CSV"));
      csv.title = "De lijst als CSV-bestand (Excel) downloaden";
      row.appendChild(countLbl); row.appendChild(el("span", "sp")); row.appendChild(csv);
      body.appendChild(row);
      var panel = el("div", "panel"); panel.style.marginTop = "12px";
      var table = el("table"), head = el("tr"), sortKey = "name", sortDir = 1;
      [["Leerling", "name"], ["Munten", "coins"], ["Piek", "peak"], ["", ""]].forEach(function (t) {
        var th = el("th", t[1] ? "sortable" : "", t[0]);
        if (t[1]) {
          th.tabIndex = 0; th.setAttribute("data-k", t[1]);
          var by = function () { sortDir = sortKey === t[1] ? -sortDir : (t[1] === "name" ? 1 : -1); sortKey = t[1]; resort(); };
          th.addEventListener("click", by); th.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); by(); } });
        }
        head.appendChild(th);
      });
      table.appendChild(head);
      var rows = [];
      function resort() {
        rows.sort(function (a, b) {
          var x = a[sortKey], y = b[sortKey];
          return (sortKey === "name" ? String(x).localeCompare(String(y), "nl") : (x || 0) - (y || 0)) * sortDir;
        });
        rows.forEach(function (r) { table.appendChild(r.tr); });
        Array.prototype.forEach.call(head.children, function (th) { th.setAttribute("aria-sort", th.getAttribute("data-k") === sortKey ? (sortDir > 0 ? "ascending" : "descending") : "none"); });
      }
      function applyFilter() {
        var q = filter.value.trim().toLowerCase(), n = 0;
        rows.forEach(function (x) { var on = !q || x.text.indexOf(q) !== -1; x.tr.style.display = on ? "" : "none"; if (on) n++; });
        countLbl.textContent = n + (n === rows.length ? "" : " van " + rows.length) + " leerlingen";
      }
      csv.addEventListener("click", function () {
        var q = function (v) { v = String(v === undefined || v === null ? "" : v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;   // a name like =HYPERLINK(..) must stay text in Excel
          return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
        var lines = ["Naam;Id;Munten;Piek;Oneindig;Laatst gezien"].concat(rows.filter(function (r) { return r.tr.style.display !== "none"; }).map(function (r) {
          return [r.name, r.id, r.unlimited ? "" : r.coins, r.peak, r.unlimited ? "ja" : "nee", r.seen ? new Date(r.seen).toLocaleString("nl-BE") : ""].map(q).join(";");
        }));
        var a = document.createElement("a"), url = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
        a.href = url; a.download = "leerlingen-" + (classIn.value || "klas").replace(/[^A-Za-z0-9-]+/g, "_") + "-" + new Date().toISOString().slice(0, 10) + ".csv";
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        say("CSV gedownload (" + (lines.length - 1) + " leerlingen).", "ok");
      });
      sortedIds().forEach(function (id) {
        var m = data.members[id] || {};
        var tr = el("tr");
        var coinsCell = el("td", "", "..."), peakCell = el("td", "num", "..."), farmCell = el("span", "", ""), act = el("td", "act"), actBox = el("div", "acts"); act.appendChild(actBox);
        var whoCell = el("td", "who"); whoCell.appendChild(el("b", "", m.displayName || "Speler"));
        var sub = el("small", "", id + (m.lastUpdated ? " · gezien " + new Date(m.lastUpdated).toLocaleDateString("nl-BE") : "")); sub.appendChild(farmCell); whoCell.appendChild(sub); whoCell.title = (m.displayName || "Speler") + " · " + id;
        tr.appendChild(whoCell);
        tr.appendChild(coinsCell); tr.appendChild(peakCell); tr.appendChild(act);
        var rec = { tr: tr, id: id, name: String(m.displayName || "Speler"), text: String(m.displayName || "").toLowerCase() + " " + id.toLowerCase(), coins: 0, peak: 0, seen: m.lastUpdated || 0 };
        table.appendChild(tr); rows.push(rec);
        ask({ type: "ssc:stateGet", kind: "economy", userId: id }).then(function (r) {
          var cur = (r && r.ok && r.state) || null;
          if (cur) { rec.coins = cur.unlimited ? 1e16 : Number(cur.coins) || 0; rec.peak = Number(cur.peak) || 0; rec.unlimited = !!cur.unlimited; rec.cur = cur; if (sortKey !== "name") resort(); }
          peakCell.textContent = cur ? shown(cur.peak, cur.unlimited) : "-";
          if (!cur) { coinsCell.textContent = "geen data"; return; }
          coinsCell.textContent = "";
          var input = numberBox(cur.coins || 0); input.className = "coins";
          if (cur.unlimited) { input.value = ""; input.placeholder = "∞"; }
          var save = function () { saveCoins(id, input, peakCell, cur); };
          input.addEventListener("change", save);
          coinsCell.appendChild(input);
          var b = el("button", "btn sm", "Opslaan"); b.type = "button"; b.addEventListener("click", save); actBox.appendChild(b);
          var inf = el("button", "btn sm ghost", cur.unlimited ? "∞ uit" : "∞"); inf.type = "button";
          inf.title = cur.unlimited ? "Zet het aantal munten weer op 1000" : "Geef deze leerling oneindig veel munten";
          inf.addEventListener("click", function () { setUnlimited(id, input, peakCell, cur, inf, !cur.unlimited); });
          actBox.appendChild(inf);
        });
        ask({ type: "ssc:stateGet", kind: "farm", userId: id }).then(function (r) { var f = r && r.ok && r.state; farmCell.textContent = f ? " · boerderij level " + f.level : ""; });
      });
      panel.appendChild(table); body.appendChild(panel);
      filter.addEventListener("input", applyFilter);
      resort();
      if (pendingFilter) { filter.value = pendingFilter; pendingFilter = ""; }
      applyFilter();
      if (filter.value) { var hit = rows.filter(function (x) { return x.tr.style.display !== "none"; })[0]; if (hit) { hit.tr.classList.add("flash"); hit.tr.scrollIntoView({ block: "center" }); } }
    }

    function saveCoins(id, input, peakCell, cur) {
      var n = Math.floor(Number(input.value));
      if (input.value === "" && cur.unlimited) return;
      if (input.value === "" || !isFinite(n) || n < 0 || n > 1e15) { say("Geen geldig getal (0 tot 1.000.000.000.000.000, of gebruik de knop ∞).", "err"); input.value = cur.unlimited ? "" : String(cur.coins || 0); return; }
      if ((n === (cur.coins || 0) && !cur.unlimited) || input._busy) return;
      input._busy = true;
      var now = Date.now();
      var next = Object.assign({}, cur, { coins: n, peak: n, updatedAt: now, adminSetAt: now, unlimited: 0 });
      say("Opslaan...");
      ask({ type: "ssc:stateSave", kind: "economy", userId: id, state: next, keepOwner: true }).then(function (r) {
        input._busy = false;
        if (r && r.ok) { cur.coins = n; cur.peak = next.peak; cur.adminSetAt = now; cur.unlimited = 0; peakCell.textContent = shown(next.peak, 0); say("Opgeslagen: " + memberName(id) + " heeft nu " + n + " munten.", "ok"); }
        else { input.value = cur.unlimited ? "" : String(cur.coins || 0); say(why(r), "err"); }
      });
    }

    /** Oneindig veel munten aan of uit voor een leerling (de leerling ziet "∞" en geeft niets meer uit). */
    function setUnlimited(id, input, peakCell, cur, button, on) {
      if (input._busy) return;
      input._busy = true;
      var now = Date.now();
      var next = Object.assign({}, cur, on ? { coins: 1e15, peak: 1e15, unlimited: 1 } : { coins: 1000, peak: 1000, unlimited: 0 }, { updatedAt: now, adminSetAt: now });
      say("Opslaan...");
      ask({ type: "ssc:stateSave", kind: "economy", userId: id, state: next, keepOwner: true }).then(function (r) {
        input._busy = false;
        if (r && r.ok) {
          cur.coins = next.coins; cur.peak = next.peak; cur.unlimited = next.unlimited; cur.adminSetAt = now; peakCell.textContent = shown(next.peak, next.unlimited);
          input.value = on ? "" : String(next.coins); input.placeholder = on ? "∞" : "";
          button.textContent = on ? "∞ uit" : "∞";
          say(memberName(id) + (on ? " heeft nu oneindig veel munten." : " heeft weer 1000 munten."), "ok");
        } else say(why(r), "err");
      });
    }

    /* ---------- Straffen ---------- */
    /* tamper:start */
    /**
     * The coin script: it calls window.sscHubEconomy.give from the console and fills a balance up to 1e300 in one go.
     * Version 7.1.0 and later mark that in the record (cheatAt, cheatSum). Older versions leave a peak no game reaches (the script's
     * 1e300 is stored as 1e15), but only on a balance you never set yourself: coins you gave raise the peak too. Unlimited balances are never flagged. Returns the reason, or "" when the balance is clean.
     */
    var SCRIPT_PEAK = 1e12;
    function bigNum(n) { n = Number(n) || 0; return n < 1e9 ? Math.floor(n).toLocaleString("nl-BE") : n.toExponential(2).replace("e+", "e"); }
    function tamper(rec) {
      if (!rec || rec.unlimited) return "";
      if (Number(rec.cheatAt) > 0) return "munten-script gebruikt op " + new Date(Number(rec.cheatAt)).toLocaleString("nl-BE") + ": " + bigNum(rec.cheatSum) + " munten in één minuut";
      if (Number(rec.adminSetAt) > 0) return "";   // you gave or set these coins yourself: a high peak is expected
      var p = Number(rec.peak) || 0;
      return p >= SCRIPT_PEAK ? "piek van " + bigNum(p) + " munten: zoveel geeft geen enkel spel, dat komt van het munten-script" : "";
    }
    /* tamper:end */

    function pagePenalties() {
      if (!data.loaded) { body.appendChild(el("p", "hint", "Druk op Laden om de klas op te halen.")); return; }
      body.appendChild(el("p", "hint intro", "Scan zoekt alleen naar het munten-script (vanuit de console munten bijgeven). Vanaf versie 7.1.0 markeert de extensie het zelf; bij oudere versies verraadt een onmogelijk hoge piek het. Er gebeurt niets automatisch: jij kiest per leerling."));
      var row = el("div", "row"), scan = el("button", "btn", "Scan nu"); scan.type = "button"; row.appendChild(scan); body.appendChild(row);
      var out = el("div"); out.style.marginTop = "12px"; body.appendChild(out);

      var pen = Object.keys(data.penalties || {});
      if (pen.length) {
        body.appendChild(el("h2", "", "Huidige strafpunten"));
        var pp = el("div", "panel");
        pen.forEach(function (id) {
          var r = el("div", "hit"), v = data.penalties[id] || {}, info = el("div");
          info.appendChild(el("b", "", memberName(id))); info.appendChild(el("span", "why", "\u2212" + v.points + " punten" + (v.reason ? " · " + v.reason : "")));
          r.appendChild(info);
          var b = el("button", "btn ghost sm", "Intrekken"); b.type = "button";
          b.addEventListener("click", function () {
            ask({ type: "ssc:adminPenalty", className: classIn.value.trim(), userId: id, points: 0 }).then(function (x) {
              if (x && x.ok) { delete data.penalties[id]; say("Straf ingetrokken.", "ok"); render(); } else say(why(x), "err");
            });
          });
          var acts = el("div", "acts"); acts.appendChild(b); r.appendChild(acts); pp.appendChild(r);
        });
        body.appendChild(pp);
      }

      /** Coins to 0 and the mark cleared (the student's device takes it over: newer adminSetAt). */
      function zero(id, b, tail) {
        b.disabled = true; tail.textContent = "Bezig...";
        ask({ type: "ssc:stateGet", kind: "economy", userId: id }).then(function (g) {
          var cur = g && g.ok && g.state;
          if (!cur) { tail.textContent = "Niet gevonden."; b.disabled = false; return; }
          var now = Date.now();
          return ask({ type: "ssc:stateSave", kind: "economy", userId: id, state: Object.assign({}, cur, { coins: 0, peak: 0, cheatAt: 0, cheatSum: 0, updatedAt: now, adminSetAt: now, unlimited: 0 }), keepOwner: true }).then(function (x) {
            tail.textContent = x && x.ok ? "Munten op 0 gezet." : "Mislukt: " + why(x);
            if (!(x && x.ok)) b.disabled = false;
          });
        });
      }

      scan.addEventListener("click", function () {
        if (scan.disabled) return;
        scan.disabled = true; out.textContent = ""; say("Scannen...");
        ask({ type: "ssc:economyList" }).then(function (r) {
          scan.disabled = false;
          if (!r || !r.ok) { say(why(r) + " (alleen de beheerder mag alle saldo's lezen)", "err"); return; }
          var ids = Object.keys(r.items), caught = ids.filter(function (id) { return tamper(r.items[id]); });
          say(ids.length + " saldo's bekeken, " + caught.length + " met het munten-script.", caught.length ? "err" : "ok");
          if (!caught.length) { out.appendChild(el("p", "", "Niemand heeft het munten-script gebruikt.")); return; }
          var panel = el("div", "panel"); out.appendChild(panel);
          caught.forEach(function (id) {
            var rec = r.items[id], line = el("div", "hit"), inClass = !!data.league && !!data.members[id], info = el("div"), acts = el("div", "acts");
            var who = inClass ? memberName(id) : (rec.name ? rec.name + (rec.cls ? " (" + rec.cls + ")" : "") : id);
            info.appendChild(el("b", "", who));
            var why2 = tamper(rec);
            info.appendChild(el("span", "why", (inClass ? "Klas" : "Buiten de klas") + " · " + why2 + ". Saldo nu " + bigNum(rec.coins) + "."));
            line.appendChild(info); line.appendChild(acts);
            var tail = el("div", "done");
            if (inClass) {
              var pts = numberBox(3, 100), b = el("button", "btn warn sm", "Strafpunten geven"); b.type = "button";
              b.addEventListener("click", function () {
                var n = Math.floor(Number(pts.value));
                if (!(n >= 1 && n <= 100)) { say("Strafpunten: 1 tot 100.", "err"); return; }
                ask({ type: "ssc:adminPenalty", className: classIn.value.trim(), userId: id, points: n, reason: "munten-script" }).then(function (x) {
                  if (x && x.ok) { data.penalties[id] = { points: n, reason: "munten-script" }; b.disabled = true; tail.textContent = "\u2212" + n + " in het klassement"; say("Strafpunten gegeven aan " + memberName(id) + ".", "ok"); } else say(why(x), "err");
                });
              });
              acts.appendChild(pts); acts.appendChild(b);
            }
            var z = el("button", "btn ghost sm", "Munten op 0"); z.type = "button";
            z.addEventListener("click", function () { zero(id, z, tail); });
            acts.appendChild(z);
            line.appendChild(tail); panel.appendChild(line);
          });
        });
      });
    }

    /* ---------- Wedstrijden ---------- */
    function pageMatches() {
      if (!data.loaded) { body.appendChild(el("p", "hint", "Druk op Laden om de klas op te halen.")); return; }
      body.appendChild(el("p", "hint", "Typ de nieuwe scores (0 tot 11, samen maximaal 11) en druk op Enter, klik weg of druk op Opslaan."));
      var weeks = Object.keys(data.matches).sort().reverse();
      if (!weeks.length) body.appendChild(el("p", "", "Nog geen uitslagen."));
      weeks.forEach(function (weekId) {
        var wk = data.matches[weekId] || {};
        body.appendChild(el("h2", "", "Weekend " + weekId + (wk.bye ? " (vrij: " + memberName(wk.bye) + ")" : "")));
        var panel = el("div", "panel");
        Object.keys(wk.matches || {}).sort().forEach(function (key) {
          var m = wk.matches[key], r = el("div", "match");
          var in1 = numberBox(m.score1, 11), in2 = numberBox(m.score2, 11);
          var save = function () { saveMatch(weekId, key, m, in1, in2); };
          in1.addEventListener("change", save); in2.addEventListener("change", save);
          var nm1 = el("span", "nm", memberName(m.user1)), nm2 = el("span", "nm", memberName(m.user2));
          nm1.style.textAlign = "right";
          var b = el("button", "btn sm", "Opslaan"); b.type = "button"; b.addEventListener("click", save);
          [nm1, in1, el("span", "", "-"), in2, nm2, b].forEach(function (n) { r.appendChild(n); });
          panel.appendChild(r);
        });
        body.appendChild(panel);
      });
    }

    function saveMatch(weekId, key, m, in1, in2) {
      var a = Math.floor(Number(in1.value)), b = Math.floor(Number(in2.value));
      if (in1.value === "" || in2.value === "" || !isFinite(a) || !isFinite(b) || a < 0 || b < 0 || a > 11 || b > 11 || a + b > 11) {
        say("Ongeldige score (0 tot 11, samen maximaal 11).", "err"); in1.value = String(m.score1); in2.value = String(m.score2); return;
      }
      if ((a === m.score1 && b === m.score2) || in1._busy) return;
      in1._busy = true; say("Opslaan...");
      ask({ type: "ssc:adminSetMatch", className: classIn.value.trim(), weekId: weekId, key: key, score1: a, score2: b }).then(function (r) {
        in1._busy = false;
        if (r && r.ok) { m.score1 = a; m.score2 = b; say("Uitslag opgeslagen.", "ok"); }
        else { in1.value = String(m.score1); in2.value = String(m.score2); say(why(r), "err"); }
      });
    }

    /* ---------- Meldingen ---------- */
    var draft = { title: "", text: "", mode: "all", picked: {} };
    var sent = null;

    function pageNotify() {
      body.appendChild(el("p", "hint", "Een melding verschijnt als popup bij de ontvangers, zodra ze Smartschool openen of verversen. Alleen platte tekst."));
      var f1 = el("div", "field"); f1.appendChild(el("label", "", "Titel"));
      var t = el("input"); t.type = "text"; t.maxLength = 80; t.value = draft.title; t.placeholder = "Bijvoorbeeld: Nieuwe update";
      f1.appendChild(t); body.appendChild(f1);
      var f2 = el("div", "field"); f2.appendChild(el("label", "", "Bericht"));
      var ta = el("textarea"); ta.maxLength = 600; ta.value = draft.text; ta.placeholder = "Schrijf je melding...";
      var cnt = el("div", "count", ta.value.length + " / 600");
      f2.appendChild(ta); f2.appendChild(cnt); body.appendChild(f2);
      t.addEventListener("input", function () { draft.title = t.value; });
      ta.addEventListener("input", function () { draft.text = ta.value; cnt.textContent = ta.value.length + " / 600"; });

      var f3 = el("div", "field"); f3.appendChild(el("label", "", "Ontvangers"));
      var seg = el("div", "seg"), bAll = el("button", "", "Iedereen"), bSel = el("button", "", "Geselecteerde leerlingen");
      bAll.type = bSel.type = "button"; seg.appendChild(bAll); seg.appendChild(bSel); f3.appendChild(seg);
      var pickBox = el("div"); f3.appendChild(pickBox); body.appendChild(f3);
      function paintMode() {
        bAll.setAttribute("aria-pressed", String(draft.mode === "all")); bSel.setAttribute("aria-pressed", String(draft.mode === "sel"));
        pickBox.textContent = "";
        if (draft.mode !== "sel") { pickBox.appendChild(el("p", "hint", "Alle gebruikers van de extensie krijgen de melding.")); return; }
        if (!data.loaded) { pickBox.appendChild(el("p", "hint", "Druk eerst op Laden om de klas op te halen.")); return; }
        var tools = el("div", "row"), search = el("input"); search.type = "search"; search.placeholder = "Zoek...";
        var all = el("button", "btn ghost sm", "Alles"), none = el("button", "btn ghost sm", "Niets"), n = el("span", "hint");
        all.type = none.type = "button";
        [search, all, none, n].forEach(function (x) { tools.appendChild(x); }); pickBox.appendChild(tools);
        var list = el("div", "pick"); list.style.marginTop = "8px"; pickBox.appendChild(list);
        var items = [];
        function count() { n.textContent = Object.keys(draft.picked).length + " geselecteerd"; }
        sortedIds().forEach(function (id) {
          var lab = el("label"), cb = el("input"); cb.type = "checkbox"; cb.checked = !!draft.picked[id];
          cb.addEventListener("change", function () { if (cb.checked) draft.picked[id] = true; else delete draft.picked[id]; count(); });
          lab.appendChild(cb); lab.appendChild(el("span", "", memberName(id))); lab.appendChild(el("span", "hint", id));
          list.appendChild(lab); items.push({ id: id, lab: lab, cb: cb, text: (memberName(id) + " " + id).toLowerCase() });
        });
        search.addEventListener("input", function () { var q = search.value.trim().toLowerCase(); items.forEach(function (x) { x.lab.style.display = !q || x.text.indexOf(q) !== -1 ? "" : "none"; }); });
        all.addEventListener("click", function () { items.forEach(function (x) { if (x.lab.style.display !== "none") { x.cb.checked = true; draft.picked[x.id] = true; } }); count(); });
        none.addEventListener("click", function () { draft.picked = {}; items.forEach(function (x) { x.cb.checked = false; }); count(); });
        count();
      }
      bAll.addEventListener("click", function () { draft.mode = "all"; paintMode(); });
      bSel.addEventListener("click", function () { draft.mode = "sel"; paintMode(); });
      paintMode();

      var actions = el("div", "row");
      var preview = el("button", "btn ghost", "Voorbeeld"), send = el("button", "btn", "Verstuur melding");
      preview.type = send.type = "button";
      actions.appendChild(preview); actions.appendChild(send); body.appendChild(actions);

      preview.addEventListener("click", function () {
        if (!draft.title.trim() || !draft.text.trim()) { say("Vul een titel en een bericht in.", "err"); return; }
        if (typeof window.sscLoadModule !== "function") return;
        window.sscLoadModule("announce").then(function () {
          window.sscAnnounceShow([{ id: "preview", title: draft.title.trim(), body: draft.text.trim(), createdAt: Date.now() }], function () {});
        }, function () { say("De popup kon niet geladen worden.", "err"); });
      });

      var armed = false;
      send.addEventListener("click", function () {
        var ids = Object.keys(draft.picked);
        if (!draft.title.trim() || !draft.text.trim()) { say("Vul een titel en een bericht in.", "err"); return; }
        if (draft.mode === "sel" && !ids.length) { say("Kies minstens één leerling of kies Iedereen.", "err"); return; }
        if (!armed) {
          armed = true;
          send.textContent = draft.mode === "all" ? "Zeker? Naar iedereen versturen" : "Zeker? Naar " + ids.length + " leerling(en) versturen";
          send.classList.add("warn");
          setTimeout(function () { armed = false; send.textContent = "Verstuur melding"; send.classList.remove("warn"); }, 5000);
          return;
        }
        send.disabled = true; say("Versturen...");
        ask({ type: "ssc:announceSend", title: draft.title.trim(), body: draft.text.trim(), toAll: draft.mode === "all", toIds: draft.mode === "all" ? [] : ids }).then(function (r) {
          if (r && r.ok) { draft.title = ""; draft.text = ""; draft.picked = {}; say("Melding verstuurd.", "ok"); sent = null; render(); }
          else { send.disabled = false; armed = false; send.textContent = "Verstuur melding"; send.classList.remove("warn"); say(why(r), "err"); }
        });
      });

      var h2 = el("h2", "", "Verstuurde meldingen "); var refresh = el("button", "btn ghost sm", "Vernieuwen"); refresh.type = "button"; h2.appendChild(refresh); body.appendChild(h2);
      refresh.addEventListener("click", function () { sent = null; paintSent(); loadSent(); });
      var listEl = el("div", "panel"); body.appendChild(listEl);
      function paintSent() {
        listEl.textContent = "";
        if (!sent) { listEl.appendChild(el("p", "hint", "Laden...")); return; }
        if (!sent.length) { listEl.appendChild(el("p", "hint", "Nog niets verstuurd.")); return; }
        sent.forEach(function (it) {
          var r = el("div", "sent"), tx = el("div", "t");
          tx.appendChild(el("b", "", it.title));
          tx.appendChild(el("span", "", new Date(it.createdAt).toLocaleString("nl-BE") + " · " + (it.toAll ? "iedereen" : (it.toIds || []).map(memberName).join(", "))));
          tx.appendChild(el("p", "", it.body));
          var seen = it.seen || {};
          var who = it.toAll ? sortedIds().concat(Object.keys(seen).filter(function (x) { return !data.members[x]; })) : (it.toIds || []);
          var got = who.filter(function (x) { return seen[x]; }).length;
          var det = el("details"); det.style.marginTop = "6px";
          det.appendChild(el("summary", "", "Ontvangen: " + got + (it.toAll ? " (van " + sortedIds().length + " in de klas + anderen)" : " van " + who.length)));
          who.forEach(function (x) {
            var li = el("div", "hint", memberName(x) + (seen[x] ? " — ontvangen " + new Date(seen[x]).toLocaleString("nl-BE") : " — nog niet ontvangen"));
            if (seen[x]) li.style.opacity = "1";
            det.appendChild(li);
          });
          tx.appendChild(det);
          var del = el("button", "btn ghost sm", "Intrekken"); del.type = "button";
          var arm = false;
          del.addEventListener("click", function () {
            if (!arm) { arm = true; del.textContent = "Zeker?"; del.classList.add("warn"); setTimeout(function () { arm = false; del.textContent = "Intrekken"; del.classList.remove("warn"); }, 4000); return; }
            ask({ type: "ssc:announceDelete", id: it.id }).then(function (res) {
              if (res && res.ok) { sent = sent.filter(function (x) { return x.id !== it.id; }); say("Melding ingetrokken.", "ok"); paintSent(); }
              else say(why(res), "err");
            });
          });
          r.appendChild(tx); r.appendChild(del); listEl.appendChild(r);
        });
      }
      function loadSent() {
        ask({ type: "ssc:announceList" }).then(function (r) {
          sent = r && r.ok ? r.items : [];
          if (page === "notify") paintSent();
        });
      }
      paintSent();
      if (!sent) loadSent();
    }

    /* ---------- Info ---------- */
    function pageInfo() {
      body.appendChild(el("h2", "", "Jouw database-id"));
      var p = el("p"); p.appendChild(el("code", "", data.uid || "nog niet beschikbaar"));
      body.appendChild(p);
      body.appendChild(el("h2", "", "Zo mag je aanpassen en versturen"));
      var ol = el("ol");
      ["Open de Firebase-console van het project, onder Realtime Database.",
        "Maak onder het hoofdknooppunt een knooppunt admins en zet daaronder jouw id hierboven met de waarde true.",
        "Deploy de bijgewerkte database.rules.json (die laat alleen admins meldingen versturen en scores aanpassen).",
        "Druk op Laden: aanpassingen worden nu opgeslagen."].forEach(function (s) { ol.appendChild(el("li", "", s)); });
      body.appendChild(ol);
      body.appendChild(el("p", "hint", "Deze knop en dit bord zijn alleen de interface. Of een aanpassing of melding doorgaat, beslist de database."));

      body.appendChild(el("h2", "", "Leerling kan geen munten meer opslaan?"));
      body.appendChild(el("p", "", "Het saldo van een leerling hoort bij de browser waarmee die voor het eerst opsloeg. Wisselt de leerling van browser of installeert de extensie opnieuw, dan kan de nieuwe browser het saldo niet meer wijzigen. Typ hier het Id van de leerling (staat in de tabel bij Leerlingen) en druk op Vrijgeven: de eerstvolgende browser die opslaat, wordt dan weer de eigenaar. De munten blijven gelijk."));
      var row = el("div", "row"), idIn = el("input"); idIn.type = "text"; idIn.placeholder = "Id, bijvoorbeeld 4005_14660_0";
      var go = el("button", "btn", "Vrijgeven"); go.type = "button";
      go.addEventListener("click", function () {
        var id = idIn.value.trim();
        if (!id) { say("Typ eerst een Id.", "err"); return; }
        ask({ type: "ssc:stateGet", kind: "economy", userId: id }).then(function (r) {
          if (!r || !r.ok || !r.state) { say("Geen munten gevonden voor dat Id.", "err"); return; }
          return ask({ type: "ssc:stateSave", kind: "economy", userId: id, state: Object.assign({}, r.state, { authUid: "" }), keepOwner: true }).then(function (r2) {
            if (r2 && r2.ok) say("Vrijgegeven: de volgende browser van " + id + " die opslaat, wordt de eigenaar.", "ok"); else say(why(r2), "err");
          });
        });
      });
      row.appendChild(idIn); row.appendChild(go); body.appendChild(row);
    }

    render();
    load();
  }

  window.sscAdminOpen = open;
})();
