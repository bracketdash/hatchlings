// Skyscrapers Solver checks. Run with: node tests/solver.test.js
// Clues are numbered top (0-4, left to right), left (5-9, top to bottom),
// right (10-14, top to bottom), bottom (15-19, left to right); 0 means no clue.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const fake = () => ({ focus() {}, addEventListener() {}, value: "", dataset: {} });
const sandbox = {
  document: { querySelectorAll: () => [fake()], querySelector: () => fake() },
  setTimeout,
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8"), sandbox);
const { solve, countVisible, validateSolution } = sandbox;

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else {
    failed++;
    console.log("FAIL", name, detail === undefined ? "" : JSON.stringify(detail));
  }
}

check("1 2 3 4 5 shows five", countVisible([1, 2, 3, 4, 5]) === 5);
check("5 first hides the rest", countVisible([5, 1, 2, 3, 4]) === 1);
check("taller ones hide shorter ones behind", countVisible([2, 1, 4, 3, 5]) === 3);

// Clues worked out from a known Latin square, from every side.
const answer = [
  [1, 2, 3, 4, 5],
  [2, 3, 4, 5, 1],
  [3, 4, 5, 1, 2],
  [4, 5, 1, 2, 3],
  [5, 1, 2, 3, 4],
];
const col = (c) => answer.map((r) => r[c]);
const clues = [
  ...[0, 1, 2, 3, 4].map((c) => countVisible(col(c))),
  ...answer.map((r) => countVisible(r)),
  ...answer.map((r) => countVisible([...r].reverse())),
  ...[0, 1, 2, 3, 4].map((c) => countVisible(col(c).reverse())),
];
check("known answer meets its own clues", validateSolution(answer, clues));

const grid = (flat) => [0, 1, 2, 3, 4].map((r) => flat.slice(r * 5, r * 5 + 5));
const isLatin = (g) =>
  g.every((r) => new Set(r).size === 5) && [0, 1, 2, 3, 4].every((c) => new Set(g.map((r) => r[c])).size === 5);

{
  const solved = solve(clues);
  check("solves from all twenty clues", solved && validateSolution(grid(solved), clues));
  check("every row and column holds 1 to 5 once", solved && isLatin(grid(solved)));
}
{
  // Only a few clues: any answer must still meet them all.
  const few = clues.map((c, i) => (i % 3 === 0 ? c : 0));
  const solved = solve(few);
  check("solves from some clues", solved && isLatin(grid(solved)) && validateSolution(grid(solved), few));
}
{
  // A 5 on one side means 1 2 3 4 5 from that side; a 1 means the 5 comes first.
  const five = new Array(20).fill(0);
  five[0] = 5;
  check("a top clue of 5 forces 1 to 5 down the column", grid(solve(five)).map((r) => r[0]).join("") === "12345");
  const one = new Array(20).fill(0);
  one[7] = 1;
  check("a left clue of 1 puts the 5 first", grid(solve(one))[2][0] === 5);
  const both = new Array(20).fill(0);
  both[0] = 5;
  both[5] = 1;
  check("a 1 and a 5 that need the same square can't both hold", solve(both) === null);
}
{
  const bad = new Array(20).fill(0);
  bad[5] = 5; // row 0 reads 1 2 3 4 5 from the left...
  bad[10] = 5; // ...and also from the right: impossible
  check("impossible clues give no answer", solve(bad) === null);
}
{
  // The page sends false for blank clues.
  const blanks = clues.map((c, i) => (i < 5 ? c : false));
  const solved = solve(blanks);
  check("blank clues are ignored", solved && validateSolution(grid(solved), blanks));
}

// The random puzzles: each has exactly one answer, and the solver finds it fast.
const READY = require("../puzzles.js");
// Every 5×5 grid with 1-5 once in each row and column (161,280 of them), to count answers by brute force.
const rowsOf5 = [];
(function orders(a) {
  if (a.length === 5) return rowsOf5.push(a.slice());
  for (let d = 1; d <= 5; d++) if (!a.includes(d)) { a.push(d); orders(a); a.pop(); }
})([]);
const grids = [];
(function fill(rows) {
  if (rows.length === 5) return grids.push(rows.slice());
  for (const r of rowsOf5) {
    if (rows.some((q) => q.some((v, i) => v === r[i]))) continue;
    rows.push(r); fill(rows); rows.pop();
  }
})([]);
check("there are 161,280 grids to check against", grids.length === 161280, grids.length);
READY.forEach((clues, n) => {
  const name = "random puzzle " + (n + 1);
  check(name + ": 20 clues of 0 to 5", clues.length === 20 && clues.every((c) => Number.isInteger(c) && c >= 0 && c <= 5));
  const t = Date.now();
  const found = solve(clues);
  const ms = Date.now() - t;
  check(name + ": the solver finds an answer", !!found && validateSolution([0, 1, 2, 3, 4].map((r) => found.slice(r * 5, r * 5 + 5)), clues));
  check(name + ": quickly", ms < 1000, ms);
  const answers = grids.filter((g) => validateSolution(g, clues)).length;
  check(name + ": exactly one answer", answers === 1, answers);
});
check("plenty of random puzzles", READY.length >= 10, READY.length);
check("random puzzles are distinct", new Set(READY.map(String)).size === READY.length);

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
