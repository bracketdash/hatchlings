# Quarto Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/quarto/
2. Play the game as normal: tap a piece from the pieces left to hand it over, then tap a square on the board to place it. Player 1 gives the first piece. The line above the board says which step you're on, and who won.
3. See the best move: the ringed piece is the best one to hand over, and once a piece is picked, the ringed square is the best place for it. Tapped the wrong piece? Tap the right one before it's placed. Undo moves at any time.
4. Or play against MinnieMax: the control bar has a row for each player: P1 for Player 1 (who gives the first piece) and P2 for Player 2. Choose Low, Mid or High in one row and MinnieMax plays that side by itself, thinking that hard; Manual, the default, is you. *Highlight best move*, under the rows, shows you the best move on your turns; untick it to play on your own. Choose an effort in both rows to watch MinnieMax play itself.

## How it works

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. Giving a piece and placing one are separate steps, each made by the player who decides it: the giver hands the turn over, and the other player places the piece and then gives the next one. It gets about 1 second to think over a suggestion; when it plays a side, Low, Mid or High gives it about half a second, 1 second or 4.6 seconds, and it looks as many steps ahead as it can in that time.

Tests: `node tests/rules.test.js` checks giving and placing, every kind of Quarto, and who moves next; `tests/run.html` (served over http) drives the page, including a win and a draw, a game against MinnieMax and watching it play itself.
