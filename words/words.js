/* Hatchlings words: the shared word lists and the code that packs and unpacks them.

   In a page, load the lists an app needs, then this file:
     <script src="../../words/data/all.js"></script>
     <script src="../../words/words.js"></script>
     const all = HLWords.list("all");

   In Node, require this file; list() loads the data file it needs by itself:
     const HLWords = require("../../../words/words.js");

   Lists (made from words/lists/*.txt by words/tools/build.js):
     all         every word, packed as a trie            (Cryptogram, Hangman, Word Finder)
     bananagrams words allowed in Bananagrams, as a trie (Bananagrams)
     enable      the ENABLE word-game list, as a trie     (Boggle, Spelling Bee, Word Ladder)
     wordle      five-letter words, packed by column     (Wordle)
     ranked      the most used words, most used first    (Cryptogram, Hangman, Spelling Bee, Word Ladder, Wordle)
   words/README.md keeps the full table; tests/shared.test.js checks it. */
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

  /* ---------- flat tries ----------
     For solvers that walk a trie millions of times (Boggle, Bananagrams).
     Rather than unpack into objects, the packed text is read straight into
     typed arrays: each node has a letter, whether a word ends there, its
     first child and its next sibling. Node 0 is the root. Children come in
     alphabetical order, because the lists are packed sorted. */

  /**
   * Read a packed trie into flat arrays. With { parents: true } each node also
   * gets its parent, its depth and a bitmask of the letters on its path
   * (bit 0 for a, bit 25 for z), and the trie its deepest depth.
   */
  function compileTrie(packed, { parents = false } = {}) {
    let size = 1;
    for (let i = 0; i < packed.length; i++) {
      const c = packed.charCodeAt(i) | 32;
      if (c >= 97 && c <= 122) size++;
    }
    const letter = new Uint8Array(size);
    const end = new Uint8Array(size);
    const child = new Int32Array(size).fill(-1);
    const next = new Int32Array(size).fill(-1);
    const last = new Int32Array(size).fill(-1); // each node's newest child, to link the next one on
    const parent = parents ? new Int32Array(size).fill(-1) : null;
    const depth = parents ? new Uint8Array(size) : null;
    let maxDepth = 0;
    let count = 1;
    const stack = [0];
    for (let i = 0; i < packed.length; i++) {
      const c = packed.charCodeAt(i);
      if (c >= 48 && c <= 57) {
        let n = c - 48;
        while (i + 1 < packed.length && packed.charCodeAt(i + 1) >= 48 && packed.charCodeAt(i + 1) <= 57) {
          n = n * 10 + packed.charCodeAt(++i) - 48;
        }
        stack.length = Math.max(1, stack.length - n);
        continue;
      }
      const lower = c | 32;
      if (lower < 97 || lower > 122) continue;
      const p = stack[stack.length - 1];
      const node = count++;
      letter[node] = lower - 97;
      end[node] = c < 97 ? 1 : 0;
      if (last[p] < 0) child[p] = node;
      else next[last[p]] = node;
      last[p] = node;
      if (parents) {
        parent[node] = p;
        depth[node] = depth[p] + 1;
        if (depth[node] > maxDepth) maxDepth = depth[node];
      }
      stack.push(node);
    }
    let mask = null;
    if (parents) {
      mask = new Uint32Array(size);
      for (let n = 1; n < size; n++) mask[n] = mask[parent[n]] | (1 << letter[n]);
    }

    /** The child of `node` for the letter code `l` (0 for a to 25 for z), or -1. */
    function step(node, l) {
      for (let c = child[node]; c >= 0; c = next[c]) {
        if (letter[c] === l) return c;
        if (letter[c] > l) return -1;
      }
      return -1;
    }
    /** The node where lowercase `word` ends, or -1 if it isn't a word. */
    function find(word) {
      let node = 0;
      for (let i = 0; i < word.length && node >= 0; i++) {
        const l = word.charCodeAt(i) - 97;
        node = l >= 0 && l < 26 ? step(node, l) : -1;
      }
      return node > 0 && end[node] ? node : -1;
    }
    const has = (word) => find(word) > 0;

    return { size, letter, end, child, next, parent, depth, mask, maxDepth, step, find, has };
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

  const FORMATS = { all: "trie", bananagrams: "trie", enable: "trie", wordle: "columns", answers: "columns", ranked: "spaced" };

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

  /* ---------- how likely a word is ---------- */

  /** How often each letter turns up in English text, in percent, a to z. */
  const LETTER_FREQ = [8.2, 1.5, 2.8, 4.3, 12.7, 2.2, 2.0, 6.1, 7.0, 0.15, 0.8, 4.0, 2.4,
    6.7, 7.5, 1.9, 0.1, 6.0, 6.3, 9.1, 2.8, 1.0, 2.4, 0.15, 2.0, 0.07];

  /**
   * A cost for every word, about how surprising it is in bits: the most used
   * words cost the least. By Zipf's law surprise grows by one each time a
   * word's rank doubles, so a ranked word costs `rank` × log2(its rank).
   *   ranked        the most used words, most used first (HLWords.list("ranked"))
   *   contractions  words like don't (HLWords.CONTRACTIONS)
   *   all           every other word allowed (HLWords.list("all"))
   *   rank, contraction, rare   the costs; rare is for words only in `all`
   *   rareMinLength skip words in `all` shorter than this (short rare words are mostly noise)
   *   decimals      round ranked costs to this many places (leave out to keep them exact)
   * A word in more than one list keeps its lowest cost. Returns a Map of word to cost.
   */
  function wordCosts({ ranked = [], contractions = [], all = [], rank = 1, contraction = 4, rare = 16,
    rareMinLength = 0, decimals } = {}) {
    const cost = new Map();
    const put = (w, c) => {
      if (!/^[a-z]+(?:'[a-z]+)?$/.test(w)) return;
      const old = cost.get(w);
      if (old === undefined || c < old) cost.set(w, c);
    };
    const round = decimals === undefined ? (x) => x : (x) => Math.round(x * 10 ** decimals) / 10 ** decimals;
    all.forEach((w) => { if (w.length >= rareMinLength) put(w, rare); });
    contractions.forEach((w) => put(w, contraction));
    ranked.forEach((w, i) => put(w, round(rank * Math.log2(i + 1))));
    return cost;
  }

  const api = {
    FORMATS, CONTRACTIONS, LETTER_FREQ, encodeTrie, parseTrie, trieWords, compileTrie,
    encodeColumns, decodeColumns, packed, list, wordCosts,
  };
  root.HLWords = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
