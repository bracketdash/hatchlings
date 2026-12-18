# Squadro Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/squadro/
2. Play the game as normal.
3. See the best next move: the piece to move is highlighted, and the hint under the board says when a player can force a win. The line above the board says whose turn it is, and who won.
4. Optionally adjust how long the AI thinks and undo moves.
5. Or play against MinnieMax: under "You play", choose Lime or Orange, and MinnieMax plays the other side by itself, with no suggestions for you. Switch sides at any time, even mid-game, or choose Both to get the suggestions back. Undo Move takes back your last move and its reply. Choose Neither to watch MinnieMax play both sides, and pick how fast it moves: Slow, Normal or Fast.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. It looks 10 moves ahead by default. However far ahead you ask it to look, a suggestion comes within three seconds.

Tests: `node tests/rules.test.js` checks the speeds, the jumps, the turn at the far side and the win; `tests/run.html` (served over http) drives the page, including a game against MinnieMax and watching it play itself.
