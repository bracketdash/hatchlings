# BoxOff Automator

1. Go here: https://bracketdash.github.io/hatchlings/apps/box-off/
2. Watch as it generates and then solves a random starting state.

Tests: `node tests/rules.test.js` checks which moves are allowed, and that each new board has sixteen pegs of each color, shuffled; `tests/run.html` (served over http) drives the page.
