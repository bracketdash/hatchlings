# Words

The word lists the word apps share, and the code that packs and unpacks them.

| Path | What it is |
| --- | --- |
| `words.js` | `HLWords`: unpacks the lists, plus the shared contractions list. Works in a page and in Node. |
| `lists/*.txt` | The source lists, one word per line. Edit these, then rebuild. |
| `data/*.js` | The packed lists the apps load. Made by the tools below; don't edit by hand. |
| `tools/build.js` | Rebuilds `data/<name>.js` from `lists/<name>.txt`. |
| `tools/build-ranked.js` | Rebuilds `data/ranked.js` from a word-frequency list. |
| `tests/words.test.js` | Checks packing, unpacking and that the data matches the lists. |

## The lists

| List | Words | Packed as | Used by |
| --- | --- | --- | --- |
| `all` | Every word (about 349,000) | trie | Cryptogram, Hangman Helper, Word Finder |
| `bananagrams` | Words allowed in Bananagrams | trie | Bananagrams |
| `enable` | The ENABLE word-game list (about 173,000 words, no names; public domain, from [dolph/dictionary](https://github.com/dolph/dictionary)) | trie | Boggle |
| `wordle` | Five-letter words | columns | Wordle Helper |
| `ranked` | The 46,000 most used words, most used first ([FrequencyWords](https://github.com/hermitdave/FrequencyWords), CC BY-SA 4.0) | spaces | Cryptogram, Hangman Helper |

## Using a list

In a page, load each list the app needs, then `words.js`:

```html
<script src="../../words/data/all.js"></script>
<script src="../../words/words.js"></script>
```

```js
HLWords.list("all");      // an array of words, unpacked once and kept
HLWords.packed("all");    // the packed text, for apps that read the trie directly
HLWords.parseTrie(HLWords.packed("all")); // nested objects: { a: { $: 1, n: { ... } } }
```

In Node, `require("../../../words/words.js")`; `list()` loads the data file it needs.

## Changing a list

1. Edit `lists/<name>.txt`.
2. Run `node words/tools/build.js <name>`. It checks that the packed list unpacks to the same words before writing.
3. Run `npm test`.

## Formats

- **Trie:** a lowercase letter steps into a child, an uppercase letter steps into a child that ends a word, and a number climbs back up that many levels. For example, `{ANT3bEE3zoO4` is a, an, ant, be, bee, zoo.
- **Columns:** for lists where every word is the same length. Each word is reversed and the list is sorted; each column of letters is then written as runs (`a3b` is a, a, a, b), separated by semicolons.
