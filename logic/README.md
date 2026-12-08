# Logic

Code shared by the puzzle and strategy apps. Each file works in a page (as a plain `<script>`, no build step) and in Node (`require`).

| File | Global | What it does | Used by |
| --- | --- | --- | --- |
| `minnie-max.js` | `MinnieMax` | The look-ahead engine and control bar for two-player games: suggests moves, keeps the history, undo and new game. Version 3; see below | Boop, Mancala Helper, Quarto, Quixo, Squadro, Tic-Tac-Toe |
| `codes.js` | `HLCodes` | Code-breaking arithmetic: score a guess, list every code, check a code against clues | Mastermind Helper, Mastermind+ |
| `random.js` | `HLRandom` | `shuffle(list, rng)` and `seeded(seed)`, a repeatable stand-in for `Math.random` | Box Off, Cryptogram, Tiwanaku, and the tests that play random games |
| `tests/logic.test.js` | | Checks for `codes.js` and `random.js` | |
| `tests/minnie-max.test.js` | | Checks both MinnieMax modes on small game trees and on Nim | |

## MinnieMax

`minnie-max.js` is [MinnieMax](https://github.com/bracketdash/minnie-max) 3, copied in unchanged. It has two ways to choose a move, set with `mode`:

- **`"average"`** (the default, and how versions 1 and 2 worked): looks *Think N moves ahead* through every line of play and ranks each move by the average score at the end of those lines. Quick, forgiving and good at "usually works out" moves; Boop, Mancala Helper, Quarto, Quixo and Squadro use it.
- **`"minimax"`** (new in version 3): assumes both players play their best. Each player takes the move that is best for them, so a move is only as good as the opponent's best reply. Alpha-beta pruning skips lines that can't change the answer, and an optional `getStateKey(state, player)` lets it remember positions it has already worked out. Tic-Tac-Toe uses it: looking 9 moves ahead on 3 × 3 it plays perfectly.

A game whose turns sometimes repeat (an extra turn) works in either mode: the engine follows whatever player `getNextState` hands back.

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
