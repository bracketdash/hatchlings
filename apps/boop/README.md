# Boop Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/boop/
2. Play the game as normal.
3. See the best next move: the piece to play and the square to put it on are ringed, and the hint under the bed says when a player can force a win. The line above the bed says whose turn it is, and who won.
4. Optionally undo moves.
5. Or play against MinnieMax: the control bar has a row for each player: P1 for Lime (who moves first) and P2 for Orange. Choose Low, Mid or High in one row and MinnieMax plays that side by itself, thinking that hard; Manual, the default, is you. Change either row at any time, even mid-game. *Highlight best move*, under the rows, shows you the best move on your turns; untick it to play on your own. It is grayed out while MinnieMax plays both sides. Undo Move takes back your last move and its reply. Choose an effort in both rows to watch MinnieMax play itself, each side at its own effort. The orb in each row lights while MinnieMax thinks for that side. If the same position comes up three times, the game is a draw, so it never goes round in circles.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. It gets about 1 second to think over a suggestion. When it plays a side, how far it looks is up to that row's effort: Low, Mid or High gives it about half a second, 1 second or 4.6 seconds, and it looks as many moves ahead as it can in that time. That's the most it takes: once it has seen all it can, it moves, after at least a third of a second so you can follow along.

Tests: `node tests/rules.test.js` checks the booping, graduating and winning rules; `tests/run.html` (served over http) drives the page, including a game against MinnieMax, watching it play itself and a draw by repetition.
