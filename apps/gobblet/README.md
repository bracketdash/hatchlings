# Gobblet Gobblers Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/gobblet/
2. Play the game as normal: tap a piece (one in your hand, or one of yours on top of a stack), then the square it goes to. A bigger piece can cover a smaller one, anyone's. Tap a piece again to put it back. Orange goes first.
3. See the best next move: the piece to play is ringed, and a faint, ringed piece shows where it goes, with a forced win (and how soon) when MinnieMax can see one.
4. Pieces hidden under others show as small dots in the corner of their square, so you don't lose track of them.
5. To match a game already in progress, tap Edit board. Tap a piece from either side, then a square to put it there; tap a square with nothing picked up to take its top piece off. Tap Done when the board matches yours.
6. Switch whose turn it is at any time, choose how hard the AI thinks (its effort) and undo moves.
7. Or play against MinnieMax: under "You play", choose P1 to play Orange (who moves first) or P2 to play Blue, and MinnieMax plays the other side by itself, with no suggestions for you. Switch sides at any time, even mid-game, or choose Both to get the suggestions back. Undo Move takes back your last move and its reply. Choose Neither to watch MinnieMax play both sides.

Lifting a piece can show what it was hiding. If that shows the other player three in a row, they win, unless the piece you lifted lands on that line and covers part of it again. Only when they have no line does a line of your own win.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. How far it looks is up to the effort you choose: Low, Medium (the default) or High gives it about half a second, 1 second or 4.6 seconds, and it looks as many moves ahead as it can in that time. Its own moves take that long too, so they're easy to follow. Beyond that it judges a board by the lines each player is building and the big pieces they have showing or still in hand, since only a bigger piece can cover one.

Tests: `node tests/gobblet.test.js` checks putting pieces down, covering, moving, what a lift reveals, wins, boards set by hand and old saves, checks every move's score against a plain search, and plays random games; `tests/run.html` (served over http) drives the page, including a game against MinnieMax and watching it play itself.
