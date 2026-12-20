# Skyscrapers Solver

Skyscrapers is a 5 × 5 Latin square seen from outside: every row and column holds one building of each height from 1 to 5, and each clue around the edge says how many buildings can be seen from there, since a taller building hides every shorter one behind it.

1. Go here: https://bracketdash.github.io/hatchlings/apps/skyscrapers/
2. Type the clues into the boxes around the city, leaving a box empty where your puzzle has no clue. Only 1 to 5 can be typed; a second digit takes the place of the first.
3. The city fills in as soon as the clues fit one, with taller buildings shaded deeper. If the clues fit more than one city, it shows one and says so; if they fit none, the bar turns red.
4. Or fill in a random puzzle, one with exactly one answer.

Undo takes back the last change, Clear empties every clue box, and the clues are saved in your browser, so a reload brings back the same city.

## How it works

The solver fills the city a square at a time, row by row from the top left, trying each height that isn't already in that row or column. Because rows fill from the left and columns from the top, the left and top clues are checked as it goes: the buildings seen so far can't be more than the clue, and the heights still to come must be able to make up the rest. The right and bottom clues are checked once a row or column is full. Looking for a second answer is how it knows there's more than one. Even a puzzle with no answer takes well under a second.

Tests: `node tests/solver.test.js` checks counting what can be seen, the solver on known answers and impossible clues, the number of answers it finds against a brute-force search of all 161,280 grids (none, one or more than one, on 120 sets of clues), and that each puzzle in `puzzles.js` has exactly one answer and solves quickly; `tests/run.html` (served over http) drives the page: typing clues, clues that can't work, more than one answer, Clear, random puzzles, Undo, saving and reloading, and a broken save.
