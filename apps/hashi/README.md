# Hashi Solver

Hashi (Hashiwokakero, also sold as Bridges) is a grid of islands, each with a number. Join them with bridges: straight across or down, one or two between any pair, never crossing, until every island has as many bridges as its number and all of them are joined into one group.

1. Go here: https://bracketdash.github.io/hatchlings/apps/hashi/
2. Pick the board size: 7 × 7, 9 × 9 or 11 × 11.
3. Tap a square, then a number from 1 to 8 to put an island there (× takes it away). On a keyboard, the arrow keys move and the digits place islands; Backspace, Delete or 0 clears.
4. Tap Solve to draw the bridges. If no answer fits, the bar turns red. If more than one does, it shows one and says so. An island that could never get its number, such as an 8 at the edge or a 3 that can only see a 1, turns red as soon as you place it.
5. Or fill in a random puzzle, one with exactly one answer.

Undo goes back a step, Clear empties the board, and the puzzle is saved in your browser. Changing size keeps the islands that still fit.

## How it works

Every pair of islands that can see each other across water is a place a bridge could go, with room for 0, 1 or 2. Before guessing, the solver narrows those down until nothing changes: an island can't get more than it needs, nor fewer than it could still reach; a bridge rules out any that would cross it; the islands must still be able to join up; and a finished group that isn't every island is a dead end (which is why two 1s never join each other). Then it tries each count for one undecided place, at the island with the fewest left, and narrows again. Most puzzles need few guesses or none. Looking for a second answer is how it knows there's more than one.

The random puzzles were made by growing a random set of bridges and keeping only puzzles with exactly one answer.

Tests: `node tests/solver.test.js` checks the rules, and the solver against a plain search that tries every count on every bridge (on 400 random small boards, and on every 7 × 7 puzzle in `puzzles.js`), and that each random puzzle has exactly one answer and solves quickly; `tests/run.html` (served over http) drives the page.
