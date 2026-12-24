# Hatchlings: Apps from Michael Hatch

A little home for my little puzzle and game apps: one page of tiles, with search and tag filters, linking to each app.

See it live: https://bracketdash.github.io/hatchlings/

Each app lives in its own repository and GitHub Pages site, `bracketdash/<name>` at `https://bracketdash.github.io/<name>/`, built on [Playset](https://bracketdash.github.io/playset/), my UI kit for games and puzzles, and the two-player ones on [MinnieMax](https://bracketdash.github.io/minnie-max/), my look-ahead engine, and the word ones on [AnnaGram](https://bracketdash.github.io/anna-gram/), my word library. Each repository is a small, complete example of using them. This repository holds only the directory page.

Plain HTML, CSS and JavaScript with no build step. The page loads Playset from jsDelivr, like the apps.

## What's where

| Path | What it holds |
| --- | --- |
| `index.html`, `styles.css`, `search.js` | The directory page: one grid of tiles (every app, my own games among them), search and tag filters, and three small plugs for Playset, MinnieMax and AnnaGram at the bottom |
| `plugs.css` | The look of the plugs, and of the egg in each app that leads back here. The apps load this file from the live site, so a change to it shows up in all of them. |
| `speed.js` | The normal / fast switch in the header of each app that animates its moves. Those apps load it from the live site too, and it remembers one choice for all of them. |
| `images/` | Tile thumbnails, a light and a dark one for each app, and the three libraries' logos, and the egg the tabs show |
| `tests/` | `directory.test.js`, which keeps the page in step: every tile links to an app's site and has known tags and both thumbnails, the tiles are in order, and the plugs are there. `check.js` is its tiny test kit. |
| `tools/thumbnails.mjs` | Makes the thumbnails from the apps' live sites |

## Tests

```
npm test
```

No packages to install. Each app's own tests are in its repository.

## Adding an app

1. Build the app in its own repository, `bracketdash/<name>`, with GitHub Pages on (from `main`, the root folder). Copy a close one to start from: Boggle or Wordle for a word app, Connect Four for a MinnieMax game, Skyscrapers for a solver.
   Keep the tab icon (`images/egg.svg` here), the egg in the header (the link back here) and the footer: a plug for each library the app uses, and a link to its repository. The footer goes in a `ps-container app-foot` after the app's own container, and both take their look from `https://bracketdash.github.io/hatchlings/plugs.css`.
2. Add it to `APPS` in `tools/thumbnails.mjs` (its repository name, an image name, and a few lines that put it in a good state), then run `node tools/thumbnails.mjs images <imagename>`. That saves a light `images/<imagename>.png` and a dark `images/<imagename>-dark.png`. Look at both. Set `HL_BASE=file:///M:/Code` to shoot a clone on disk before it's live.
3. In `index.html`, copy an existing `<a class="tile">` block into the one grid (`#apps`), in alphabetical order by name:
   ```html
   <a class="tile" href="https://bracketdash.github.io/kakuro/" data-tags="solvers steps" data-keywords="cross sums kakkuro runs digits logic number puzzle">
     <img class="thumb-light" src="images/kakuro.png" alt="" width="444" height="550" loading="lazy" />
     <img class="thumb-dark" src="images/kakuro-dark.png" alt="" width="444" height="550" loading="lazy" />
     <span>Kakuro Solver</span>
   </a>
   ```
   - the link, the app's own site;
   - its tags in `data-tags`: every one in the table below that's true of the app.
   - the two thumbnails (`thumb-light` and `thumb-dark`); the page shows the one that matches the theme;
   - the app's name;
   - a few extra search words in `data-keywords`, such as the game's other names or what the app works with.
4. That's all: the chip counts and the "Search N apps" placeholder update themselves. Run `npm test`, and add the app to the tag table below.

The tags say what an app does, or which library it's built on, not what kind of game it's for. For that there's search: put words like `card`, `dice`, `daily` or `logic puzzle` in `data-keywords`. Give an app every tag that's true of it. The tags are:

| Tag | Chip | What goes there | Apps |
| --- | --- | --- | --- |
| `helpers` | Helpers | Sits beside a game you're playing somewhere else and says what to do next | 2048, Azul, Backgammon, Battleship, Blokus, Boop, Checkers, Clue, Code Breaker, Connect Four, Cribbage, Dots and Boxes, Falling Blocks, FreeCell, Gobblet Gobblers, Gomoku, Hangman, Hex, Hive, Lines of Action, Love Letter, Mancala, Minesweeper, Onitama, Pentago, Quarto, Quixo, Quoridor, Reversi, Rummikub, Santorini, Scrabble, SHOBU, Splendor, Spots, Squadro, Tak, Tic-Tac-Toe, TwixT, Water Sort, Wordle, Yhatzee, YINSH, ZÈRTZ |
| `minniemax` | MinnieMax | Uses [MinnieMax](https://bracketdash.github.io/minnie-max/), my look-ahead engine for two-player games | Azul, Backgammon, Blokus, Boop, Checkers, Connect Four, Dots and Boxes, Gobblet Gobblers, Gomoku, Hex, Hive, Lines of Action, Mancala, Onitama, Pentago, Quarto, Quixo, Quoridor, Reversi, Santorini, SHOBU, Splendor, Squadro, Tak, Tic-Tac-Toe, TwixT, YINSH, ZÈRTZ |
| `solvers` | Solvers | Takes a whole puzzle and gives the whole answer | Bananagrams, Boggle, Criss-Cross, Cryptogram, FreeCell, Futoshiki, Hashi, Hitori, Kakuro, Katamino, KenKen, Letter Boxed, Lights Out, Nonogram, Pathfinder, Puzzle Calendar, Skyscrapers, Slitherlink, Spelling Bee, Sudoku, Tiwanaku, Water Sort, Word Ladder |
| `play` | Play Here | A game you can play right on the page. Leaves out the MinnieMax apps that always show the best move (`forceHighlight`) | Backgammon, Checkers, Cornered, Dots and Boxes, Falling Blocks, FreeCell, Gomoku, Hardest Mastermind, Hardest Wordle, Hex, Lights Out, Lines of Action, Mancala, Minesweeper, Muster, Rack and Ruin, Reversi, RPG Battle Card Game, Snake, Tic-Tac-Toe, Water Sort |
| `annagram` | AnnaGram | Uses [AnnaGram](https://bracketdash.github.io/anna-gram/), my word library | Bananagrams, Boggle, Cryptogram, Hangman, Hardest Wordle, Letter Boxed, Scrabble, Spelling Bee, Word Finder, Word Ladder, Wordle |
| `steps` | Step by Step | Solvers that can also give one step at a time, so the rest isn't spoiled | Futoshiki, Hashi, Hitori, Kakuro, KenKen, Nonogram, Pathfinder, Skyscrapers, Slitherlink, Sudoku |
| `autoplay` | Autoplay | Plays by itself while you watch | 2048, Bananagrams, BoxOff, Falling Blocks, FreeCell, Minesweeper, Nonogram, Snake, Sudoku, Water Sort |
| `table` | Table Tools | Keeps count at the table: cards seen, scores, resources, dice | Clue, Cribbage, Dice Sandbox, Love Letter, Scrabble, Terraforming Mars, Yhatzee |
| `originals` | Original Games | My own games | Cornered, Hardest Mastermind, Hardest Wordle, Muster, Rack and Ruin, RPG Battle Card Game |

The chips are shown in order of how many tiles each has, most first. Each tag's chip label and a few extra search words live in the `TAGS` list at the top of `search.js`. To add a tag, add one line there and use its id in `data-tags`; the chip, its count and the filter follow. Keep the set small (about nine at most), so the chips can be taken in at a glance.

People pick any number of chips; the grid shows apps with any of them, and **All** clears them. The page remembers the chosen tags (`hl-filters` in `localStorage`) and puts them in the address beside the search (`?q=word&tags=solvers,autoplay`), so a filtered view can be shared. Old links and saved choices with retired tags are read as their new ones (`RENAMED` in `search.js`).

Search reads everything in each tile, plus its keywords and its tags' names and search words, so a new app is searchable without any further changes.
