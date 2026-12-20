# Hatchlings: notes for Claude

Michael Hatch's collection of little puzzle and game helper apps, and the front page for his other work: his games (tagged `games`) and MinnieMax (tagged `minniemax`, like the games that use it) sit in the same grid of tiles, and the design system has a line in the footer. His games, Cornered, Hardest Mastermind, Hardest Wordle, RPG Battle Card Game and Shardkeepers, are Hatchlings apps too (`apps/cornered/`, `apps/hardest-mastermind/`, `apps/hardest-wordle/`, `apps/rpg-battle-card-game/`, `apps/shardkeepers/`), built on the games plugin (`design/hatchlings-games.css` and `.js`, documented in section 9 of `design/README.md`); Cornered, RPG Battle Card Game and Shardkeepers also have standalone repos, which are left as they are. Live at https://bracketdash.github.io/hatchlings/ (GitHub Pages, served straight from `main` of bracketdash/hatchlings), so a push to `main` publishes.

The standards are written down in this repo. This file is the short version; the full rules are in:

- `README.md`: layout, tests, how to add an app, the tags
- `design/README.md`: the design system (tokens, components, large screens, thumbnails, the checklist in section 8). The specimen page is `design/index.html`.
- `logic/README.md` and `words/README.md`: shared code and word lists, and which apps use what
- `tests/README.md`: the test runner and the two test kits, with examples
- each `apps/<name>/README.md`: what the app does and how it works

## Ground rules

- Plain HTML, CSS and JS. No build step, no npm packages, no frameworks. Every page must work opened straight from disk (`file://`), so all links are relative (`../../design/hatchlings.css`, `../../index.html`).
- Don't copy shared code into an app. Use `design/`, `words/` and `logic/`; if a second app needs something one app has, move it into one of those (with a test in `tests/logic/` or `tests/words/`, and a row in that folder's README table). Already shared: board neighbors, arrow keys and lines of N in a row (`HLGrid`), dice odds and rolls (`HLDice`), combinations and orderings (`HLCombos`), shuffling, "another random puzzle" and seeded randomness (`HLRandom`), saving and undo (`HLStore`), code scoring (`HLCodes`), word tries, word costs and letter frequencies (`HLWords`).
- Before writing any helper in an app, read the tables in `logic/README.md` and `words/README.md`. Before finishing, run `npm test`: its `tests/shared.test.js` fails if a "Used by" column is out of date, a shared function has no test, or an app does by hand what a helper does (reads `localStorage`, picks with `Math.random() *`, writes its own shuffle, neighbors, permutations or trie), or an app has no How to play (or About) window. Fix what it says rather than loosening it. When you move something into `logic/` or `words/` because apps each had a copy, add a rule to that test so the copies can't come back.
- Scripts in `logic/`, and app rule files that tests load, work both as a plain `<script>` (a global such as `HLCodes`) and in Node (`require`).

## Every app

- `apps/<name>/` with `index.html`, `app.js`, `styles.css`, `README.md`, and usually a rules or solver file plus `tests/`.
- In `<head>`, in this order: `../../design/hatchlings.css`, the app's `styles.css`, the one-line theme script (`dataset.hlTheme = localStorage.getItem("hl-theme") || "auto"`), `../../design/hatchlings.js` with `defer`, and `<meta name="theme-color" content="#28343f">`. Copy the exact block from an existing app such as `apps/boggle/index.html`.
- Frame: `main.app-container` > `.header` (with `<a class="hl-home" href="../../index.html" aria-label="All Hatchlings"></a>` and the `<h1>`) > `.container`. The light / dark switch adds itself to the header.
- Optional `<p class="hl-lead">` (one centered line saying what the app does) right under the header; help about the board goes under it as `.hl-hint`.
- How to play: every app has a `<dialog class="hl-help">` right after `</main>`, starting with `<h2>How to play <Game></h2>`, then a short intro `<p>` and `<h3>` sections (The board, The goal, The rules, How a turn works, Scoring, Tips) of plain `<p>`, `<ul>` and `<b>`, no classes. It explains the game, not the app's buttons, true to the variant the app plays (read its rules code), in about 150 to 350 words. Where one app covers a family of games (Code Breaker), it describes the family, not one of them. `hatchlings.js` adds the "?" button left of the light / dark switch.
  - Exceptions get an "About" window instead (`<h2>About <App></h2>`, listed in `ABOUT` in `tests/shared.test.js`): a tool for many games says what it's for and which games it suits (Dice Sandbox, Word Finder), and a helper for a commercial board game says it's a commercial game, sketches it in a few lines without the full rules, and says where the app helps (Spots, Terraforming Mars). The button then reads "About this app".
- A whole game played on the page (not a helper) also loads `../../design/hatchlings-games.css` right after `hatchlings.css`, and `hatchlings-games.js` before its own scripts, and uses `HLGames` for who plays each side (worded like the MinnieMax bar), scores, two-tap buttons and the three speeds instead of writing its own.
- Board plus panel: `.container.hl-panes` with two `.hl-pane`s (`--middle`, `--sticky` as needed). Below 960px the panes vanish (`display: contents`).
- State is saved in `localStorage` under one key per app (for example `boggle`, `hardest-wordle`), through `HLStore.read` / `HLStore.write` (`logic/store.js`), or MinnieMax's `localStorageKey` for the MinnieMax games. A save can be old or broken: `HLStore.read` gives back the fallback when one is missing or unreadable, and the app checks the shape of what it gets (as `normalize` does in Terraforming Mars and Tic-Tac-Toe); MinnieMax drops saved steps its `isValidState` rejects (each game passes a `validStep`) and starts fresh if nothing is left.
- Text boxes react to the `input` event (phone keyboards often send no useful key events), not `keyup` or `keydown` alone.
- MinnieMax apps (version 6; the pattern is in `logic/README.md`): draw in `onChange`, which runs at the start and after every change; a move is just `minnie.pushState(...)`. `minnie.getScoredMoves()` resolves to `null` when the board changed before it started (ignore it) and `[]` once the game is over. Change the current step with `replaceState`, never by writing `minnie.history`. No `movesAhead` or `timeLimit` in the config: suggestions think at Mid, and a side MinnieMax plays thinks at that row's choice. The control bar always has a P1 row and a P2 row, each Manual, Low, Mid or High (nothing to set up); under them is a *Highlight best move* checkbox, and the app shows the best move (with anything else it knows about each move) only while `minnie.shouldShowBestMove()` is true: the box is ticked and the player to move is on Manual. The app does nothing with taps while `minnie.isAiTurn()`. In a game where positions can come back in play (Boop, Checkers, Gobblet Gobblers, Quixo, Squadro), the app treats `minnie.isDrawByRepetition()` (the same position three times) as the end of the game: it says it's a draw and takes no more moves.

## Design in brief

- Phone first: a 352px column, never wider than the screen minus 24px, nothing spilling at 375px. From 720px the column scales with `--hl-zoom`; nothing for big screens applies below 720px.
- Neutral slate frame, colorful game. One accent (`--hl-accent`), used only for the main action, the suggestion, the selection and focus.
- Color meanings: green (`--hl-success`) right or done, amber (`--hl-warning`) close, red (`--hl-danger`) wrong or remove, accent "the app suggests this". Pieces use the `--hl-piece-*` tokens. Never hard-code a color the tokens cover.
- Every control is a real `<button>`, `<input>` or `<select>`; a square, piece or pit the app draws itself is `<button type="button" class="hl-plain">` with an `aria-label` (it looks just like a `<div>` until the app's CSS styles it). At most one `.hl-btn--primary` per screen. Controls 34px tall (small 28px), rows and keys 44px. Symbols in small buttons (− + ×) are drawn as SVG, not typed. Nothing 1.5px or more off center.
- Use the `hl-` components (`.hl-segmented`, `.hl-switch`, `.hl-options`, `.hl-stepper`, `.hl-panel--advice` + `.hl-answer`, `.hl-status`, `.hl-status-bar`, `.hl-results`, `.hl-tile`, `.hl-cell`, `.hl-keys`, `.hl-details` and so on) before writing new CSS. The app's own classes must not start with `hl-`.
- Dark mode: every app supports it. Check the board's own colors in dark too.
- Respect "reduce motion".

## Adding an app (the full list is in README.md)

1. Build the folder as above, including its How to play `<dialog class="hl-help">` (copy Kakuro's for the shape, or Word Finder's for an About window); write its `README.md` in the same style as the others (numbered "how to use", then "How it works", then a tests line).
2. Tests, for every app (`tests/shared.test.js` checks they're there):
   - Node tests in `tests/*.test.js` (run from the app's folder, no packages) using `require("../../../tests/check.js").suite()`, for whatever logic the app has: check it against the game's rules, or against a plain brute-force search, not against itself. Only an app with no logic of its own skips these, with a reason in the list in `tests/shared.test.js`.
   - A browser suite: `tests/run.html` + `tests/smoke.js` on `HLSmoke.run` (`tests/smoke.js` at the top), driving the page in a 375px iframe through its real controls: first visit, each feature, bad input, saving and reloading (and a broken save), quick repeated taps, and the big-screen layout. Copy a close one: Boggle or Wordle for a word app, Quarto or Mancala for a MinnieMax game, Skyscrapers for a solver with a "random puzzle" link.
   - When you fix a bug, add the check that would have caught it, and make sure it fails on the old code.
   - The app's README ends with a "Tests:" line naming each test file and what it checks.
3. Thumbnails: add an entry to `APPS` in `tools/thumbnails.mjs` (folder, image name, setup script that puts the app in a typical, interesting state), then `node tools/thumbnails.mjs images <imagename>`. That makes both `images/<imagename>.png` (light) and `images/<imagename>-dark.png` (dark). Both are required. Look at both before committing. Needs Node 22+ and Chrome at `C:/Program Files/Google/Chrome/Application/chrome.exe`.
4. `index.html`: copy an `<a class="hl-app">` block into the one grid (`#apps`), in alphabetical order by name, with its tags in `data-tags` (ids from `TAGS` in `search.js`, the main one first; the table is in README.md), both thumbnails (`thumb-light`, `thumb-dark`), the name, and search words in `data-keywords` (other names for the game, what it works with). Chip counts and the "Search N apps" placeholder update themselves; `tests/directory.test.js` checks the tile, its tags, its order and its thumbnails.
5. Update the docs that list apps: the tag table in `README.md` (the Apps column of each tag it has), the tables in `design/README.md` (section 6, the panes list), and the "Used by" column in `logic/README.md` or `words/README.md` for each shared file it loads.
6. Run `npm test` and `node tools/suites.mjs <name>`; check light and dark at 375px, 1440×820 and 1920×970.

Renaming or rebuilding an app (as Code Maker became Hardest Mastermind): remove the old folder and thumbnails, and update every place above.

## Commands

```
npm test                      every Node test (the shared-code check, words, logic, every app)
npm test -- boggle sudoku     only paths containing these words
node tools/thumbnails.mjs images <imagename>
node words/tools/build.js <list>   after editing words/lists/<list>.txt
node tools/suites.mjs         every browser suite in headless Chrome (or name apps: node tools/suites.mjs boggle quarto)
python -m http.server         from the repo root, to open one apps/<name>/tests/run.html yourself
```

This is Windows; the Bash tool is Git Bash (repo at `/m/Code/hatchlings`).

## Writing style

- Plain, friendly American English (color, center, gray). Short sentences. Docs say why, not only what.
- In the UI: few words, no jargon. Hidden depth: the app shows one suggestion or answer, not its workings.
- Commits: a sentence-case summary in the imperative ("Add Boggle Solver, and the ENABLE word list", "Code Breaker: keep the bulls and cows picked from the dropdowns"), then a wrapped paragraph or two on what changed for the person using it, then the Co-Authored-By line.
- Ask before committing or pushing; a push to `main` goes live.
