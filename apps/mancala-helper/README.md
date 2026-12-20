# Mancala Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/mancala-helper/
2. Play the game as normal: tap one of your pits to sow its stones. Bottom goes first, from the row nearest you, and its store is the big pit on the right. The line above the board says whose turn it is.
3. See the best next move highlighted, and whether it gives you another turn or captures stones. Undo moves at any time.
4. When a side runs out, the rest of the stones go to their stores and the line above the board says who won.
5. Or play against MinnieMax: the control bar has a row for each player: P1 for Bottom (who moves first) and P2 for Top. Choose Low, Mid or High in one row and MinnieMax plays that side by itself, thinking that hard; Manual, the default, is you. *Highlight best move*, under the rows, shows you the best move on your turns; untick it to play on your own. Choose an effort in both rows to watch MinnieMax play itself.

## How it works

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. A move that ends in your store earns another turn, so it can see a run of turns being chained together. It gets about 1 second to think over a suggestion; when it plays a side, Low, Mid or High gives it about half a second, 1 second or 4.6 seconds, and it looks as many moves ahead as it can in that time. Beyond that it judges a board by how far ahead each player's store is.

Tests: `node tests/rules.test.js` checks sowing, captures, extra turns and the end of the game; `tests/run.html` (served over http) drives the page, including a game against MinnieMax and watching it play itself.
