/* Hatchlings dice: rolling dice, and every way a handful of dice can land.

   A roll can be written two ways:
     dice    the faces, in any order: [3, 1, 3]
     counts  how many of each face, with counts[f] for face f and counts[0] unused: [0, 1, 0, 2, 0, 0, 0]

   In a page:  <script src="../../logic/dice.js"></script>  then HLDice.outcomes(3)
   In Node:    const HLDice = require("../../logic/dice.js"); */
(function (root) {
  "use strict";

  const FACT = [1];
  const fact = (n) => {
    for (let i = FACT.length; i <= n; i++) FACT[i] = FACT[i - 1] * i;
    return FACT[n];
  };

  const cache = new Map();

  /**
   * Every different way k dice can land, ignoring order, each with its chance:
   * [{ counts, p }]. Five six-sided dice give 252 outcomes rather than 7776
   * rolls, and the chances add up to 1. Kept once worked out, so don't change them.
   */
  function outcomes(k, sides = 6) {
    const key = k + "d" + sides;
    if (cache.has(key)) return cache.get(key);
    const list = [];
    const c = new Array(sides + 1).fill(0);
    const total = sides ** k;
    (function rec(face, left) {
      if (face === sides) {
        c[sides] = left;
        let ways = fact(k);
        for (let f = 1; f <= sides; f++) ways /= fact(c[f]);
        list.push({ counts: c.slice(), p: ways / total });
        return;
      }
      for (let n = 0; n <= left; n++) {
        c[face] = n;
        rec(face + 1, left - n);
      }
    })(1, k);
    cache.set(key, list);
    return list;
  }

  /** The faces in a counts array, lowest first: [0, 1, 0, 2, 0, 0, 0] gives [1, 3, 3]. */
  function diceOf(counts) {
    const dice = [];
    for (let f = 1; f < counts.length; f++) for (let i = 0; i < counts[f]; i++) dice.push(f);
    return dice;
  }

  /** The counts array for some faces: [3, 1, 3] gives [0, 1, 0, 2, 0, 0, 0]. */
  function countsOf(dice, sides = 6) {
    const counts = new Array(sides + 1).fill(0);
    for (const f of dice) counts[f]++;
    return counts;
  }

  /** Roll one die: a whole number from 1 to `sides`. `rng` gives numbers in [0, 1). */
  function roll(sides = 6, rng = Math.random) {
    return Math.floor(rng() * sides) + 1;
  }

  /** Roll k dice: an array of faces. */
  function rollMany(k, sides = 6, rng = Math.random) {
    return Array.from({ length: k }, () => roll(sides, rng));
  }

  const api = { outcomes, diceOf, countsOf, roll, rollMany };
  root.HLDice = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
