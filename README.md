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
   <a class="tile" href="https://bracketdash.github.io/kakuro/" data-tags="numbers logic" data-keywords="cross sums kakkuro runs digits">
     <img class="thumb-light" src="images/kakuro.png" alt="" width="444" height="550" loading="lazy" />
     <img class="thumb-dark" src="images/kakuro-dark.png" alt="" width="444" height="550" loading="lazy" />
     <span>Kakuro Solver</span>
   </a>
   ```
   - the link, the app's own site;
   - its tags in `data-tags`, from the table below, the main one first. Give a second or third only when people would look for the app there too, as Cryptogram Solver is `words daily`.
   - the two thumbnails (`thumb-light` and `thumb-dark`); the page shows the one that matches the theme;
   - the app's name;
   - a few extra search words in `data-keywords`, such as the game's other names or what the app works with.
4. That's all: the chip counts and the "Search N apps" placeholder update themselves. Run `npm test`, and add the app to the tag table below.

The tags answer "what kind of thing am I looking for?": what it's played with, how you think, or when you'd play it. `minniemax` is the exception: it's there to find every game that uses that library. The tags are:

| Tag | Chip | What goes there | Apps |
| --- | --- | --- | --- |
| `board-games` | Board Games | Games played on a board, the MinnieMax ones included | Azul, Backgammon, Battleship, Blokus, Boop, Checkers, Clue, Connect Four, Cornered, Dots and Boxes, Gobblet Gobblers, Gomoku, Hex, Hive, Lines of Action, Mancala, Muster, Onitama, Pentago, Quarto, Quixo, Quoridor, Reversi, Santorini, Scrabble, SHOBU, Squadro, Tak, Terraforming Mars, Tic-Tac-Toe, Tiwanaku, TwixT, YINSH, ZÈRTZ |
| `logic` | Logic Puzzles | Solo puzzles you reason out: grids to fill, shade or link, and pieces to fit | 2048, BoxOff, Criss-Cross, Falling Blocks, Futoshiki, Hashi, Hitori, Kakuro, Katamino, KenKen, Lights Out, Minesweeper, Nonogram, Pathfinder, Puzzle Calendar, Skyscrapers, Slitherlink, Snake, Sudoku, Tiwanaku, Water Sort |
| `minniemax` | MinnieMax | Games for two that use [MinnieMax](https://bracketdash.github.io/minnie-max/), my look-ahead engine, to suggest the best move or play against you | Azul, Backgammon, Blokus, Boop, Checkers, Connect Four, Dots and Boxes, Gobblet Gobblers, Gomoku, Hex, Hive, Lines of Action, Mancala, Onitama, Pentago, Quarto, Quixo, Quoridor, Reversi, Santorini, SHOBU, Splendor, Squadro, Tak, Tic-Tac-Toe, TwixT, YINSH, ZÈRTZ |
| `words` | Word Games | Games and puzzles played with letters | Bananagrams, Boggle, Cryptogram, Hangman, Hardest Wordle, Letter Boxed, Scrabble, Spelling Bee, Word Finder, Word Ladder, Wordle |
| `cards-dice` | Cards, Dice & Tiles | Table games of cards, dice, or letter and number tiles | Backgammon, Bananagrams, Boggle, Cribbage, Dice Sandbox, FreeCell, Love Letter, RPG Battle Card Game, Rummikub, Scrabble, Splendor, Spots, Yhatzee |
| `daily` | Daily Puzzles | Puzzles that newspapers, apps or a calendar set anew each day | Cryptogram, KenKen, Letter Boxed, Pathfinder, Puzzle Calendar, Spelling Bee, Sudoku, Wordle |
| `deduction` | Secrets & Clues | Finding out something hidden from the answers you get: a code, a word, a fleet, someone's cards | Battleship, Clue, Code Breaker, Hangman, Hardest Mastermind, Hardest Wordle, Love Letter, Wordle |
| `numbers` | Number Puzzles | The logic puzzles that are filled with digits, for people who like Sudoku | 2048, Criss-Cross, Futoshiki, Kakuro, KenKen, Pathfinder, Skyscrapers, Sudoku |
| `games` | Original Games | My own games, played right on the page | Cornered, Hardest Mastermind, Hardest Wordle, Muster, Rack and Ruin, RPG Battle Card Game |

The chips are shown in order of how many tiles each has, most first. Each tag's chip label and a few extra search words live in the `TAGS` list at the top of `search.js`. To add a tag, add one line there and use its id in `data-tags`; the chip, its count and the filter follow. Keep the set small (about nine at most), so the chips can be taken in at a glance.

People pick any number of chips; the grid shows apps with any of them, and **All** clears them. The page remembers the chosen tags (`hl-filters` in `localStorage`) and puts them in the address beside the search (`?q=word&tags=words,deduction`), so a filtered view can be shared. Old links and saved choices with retired tags are read as their new ones (`RENAMED` in `search.js`).

Search reads everything in each tile, plus its keywords and its tags' names and search words, so a new app is searchable without any further changes.
