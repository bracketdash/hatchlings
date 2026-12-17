/* Spelling Bee Solver: the rules and the search. Works in a page (window.SpellingBee) and in Node.

   A puzzle is seven different letters, the center one first. An answer is a
   word of 4 letters or more, made only of those letters (each as often as you
   like), that uses the center letter. A pangram uses all seven. */
(function (root) {
  "use strict";

  const HLWords = root.HLWords || require("../../words/words.js");
  const HLRandom = root.HLRandom || require("../../logic/random.js");

  const SIZE = 7;
  const MIN = 4;
  const A = 97; // "a"

  /** A bit for each letter a word uses: a is 1, b is 2, c is 4 and so on. */
  function mask(word) {
    let m = 0;
    for (let i = 0; i < word.length; i++) m |= 1 << (word.charCodeAt(i) - A);
    return m;
  }
  const bits = (m) => { let n = 0; for (; m; m &= m - 1) n++; return n; };

  /** The letters a typed text gives: lowercase a to z only, at most seven. Repeats are kept, so the page can point them out. */
  function cleanLetters(text) {
    return String(text || "").toLowerCase().replace(/[^a-z]/g, "").slice(0, SIZE);
  }

  /** The letters that appear more than once, for marking them on the board. */
  function repeats(letters) {
    return [...new Set([...letters].filter((c, i) => letters.indexOf(c) !== i))];
  }

  /** Points, as the game gives them: 1 for a 4-letter word, otherwise 1 a letter, and 7 more for a pangram. */
  function points(word, pangram) {
    return (word.length === MIN ? 1 : word.length) + (pangram ? 7 : 0);
  }

  /* ---------- the dictionary ----------
     ENABLE (no names, no hyphens) is the list of possible words. The game
     itself leaves out rare and obscure ones, so each word is also marked
     common when it's among the 46,000 most used words. */
  let dict = null;
  function dictionary() {
    if (dict) return dict;
    const common = new Set(HLWords.list("ranked"));
    const words = HLWords.list("enable").filter((w) => w.length >= MIN && bits(mask(w)) <= SIZE);
    dict = {
      words,
      masks: Int32Array.from(words, mask),
      common: Uint8Array.from(words, (w) => (common.has(w) ? 1 : 0)),
    };
    return dict;
  }

  /**
   * Every answer for `letters` (seven different letters, the center first):
   * [{ word, points, pangram, common }], longest and best first.
   */
  function solve(letters) {
    letters = cleanLetters(letters);
    if (letters.length !== SIZE || repeats(letters).length) return [];
    const { words, masks, common } = dictionary();
    const all = mask(letters);
    const center = mask(letters[0]);
    const out = [];
    for (let i = 0; i < words.length; i++) {
      const m = masks[i];
      if ((m & center) && !(m & ~all)) {
        const pangram = m === all;
        out.push({ word: words[i], points: points(words[i], pangram), pangram, common: !!common[i] });
      }
    }
    return out.sort((a, b) => b.points - a.points || (a.word < b.word ? -1 : 1));
  }

  /** Put answers in an order: "best" (most points), "az", or "length" (longest first, then A to Z). */
  function order(answers, how) {
    const list = [...answers];
    const az = (a, b) => (a.word < b.word ? -1 : a.word > b.word ? 1 : 0);
    if (how === "az") return list.sort(az);
    if (how === "length") return list.sort((a, b) => b.word.length - a.word.length || az(a, b));
    return list.sort((a, b) => b.points - a.points || az(a, b));
  }

  /**
   * The hints, as the paper prints them: how many words start with each letter
   * at each length, and how many start with each pair of letters. `found` is a
   * list of words already found, which come off the counts.
   */
  function hints(answers, found = []) {
    const done = new Set(found.map((w) => String(w).toLowerCase().trim()));
    const left = answers.filter((a) => !done.has(a.word));
    const lengths = [...new Set(answers.map((a) => a.word.length))].sort((a, b) => a - b);
    const firsts = [...new Set(answers.map((a) => a.word[0]))].sort();
    const grid = {};
    const pairs = {};
    for (const f of firsts) grid[f] = Object.fromEntries(lengths.map((n) => [n, 0]));
    for (const { word } of left) {
      grid[word[0]][word.length]++;
      pairs[word.slice(0, 2)] = (pairs[word.slice(0, 2)] || 0) + 1;
    }
    const pangrams = left.filter((a) => a.pangram);
    return {
      lengths,
      firsts,
      grid,
      pairs: Object.keys(pairs).sort().map((p) => [p, pairs[p]]),
      words: left.length,
      points: left.reduce((s, a) => s + a.points, 0),
      pangrams: pangrams.length,
      perfect: pangrams.filter((a) => a.word.length === SIZE).length,
      found: answers.length - left.length,
    };
  }

  /**
   * A random puzzle: a common word with exactly seven different letters, none
   * of them S (the game never uses S), and a center letter that gives a fair
   * number of common answers. Returns the letters, center first.
   */
  function randomPuzzle(rng = Math.random, last = "") {
    const { words, masks, common } = dictionary();
    const seeds = [];
    for (let i = 0; i < words.length; i++) {
      if (common[i] && bits(masks[i]) === SIZE && !words[i].includes("s")) seeds.push(i);
    }
    for (let tries = 0; tries < 200; tries++) {
      const seed = words[HLRandom.another(seeds, -1, rng)];
      const set = [...new Set(seed)];
      for (const center of HLRandom.shuffle([...set], rng)) {
        const letters = center + HLRandom.shuffle(set.filter((c) => c !== center), rng).join("");
        const n = solve(letters).filter((a) => a.common).length;
        if (n >= 20 && n <= 60 && letters !== last) return letters;
      }
    }
    return "";
  }

  /** A saved game: { cells (seven letters or "", the center first), view: "answers" | "hints", sort, found }, whatever was stored. */
  function normalize(saved) {
    const s = saved && typeof saved === "object" ? saved : {};
    const cells = Array.isArray(s.cells) ? s.cells : [];
    return {
      cells: Array.from({ length: SIZE }, (_, i) => cleanLetters(typeof cells[i] === "string" ? cells[i] : "").slice(-1)),
      view: s.view === "hints" ? "hints" : "answers",
      sort: ["best", "az", "length"].includes(s.sort) ? s.sort : "best",
      found: typeof s.found === "string" ? s.found.slice(0, 5000) : "",
    };
  }

  const api = { SIZE, MIN, cleanLetters, repeats, points, solve, order, hints, randomPuzzle, normalize, mask };
  root.SpellingBee = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
