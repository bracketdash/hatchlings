/* Puzzles for "fill in a random puzzle": the 20 clues in the order of the
 * boxes on the page, top (left to right), left (top to bottom), right (top to
 * bottom), bottom (left to right), with 0 for no clue. Each has exactly one
 * answer, which the solver finds quickly: tests/solver.test.js checks. */
(function (root) {
  "use strict";
  const PUZZLES = [
    [4, 0, 0, 2, 0, 0, 0, 0, 2, 0, 2, 1, 0, 0, 4, 0, 4, 0, 0, 0],
    [0, 3, 0, 0, 3, 0, 0, 0, 0, 3, 3, 0, 3, 0, 0, 2, 2, 2, 0, 0],
    [0, 0, 0, 2, 3, 2, 2, 0, 4, 0, 0, 3, 2, 0, 0, 3, 0, 0, 0, 0],
    [4, 0, 0, 0, 1, 3, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 3],
    [4, 0, 0, 3, 0, 0, 3, 0, 0, 0, 0, 1, 0, 2, 0, 2, 3, 3, 0, 0],
    [4, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 2, 1, 3, 4],
    [0, 0, 5, 3, 0, 1, 0, 0, 0, 0, 0, 2, 2, 0, 0, 0, 2, 0, 0, 0],
    [3, 0, 4, 2, 0, 0, 0, 2, 0, 0, 0, 1, 0, 3, 0, 0, 0, 0, 0, 3],
    [3, 0, 2, 0, 3, 0, 0, 0, 2, 0, 0, 2, 4, 0, 0, 2, 4, 0, 0, 0],
    [0, 0, 3, 0, 3, 3, 0, 0, 0, 1, 0, 3, 0, 2, 4, 0, 0, 0, 0, 0],
    [1, 2, 0, 0, 2, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 3, 1],
    [0, 4, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 2, 3, 0, 0, 0, 1, 2, 2],
  ];
  if (typeof module !== "undefined" && module.exports) module.exports = PUZZLES;
  else root.SkyscrapersPuzzles = PUZZLES;
})(this);
