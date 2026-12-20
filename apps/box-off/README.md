# BoxOff Automator

BoxOff is a solitaire puzzle: take pegs off an 8 × 8 board two of a color at a time, when the box they mark out is empty, until the board is clear. This app doesn't play it with you; it plays a random board by itself while you watch.

1. Go here: https://bracketdash.github.io/hatchlings/apps/box-off/
2. Watch. Each visit deals a new board (16 pegs of each of four colors) and the computer starts taking pairs.
3. Pick a speed, from Slow to Plaid; it's saved in your browser for next time. The line under the board shows the most pegs cleared so far.

If it clears all 64 pegs it says so and stops. If it runs out of moves to try, it shows the best board it found and its score.

## How it works

It searches depth first: it takes the first pair it can, then the first pair after that, and so on. At a dead end it goes back to the last board that had a pair it hasn't tried yet, and tries that one. Every board you see is one legal move on from a board shown earlier. Only the speed is saved: picking a run up again would mean saving every move still untried on the way back to the deal, and a fresh deal on each visit is half the fun.

Tests: `node tests/rules.test.js` checks which moves are allowed, and that each new board has sixteen pegs of each color, shuffled; `tests/run.html` (served over http) drives the page: every move follows the rules, the speeds, a cleared board, and the saved speed (with a broken save).
