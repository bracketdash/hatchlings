# Squadro Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/squadro/
2. Play the game as normal.
3. See the best next move: the piece to move is highlighted, and the hint under the board says when a player can force a win. The line above the board says whose turn it is, and who won.
4. Optionally adjust how long the AI thinks and undo moves.
5. Or play against MinnieMax: under "You play", choose P1 to play Lime (who moves first) or P2 to play Orange, and MinnieMax plays the other side by itself, with no suggestions for you. Switch sides at any time, even mid-game, or choose Both to get the suggestions back. Undo Move takes back your last move and its reply. Choose Neither to watch MinnieMax play both sides.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. How far it looks is up to the effort you choose: Low, Medium (the default) or High gives it about half a second, 1 second or 4.6 seconds, and it looks as many moves ahead as it can in that time. Its own moves take that long too, so they're easy to follow.

Tests: `node tests/rules.test.js` checks the speeds, the jumps, the turn at the far side and the win; `tests/run.html` (served over http) drives the page, including a game against MinnieMax and watching it play itself.
