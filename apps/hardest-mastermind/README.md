# Hardest Mastermind

Mastermind against a code-maker that dodges every guess for as long as it can.

1. Go here: https://bracketdash.github.io/hatchlings/apps/hardest-mastermind/
2. Tap four colors (or type 1 to 6), then **Check**. The erase button takes the last peg back.
3. The key pins score the guess: a red pin for each peg of the right color in the right place, a white pin for each right color in the wrong place. They never say which pegs they mean.
4. Keep guessing until you get four red pins. There's no limit on guesses; **Codes that fit** counts the codes still possible.

**Give up** (tap twice) shows a code that fits every answer; **Play again** starts a new game. There's nothing to set up: every game is the classic board of 4 pegs and 6 colors, repeats allowed (1,296 codes). The game is saved in your browser.

## How it cheats

There is no secret code. After each guess, the game looks at every code that still fits all the pins so far, groups them by the pins each would give your guess, and answers with the biggest group: the pins that rule out the fewest codes. Hardest Wordle plays Wordle the same way.

It never contradicts itself. Every pin it shows is true for every code left, so you can never catch it out, and the same game and guess always get the same pins. It only lets you win once a single code is left and you guess it. When groups tie, it shows the pins that give least away (fewer red, then fewer white), then picks one of those at random, the same one every time for that game.

Opening with red, red, blue, blue gets no pins at all and still leaves 256 codes. A player who always guesses a code that fits needs about 7 guesses; a good one splits the codes left into small groups.

Scoring comes from `HLCodes.score` and every code from `HLCodes.allCodes`, in [`logic/codes.js`](../../logic/README.md); the tie-break picks with `HLRandom.seeded`.

Tests: `node tests/rules.test.js` checks the 1,296 codes, that each answer is the biggest group (against pins counted by hand), fits a real code and never contradicts itself, that a win only comes with one code left, the tie rule, and broken saves; `tests/run.html` (served over http) drives the page: picking colors and typing, checking, saving and a broken save, winning, giving up, quick taps, and the phone and big-screen layouts.
