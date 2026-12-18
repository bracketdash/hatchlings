# Dots and Boxes Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/dots-and-boxes/
2. Play the game as normal: tap the gap between two dots to draw a line. Draw the fourth side of a box to take it, and you go again. Red goes first, and the count of boxes shows under whose turn it is. Most boxes wins.
3. See the best next move as a highlighted line, with how the game will go: a forced win when MinnieMax can see one, or which line holds out longest. The hint also says when the best line finishes a box and earns another turn.
4. To match a game already in progress, tap Edit board, tap lines to draw or erase them, and tap a finished box to change whose it is. Tap Done.
5. Switch whose turn it is at any time, adjust how far the AI looks ahead and undo moves.
6. Or play against MinnieMax: under "You play", choose Red or Blue, and MinnieMax plays the other side by itself, with no suggestions for you. Switch sides at any time, even mid-game, or choose Both to get the suggestions back. Undo Move takes back your last move and its reply. Choose Neither to watch MinnieMax play both sides, and pick how fast it moves: Slow, Normal or Fast.

The board is 3 × 3 boxes (4 × 4 dots, 24 lines), small enough for MinnieMax to see far ahead on a phone. With 9 boxes, every game has a winner.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. It looks 6 moves ahead by default, and a line that finishes a box earns another turn, so it can see a whole run of boxes being taken. Short of the end of the game it judges a board by the boxes each player has. It tries lines that take a box first, then lines that give nothing away, which finds the good moves sooner. A suggestion comes within three seconds, looking as far as it can in that time.

Tests: `node tests/dotsboxes.test.js` checks the lines and boxes, extra turns (one line finishing two boxes too), the end of the game, boards set by hand and old saves, plays random games and checks every box goes to whoever finished it, and checks MinnieMax's verdict and best move against a plain search to the end on random endgames; `tests/run.html` (served over http) drives the page, including a game against MinnieMax and watching it play itself.
