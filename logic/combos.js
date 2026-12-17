/* Hatchlings combos: choosing some things from a list.

   In a page:  <script src="../../logic/combos.js"></script>  then HLCombos.combinations([1, 2, 3], 2)
   In Node:    const HLCombos = require("../../logic/combos.js"); */
(function (root) {
  "use strict";

  /**
   * Every way to choose k items from `list`, keeping their order:
   * combinations(["a", "b", "c"], 2) gives [["a", "b"], ["a", "c"], ["b", "c"]].
   */
  function combinations(list, k) {
    const out = [];
    const pick = [];
    (function rec(start) {
      if (pick.length === k) {
        out.push(pick.slice());
        return;
      }
      for (let i = start; i <= list.length - (k - pick.length); i++) {
        pick.push(list[i]);
        rec(i + 1);
        pick.pop();
      }
    })(0);
    return out;
  }

  /**
   * Every choice of between `min` and `max` items, the smallest choices first:
   * subsets([0, 1, 2], { max: 2 }) gives [0], [1], [2], [0, 1], [0, 2], [1, 2].
   * Handy for "which dice to roll again".
   */
  function subsets(list, { min = 1, max = list.length } = {}) {
    const out = [];
    for (let k = min; k <= Math.min(max, list.length); k++) out.push(...combinations(list, k));
    return out;
  }

  /** Every ordering of `list`: permutations([1, 2, 3]) gives 6 arrays. */
  function permutations(list) {
    if (list.length <= 1) return [list.slice()];
    const out = [];
    list.forEach((item, i) => {
      const rest = list.slice(0, i).concat(list.slice(i + 1));
      for (const p of permutations(rest)) out.push([item, ...p]);
    });
    return out;
  }

  const api = { combinations, subsets, permutations };
  root.HLCombos = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
