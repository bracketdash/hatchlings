/* Hatchlings random: shuffling, picking another at random, and repeatable random numbers for tests and puzzles.

   In a page:  <script src="../../logic/random.js"></script>  then HLRandom.shuffle(...)
   In Node:    const HLRandom = require("../../logic/random.js"); */
(function (root) {
  "use strict";

  /** Shuffle `list` in place (Fisher–Yates) and return it. `rng` gives numbers in [0, 1). */
  function shuffle(list, rng = Math.random) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  /** A random item from `list`, but not `last` when there's another to give (for "another random puzzle"). */
  function another(list, last, rng = Math.random) {
    const skip = list.length > 1 ? list.indexOf(last) : -1;
    if (skip < 0) return list[Math.floor(rng() * list.length)];
    const i = Math.floor(rng() * (list.length - 1));
    return list[i >= skip ? i + 1 : i];
  }

  /** A repeatable stand-in for Math.random: the same seed always gives the same numbers. */
  function seeded(seed = 1) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  }

  const api = { shuffle, another, seeded };
  root.HLRandom = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
