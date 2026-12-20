# Logic

Code shared by the puzzle and strategy apps. Each file works in a page (as a plain `<script>`, no build step) and in Node (`require`).

| File | Global | What it does | Used by |
| --- | --- | --- | --- |
| `minnie-max.js` | `MinnieMax` | The look-ahead engine and control bar for two-player games: suggests moves, plays one side or both when asked, keeps the history, undo and new game, and calls a draw when a position comes up three times. Version 6; see below | Boop, Checkers, Connect Four, Dots and Boxes, Gobblet Gobblers, Gomoku, Hex, Mancala Helper, Pentago, Quarto, Quixo, Reversi, Squadro, Tic-Tac-Toe |
| `codes.js` | `HLCodes` | Code-breaking arithmetic: score a guess, list every code, check a code against clues, list the possible scores, and Wordle's colors for a guess (`colors`, repeated letters done the way the game does them) | Code Breaker (its feedback choices, and its tests check its own fast scorer against this one), and Code Maker through Code Breaker's rules; Wordle's colors in Hardest Wordle and Wordle Helper |
| `random.js` | `HLRandom` | `shuffle(list, rng)`; `another(list, last, rng)`, a random item that isn't the last one (for "random puzzle" links); and `seeded(seed)`, a repeatable stand-in for `Math.random` | Shuffling in Battleship Helper, BoxOff Automator, Code Breaker, Katamino (a random set of pieces), Sudoku Solver and Tiwanaku; the same answer every time for the same game in Code Maker and Hardest Wordle, and the same battlefield for the same seed in Cornered, and the shuffles in RPG Battle Card Game and Shardkeepers, so a saved game carries on exactly; random puzzles in Criss-Cross, Cryptogram, Futoshiki, Hangman Helper, Hashi, Hitori, Kakuro, KenKen, Lights Out, Minesweeper Helper, Nonogram, Pathfinder, Skyscrapers, Slitherlink, Spelling Bee and Word Ladder; and the tests that play random games |
| `grid.js` | `HLGrid` | Squares on a board numbered row by row: the squares touching each one (across and down, or all 8 ways), row and column, distance, where an arrow key goes (stopping at the edge, wrapping, running on like reading, or skipping taken squares), every straight line of N squares (for three, four or five in a row), and the squares in each of the 8 directions out to the edge (`rays`) | Battleship Helper (the water around a ship, arrow keys), Boggle (which letters touch, arrow keys), Checkers (arrow keys that pass over squares that can't be tapped), Connect Four (every four, arrow keys while editing), Cornered (which tiles touch and how far apart, arrow keys), Dots and Boxes (arrow keys that pass over the dots), Futoshiki (arrow keys), Gobblet Gobblers (its lines, arrow keys), Gomoku (every five, arrow keys), Hashi (rows and columns, arrow keys), Hex (arrow keys that jump over taken hexes), Hitori (arrow keys), Kakuro (arrow keys), KenKen (the squares beside each one, arrow keys), Lights Out (the lights each press flips, arrow keys), Minesweeper Helper (the squares around each number, arrow keys), Pentago (every five, arrow keys), Reversi (the lines a disc could flip, arrow keys), Slitherlink (rows and columns, arrow keys), Sudoku Solver (arrow keys), Tic-Tac-Toe (its lines, and arrow keys that jump over taken squares), Tiwanaku (which squares touch) |
| `dice.js` | `HLDice` | Every way some dice can land, each with its chance (five dice: 252 ways, not 7776 rolls); counts and faces; rolling | Dice Sandbox (rolling), Spots (every roll the look-ahead weighs), Yhatzee Companion (the odds of each reroll) |
| `combos.js` | `HLCombos` | Choosing k things from a list, every choice of a few, and every ordering | Sudoku Solver (naked and hidden sets), Tiwanaku (every order of a region's crops), Yhatzee Companion (which dice to reroll) |
| `store.js` | `HLStore` | Saving in the browser: read a save or start fresh if it's missing or broken, write one or carry on in private browsing, shrink it when storage is full; and an undo history with a limit | Saving in Bananagrams Solver, Battleship Helper, Boggle, BoxOff Automator (just its speed), Code Breaker, Code Maker, Cornered (the game, who plays each side and the options), RPG Battle Card Game (the same), Shardkeepers (the same), Criss-Cross Solver, Cryptogram, Dice Sandbox (which shrinks its undo history when storage is full), Futoshiki, Hangman Helper, Hardest Wordle (the game and the best scores), Hashi, Hitori, Kakuro, Katamino, KenKen, Lights Out, Minesweeper Helper, Nonogram, Pathfinder Solver, Skyscrapers Solver, Slitherlink, Spelling Bee, Spots, Sudoku Solver, Terraforming Mars, Tic-Tac-Toe, Tiwanaku (which shrinks its undo history when storage is full), Word Finder, Word Ladder, Wordle Helper and Yhatzee Companion; the undo history in Battleship Helper, Dice Sandbox, Futoshiki, Hashi, Hitori, Kakuro, Katamino, KenKen, Lights Out, Minesweeper Helper, Nonogram, Pathfinder Solver, Skyscrapers Solver, Slitherlink, Sudoku Solver and Terraforming Mars. The MinnieMax games save their games through MinnieMax itself; Tic-Tac-Toe uses `HLStore` only for its show-all setting |

The tests for these are in [`tests/logic/`](../tests/README.md) at the top of the repo: `logic.test.js` (codes, Wordle's colors and random), `minnie-max.test.js` (MinnieMax against a plain search on random games, Nim, the time limit, giving the page its turns while it thinks, the history and saving, playing one side by itself, and the draw when a position comes up three times) and `helpers.test.js` (grid, dice, combos, store, and the test kit's `check.js` and `run.js`).

## MinnieMax

`minnie-max.js` is [MinnieMax](https://github.com/bracketdash/minnie-max) 6, copied in unchanged (its full guide is in that repo's README). It plays minimax: each player takes the move that's best for them, so a move is only as good as the opponent's best reply. Alpha-beta pruning skips lines that can't change the answer, and `getStateKey` lets it remember positions it has already worked out. Every move gets an exact score, not just the best one.

How the games use it:

| App | Notes |
| --- | --- |
| Boop | A board is judged by the mover's own cats and kittens: a cat on the bed counts 3, a cat in hand 2, a kitten on the bed 1 |
| Checkers | A move is the squares the piece stops on, so a chain of jumps is one move; jumping is compulsory. A board is judged by material (a king is 1.7 men), the men's progress, the back row and the middle. The 40-move draw rule lives in the state, and the third repeat of a position is a draw |
| Connect Four | A board is judged by the fours each player could still make, and the middle column |
| Dots and Boxes | A line that finishes a box earns another turn (the same player moves again); short of the end, a board is judged by the boxes each player has. Lines that take a box come first, then ones that give nothing away |
| Gobblet Gobblers | A move is { from, size, to }: from the hand or a square; a lift that shows the opponent a line loses |
| Gomoku | Only empty points near the stones are moves, the most promising few first (always every move that wins or stops a win). A board is judged by every run of five points that one player could still fill, by how many of their stones it holds |
| Hex | A board is judged by how few stones each player still needs to join their edges, then by how many hexes lie on routes that short. The swap is a move of its own (`Hex.SWAP`), offered to Blue only on its first turn |
| Mancala Helper | Extra turns: the player `getNextState` hands back moves next |
| Pentago | A move is { i, q, d }: the marble, then the block and the way to twist it; moves that leave the same board are listed once |
| Quarto | Giving a piece and placing one are separate steps, each named for the player who decides it |
| Quixo | If a search fails, it falls back to a quick one-move suggestion that still takes a win and avoids handing one over |
| Reversi | A player with no move gets a single pass move (-1); the game ends when neither can move |
| Squadro | A board is judged by how far the mover's four most advanced pieces have gone, with a piece that's home counting most |
| Tic-Tac-Toe | Labels every square win, draw or lose from the exact scores; on 3 × 3 every effort looks to the end of the game |

None of them sets a depth or a time. Suggestions think at Mid, and a side MinnieMax plays thinks at that row's choice in the control bar: Low, Mid or High gives MinnieMax 450, 900 or 4600 milliseconds, and it looks 1 move ahead, then 2, and so on, keeping the deepest answer it finished in time (or stopping sooner once every line has reached the end of the game). It gives the page a turn about every 10 milliseconds while it thinks, so taps, the control bar and the thinking orb never freeze, even on High. Each hint says how far it looked, from the `depth` of the best move. Each also checks saved steps, so an old or broken save can't break the page: most pass `isValidState` (a `validStep` that checks the board's shape), and Quixo and Tic-Tac-Toe tidy each saved step in `onReady` instead.

The pattern every game follows:

- **Draw in `onChange`.** It runs once at the start and after every change: a `pushState` or `replaceState` from the app, and Undo, New Game or a new choice in a P1 or P2 row or the *Highlight best move* checkbox from the control bar. So a move is just `minnie.pushState(next.state, next.player)`.
- **Ask with `minnie.getScoredMoves()`** and show `moves[0].move`. It resolves to `null` if the board changed before the search started (ignore it; `onChange` has already asked again), and `[]` once the game is over.
- **Change the current step with `replaceState`** (editing the board, handing over the turn), never by writing `minnie.history`.
- **Playing against it needs no setup.** The control bar always has a P1 row and a P2 row, the same in every game: P1 is player 1, who moves first, so in Connect Four P1 is Red. Each app's README says which is which. Each row is Manual (a person plays that side) or Low, Mid or High (MinnieMax plays it, thinking that hard), and each row has its own thinking orb, so you can see which side MinnieMax is thinking for. Manual for both is the trainer: MinnieMax suggests a move for whoever's turn it is. Give one row an effort, and MinnieMax plays that side by itself, with `pushState` like any move, so `onChange` draws it; give both an effort and it plays both sides while you watch, each at its own effort. It moves once it's done thinking: at most its row's time, and at least a third of a second, so its moves are easy to follow. The choices are saved under the game's key plus `-p1` and `-p2` (a choice saved by version 5 under `-ai` and `-effort` carries over), and can change at any time, even mid-game.
- **Show the best move only when `minnie.shouldShowBestMove()` says so.** It's true while the bar's *Highlight best move* checkbox is ticked (it is unless the player unticks it; it's saved under the game's key plus `-highlight`) and the player to move is on Manual, whether the other side is Manual or MinnieMax. Ask it before asking for a suggestion and again when one comes back; when it's false, show no ring, labels or best-move hint: the hint says "Your move." and how to move. Anything extra the app shows about each move (Tic-Tac-Toe's Win, Draw and Lose labels) goes with the ring, so the checkbox hides it too. The checkbox is grayed out while MinnieMax plays both sides.
- **Playing against it, stay out of its way.** While `minnie.isAiTurn()`, the board, the pieces in hand and Edit board are disabled, taps are ignored, and the hint says MinnieMax is choosing. Undo goes back to your last turn, taking its reply back too; while it plays both sides, Undo waits. Wording that speaks to the person ("the piece you gave it") needs another version for `aiPlayer` 3, as in Quarto.
- **A position three times is a draw.** Where pieces can move back and forth, two sides that each like the same move can swap it forever, and MinnieMax playing both sides would never end. So MinnieMax scores a line back to a position the game has already been in as a draw, prefers a new position when the scores tie, and once the same position (with the same player to move) has come up three times in play, `minnie.isDrawByRepetition()` is true: it suggests nothing and plays no more. Boop, Checkers, Gobblet Gobblers, Quixo and Squadro treat that as the end of the game: the status says "A draw: the same position came up three times.", taps on the board do nothing, and Undo, Edit board and New Game carry on. Only positions reached by moves count, so editing the board, handing over the turn or a new variant starts the count again. The other games can't come back to a position in play, so they need nothing.

**Who moves next is whoever decides the next step.** Minimax maximizes for the player asking and minimizes for the other, by the player `getNextState` hands back. That's how extra turns work (Mancala), and why a game split into steps must name the player who really decides each one: in Quarto the giver hands the turn over, and the other player places the piece and then gives the next one. Handing over the turn sets `flip: true` in Quarto's state, so the board and that flag together still say who decides each step.

## Using one

In a page, load the file before the app's own scripts. The path is relative to the app's folder:

```html
<script src="../../logic/codes.js"></script>
<script src="solver.js"></script>
```

When an app file also runs in Node tests, pick up the helper either way:

```js
const Codes = typeof HLCodes !== "undefined" ? HLCodes : require("../../logic/codes.js");
```

## Adding a helper

Put something here when at least two apps need it. Keep each file free of page code (except `minnie-max.js`, which draws its own control bar, and `store.js`, which falls back quietly without a browser), give it a test in `tests/logic/`, and list it in the table above.
