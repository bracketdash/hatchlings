/* Puzzles for "fill with a random puzzle". Operators are listed in the order
 * of the boxes on the page: row 1 (2), between rows 1 and 2 (3), row 2 (2),
 * between rows 2 and 3 (3), row 3 (2); X is times and / is divide. Totals are
 * the three rows, then the three columns. Each has exactly one answer:
 * tests/solver.test.js checks. */
(function (root) {
  "use strict";
  const PUZZLES = [
    { ops: "+-XX-+/+++++", totals: [7, 5, 18, 14, 32, 9] },
    { ops: "X-+/X+X--X++", totals: [49, 40, 11, 14, 2, 140] },
    { ops: "-/+-X/XX++-+", totals: [2, 4, 8, 45, 3, 33] },
    { ops: "--X+X+-++-+/", totals: [1, 6, 6, 31, 22, 4] },
    { ops: "X++-+-++X/--", totals: [37, 5, 4, 22, 6, 4] },
    { ops: "+-X+XX/-XXX-", totals: [4, 20, 45, 30, 56, 21] },
    { ops: "+X++X+--X/++", totals: [42, 5, 15, 3, 25, 42] },
    { ops: "++X+++XX-/+-", totals: [17, 90, 7, 210, 9, 11] },
    { ops: "-+/+++++X-++", totals: [10, 8, 19, 15, 27, 3] },
    { ops: "+/-X+X-+X--+", totals: [11, 1, 8, 10, 192, 3] },
    { ops: "X-+-+++++-/X", totals: [9, 13, 2, 21, 10, 6] },
    { ops: "+++X-++-/-+-", totals: [21, 13, 9, 6, 12, 2] },
    { ops: "+-++/X-X+/-+", totals: [4, 10, 4, 90, 15, 4] },
    { ops: "+/+---/-+X-+", totals: [2, 2, 1, 6, 16, 28] },
    { ops: "-X/+-X/X++XX", totals: [48, 14, 120, 18, 13, 7] },
  ];
  if (typeof module !== "undefined" && module.exports) module.exports = PUZZLES;
  else root.CrissCrossPuzzles = PUZZLES;
})(this);
