# Mancala Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/mancala-helper/
2. Play the game as normal.
3. See the best next move highlighted, and whether it gives you another turn or captures stones. The line above the board says whose turn it is. When a side runs out, the rest of the stones go to their stores and it says who won.
4. Optionally adjust how long the AI thinks and undo moves.
5. Or play against MinnieMax: under "You play", choose Bottom or Top, and MinnieMax plays the other side by itself, with no suggestions for you. Switch sides at any time, even mid-game, or choose Both to get the suggestions back. Undo Move takes back your last move and its reply. Choose Neither to watch MinnieMax play both sides, and pick how fast it moves: Slow, Normal or Fast.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. It looks 10 moves ahead by default, counting extra turns. However far ahead you ask it to look, a suggestion comes within three seconds.

Tests: `node tests/rules.test.js` checks sowing, captures, extra turns and the end of the game; `tests/run.html` (served over http) drives the page, including a game against MinnieMax and watching it play itself.
