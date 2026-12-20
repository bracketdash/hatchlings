# Wordle Helper

Suggests the best next guess in Wordle from the guesses you've made and the colors the game gave them.

1. Go here: https://bracketdash.github.io/hatchlings/apps/wordle/
2. Type your first guess into the five boxes. Each letter moves you on to the next box.
3. Under each letter, tap the color the game gave it: green, yellow or gray. A letter starts out gray.
4. **Best next guess** shows the word to try next. **Add to guesses** puts it in a new row, ready for its colors.
5. **+** adds a row for another guess (keeping the green letters in place), and **−** removes the last one. **Clear** starts a new puzzle.

Before any guess it suggests CRATE. If no word fits the colors, it says so: a color or letter above is probably off. The guesses and their colors are saved in your browser.

The keyboard moves around the guesses as you'd expect: the arrow keys and Tab move between letters and rows, Enter or → at the end of the last row starts a new one, Backspace and Delete clear letters, and Backspace on an empty last row removes it.

## Words

Guesses and suggestions come from the `wordle` list in [`words/`](../../words/README.md): every five-letter word Wordle accepts.

## How it works

The helper keeps every word that would have got exactly the colors you entered for each guess, worked out the way the game does it (greens first, then each other letter turns yellow only while the answer still has a copy of it left, so repeated letters come out right). Wordle's answers are everyday words, so from the words left it looks first at the 10,000 most used (from the shared list of most used words), and counts a more common word as a likelier answer. Of those, it suggests the one whose letters, and letters in their places, are shared by the most likely answers: its colors then tell the most about the rest. Played on common words, it solves most in 3 or 4 guesses.

Tests: `node tests/solver.test.js` checks the colors (repeated letters included), the word filter, solving sample answers, that suggestions are everyday words, and how many guesses it takes on 60 common words; `tests/run.html` (served over http) drives the page: typing, colors, adding and removing rows, saving and Clear, the keyboard, and the big-screen layout.
