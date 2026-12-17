# Pathfinder Solver

1. Go here: https://bracketdash.github.io/hatchlings/apps/pathfinder/
2. Enter the clues in the grid, or tap "random puzzle" to try one.
3. Hit the "Complete the grid" button.

Tests: `node tests/solver.test.js` checks the solver on random paths with some numbers hidden, impossible clues, and that each puzzle in `puzzles.js` has exactly one answer; `tests/run.html` (served over http) drives the page.
