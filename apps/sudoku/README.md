# Sudoku Solver

1. Go here: https://bracketdash.github.io/hatchlings/apps/sudoku/
2. Type in your puzzle as it stands: tap a square, then a number (or use your keyboard). You can also paste a whole puzzle written as digits, with `0` or `.` for blanks.
3. Once only one answer fits, the helper rings the next square you can fill, pencils in its number, and says why: "It's the only square in the top-middle box where an 8 can go."
4. When getting there takes a few steps of ruling numbers out, it lists those steps first and marks the squares they mention.
5. Tap **Fill in the 8** to take the hint, or **Solve it all** to fill in every square. The helper's numbers are colored so you can tell them from yours.
6. Pick the puzzle you're playing:
   - **9 × 9**, **6 × 6** or **4 × 4**: the mini sizes are great for younger players.
   - **Diagonals need 1 to 9 too** (X-Sudoku): both long diagonals hold every number once.
   - **Four shaded boxes need 1 to 9 too** (Windoku, also called Hyper Sudoku; 9 × 9 only).
7. Turn on *Show what each square could be* to see the pencil marks for every empty square.
8. Tap **Example** for a fresh puzzle to try, in whatever size and rules are picked. Undo goes back a step, and the puzzle is saved in your browser.

If a number clashes with another in the same row, column or box, both turn red. If the numbers don't clash but no answer fits, the helper marks the squares most likely to be wrong.

On a keyboard, the arrow keys move between squares, digits fill them in, and Backspace, Delete, 0 or . clears them.

## How the hints work

The hints use the techniques people use, in roughly this order: a number with only one place left in a box, row or column; a square with only one number left; a number confined to where a box and a line overlap; pairs and triples of squares (or numbers) that lock each other in; and X-wings. Each hint lists only the steps that lead to it. A few very hard puzzles need tricks beyond these; then the helper says so and takes the next number from the solution.

The Example puzzles only need the first three techniques, so every step can be explained.

Tests: `node tests/engine.test.js` checks the layouts, reading pasted puzzles, the hints, the solver and the puzzle maker; `tests/run.html` (served over http) drives the page.
