# Logic

Code shared by the puzzle and strategy apps. Each file works in a page (as a plain `<script>`, no build step) and in Node (`require`).

| File | Global | What it does | Used by |
| --- | --- | --- | --- |
| `minnie-max.js` | `MinnieMax` | The look-ahead engine and control bar for two-player games: suggests moves, keeps the history, undo and new game | Boop, Mancala Helper, Quarto, Quixo, Squadro |
| `codes.js` | `HLCodes` | Code-breaking arithmetic: score a guess, list every code, check a code against clues | Mastermind Helper, Mastermind+ |
| `random.js` | `HLRandom` | `shuffle(list, rng)` and `seeded(seed)`, a repeatable stand-in for `Math.random` | Box Off, Cryptogram, Tiwanaku, and the tests that play random games |
| `tests/logic.test.js` | | Checks for `codes.js` and `random.js` | |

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
