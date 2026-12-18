# Dots and Boxes Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/dots-and-boxes/
2. Play the game as normal: tap the gap between two dots to draw a line. Draw the fourth side of a box to take it, and you go again. Red goes first, and the count of boxes shows under whose turn it is. Most boxes wins.
3. See the best next move as a highlighted line, with how the game will go: a forced win when MinnieMax can see one, or which line holds out longest. The hint also says when the best line finishes a box and earns another turn.
4. To match a game already in progress, tap Edit board, tap lines to draw or erase them, and tap a finished box to change whose it is. Tap Done.
5. Switch whose turn it is at any time and undo moves.
6. Or play against MinnieMax: the control bar has a row for each player: P1 for Red (who moves first) and P2 for Blue. Choose Low, Mid or High in one row and MinnieMax plays that side by itself, thinking that hard, with no suggestions for you; Manual, the default, is you. Change either row at any time, even mid-game, or set both back to Manual to get the suggestions back. Undo Move takes back your last move and its reply. Choose an effort in both rows to watch MinnieMax play itself, each side at its own effort. The orb in each row lights while MinnieMax thinks for that side.

The board is 3 × 3 boxes (4 × 4 dots, 24 lines), small enough for MinnieMax to see far ahead on a phone. With 9 boxes, every game has a winner.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. A line that finishes a box earns another turn, so it can see a whole run of boxes being taken. Short of the end of the game it judges a board by the boxes each player has. It tries lines that take a box first, then lines that give nothing away, which finds the good moves sooner. It gets about 1 second to think over a suggestion. When it plays a side, how far it looks is up to that row's effort: Low, Mid or High gives it about half a second, 1 second or 4.6 seconds, and it looks as many moves ahead as it can in that time. That's the most it takes: once it has seen all it can, it moves, after at least a third of a second so you can follow along.

Tests: `node tests/dotsboxes.test.js` checks the lines and boxes, extra turns (one line finishing two boxes too), the end of the game, boards set by hand and old saves, plays random games and checks every box goes to whoever finished it, and checks MinnieMax's verdict and best move against a plain search to the end on random endgames; `tests/run.html` (served over http) drives the page, including a game against MinnieMax and watching it play itself.
