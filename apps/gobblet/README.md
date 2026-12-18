# Gobblet Gobblers Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/gobblet/
2. Play the game as normal: tap a piece (one in your hand, or one of yours on top of a stack), then the square it goes to. A bigger piece can cover a smaller one, anyone's. Tap a piece again to put it back. Orange goes first.
3. See the best next move: the piece to play is ringed, and a faint, ringed piece shows where it goes, with a forced win (and how soon) when MinnieMax can see one.
4. Pieces hidden under others show as small dots in the corner of their square, so you don't lose track of them.
5. To match a game already in progress, tap Edit board. Tap a piece from either side, then a square to put it there; tap a square with nothing picked up to take its top piece off. Tap Done when the board matches yours.
6. Switch whose turn it is at any time and undo moves.
7. Or play against MinnieMax: the control bar has a row for each player: P1 for Orange (who moves first) and P2 for Blue. Choose Low, Mid or High in one row and MinnieMax plays that side by itself, thinking that hard; Manual, the default, is you. Change either row at any time, even mid-game. *Highlight best move*, under the rows, shows you the best move on your turns; untick it to play on your own. It is grayed out while MinnieMax plays both sides. Undo Move takes back your last move and its reply. Choose an effort in both rows to watch MinnieMax play itself, each side at its own effort. The orb in each row lights while MinnieMax thinks for that side. If the same position comes up three times, the game is a draw, so it never goes round in circles.

Lifting a piece can show what it was hiding. If that shows the other player three in a row, they win, unless the piece you lifted lands on that line and covers part of it again. Only when they have no line does a line of your own win.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. It gets about 1 second to think over a suggestion. When it plays a side, how far it looks is up to that row's effort: Low, Mid or High gives it about half a second, 1 second or 4.6 seconds, and it looks as many moves ahead as it can in that time. That's the most it takes: once it has seen all it can, it moves, after at least a third of a second so you can follow along. Beyond that it judges a board by the lines each player is building and the big pieces they have showing or still in hand, since only a bigger piece can cover one.

Tests: `node tests/gobblet.test.js` checks putting pieces down, covering, moving, what a lift reveals, wins, boards set by hand and old saves, checks every move's score against a plain search, and plays random games; `tests/run.html` (served over http) drives the page, including a game against MinnieMax, watching it play itself and a draw by repetition.
