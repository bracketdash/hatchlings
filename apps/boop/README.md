# Boop Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/boop/
2. Play the game as normal: tap a kitten or cat in your hand, then an empty square to put it there. Lime goes first. The line above the bed says whose turn it is, and who won.
3. See the best next move: the piece to play and the square to put it on are ringed, and the hint under the bed says when a player can force a win. Undo moves at any time.
4. Or play against MinnieMax: the control bar has a row for each player: P1 for Lime (who moves first) and P2 for Orange. Choose Low, Mid or High in one row and MinnieMax plays that side by itself, thinking that hard; Manual, the default, is you. *Highlight best move*, under the rows, shows you the best move on your turns; untick it to play on your own. Choose an effort in both rows to watch MinnieMax play itself.

## How it works

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. It gets about 1 second to think over a suggestion; when it plays a side, Low, Mid or High gives it about half a second, 1 second or 4.6 seconds, and it looks as many moves ahead as it can in that time. Beyond that it judges a board by each player's cats (on the bed or in hand) and kittens on the bed.

Pieces get booped back and forth, so a game could go round in circles: if the same position comes up three times, the game is a draw.

Tests: `node tests/rules.test.js` checks the booping, graduating and winning rules; `tests/run.html` (served over http) drives the page, including a game against MinnieMax, watching it play itself and a draw by repetition.
