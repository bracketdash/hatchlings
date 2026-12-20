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

Guesses come from the `wordle` list in [`words/`](../../words/README.md): every five-letter word Wordle accepts. Suggestions come from the `answers` list: Wordle's own 2,309 answers (the original game's list, less the six the New York Times took out).

## How it works

The helper keeps every word that would have got exactly the colors you entered for each guess, worked out the way the game does it (greens first, then each other letter turns yellow only while the answer still has a copy of it left, so repeated letters come out right). From the words left, it looks at Wordle's own answers, each as likely as the next, and suggests the one whose letters, and letters in their places, are shared by the most of them: its colors then tell the most about the rest. Since late 2022 the Times has picked some answers by hand from outside that list, so once no answer fits, it falls back to the 10,000 most used words (from the shared list of most used words), counting a more common word as a likelier answer, and then to any word. Played from CRATE on a spread of Wordle's answers, it averages 3.6 guesses (ranked by common words, as it used to be, it averaged 4.0).

Tests: `node tests/solver.test.js` checks the colors (repeated letters included), the word filter, solving sample answers, that suggestions are Wordle's answers, finding words from outside that list, and how many guesses it takes on 58 of Wordle's answers; `tests/run.html` (served over http) drives the page: typing, colors, adding and removing rows, saving and Clear, the keyboard, and the big-screen layout.
