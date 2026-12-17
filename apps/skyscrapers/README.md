# Skyscrapers Solver

1. Go here: https://bracketdash.github.io/hatchlings/apps/skyscrapers/
2. Enter the clues along the outside of the grid, or tap "random puzzle" to try one.
3. A solution will be filled in if one can be found.

Tests: `node tests/solver.test.js` checks the solver against a brute-force search, and that each puzzle in `puzzles.js` has exactly one answer; `tests/run.html` (served over http) drives the page.
