# Word Finder

Lists every word that fits what you know: letters in order, a length, and letters the word may, must or can't use. Handy for crosswords, Scrabble and other word games that don't have their own app here.

1. Go here: https://bracketdash.github.io/hatchlings/apps/word-finder/
2. Under **Word clues**, type the letters you know, in order, with `?` for each gap. The clues can sit anywhere in the word: `W?RD` finds WARD, WORD and SWORDS. Anything that isn't a letter turns into `?`. Leave it blank if you know no letters in order.
3. Under **Word length**, type how many letters, then pick whether the word is exactly, at least or at most that long. Leave it blank for any length.
4. Under **Letters**, type your tiles (or the letters to rule out), then pick how the word uses them: some or all of them, with or without repeats; all of them, with or without repeats; or none of them. Letters already in the clues don't count against these: with clues `Q` and letters `UIT`, QUIT fits.
5. The words that fit show up as you type, A to Z, 100 at a time; **Show 100 more** lists the next ones.

The boxes and the options under them are saved in your browser.

## Words

Words come from the `all` list in [`words/`](../../words/README.md), about 349,000 words, so expect some unusual ones among the everyday words.

## How it works

The word list is read into a compact letter tree once, just after the page loads. The search walks it from A to Z, checking each word against the clues, the length and the letters, and stops as soon as it has enough, so a list shows up at once even when thousands of words fit. A word longer than an exact or largest length cuts off the whole branch below it.

Tests: `node tests/finder.test.js` checks the search against a plain filter over the whole word list; `tests/run.html` (served over http) drives the page: the empty start, clues, Show more, each length and letter option, saving, and the big-screen layout.
