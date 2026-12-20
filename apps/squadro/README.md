# Squadro Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/squadro/
2. Play the game as normal: tap one of your pieces to move it along its lane. Lime goes first. The line above the board says whose turn it is, and who won.
3. See the best next move: the piece to move is highlighted, and the hint under the board says when a player can force a win.
4. To match a game already in progress, tap Edit board, tap a piece, then a square on its lane to move it there (tap the piece again to turn it around, so it's coming back; a piece coming back onto its own edge is home), then tap Done. Switch whose turn it is at any time and undo moves.
5. Or play against MinnieMax: the control bar has a row for each player: P1 for Lime (who moves first) and P2 for Orange. Choose Low, Mid or High in one row and MinnieMax plays that side by itself, thinking that hard; Manual, the default, is you. *Highlight best move*, under the rows, shows you the best move on your turns; untick it to play on your own. Choose an effort in both rows to watch MinnieMax play itself.

## How it works

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. It gets about 1 second to think over a suggestion; when it plays a side, Low, Mid or High gives it about half a second, 1 second or 4.6 seconds, and it looks as many moves ahead as it can in that time. Beyond that it judges a board by how far along each player's four best pieces are, since four pieces home wins.

The rules live in `squadro.js`. For editing, it also reads a piece's place on its trip from the board, from waiting on its own edge, out across the crossings to the far edge and back, to home: going out and coming back pass the same squares, facing opposite ways, so tapping the picked piece again flips it between the two. A board that a game can't have (a piece off its lane, two in one lane, or two on one square) can't be made, and a saved step like that is dropped.

Jumped pieces go back to the start of their trip, so a game could go around in circles: if the same position comes up three times, the game is a draw.

Tests: `node tests/rules.test.js` checks the speeds, the jumps, the turn at the far side, the win, which boards a game can have, and moving and turning pieces while editing; `tests/run.html` (served over http) drives the page, including switching turns, editing the board, a game against MinnieMax and watching it play itself.
