# Hardest Wordle

Wordle against an answer that dodges every guess for as long as it can.

1. Go here: https://bracketdash.github.io/hatchlings/apps/hardest-wordle/
2. Type a five-letter word on the keyboard below the board (or your own keyboard), then press **Enter**.
3. Each letter turns green (right letter, right place), yellow (in the word, somewhere else) or gray (not in the word). The keyboard keeps the best color each letter has shown.
4. Keep guessing until every letter is green. There's no limit on guesses; **Words that fit** counts the words still possible, and **Best** is your fewest guesses for a win.

**Give up** (tap twice) shows a word that fits every color. Under **New game**, choose the answers (**Wordle's** own or **Any word** Wordle takes) and **Hard mode** (every green must stay put and every yellow letter must be used), then **Start a new game**. The game and your best scores are saved in your browser.

## How it cheats

There is no secret word. After each guess, the game looks at every word that still fits all the colors so far, groups them by the colors each would give your guess, and answers with the biggest group: the colors that rule out the fewest words. Code Maker plays Mastermind the same way.

It never contradicts itself. Every color it shows is true for every word left, so you can never catch it out, and the same game and guess always get the same colors. It only lets you win once a single word is left and you guess it. When groups tie, it shows the colors that give least away (fewer greens, then fewer yellows), then picks one of those at random, the same one every time for that game.

Opening with CRATE gets five grays and still leaves 246 of Wordle's answers. A player who always guesses a word that fits needs 7 to 9 guesses (7.6 on average); a good one splits the words left into small groups.

## Words

The answers are Wordle's own: the 2,309 words in the shared `answers` list (in [`words/`](../../words/README.md)). That's the original game's list of 2,315 answers, less the six the New York Times took out after buying it (AGORA, PUPAL, LYNCH, FIBRE, SLAVE and WENCH). Since late 2022 the Times has picked each day's answer by hand, now and then from outside this list, so no public list matches it exactly. Guesses can be any of the 14,855 five-letter words Wordle accepts (the `wordle` list), and **Any word** lets every one of them be the answer too.

Wordle's colors, repeated letters included, come from `HLCodes.colors` in [`logic/codes.js`](../../logic/README.md), shared with Wordle Helper.

Tests: `node tests/rules.test.js` checks the answer list, that each answer is the biggest group (against a count done by hand), fits a real word and never contradicts itself, that a win only comes with one word left, the tie rule, hard mode, and broken saves; `tests/run.html` (served over http) drives the page: typing, bad words, saving and a broken save, winning and the best score, giving up, the new game settings, quick taps, and the phone and big-screen layouts.
