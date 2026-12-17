# Cryptogram Solver

1. Go here: https://bracketdash.github.io/hatchlings/apps/cryptogram/
2. Type or paste a cryptogram, or tap Random Puzzle for one.
3. Tap Solve to see the likeliest answer, and step through the others with the arrows.
4. Change any letter on the board and tap Solve again to solve around it.

Word lists: the shared `all` and `ranked` lists in [`words/`](../../words/README.md), with word frequencies from
[hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords) (CC BY-SA 4.0).

Tests: `node tests/cryptogram.test.js` checks the scrambling and the solver on real sayings; `tests/run.html` (served over http) drives the page.
