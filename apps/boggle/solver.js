/* Boggle Solver: the rules and the search. Works in a page (window.Boggle) and in Node.

   A board is an array of cells, row by row. Each cell is a lowercase string,
   usually one letter; the Q cube is "qu". A word is made by stepping from cell
   to touching cell (across, up, down or diagonally), using each cell once. */
(function (root) {
  "use strict";

  const LETTERS = "abcdefghijklmnopqrstuvwxyz";

  /* The cubes. The 4 × 4 set is the one sold since the late 1980s; the 5 × 5 set
     is Big Boggle's. Super Big Boggle's 6 × 6 cubes include two-letter faces,
     so a random 6 × 6 board is drawn from English letter frequencies instead. */
  const DICE = {
    4: ["aaeegn", "abbjoo", "achops", "affkps", "aoottw", "cimotu", "deilrx", "delrvy",
      "distty", "eeghnw", "eeinsu", "ehrtvw", "eiosst", "elrtty", "himnuq", "hlnnrz"],
    5: ["aaafrs", "aaeeee", "aafirs", "adennn", "aeeeem", "aeegmu", "aegmnn", "afirsy",
      "bjkqxz", "ccenst", "ceiilt", "ceilpt", "ceipst", "ddhnot", "dhhlor", "dhlnor",
      "dhlnor", "eiiitt", "emottt", "ensssu", "fiprsy", "gorrvw", "iprrry", "nootuw", "ootttu"],
  };
  const FREQUENCIES = "eeeeeeeeeeeeaaaaaaaaaiiiiiiiiioooooooonnnnnnrrrrrrttttttllllssssuuuuddddgggbbccmmppffhhvvwwyykjxqz";

  /** The usual shortest word: 3 letters on the 4 × 4 board, 4 on the bigger ones. */
  const SIZES = { 4: { min: 3 }, 5: { min: 4 }, 6: { min: 4 } };

  /* ---------- the dictionary ----------
     The word list is read into flat arrays by HLWords.compileTrie (words/words.js);
     the search steps through it with trie.step(node, letter). The touching
     cells come from HLGrid.neighbors (logic/grid.js). */
  const HLWords = root.HLWords || require("../../words/words.js");
  const HLGrid = root.HLGrid || require("../../logic/grid.js");

  /* ---------- boards ---------- */

  /** What a typed letter puts in a cell: "" for anything but a letter; Q gives the Qu cube. */
  function cellValue(text) {
    const letters = String(text || "").toLowerCase().replace(/[^a-z]/g, "");
    if (!letters) return "";
    if (letters === "qu" || letters.endsWith("q") || letters.endsWith("qu")) return "qu";
    return letters[letters.length - 1];
  }

  /** Split pasted or typed text into cells: "QUIT" and "QIT" are both qu, i, t. */
  function splitCells(text) {
    const out = [];
    const s = String(text || "").toLowerCase().replace(/[^a-z]/g, "");
    for (let i = 0; i < s.length; i++) {
      if (s[i] === "q") { out.push("qu"); if (s[i + 1] === "u") i++; }
      else out.push(s[i]);
    }
    return out;
  }

  /** The cells that touch each cell, on a size × size board. */
  const neighbors = (size) => HLGrid.neighbors(size).around;

  /** A shaken board: the real cubes for 4 × 4 and 5 × 5, letter frequencies for 6 × 6. */
  function roll(size, rng = Math.random) {
    const n = size * size;
    const face = (s) => { const ch = s[Math.floor(rng() * s.length)]; return ch === "q" ? "qu" : ch; };
    if (!DICE[size]) return Array.from({ length: n }, () => face(FREQUENCIES));
    const dice = DICE[size].slice();
    for (let i = dice.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [dice[i], dice[j]] = [dice[j], dice[i]];
    }
    return dice.map(face);
  }

  /* ---------- scoring ---------- */

  /** Points for a word, by the official tables. The Qu cube counts as two letters. */
  function points(word, size = 4) {
    const n = word.length;
    if (n < 3) return 0;
    if (n <= 4) return 1;
    if (n === 5) return 2;
    if (n === 6) return 3;
    if (n === 7) return 5;
    if (size === 6 && n >= 9) return 2 * n; // Super Big Boggle pays more for very long words
    return 11;
  }

  /* ---------- the search ---------- */

  /**
   * Every dictionary word on the board, at least `min` letters long, each with
   * one path that spells it. Sorted by points, then length, then A to Z.
   */
  function solve(cells, size, trie, { min = SIZES[size] ? SIZES[size].min : 3 } = {}) {
    const n = size * size;
    if (!Array.isArray(cells) || cells.length !== n || cells.some((c) => !/^[a-z]{1,2}$/.test(c))) return [];
    const near = neighbors(size);
    const codes = cells.map((c) => [...c].map((ch) => ch.charCodeAt(0) - 97));
    const used = new Uint8Array(n);
    const path = [];
    const found = new Map();

    function visit(cell, node, word) {
      for (const l of codes[cell]) {
        node = trie.step(node, l);
        if (node < 0) return;
      }
      word += cells[cell];
      used[cell] = 1;
      path.push(cell);
      if (trie.end[node] && word.length >= min && !found.has(word)) found.set(word, path.slice());
      if (trie.child[node] >= 0) {
        for (const next of near[cell]) if (!used[next]) visit(next, node, word);
      }
      path.pop();
      used[cell] = 0;
    }
    for (let i = 0; i < n; i++) visit(i, 0, "");

    return [...found].map(([word, p]) => ({ word, path: p, points: points(word, size) })).sort(byPoints);
  }

  function byPoints(a, b) {
    return b.points - a.points || b.word.length - a.word.length || (a.word < b.word ? -1 : a.word > b.word ? 1 : 0);
  }
  const SORTS = {
    points: byPoints,
    az: (a, b) => (a.word < b.word ? -1 : a.word > b.word ? 1 : 0),
    short: (a, b) => a.word.length - b.word.length || (a.word < b.word ? -1 : a.word > b.word ? 1 : 0),
  };

  /** Does `path` spell `word` on the board, following the rules? */
  function validPath(cells, size, word, path) {
    if (!path.length || new Set(path).size !== path.length) return false;
    const near = neighbors(size);
    for (let i = 1; i < path.length; i++) if (!near[path[i - 1]].includes(path[i])) return false;
    return path.map((i) => cells[i]).join("") === word;
  }

  /* ---------- saving ---------- */

  /** A saved game made safe: a known size, cells that fit it, a sensible shortest word. */
  function normalize(saved) {
    const s = saved && typeof saved === "object" ? saved : {};
    const size = SIZES[s.size] ? Number(s.size) : 4;
    const n = size * size;
    const cells = Array.from({ length: n }, (_, i) => (Array.isArray(s.cells) ? cellValue(s.cells[i]) : ""));
    const min = [3, 4, 5].includes(Number(s.min)) ? Number(s.min) : SIZES[size].min;
    const sort = SORTS[s.sort] ? s.sort : "points";
    return { size, cells, min, sort };
  }

  const api = {
    LETTERS, DICE, SIZES, SORTS, cellValue, splitCells, neighbors,
    roll, points, solve, validPath, normalize,
  };
  root.Boggle = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
