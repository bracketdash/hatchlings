# Word Finder

1. Go here: https://bracketdash.github.io/hatchlings/apps/word-finder/
2. Enter the word clues if any letters are known ("?" for unknown letters)
   - Leave blank before first known letter if number of letters before is unknown
   - Leave blank after last known letter if number of letters after is unknown
   - Leave completely blank for no restrictions
3. Enter word length information, if known
4. Select whether the length is an exact, minimum, or maximum value
5. Enter known or restricted letters
   - Leave blank for no restrictions
6. Choose how the letters should be used
7. See the list of possible words!

Tests: `node tests/finder.test.js` checks the search against a plain filter over the whole word list; `tests/run.html` (served over http) drives the page.
