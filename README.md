# Hatchlings: Apps from Michael Hatch

Just a quick little home for my little apps, and a front door to the rest: my own games and the MinnieMax engine.

See it live: https://bracketdash.github.io/hatchlings/

Everything is plain HTML, CSS and JavaScript with no build step. Open `index.html` straight from disk and every app, and the way back, works.

## What's where

| Folder | What it holds |
| --- | --- |
| `index.html`, `styles.css`, `search.js` | The directory page: one grid of tiles (every app, my games among them, plus MinnieMax), and the design system in the footer, with search and tag filters |
| `apps/<name>/` | One folder per app, each with its own `index.html`, scripts and `README.md`, and `tests/` for any with game or puzzle logic |
| [`design/`](design/README.md) | The shared look: `hatchlings.css`, the light / dark switch in `hatchlings.js`, the games plugin (`hatchlings-games.css` and `.js`) and the specimen page |
| [`words/`](words/README.md) | The shared word lists, and the code that packs and unpacks them |
| [`logic/`](logic/README.md) | Code shared by the puzzle and strategy apps: the MinnieMax engine, code-breaking scores, shuffling, boards, dice, saving and undo |
| `images/` | Tile thumbnails, light and dark (one image for a tile with only one look) |
| [`tests/`](tests/README.md) | The test runner, the test kits every app's tests use, the tests for `words/` and `logic/`, and the directory check |
| `tools/` | `thumbnails.mjs` makes the thumbnails, for the apps and for MinnieMax; `suites.mjs` runs every app's browser suite in headless Chrome |

Apps reach the shared folders with relative paths, such as `../../design/hatchlings.css` and `../../words/data/all.js`. Each folder's README lists who uses what.

## Tests

```
npm test                  every test file
npm test -- wordle quixo  just some
```

No packages to install. Each app's tests also run on their own from its folder, such as `node tests/solver.test.js`. Every app also has `tests/run.html`, a check that drives the real page in the browser; serve the repo over http for those, or run them all with `node tools/suites.mjs`. `npm test` also runs `tests/shared.test.js`, which checks that the shared code in `logic/` and `words/` is documented, tested and used, and that no app has written its own copy. The [tests README](tests/README.md) covers both kinds, and how to write one.

## Adding an app

1. Make `apps/<name>/` with an `index.html` that loads the shared design before the app's own stylesheet, then the line that applies the saved light or dark choice before the page paints (copy the block from an app such as Boggle):
   ```html
   <link rel="stylesheet" href="../../design/hatchlings.css" />
   <link rel="stylesheet" href="styles.css" />
   <script>try { document.documentElement.dataset.hlTheme = localStorage.getItem("hl-theme") || "auto"; } catch (e) { document.documentElement.dataset.hlTheme = "auto"; }</script>
   <script src="../../design/hatchlings.js" defer></script>
   <meta name="theme-color" content="#28343f" />
   ```
   and a home button in the header: `<a class="hl-home" href="../../index.html" aria-label="All Hatchlings"></a>`. The [design guide](design/README.md) covers the rest.

   Add its How to play window right after `</main>`: a `<dialog class="hl-help">` that starts with `<h2>How to play Kakuro</h2>` and explains the game in a few short sections (Kakuro's is a good one to copy). `hatchlings.js` adds the "?" button to the header. An app that is a tool for many games, or a helper for a commercial board game too big to explain, gets an About window instead (`<h2>About Word Finder</h2>`): what it's for, a short sketch of the game, and where the app helps. List it in `ABOUT` in `tests/shared.test.js`.
2. Use what's in `words/` and `logic/` rather than copying it. If the new app needs something another app already has, move it into one of those folders.
3. Add the app to the list in `tools/thumbnails.mjs` (with a few lines that put it in a good state), then run `node tools/thumbnails.mjs images <name>`. That saves a light `images/<name>.png` and a dark `images/<name>-dark.png`.
4. In `index.html`, copy an existing `<a class="hl-app">` block into the one grid (`#apps`), in alphabetical order by name:
   ```html
   <a class="hl-app" href="apps/kakuro/index.html" data-tags="numbers" data-keywords="cross sums kakkuro runs digits">
     <img class="thumb-light" src="images/kakuro.png" alt="" width="444" height="550" loading="lazy" />
     <img class="thumb-dark" src="images/kakuro-dark.png" alt="" width="444" height="550" loading="lazy" />
     <span>Kakuro Solver</span>
   </a>
   ```
   - the link, `apps/<name>/index.html`;
   - its tags in `data-tags`, from the table below, the main one first. Most apps have one; give a second only when people would look for the app there too, as Cryptogram Solver is `words deduction`;
   - the two thumbnails (`thumb-light` and `thumb-dark`); the page shows the one that matches the theme;
   - the app's name;
   - a few extra search words in `data-keywords`, such as the game's other names or what the app works with.
5. That's all: the chip counts and the "Search N apps" placeholder update themselves. `npm test` runs `tests/directory.test.js`, which fails if an app has no tile (or two), a tile is out of order, has no tag or an unknown one, or is missing a thumbnail.

The tags are:

| Tag | Chip | What goes there | Apps |
| --- | --- | --- | --- |
| `board-games` | Board Games | Board and dice games: the MinnieMax games, my Cornered, and helpers to keep beside a game on the table | Battleship, Boop, Checkers, Connect Four, Cornered, Dice Sandbox, Dots and Boxes, Gobblet Gobblers, Gomoku, Hex, Mancala, Pentago, Quarto, Quixo, Reversi, Spots, Squadro, Terraforming Mars, Tic-Tac-Toe, Tiwanaku, Yhatzee |
| `puzzles` | Puzzles | Solo puzzles with one right answer: grids, pieces and word puzzles | BoxOff, Criss-Cross, Cryptogram, Futoshiki, Hashi, Hitori, Kakuro, Katamino, KenKen, Lights Out, Minesweeper, Nonogram, Pathfinder, Puzzle Calendar, Skyscrapers, Slitherlink, Spelling Bee, Sudoku, Word Ladder, Wordle |
| `minniemax` | MinnieMax | [MinnieMax](https://github.com/bracketdash/minnie-max), my look-ahead engine, and the games for two that use it to suggest the best move or play against you | Boop, Checkers, Connect Four, Dots and Boxes, Gobblet Gobblers, Gomoku, Hex, Mancala, MinnieMax, Pentago, Quarto, Quixo, Reversi, Squadro, Tic-Tac-Toe |
| `grids` | Grids | Puzzles on a grid, where you fill, shade, link or switch squares | Criss-Cross, Futoshiki, Hashi, Hitori, Kakuro, KenKen, Lights Out, Minesweeper, Nonogram, Pathfinder, Skyscrapers, Slitherlink, Sudoku, Tiwanaku |
| `words` | Word Games | Games and puzzles played with letters | Bananagrams, Boggle, Cryptogram, Hangman, Hardest Wordle, Spelling Bee, Word Finder, Word Ladder, Wordle |
| `deduction` | Deduction | Working out what's hidden from the clues you're given: a secret code or word, a mine, a fleet, a crop | Battleship, Code Breaker, Cryptogram, Hangman, Hardest Mastermind, Hardest Wordle, Minesweeper, Tiwanaku, Wordle |
| `numbers` | Numbers | Grids filled with digits | Criss-Cross, Futoshiki, Kakuro, KenKen, Pathfinder, Skyscrapers, Sudoku |
| `games` | Original Games | My own games, played here as Hatchlings apps (Cornered, RPG Battle Card Game and Shardkeepers also have their own repositories and sites) | Cornered, Hardest Mastermind, Hardest Wordle, RPG Battle Card Game, Shardkeepers |

The chips are shown in order of how many tiles each has, most first. Each tag's chip label and a few extra search words live in the `TAGS` list at the top of `search.js`. To add a tag, add one line there and use its id in `data-tags`; the chip, its count and the filter follow. Keep the set small (about nine at most), so the chips can be taken in at a glance.

People pick any number of chips; the grid shows apps with any of them, and **All** clears them. The page remembers the chosen tags (`hl-filters` in `localStorage`) and puts them in the address beside the search (`?q=word&tags=words,deduction`), so a filtered view can be shared.

**Everything is a tile,** except the design system, which has a line in the footer. A tile that isn't a Hatchlings app (MinnieMax) goes in the same grid, in the same alphabetical order, links to its site, and carries its tags like any app. Its thumbnail is a light and dark pair like an app's, or one plain `<img>` (no `thumb-` class) if it only has one look. MinnieMax's thumbnails come from `PAGES` in `tools/thumbnails.mjs` (`node tools/thumbnails.mjs images minniemax-site`), which reads its repository from the folder next to this one.

A game of mine can also be a Hatchlings app, as Cornered, Hardest Mastermind, Hardest Wordle, RPG Battle Card Game and Shardkeepers are: it lives in `apps/` like any other, is tagged `games`, and has a light and dark thumbnail pair. Its standalone repository stays as it was.

Give each tile every tag it qualifies for, its main one first: a digit grid such as Sudoku is `puzzles numbers grids`. MinnieMax's own tile is tagged `minniemax` too, beside the games that use it. Old links and saved choices with retired tags are read as their new ones (`codes` as `deduction`, `two-player` as `minniemax`, `pieces` as `puzzles`, `tabletop` as `board-games`, `libraries` as `minniemax`: `RENAMED` in `search.js`).

Search reads everything in each tile, plus its keywords and its tags' names and search words, so a new app is searchable without any further changes.

## Design

The page and every app share one look: [the design system](https://bracketdash.github.io/hatchlings/design/), defined in `design/hatchlings.css`. Every page loads that one file, so a change there reaches every app.
