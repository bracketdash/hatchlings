# Logic

Code shared by the puzzle and strategy apps. Each file works in a page (as a plain `<script>`, no build step) and in Node (`require`).

| File | Global | What it does | Used by |
| --- | --- | --- | --- |
| `minnie-max.js` | `MinnieMax` | The look-ahead engine and control bar for two-player games: suggests moves, keeps the history, undo and new game. Version 3; see below | Boop, Mancala Helper, Quarto, Quixo, Squadro, Tic-Tac-Toe |
| `codes.js` | `HLCodes` | Code-breaking arithmetic: score a guess, list every code, check a code against clues, list the possible scores | Code Breaker (its feedback choices, and its tests check its own fast scorer against this one), and Code Maker through Code Breaker's rules |
| `random.js` | `HLRandom` | `shuffle(list, rng)` and `seeded(seed)`, a repeatable stand-in for `Math.random` | Battleship Helper, BoxOff Automator, Code Breaker, Cryptogram, Sudoku Solver, Tiwanaku, and the tests that play random games |
| `tests/logic.test.js` | | Checks for `codes.js` and `random.js` | |
| `tests/minnie-max.test.js` | | Checks both MinnieMax modes on small game trees and on Nim | |

## MinnieMax

`minnie-max.js` is [MinnieMax](https://github.com/bracketdash/minnie-max) 3, copied in unchanged. It has two ways to choose a move, set with `mode`:

- **`"minimax"`** (new in version 3): assumes both players play their best. Each player takes the move that is best for them, so a move is only as good as the opponent's best reply. Alpha-beta pruning skips lines that can't change the answer, and `getStateKey(state, player)` lets it remember positions it has already worked out. **Every Hatchlings duel game uses it.**
- **`"average"`** (the default, and how versions 1 and 2 worked): ranks each move by the average score at the end of every line of play. Forgiving of a rough scorer, but it can rate a move that hands the opponent a win above a safe one.

Matches between the two, with each app's own rules and scoring, from random openings with each side playing both colours. Draws in Quixo are games still going after 300 moves:

| App | Before (average) | Now (minimax) | Result | Time per move, before → now |
| --- | --- | --- | --- | --- |
| Boop | 3 moves ahead | 3 | minimax 10–0 | up to 1.5s → 0.4s |
| Mancala Helper | 7 | 9 | minimax 17–3 | up to 0.2s → 0.2s |
| Quarto | 4 | 4 | minimax 20–0 | up to 1.1s → 0.2s |
| Quixo | 3 | 4 | minimax 6–0, 4 drawn | up to 0.15s → 0.15s |
| Squadro | 8 | 10 | minimax 7–1 | up to 2.2s → 0.7s |

Tic-Tac-Toe looks 9 moves ahead on 3 × 3, which sees every game to the end, so it plays perfectly.

**Who moves next is whoever decides the next step.** Minimax maximises for the player asking and minimises for the other, by the player `getNextState` hands back. That's how extra turns work (Mancala), and why a game split into steps must name the player who really decides each one: in Quarto the giver hands the turn over, and the other player places the piece and then gives the next one.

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

Put something here when at least two apps need it. Keep each file free of page code (except `minnie-max.js`, which draws its own control bar), give it a test in `tests/`, and list it in the table above.
