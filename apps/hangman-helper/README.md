# Hangman Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/hangman-helper/
2. Input the board, with any known letters and "?" for unknown letters, or tap "random puzzle" to try one.
3. Tap letters to cross off the ones already tried.
4. See the suggested letter highlighted, and the chances of each other letter.

Word lists: the shared `all` and `ranked` lists in [`words/`](../../words/README.md), with word frequencies from
[hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords) (CC BY-SA 4.0). Tests: `node tests/solver.test.js`, and `tests/run.html` served over http.
