# Bananagrams Solver

1. Go here: https://bracketdash.github.io/hatchlings/apps/bananagrams/
2. Input your tiles.
3. Add any words your group deems invalid, if any.
4. Hit enter or click "Solve" and watch it go!

Tests: `node tests/solver.test.js` checks that every board the solver finishes follows the rules, that every hand of two or three tiles gets the right answer, and that it solves most real hands quickly; `tests/run.html` (served over http) drives the page.
