/* Hatchlings words: the shared word lists and the code that packs and unpacks them.

   In a page, load the lists an app needs, then this file:
     <script src="../../words/data/all.js"></script>
     <script src="../../words/words.js"></script>
     const all = HLWords.list("all");

   In Node, require this file; list() loads the data file it needs by itself:
     const HLWords = require("../../../words/words.js");

   Lists (made from words/lists/*.txt by words/tools/build.js):
     all         every word, packed as a trie            (Hangman, Cryptogram, Word Finder)
     bananagrams words allowed in Bananagrams, as a trie (Bananagrams)
     enable      the ENABLE word-game list, as a trie     (Boggle)
     wordle      five-letter words, packed by column     (Wordle)
     ranked      the most used words, most used first    (Hangman, Cryptogram) */
(function (root) {
  "use strict";

  const DATA = (root.HLWordData = root.HLWordData || {});
  const cache = {};

  /* ---------- tries ----------
     A trie is written as letters: a lowercase letter steps into a child, an
     uppercase letter steps into a child that ends a word, and a number climbs
     back up that many levels. */

  /** Pack a list of words into the trie format. */
  function encodeTrie(words) {
    const trie = {};
    for (const word of [...words].sort()) {
      let node = trie;
      for (const ch of word) node = node[ch] || (node[ch] = {});
      node.$ = 1;
    }
    return JSON.stringify(trie)
      .replace(/"([a-z])":{/g, "$1")
      .replaceAll('"$":1', "$")
      .replace(/(\}+)/g, (c) => c.length)
      .replace(/([0-9]+),/g, "$1")
      .replaceAll("$,", "$")
      .replace(/([a-z])\$/g, (_, c) => c.toUpperCase());
  }

  /** Unpack the trie format into nested objects: { a: { $: 1, b: { ... } } }; $ marks a word's end. */
  function parseTrie(packed) {
    return JSON.parse(
      packed
        .replace(/([A-Z])/g, (c) => c.toLowerCase() + "$")
        .replace(/([a-z])/g, '"$1":{')
        .replace(/([0-9]+)/g, "$1,")
        .slice(0, -1)
        .replace(/\$([^0-9])/g, "$,$1")
        .replace(/([0-9]+)/g, (c) => "}".repeat(parseInt(c, 10)))
        .replaceAll("$", '"$":1')
    );
  }

  /** Every word in a trie (packed or parsed). */
  function trieWords(trie) {
    const words = [];
    const stack = [[typeof trie === "string" ? parseTrie(trie) : trie, ""]];
    while (stack.length) {
      const [node, prefix] = stack.pop();
      if (node.$) words.push(prefix);
      for (const ch in node) if (ch !== "$") stack.push([node[ch], prefix + ch]);
    }
    return words;
  }

  /* ---------- columns ----------
     For lists where every word is the same length. Each word is reversed and
     the list sorted; then each column of letters is written as runs, such as
     "a3b" for a, a, a, b. Columns are separated by semicolons. */

  /** Pack same-length words by column. */
  function encodeColumns(words) {
    const rows = words.map((w) => [...w].reverse().join("")).sort();
    const width = rows.length ? rows[0].length : 0;
    const columns = [];
    for (let i = 0; i < width; i++) {
      let out = "";
      let prev = null;
      let run = 0;
      const flush = () => { if (prev !== null) out += prev + (run > 1 ? run : ""); };
      for (const row of rows) {
        if (row[i] === prev) run++;
        else { flush(); prev = row[i]; run = 1; }
      }
      flush();
      columns.push(out);
    }
    return columns.join(";");
  }

  /** Unpack words packed by column, in their packed order. */
  function decodeColumns(packed) {
    const columns = packed.split(";").map((col) => {
      const letters = [];
      for (const [, ch, n] of col.matchAll(/([a-z])([0-9]+)?/g)) {
        for (let k = n ? parseInt(n, 10) : 1; k > 0; k--) letters.push(ch);
      }
      return letters;
    });
    return columns[0].map((_, row) => columns.map((col) => col[row]).reverse().join(""));
  }

  /* ---------- the lists ---------- */

  const FORMATS = { all: "trie", bananagrams: "trie", enable: "trie", wordle: "columns", ranked: "spaced" };

  /** The packed text of a list, loading its data file in Node if it isn't here yet. */
  function packed(name) {
    if (!(name in FORMATS)) throw new Error("No word list called " + name);
    if (DATA[name] === undefined && typeof require === "function") require("./data/" + name + ".js");
    if (DATA[name] === undefined) throw new Error("Load words/data/" + name + ".js before using the " + name + " list");
    return DATA[name];
  }

  /** A list as an array of words. Unpacked once, then kept. */
  function list(name) {
    if (!cache[name]) {
      const text = packed(name);
      const format = FORMATS[name];
      cache[name] = format === "trie" ? trieWords(text) : format === "columns" ? decodeColumns(text) : text.split(" ");
    }
    return cache[name];
  }

  /** Common English contractions, for apps that accept words like don't. */
  const CONTRACTIONS = `
don't doesn't didn't can't couldn't won't wouldn't shouldn't isn't aren't wasn't weren't hasn't haven't
hadn't i'm i've i'll i'd you're you've you'll you'd he's he'll he'd she's she'll she'd it's it'll we're
we've we'll we'd they're they've they'll they'd that's there's what's who's let's here's where's ain't
o'clock mustn't needn't`.trim().split(/\s+/);

  const api = { FORMATS, CONTRACTIONS, encodeTrie, parseTrie, trieWords, encodeColumns, decodeColumns, packed, list };
  root.HLWords = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
