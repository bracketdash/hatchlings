# Cryptogram Solver

Cracks a cryptogram, a saying written in a letter-swap code, and shows the likeliest reading.

1. Go here: https://bracketdash.github.io/hatchlings/apps/cryptogram/
2. Type or paste a cryptogram, or tap **Random puzzle** for a scrambled saying.
3. Tap **Solve**. The answer fills in over each code letter, in blue. If there's more than one good reading, the arrows under the board step through them, likeliest first. Tap **Stop** to end a long search early and see the best so far.
4. Know a letter already, or think the solver got one wrong? Type it on the board, then tap Solve again: it solves around the letters you typed. A letter used twice, or one standing for itself, turns red.

Turn on **Letters may stand for themselves** for puzzles that drop that usual rule. The puzzle, the letters you typed and the answer are saved in your browser.

## Words

Words come from the shared `all` and `ranked` lists in [`words/`](../../words/README.md), with word frequencies from [hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords) (CC BY-SA 4.0), plus contractions such as DON'T and a list of very common word pairs (`words.js`).

## How it works

Every word gets a cost from how often it's used: the most common words cost least. The solver looks at the puzzle's words by their shape (HELLO and STEEP are both "abccd"), tries the dictionary words of the same shape, always next on the puzzle word with the fewest readings left, and keeps the letters consistent from word to word. It keeps the readings that cost least in all, and common word pairs such as "of the" break ties. A rare word it doesn't know, such as a name, is left as unknown and filled in from the letters around it. The search runs in short slices so the page keeps responding, and stops after about 12 seconds with the best answers so far.

Tests: `node tests/cryptogram.test.js` checks the scrambling and the solver on real sayings; `tests/run.html` (served over http) drives the page.
