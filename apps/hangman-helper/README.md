# Hangman Helper

1. Go here: https://bracketdash.github.io/hangman-helper/
2. Input the board, with any known letters and "?" for unknown letters.
3. Click on letters to mark them as already tried.
4. See the suggested letter in green, and the probabilities of other possible letters.

Word lists: [bracketdash/wordlist](https://github.com/bracketdash/wordlist), and word frequencies from
[hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords) (CC BY-SA 4.0), rebuilt with
`node tools/build-ranked.js en_50k.txt`. Tests: `node tests/solver.test.js`, and `tests/run.html` served over http.
