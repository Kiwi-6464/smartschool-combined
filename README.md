<p align="center"><img src="assets/screenshots/hero.png" alt="Smartschool Combined on a monitor and a laptop"></p>

<h1 align="center">Smartschool Combined</h1>

<p align="center">
  Smartschool, but better: themes, a hub with games, Ultimate Team cards built from your grades, a class league, chess and more.<br>
  <b>Free for Microsoft Edge.</b>
</p>

<p align="center">
  <a href="https://microsoftedge.microsoft.com/addons/detail/smartschool-combined/lihijfpblolldifpiokeaohbdfcnmdhe"><b>Get it on Edge Add-ons</b></a>
  &nbsp;·&nbsp; <a href="https://kiwi-6464.github.io/">Demo site</a>
  &nbsp;·&nbsp; <a href="CHANGELOG.md">Changelog</a>
  &nbsp;·&nbsp; <a href="https://ko-fi.com/smartschoolcombined">Support on Ko-fi</a>
</p>

<p align="center">
  <b>Like it? Support development.</b><br><br>
  <a href="https://ko-fi.com/smartschoolcombined"><img src="https://img.shields.io/badge/Ko--fi-Buy%20me%20a%20coffee-FF5E5B?style=for-the-badge&logo=kofi&logoColor=white" alt="Support via Ko-fi"></a>
  <a href="https://paypal.me/smartschoolcombined"><img src="https://img.shields.io/badge/PayPal-Donate-00457C?style=for-the-badge&logo=paypal&logoColor=white" alt="Donate via PayPal"></a>
</p>

---

**Smartschool, but better.** Smartschool Combined is a browser extension that makes Smartschool look better and adds games on top. Everything runs in your own browser, on the Smartschool page itself. No extra account is needed.

### 1. Customise the look
- A redesigned glass-style login page, keeping the Microsoft button and the other sign-in options.
- An optional transparent top bar.
- Widgets and notes on the start page.

<p align="center"><img src="assets/screenshots/home.webp" alt="Start page with widgets: planner, average, tasks, notes and holiday countdown" width="700"></p>

<p align="center"><img src="assets/screenshots/login.webp" alt="Redesigned login page" width="560"></p>

### 2. Pick your own style
- Themes and live wallpapers: dark, light, mountains, Japan, cars, space and more.
- Or make a custom theme with your own image.

<p align="center"><img src="assets/screenshots/settings.webp" alt="Themes and look" width="560"></p>

### 3. Everything in one place: the Hub
One screen with a list of options (Arcade, School, Stadion, Boerderij, Schaken and, for one class, Rekentoestel), opened from the "Hub" button in the top bar. Each option is explained further below.
- **Arcade**: a game hall with coins.
- **Stadium**: your Ultimate Team (and the class league, for the classes it is open to).
- **Farm**: build your own farm.
- **School**: a shortcut to your grades and evaluations.
- **Chess**: play six bots with a clock and post-game analysis, or two players on one screen.
- **Calculator**: send programs to your TI-84 over USB. It only exists for the one class it was made for: other users never see it, and chess then takes its place.

<p align="center"><img src="assets/screenshots/hub.webp" alt="The Islands hub" width="700"></p>

### 4. Unbox your points
- Every new grade opens like a pack: first the reveal animation.
- Then your card appears with a walkout animation.
- Percentages sit next to the grades in the grid.

<p align="center"><img src="assets/screenshots/walkout.webp" alt="Walkout animation of your card" width="560"></p>

### 5. Build your own team with your points
- Your grades become player cards: every subject is a card with a rating.
- Pick a formation and open packs.

<p align="center"><img src="assets/screenshots/team.webp" alt="Ultimate Team" width="560"></p>

### 6. Play against your class
- Play your classmates every weekend in the class league. The league is only open to some classes; for everyone else the Competition tab simply does not exist.

<p align="center"><img src="assets/screenshots/league.webp" alt="Class league" width="560"></p>

### 7. Play games for coins
- In the arcade: Snake, 2048, Mines, Plinko, Roulette and Blackjack, with coins and high scores.

<p align="center"><img src="assets/screenshots/arcade.webp" alt="Arcade" width="560"></p>

### 8. Build your own farm with your coins
- Plant, harvest, bake and deliver orders.

<p align="center"><img src="assets/screenshots/farm.webp" alt="Farm" width="560"></p>

### 9. Extra coins: solve puzzles
- Turn the pipes until one track runs from arrow to arrow. That gives 100 coins.
- Now and then a logic puzzle shows up too.

<p align="center"><img src="assets/screenshots/puzzle.webp" alt="Pipe puzzle" width="560"></p>

### Install

**Easy (recommended):** install from [Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/smartschool-combined/lihijfpblolldifpiokeaohbdfcnmdhe).

**Manual (for developers):**
1. Download this repository (green **Code** button, then **Download ZIP**) and unzip it.
2. Open `edge://extensions` in Edge (or `chrome://extensions` in Chrome).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and pick the unzipped folder (the one with `manifest.json`).
5. Open Smartschool and reload the page.

Note: this source includes the theme wallpapers (see `NOTICE.md` for their sources and the open licence questions), but not the sound effects, the Arcade card pictures or any Firebase keys. The league only works with your own Firebase project (see below). The Edge Add-ons version has everything.

### Privacy

- Your grades and settings stay in your browser (`chrome.storage`).
- The class league, the shared calculator programs, your coins and your farm also use a server (Firebase Realtime Database, anonymous sign-in).
- The weather widget sends the city you typed to Open-Meteo, and only then.
- Full details: [PRIVACY.md](PRIVACY.md) (also as [privacy-policy.html](privacy-policy.html)).
- If you join the league, your name, team and cards are stored there. A card shows a subject and a rating based on your grade, and classmates in the league can see it. Do not join if you do not want that.
- No tracking, no ads.

---

## Build it yourself (fork)

Plain JavaScript, Manifest V3, no build step and no external libraries. The UI lives in a shadow DOM so Smartschool's own CSS cannot break it.

To run the league on your own backend:
1. Create a Firebase project with a **Realtime Database** and turn on **Anonymous** sign-in.
2. Copy `firebase-config.example.js` to `firebase-config.js` and fill in your values. `firebase-config.js` is git-ignored, never commit it.
3. Put your `databaseURL` in `host_permissions` in `manifest.json`.
4. Deploy `database.rules.json` and replace `YOUR_SMARTSCHOOL_USER_ID` with the Smartschool user id that may manage calculator programs.

Without `firebase-config.js` the extension falls back to the example file: everything works except the online parts.

Tests: `node tests/chess-perft.js` and `node tests/chess-bot.js`.

## Credits

- [Smartschool++](https://github.com/sprksoft/smpp) by sprksoft: the settings window, top-bar icons and theme approach are based on it.
- [CijferReveal](https://github.com/js664/CijferReveal) by js664: the card tilt, glare and flip effects of the grade reveal. Licensed under PolyForm Noncommercial 1.0.0.
- Design inspiration (no code copied): [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/), [apple-ui-design](https://github.com/Tamoza4/apple-ui-design), [liquid-glass-component-kit](https://github.com/h0rhay/liquid-glass-component-kit), [glass-aurora-ui](https://github.com/IntMainJhy/glass-aurora-ui), [WindElements](https://github.com/muhammad-fiaz/WindElements), [typeui](https://github.com/bergside/typeui) and [SmarterSmartchool](https://github.com/EbbDrop/SmarterSmartchool).
- 3D island art (no longer used by the current version, the files are only still in this repository): models from [Poly Pizza](https://poly.pizza) under CC BY 3.0, see [assets/islands/CREDITS.md](assets/islands/CREDITS.md).
- Farm art: [Kenney](https://kenney.nl) (CC0), see [farm/CREDITS.txt](farm/CREDITS.txt).

## Disclaimer

Smartschool Combined is an unofficial, independent project. It is not affiliated with, authorised, sponsored or endorsed by Smartschool or its owner. "Smartschool" is a trademark of its owner and is used here only to say which website the extension works with. The extension changes how pages look in your own browser; it does not bypass any login or access control and does not give access to anything you could not already see. It is provided "as is", without warranty (see `LICENSE`). Grades shown are copied from your own Smartschool page, so always check important results on Smartschool itself. The games use virtual coins only; nothing has real-world value. Credits and third-party licences: see `NOTICE.md`.

## Support

<p align="center"><img src="assets/screenshots/welcome.webp" alt="Welcome window with support buttons" width="560"></p>

Smartschool Combined is and stays free, with no paywall. If you want to support development, you can buy me a coffee on [Ko-fi](https://ko-fi.com/smartschoolcombined) or via [PayPal](https://paypal.me/smartschoolcombined).

## License

The original code is MIT licensed, see [LICENSE](LICENSE). Parts based on other projects keep their own terms, see [NOTICE.md](NOTICE.md). Because of the CijferReveal parts, this project as a whole may **not** be used commercially.

Developer notes for a Rust/Wasm port: [HANDOVER-RUST.md](HANDOVER-RUST.md) (read the `firebase-config.js` warning first).
