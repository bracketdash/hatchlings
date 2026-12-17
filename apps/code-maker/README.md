# Code Maker

Crack a secret code, Mastermind-style, against a code-maker that never actually picks one. (It used to be called Mastermind+.)

1. Go here: https://bracketdash.github.io/hatchlings/apps/code-maker/
2. On the **Setup** tab, choose the game, with the same choices as [Code Breaker](../code-breaker/):
   - **Code length**: 2 to 8.
   - **Each digit**: from 0 or 1, up to any digit from 1 to 9. Each digit has its own colour, like Mastermind's pegs.
   - **Secret code may have repeats** and **Guesses may have repeats**.
   - **Feedback after each guess**: bulls and cows (red and white pins), just bulls, or just cows.
3. Tap **Start playing**. Tap or type a guess, then **Submit** it (or press Enter).
4. Red pins are right digits in the right place; white pins are right digits in the wrong place. Keep guessing until every pin is red. Good luck.

**Undo** takes back your last guess. **Give up** shows you a code that fits every answer. **New game** starts again. Changing the setup starts a new game too, and **Bring them back** restores the old one until you change something else. The game is saved in your browser.

## How it cheats

There is no secret. After each guess, Code Maker looks at every code that still fits all its answers, groups them by the pins each would give your guess, and answers with the biggest group: the answer that rules out the fewest codes. Every answer fits at least one real code, so you can never prove it cheated, but you only win once your guesses leave a single code and you guess it.

It stays consistent, too. The same game and guess always get the same answer. A guess you take back with Undo still counts behind the scenes, so guessing it again gets the same pins. Giving up shows a code that fits every answer, including the ones you took back.

If the secret may repeat digits but guesses may not, the last code left might be one no guess can spell (like 1111). Then you win as soon as it's the only code left.

When far too many codes fit to list (an 8-digit code from 0 to 9 has 100 million), it weighs the answers on a spread-out sample of codes that fit, so each answer still comes from a real code. The rules and the search come from Code Breaker's `solver.js`.

## Tests

- `node tests/maker.test.js` checks the answers against a brute-force count in every kind of game: each one fits a real code, rules out as few codes as possible, and lets you win only with one code left.
- `tests/run.html` drives the real page in a frame (serve the folder over http first).
