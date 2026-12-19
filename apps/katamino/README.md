# Katamino Solver

Katamino is a box of the twelve pentominoes (pieces made of five squares, named F I L N P T U V W X Y Z for the letters they look like) and a board 5 squares tall. A slider sets how wide the board is, and a puzzle is a set of that many pieces that must fill it exactly, turned and flipped any way you like.

1. Go here: https://bracketdash.github.io/hatchlings/apps/katamino/
2. Tap the pieces you're playing with. The board grows one column per piece.
3. Tap **Solve** to see them packed in. Use ◀ and ▶ to look through the other answers (it counts up to 50).
4. Or pick a random set that fits, from 3 to 12 pieces: the link deals a new set the same size as the one you have (five pieces if you have fewer than three), and − and + deal one a piece smaller or bigger.

The bar under the board turns green when it's solved and red when the pieces can't fill their board. Undo goes back a step, Clear puts every piece back, and your pieces are saved in your browser.

## How it works

The solver fills the board one square at a time, column by column from the left: it takes the first empty square and tries each unused piece there, in each of the ways it can lie (63 between the twelve pieces), backing up when nothing fits. After placing a piece, it checks the empty squares that are walled off from each other: each patch must hold a whole number of pieces (a multiple of 5 squares), or that path is a dead end. The first answer comes in a few hundredths of a second even for all twelve pieces.

Two answers that are mirror images of each other (flipped left to right, or upside down) count as one, since you can get either from the other by turning the board over.

Tests: `node tests/solver.test.js` checks the pieces (the 63 ways they can lie), the rules, the solver against a plain search that lists every place each piece could go (on every set of 3, 4 and 5 pieces), and the well-known count of 1,010 ways to fill a 5 × 12 with all twelve; `tests/run.html` (served over http) drives the page.
