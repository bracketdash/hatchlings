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
     The shared lists are packed as a trie (see words/words.js): a lowercase
     letter steps into a child, an uppercase letter steps into a child that ends
     a word, and a number climbs back up that many levels. Rather than unpack
     that into objects, read it straight into flat arrays: each node has a
     letter, whether a word ends there, its first child and its next sibling. */
  function compileTrie(packed) {
    const cap = packed.length + 1;
    const letter = new Uint8Array(cap);
    const end = new Uint8Array(cap);
    const child = new Int32Array(cap).fill(-1);
    const next = new Int32Array(cap).fill(-1);
    const last = new Int32Array(cap).fill(-1); // the newest child of each node, to link the next one on
    let count = 1; // node 0 is the root
    const stack = [0];
    for (let i = 0; i < packed.length; i++) {
      const c = packed.charCodeAt(i);
      if (c >= 48 && c <= 57) {
        let n = c - 48;
        while (i + 1 < packed.length && packed.charCodeAt(i + 1) >= 48 && packed.charCodeAt(i + 1) <= 57) n = n * 10 + packed.charCodeAt(++i) - 48;
        stack.length = Math.max(1, stack.length - n);
      } else if ((c >= 97 && c <= 122) || (c >= 65 && c <= 90)) {
        const parent = stack[stack.length - 1];
        const node = count++;
        letter[node] = c >= 97 ? c - 97 : c - 65;
        end[node] = c < 97 ? 1 : 0;
        if (last[parent] < 0) child[parent] = node;
        else next[last[parent]] = node;
        last[parent] = node;
        stack.push(node);
      }
    }
    return { letter, end, child, next, size: count };
  }

  /** The child of `node` for the letter code `l` (0 to 25), or -1. */
  function step(trie, node, l) {
    for (let c = trie.child[node]; c >= 0; c = trie.next[c]) {
      if (trie.letter[c] === l) return c;
      if (trie.letter[c] > l) return -1; // children are in alphabetical order
    }
    return -1;
  }

  /** Is `word` in the dictionary? */
  function has(trie, word) {
    let node = 0;
    for (const ch of word) {
      node = step(trie, node, ch.charCodeAt(0) - 97);
      if (node < 0) return false;
    }
    return node > 0 && trie.end[node] === 1;
  }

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
  const neighbourCache = {};
  function neighbours(size) {
    if (neighbourCache[size]) return neighbourCache[size];
    const out = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const list = [];
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const rr = r + dr, cc = c + dc;
            if ((dr || dc) && rr >= 0 && rr < size && cc >= 0 && cc < size) list.push(rr * size + cc);
          }
        }
        out.push(list);
      }
    }
    return (neighbourCache[size] = out);
  }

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
    const near = neighbours(size);
    const codes = cells.map((c) => [...c].map((ch) => ch.charCodeAt(0) - 97));
    const used = new Uint8Array(n);
    const path = [];
    const found = new Map();

    function visit(cell, node, word) {
      for (const l of codes[cell]) {
        node = step(trie, node, l);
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
    const near = neighbours(size);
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
    LETTERS, DICE, SIZES, SORTS, compileTrie, step, has, cellValue, splitCells, neighbours,
    roll, points, solve, validPath, normalize,
  };
  root.Boggle = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
