# Hatchlings: Apps from Michael Hatch

A little home for my little puzzle and game apps: one page of tiles, with search and tag filters, linking to each app.

See it live: https://bracketdash.github.io/hatchlings/

Each app lives in its own repository and GitHub Pages site, `bracketdash/<name>` at `https://bracketdash.github.io/<name>/`, built on [Playset](https://bracketdash.github.io/playset/), my UI kit for games and puzzles, and the two-player ones on [MinnieMax](https://bracketdash.github.io/minnie-max/), my look-ahead engine, and the word ones on [AnnaGram](https://bracketdash.github.io/anna-gram/), my word library. Each repository is a small, complete example of using them. This repository holds only the directory page.

Plain HTML, CSS and JavaScript with no build step. The page loads Playset from jsDelivr, like the apps.

## What's where

| Path | What it holds |
| --- | --- |
| `index.html`, `styles.css`, `search.js` | The directory page: one grid of tiles (every app, my own games among them), search and tag filters, and three small plugs for Playset, MinnieMax and AnnaGram at the bottom |
| `plugs.css` | The look of the plugs, and of the egg in each app that leads back here, and the rule that keeps a page from shifting sideways when its scrollbar comes and goes. The apps load this file from the live site, so a change to it shows up in all of them. |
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
   <a class="tile" href="https://bracketdash.github.io/kakuro/" data-tags="playable watchable full solvers" data-keywords="cross sums kakkuro runs digits logic number puzzle">
     <img class="thumb-light" src="images/kakuro.png" alt="" width="444" height="550" loading="lazy" />
     <img class="thumb-dark" src="images/kakuro-dark.png" alt="" width="444" height="550" loading="lazy" />
     <span>Kakuro</span>
   </a>
   ```
   - the link, the app's own site;
   - its tags in `data-tags`: every one in the table below that's true of the app.
   - the two thumbnails (`thumb-light` and `thumb-dark`); the page shows the one that matches the theme;
   - the app's name;
   - a few extra search words in `data-keywords`, such as the game's other names or what the app works with.
4. That's all: the chip counts and the "Search N apps" placeholder update themselves. Run `npm test`, and add the app to the tag table below.

An app's name says what it is. One you can play outright has just the game's name (Checkers, Minesweeper, Sudoku), whatever else it can do. **Helper** goes with a game you play somewhere else. BoxOff Helper can be played here as well, but the game is still sold and it doesn't use MinnieMax, so it's a Helper that always shows the best move. **Trainer** goes with a MinnieMax game that's still sold or licensed, even though it can be played here: those always show the best move, with no way to turn it off. **Solver** goes with a puzzle that's still sold or run by someone else, and gives the answer to the one you have, **Automator** can only be watched, and **Tracker** only keeps count.

The tags say what an app does, or which library it's built on, not what kind of game it's for. For that there's search: put words like `card`, `dice`, `daily` or `logic puzzle` in `data-keywords`. Give an app every tag that's true of it. Solvers is every app that takes a puzzle you put in and solves it, so Sudoku is there beside Boggle Solver, as well as being a game to play. Helpers and Trainers go by the last word of the name and nothing else: Checkers can give advice, but it isn't named for it, so it has neither tag. No app is an Automator or a Tracker now; one that is needs a tag of its own first. A name with none of these words is a game you can play without hints, so it's always a Full Game, and nothing else is. The exception is Under Pressure, which isn't a game at all but a simulation to watch (`NOT_GAMES` in the test). It also stands apart in other ways: it's plain HTML, CSS and JavaScript without Playset, works offline, and has no egg or plugs. Shadow Doors, a 3D action game, stands apart in the same ways, but it is a game, so it's a Full Game like the rest. Every Full Game and every Trainer is Playable, and so is any other app a whole game can be played on (Yhatzee, with its Virtual Roll, and BoxOff). So Playable with Full Games left out shows the games whose hints always show. `npm test` checks all of this. The tags are:

| Tag | Chip | What goes there | Apps |
| --- | --- | --- | --- |
| `minniemax` | MinnieMax | Uses [MinnieMax](https://bracketdash.github.io/minnie-max/), my look-ahead engine for two-player games | Azul, Backgammon, Blokus, Boop, Checkers, Connect Four, Dots and Boxes, Ghost, Gobblet Gobblers, Gomoku, Hex, Hive, Lines of Action, Mancala, Onitama, Pentago, Quarto, Quixo, Quoridor, Reversi, Santorini, SHOBU, Splendor, Squadro, Tak, Tic-Tac-Toe, TwixT, Word Ladder, YINSH, ZÈRTZ |
| `annagram` | AnnaGram | Uses [AnnaGram](https://bracketdash.github.io/anna-gram/), my word library | Bananagrams, Boggle, Cryptogram, Ghost, Hangman, Hardest Wordle, Letter Boxed, Scrabble, Spelling Bee, Word Ladder, Wordle |
| `playable` | Playable | Any game you can play right on the page, whether or not the hints can be turned off | 2048, Azul, Backgammon, Blokus, Boop, BoxOff Helper, Checkers, Connect Four, Cornered, Criss-Cross, Cryptogram, Dots and Boxes, Falling Blocks, FreeCell, Futoshiki, Ghost, Gobblet Gobblers, Gomoku, Hardest Mastermind, Hardest Wordle, Hashi, Hex, Hitori, Hive, Kakuro, Klondike, Lights Out, Lines of Action, Mancala, Minesweeper, Muster, Nonogram, Onitama, Pathfinder, Pentago, Puzzle Cube, Quarto, Quixo, Quoridor, Rack and Ruin, Reversi, RPG Battle Card Game, Santorini, Shadow Doors, SHOBU, Skyscrapers, Slitherlink, Snake, Splendor, Squadro, Sudoku, Tak, Tic-Tac-Toe, TwixT, Water Sort, Word Ladder, Yhatzee, YINSH, ZÈRTZ |
| `watchable` | Watchable | Plays or solves by itself while you watch, a step at a time. Games count when the AI can play every side, as MinnieMax can in all of its own | 2048, Azul, Backgammon, Bananagrams, Blokus, Boop, BoxOff Helper, Checkers, Connect Four, Cornered, Criss-Cross, Cryptogram, Dots and Boxes, Falling Blocks, FreeCell, Futoshiki, Ghost, Gobblet Gobblers, Gomoku, Hashi, Hex, Hitori, Hive, Kakuro, KenKen, Klondike, Lines of Action, Mancala, Minesweeper, Muster, Nonogram, Onitama, Pathfinder, Pentago, Pips, Puzzle Cube, Quarto, Quixo, Quoridor, Reversi, RPG Battle Card Game, Santorini, SHOBU, Skyscrapers, Slitherlink, Snake, Splendor, Squadro, Sudoku, Tak, Tic-Tac-Toe, TwixT, Under Pressure, Water Sort, Word Ladder, YINSH, ZÈRTZ |
| `full` | Full Games | Named only for its game: can be played on the page without any hints. Every one is Playable too | 2048, Backgammon, Checkers, Cornered, Criss-Cross, Cryptogram, Dots and Boxes, Falling Blocks, FreeCell, Futoshiki, Ghost, Gomoku, Hardest Mastermind, Hardest Wordle, Hashi, Hex, Hitori, Kakuro, Klondike, Lights Out, Lines of Action, Mancala, Minesweeper, Muster, Nonogram, Pathfinder, Puzzle Cube, Rack and Ruin, Reversi, RPG Battle Card Game, Shadow Doors, Skyscrapers, Slitherlink, Snake, Sudoku, Tic-Tac-Toe, Water Sort, Word Ladder |
| `solvers` | Solvers | Takes a puzzle you put in and gives the answer, whether that's all it does (named Solver) or it's a game to play too | Bananagrams, Boggle, Criss-Cross, Cryptogram, FreeCell, Futoshiki, Hashi, Hitori, Kakuro, Katamino, KenKen, Letter Boxed, Lights Out, Minesweeper, Nonogram, Pathfinder, Pips, Puzzle Calendar, Puzzle Cube, Skyscrapers, Slitherlink, Spelling Bee, Sudoku, Tiwanaku, Water Sort, Word Ladder |
| `trainers` | Trainers | Named Trainer: a MinnieMax game that always shows the best move (`forceHighlight`), with no way to turn it off | Azul, Blokus, Boop, Connect Four, Gobblet Gobblers, Hive, Onitama, Pentago, Quarto, Quixo, Quoridor, Santorini, SHOBU, Splendor, Squadro, Tak, TwixT, YINSH, ZÈRTZ |
| `helpers` | Helpers | Named Helper: sits beside a game you're playing somewhere else and says what to do next | Battleship, BoxOff, Clue, Code Breaker, Cribbage, Gin Rummy, Hangman, Love Letter, One Deck Dungeon (O.D.D. Helper on its tile, to fit), Rummikub, Scrabble, Spots, Terraforming Mars, Wordle, Yhatzee |
| `originals` | Originals | My own games, and other things I made up | Cornered, Hardest Mastermind, Hardest Wordle, Muster, Rack and Ruin, RPG Battle Card Game, Shadow Doors, Under Pressure |

The chips are shown in the order of the `TAGS` list at the top of `search.js`. Each tag's chip label and a few extra search words live there too. To add a tag, add one line there and use its id in `data-tags`; the chip, its count and the filter follow. Keep the set small (ten is plenty), so the chips can be taken in at a glance.

A chip has three states, one tap apart: only apps with its tag, only apps without it (red and struck through), and off. So Playable plus MinnieMax tapped twice shows the games to play that aren't MinnieMax ones. People set any number of chips, and **All** clears them.

The **And / Or** switch says what several chosen tags mean together. With And, an app needs all of them; with Or, any one will do. A tag that's left out hides its apps either way. With And, a chip's count is how many apps would be left if you added it. With Or, adding a tag only ever shows more, so it's how many apps have that tag. On one that's left out it's how many apps it's hiding. While any tag is on, a bar above the grid says how many apps fit and has a "Clear filters" button, which clears the search too. The page remembers the chosen tags (`hl-filters` in `localStorage`) and puts them in the address beside the search (`?q=word&tags=playable,-minniemax`, with a minus for one that's left out, and `&match=or` when the switch is on Or, which is also remembered, as `hl-match`), so a filtered view can be shared. Old links and saved choices with retired tags are read as their new ones (`RENAMED` in `search.js`).

Search reads everything in each tile, plus its keywords and its tags' names and search words, so a new app is searchable without any further changes.
