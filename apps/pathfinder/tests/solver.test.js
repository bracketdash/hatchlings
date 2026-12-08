// Pathfinder Solver checks. Run with: node tests/solver.test.js
// The goal: fill the 6×6 grid so the numbers run in order, each next to the
// one before it (up, down, left or right).
const HLRandom = require("../../../logic/random.js");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const fake = () => ({ addEventListener() {}, innerHTML: "", className: "" });
const sandbox = { document: { querySelector: () => fake(), querySelectorAll: () => [] }, setTimeout };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8"), sandbox);
const { solve, areAdjacent } = sandbox;

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else {
    failed++;
    console.log("FAIL", name, detail === undefined ? "" : JSON.stringify(detail));
  }
}

const isPath = (grid, from = 1) => {
  const at = (v) => grid.indexOf(v);
  for (let v = from; v < from + 35; v++) if (at(v) < 0 || at(v + 1) < 0 || !areAdjacent(at(v), at(v + 1))) return false;
  return true;
};
const keeps = (grid, clues) => clues.every((v, i) => Number.isNaN(v) || grid[i] === v);

check("side by side is adjacent", areAdjacent(0, 1) && areAdjacent(0, 6));
check("diagonal is not", !areAdjacent(0, 7));
check("row ends don't wrap", !areAdjacent(5, 6));

// Random paths through every square, made with a seeded walk that backtracks.
const rand = HLRandom.seeded(3);
function randomPath() {
  const order = [];
  const used = new Array(36).fill(false);
  const next = (i) => [i - 6, i + 6, i % 6 ? i - 1 : -1, i % 6 < 5 ? i + 1 : -1].filter((j) => j >= 0 && j < 36 && !used[j]);
  const go = (i) => {
    used[i] = true;
    order.push(i);
    if (order.length === 36) return true;
    // Warnsdorff: fewest onward moves first, random ties.
    const options = next(i).sort((a, b) => next(a).length - next(b).length || rand() - 0.5);
    for (const j of options) if (go(j)) return true;
    used[i] = false;
    order.pop();
    return false;
  };
  go(Math.floor(rand() * 36));
  const grid = new Array(36);
  order.forEach((cell, k) => (grid[cell] = k + 1));
  return grid;
}

let solved = 0;
const PUZZLES = 30;
for (let p = 0; p < PUZZLES; p++) {
  const answer = randomPath();
  // Keep about one square in three, but never 1, so the search has to work backwards too.
  const clues = answer.map((v) => (v !== 1 && rand() < 0.34 ? v : NaN));
  const grid = solve(clues);
  if (grid && isPath(grid) && keeps(grid, clues)) solved++;
  else console.log("  unsolved:", clues.map((v) => (Number.isNaN(v) ? "." : v)).join(" "));
}
check(`solves ${PUZZLES} random puzzles without the 1`, solved === PUZZLES, solved);

{
  // The page's own example.
  const clues = new Array(36).fill(NaN);
  [[0, 1], [11, 7], [17, 18], [30, 36], [22, 20]].forEach(([i, v]) => (clues[i] = v));
  const grid = solve(clues);
  check("solves the example", grid && isPath(grid) && keeps(grid, clues));
}
{
  const clues = new Array(36).fill(NaN);
  clues[0] = 1;
  clues[35] = 2; // 2 can't be far from 1
  check("impossible clues give no answer", solve(clues) === null);
}
{
  const clues = new Array(36).fill(NaN);
  clues[0] = 5;
  clues[1] = 5;
  check("a number used twice gives no answer", solve(clues) === null);
}

{
  // 1 and 36 in opposite corners: both on the same chessboard colour, so no path.
  const clues = new Array(36).fill(NaN);
  clues[0] = 1;
  clues[35] = 36;
  const t = Date.now();
  check("same-colour ends are ruled out at once", solve(clues) === null && Date.now() - t < 200);
}
{
  const clues = new Array(36).fill(NaN);
  clues[0] = 1;
  clues[3] = 3; // three squares away, but only two steps
  check("numbers too far apart are ruled out", solve(clues) === null);
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
