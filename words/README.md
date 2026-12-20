# Words

The word lists the word apps share, and the code that packs and unpacks them.

| Path | What it is |
| --- | --- |
| `words.js` | `HLWords`: unpacks the lists, plus the shared contractions list. Works in a page and in Node. |
| `lists/*.txt` | The source lists, one word per line. Edit these, then rebuild. |
| `data/*.js` | The packed lists the apps load. Made by the tools below; don't edit by hand. |
| `tools/build.js` | Rebuilds `data/<name>.js` from `lists/<name>.txt`. |
| `tools/build-ranked.js` | Rebuilds `data/ranked.js` from a word-frequency list. |

## The lists

| List | Words | Packed as | Used by |
| --- | --- | --- | --- |
| `all` | Every word (about 349,000) | trie | Cryptogram, Hangman Helper, Word Finder |
| `bananagrams` | Words allowed in Bananagrams | trie | Bananagrams |
| `enable` | The ENABLE word-game list (about 173,000 words, no names; public domain, from [dolph/dictionary](https://github.com/dolph/dictionary)) | trie | Boggle, Spelling Bee, Word Ladder |
| `wordle` | Five-letter words | columns | Hardest Wordle, Wordle Helper |
| `answers` | Wordle's answers: the original game's 2,315, less the six the New York Times took out (AGORA, PUPAL, LYNCH, FIBRE, SLAVE, WENCH) | columns | Hardest Wordle, Wordle Helper (the words it suggests) |
| `ranked` | The 46,000 most used words, most used first ([FrequencyWords](https://github.com/hermitdave/FrequencyWords), CC BY-SA 4.0) | spaced | Cryptogram, Hangman Helper, Spelling Bee (which answers are common), Word Ladder (which ladders read best), Wordle Helper (likelier answers first, once none of Wordle's own answers fit) |

## Using a list

In a page, load each list the app needs, then `words.js`:

```html
<script src="../../words/data/all.js"></script>
<script src="../../words/words.js"></script>
```

```js
HLWords.list("all");      // an array of words, unpacked once and kept
HLWords.packed("all");    // the packed text, for apps that read the trie directly
HLWords.compileTrie(HLWords.packed("all")); // flat typed arrays, for walking the trie (below)
HLWords.parseTrie(HLWords.packed("all"));   // nested objects: { a: { $: 1, n: { ... } } }; slower, but easy to read
```

### For solvers

Each of these took the place of an app's own copy, and was checked to give exactly the same results.

| Helper | What it does | Used by |
| --- | --- | --- |
| `compileTrie(packed, { parents })` | Reads a packed trie straight into typed arrays (`letter`, `end`, `child`, `next`), with `step(node, l)`, `find(word)` and `has(word)`. With `parents: true`, each node also gets its `parent`, `depth` and a bitmask of its letters. | Bananagrams (with `parents`), Boggle, Word Finder |
| `wordCosts({ ranked, contractions, all, rank, contraction, rare, rareMinLength, decimals })` | A cost for every word, about how surprising it is in bits: the most used words cost least. Returns a Map. | The `buildDictionary` in Cryptogram (rank 1, rare 17, words of 6 letters or more, 2 decimals) and Hangman Helper (rank 0.6, rare 13); the cost of each rung in Word Ladder (rank 1, rare 18) |
| `LETTER_FREQ` | How often each letter turns up in English, in percent, a to z | Cryptogram (rarer letters cost a little more), Hangman Helper (the guess for unknown words) |

Also in `HLWords`: `CONTRACTIONS` (words like don't, for apps that read sayings), `FORMATS` (how each list is packed), and `encodeTrie`, `trieWords`, `encodeColumns` and `decodeColumns`, which the build tools and tests use to pack and unpack.

In Node, `require("../../words/words.js")` from an app's folder; `list()` loads the data file it needs. The tests for all of this are in `tests/words/` at the top of the repo; they check packing, unpacking, the solver helpers, and that the data matches the lists.

## Changing a list

1. Edit `lists/<name>.txt`.
2. Run `node words/tools/build.js <name>`. It checks that the packed list unpacks to the same words before writing.
3. Run `npm test`.

## Formats

- **Trie:** a lowercase letter steps into a child, an uppercase letter steps into a child that ends a word, and a number climbs back up that many levels. The packed text starts with `{`, the top of the trie. For example, `{ANT3bEE3zoO4` is a, an, ant, be, bee, zoo.
- **Columns:** for lists where every word is the same length. Each word is reversed and the list is sorted; each column of letters is then written as runs (`a3b` is a, a, a, b), separated by semicolons.
- **Spaced:** the words in order with a space between them, for the ranked list, where the order is the point.
