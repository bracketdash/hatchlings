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

// The random puzzles: each has exactly one answer, and the solver finds it fast.
const READY = require("../puzzles.js");
/** How many ways (0, 1 or "2 or more") a grid's clues can be completed. */
function countAnswers(grid) {
  const at = new Array(37).fill(-1);
  grid.forEach((v, i) => { if (v) at[v] = i; });
  const used = grid.map((v) => !!v);
  const near = (i) => [i - 6, i + 6, i % 6 ? i - 1 : -1, i % 6 < 5 ? i + 1 : -1].filter((j) => j >= 0 && j < 36);
  const dist = (a, b) => Math.abs(Math.floor(a / 6) - Math.floor(b / 6)) + Math.abs((a % 6) - (b % 6));
  let found = 0;
  function walk(cell, v) {
    if (found > 1) return;
    if (v === 36) { found++; return; }
    if (at[v + 1] >= 0) { if (near(cell).includes(at[v + 1])) walk(at[v + 1], v + 1); return; }
    let next = -1;
    for (let w = v + 2; w <= 36; w++) if (at[w] >= 0) { next = w; break; }
    for (const j of near(cell)) {
      if (used[j]) continue;
      if (next > 0) { const d = dist(j, at[next]); if (d > next - v - 1 || (next - v - 1 - d) % 2) continue; }
      used[j] = true;
      walk(j, v + 1);
      used[j] = false;
    }
  }
  const starts = at[1] >= 0 ? [at[1]] : [...Array(36).keys()].filter((i) => !used[i]);
  for (const s of starts) {
    if (at[1] < 0) used[s] = true;
    walk(s, 1);
    if (at[1] < 0) used[s] = false;
  }
  return found;
}
check("plenty of random puzzles", READY.length >= 10, READY.length);
check("random puzzles are distinct", new Set(READY.map(String)).size === READY.length);
// The counter itself, on a snake: 1-6 along the top row, 7-12 back along the next, and so on.
const snake = () => Array.from({ length: 36 }, (_, i) => {
  const r = Math.floor(i / 6), c = i % 6;
  return r * 6 + (r % 2 ? 6 - c : c + 1);
});
check("counting answers: a whole path has one", countAnswers(snake()) === 1);
check("counting answers: with its last two blank, still one", countAnswers(snake().map((v) => (v >= 35 ? 0 : v))) === 1);
check("counting answers: with only 1 in a corner, many", countAnswers([1, ...new Array(35).fill(0)]) === 2);
READY.forEach((p, n) => {
  const name = "random puzzle " + (n + 1);
  check(name + ": 36 squares of 0 to 36", p.length === 36 && p.every((v) => Number.isInteger(v) && v >= 0 && v <= 36));
  const t = Date.now();
  const found = solve(p.map((v) => (v ? v : NaN)));
  const ms = Date.now() - t;
  check(name + ": the solver finds a path that keeps the clues", !!found && isPath([...found]) && p.every((v, i) => !v || found[i] === v));
  check(name + ": quickly", ms < 1000, ms);
  check(name + ": exactly one answer", countAnswers(p) === 1);
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
