# Code Breaker

A helper for any guess-the-secret-code game: Mastermind-style color pegs, Bulls and Cows, Bagels (Pico Fermi) and the like.

1. Go here: https://bracketdash.github.io/hatchlings/apps/code-breaker/
2. On the **Setup** tab, tell it how your game works:
   - **Code length**: 2 to 8.
   - **Each digit**: from 0 or 1, up to any digit from 1 to 9. For a color game, number the colors.
   - **Secret code may have repeats** and **Guesses may have repeats**.
   - **Feedback after each guess**: bulls and cows (right place, and right digit in the wrong place, like red and white pegs), just bulls, or just cows.
3. Tap **Start breaking**. The **Solver** tab shows the best next guess.
4. Tap **Use this guess** to copy it into a new row, play it in your game, then pick its bulls and cows from the row's menus. Or tap **Add my own guess** and type what you played. (In a just-cows game, choose "Solved it!" from the menu when you crack it.)
5. Beside each guess is the helper's pick for that turn, so you can see how your game went compared with its advice. A ✓ means you took it. Each row also says how many codes still fit after it.
6. If no code fits your answers, it says which guess to check.

Changing the setup starts a new game. **Bring them back** restores your guesses until you change something else. The game is saved in your browser.

## How the suggestions work

The helper finds every code that fits the answers so far, by a search that drops a whole branch as soon as it can't fit. When far too many fit to list (an 8-digit code from 0 to 9 has 100 million), it works from a spread-out sample instead. Then it tries candidate guesses against those codes and picks the one that leaves the fewest on average, preferring a guess that could be the answer itself. Before the first guess, every guess with the same pattern of repeats is equally good, so it only compares one of each (1123, 1122, 1234 ...).

Against the classic four digits from 1 to 6, it averages about 4.4 guesses and never needs more than 6. Against Bulls and Cows (four different digits from 0 to 9), it averages about 5.1 and rarely needs more than 6.

Tests: `node tests/solver.test.js` checks the search against a brute-force list of codes and plays whole games in every setup; `tests/run.html` (served over http) drives the page.
