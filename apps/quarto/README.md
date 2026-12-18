# Quarto Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/quarto/
2. Select a piece below the board to see the best place to put it.
3. Place a piece on the board to see the best piece below to give to your opponent.
4. Optionally adjust how long the AI thinks and undo moves.
5. Or play against MinnieMax: under "You play", choose P1 (Player 1, who moves first) or P2 (Player 2), and MinnieMax plays the other side by itself, with no suggestions for you. Switch sides at any time, even mid-game, or choose Both to get the suggestions back. Undo Move takes back your last move and its reply. Choose Neither to watch MinnieMax play both sides.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. It looks 4 steps ahead by default; giving a piece and placing one each count as a step. How far it looks is up to the effort you choose: Low, Medium (the default) or High gives it about half a second, 1 second or 4.6 seconds, and it looks as many moves ahead as it can in that time. Its own moves take that long too, so they're easy to follow.

Tests: `node tests/rules.test.js` checks giving and placing, every kind of Quarto, and who moves next; `tests/run.html` (served over http) drives the page, including a game against MinnieMax and watching it play itself.
