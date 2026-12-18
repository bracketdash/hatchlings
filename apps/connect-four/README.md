# Connect Four Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/connect-four/
2. Play the game as normal: tap a column to drop the next piece into it. Red goes first.
3. See the best next move as a faint, ringed piece where it would land, with how the game will go: a forced win (and how soon), or which move holds out longest.
4. To match a game already in progress, tap Edit board, tap a column to add a piece and tap a piece to change it (red, yellow, gone), then tap Done. Pieces always rest on the ones below.
5. Switch whose turn it is at any time, adjust how far the AI looks ahead and undo moves.
6. Or play against MinnieMax: under "You play", choose Red or Yellow, and MinnieMax plays the other side by itself, with no suggestions for you. Switch sides at any time, even mid-game, or choose Both to get the suggestions back. Undo Move takes back your last move and its reply. Choose Neither to watch MinnieMax play both sides, and pick how fast it moves: Slow, Normal or Fast.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. It looks 8 moves ahead by default. Beyond that it judges a board by the fours each player could still make, and by pieces in the middle column, which is part of the most fours. A suggestion comes within three seconds, looking as far as it can in that time.

Tests: `node tests/connectfour.test.js` checks the drops, every way to make four, boards set by hand and old saves, checks the look-ahead against a plain search to the end of the game, and plays random games; `tests/run.html` (served over http) drives the page, including a game against MinnieMax and watching it play itself.
