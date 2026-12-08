// Puzzle Calendar checks: every stored solution is a real way to lay the eight
// pieces so only that day's month and date show. Run with: node tests/solutions.test.cjs
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, "ui", "solutions.js"), "utf8") + "\nthis.solutions = solutions;", sandbox);
const { solutions } = sandbox;
const transformations = require(path.join(root, "generated", "pieceTransformations.json"));

let passed = 0;
let failed = 0;
const failures = [];
function check(name, ok) {
  if (ok) passed++;
  else {
    failed++;
    if (failures.length < 10) failures.push(name);
  }
}

// The board, as the UI lays it out: 43 squares in rows of 6, 6, 7, 7, 7, 7, 3.
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const labels = [...MONTHS, ...Array.from({ length: 31 }, (_, i) => String(i + 1))];
const rows = [6, 6, 7, 7, 7, 7, 3];
const cells = [];
rows.forEach((n, r) => {
  for (let c = 0; c < n; c++) cells.push([r, c]);
});
check("43 squares", cells.length === 43 && labels.length === 43);

// Each piece's shape, normalised, in all its turns and flips.
const norm = (pts) => {
  const r0 = Math.min(...pts.map((p) => p[0]));
  const c0 = Math.min(...pts.map((p) => p[1]));
  return pts.map(([r, c]) => [r - r0, c - c0]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((p) => p.join(",")).join(" ");
};
const orientations = (pts) => {
  const out = new Set();
  let cur = pts;
  for (let flip = 0; flip < 2; flip++) {
    for (let turn = 0; turn < 4; turn++) {
      out.add(norm(cur));
      cur = cur.map(([r, c]) => [c, -r]);
    }
    cur = cur.map(([r, c]) => [r, -c]);
  }
  return out;
};
const shapes = {};
for (const letter of Object.keys(transformations)) shapes[letter] = orientations(transformations[letter][0]);

// This calendar's eight pieces: a 2×3 block and the L, N, P, T, U, V and Y pentominoes.
const NAMED = {
  block: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]],
  L: [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1]],
  N: [[0, 1], [1, 1], [2, 1], [2, 0], [3, 0]],
  P: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]],
  U: [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]],
  V: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]],
  Y: [[0, 1], [1, 0], [1, 1], [2, 1], [3, 1]],
  T: [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1]],
};
const named = Object.entries(NAMED).map(([name, pts]) => [name, norm(pts)]);
const matched = Object.keys(shapes).map((letter) => named.find(([, key]) => shapes[letter].has(key))?.[0]);
check("pieces are the calendar's set, 41 squares in all", matched.every(Boolean) && new Set(matched).size === 8 && Object.values(transformations).reduce((n, t) => n + t[0].length, 0) === 41);
check("listed turns and flips match the shapes", Object.keys(transformations).every((l) => transformations[l].every((t) => shapes[l].has(norm(t))) && new Set(transformations[l].map(norm)).size === shapes[l].size));

// Every real date in a leap year has at least one solution, and nothing else does.
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const dates = MONTHS.flatMap((m, i) => Array.from({ length: DAYS[i] }, (_, d) => m + (d + 1)));
check("366 dates", dates.length === 366);
check("every date has solutions", dates.every((d) => Array.isArray(solutions[d]) && solutions[d].length > 0));
// The solution file also covers squares no calendar date uses (like FEB30);
// the page never goes there.
const fakeSquare = () => ({ className: "", classList: { add() {} }, dataset: {}, addEventListener() {} });
const page = {
  solutions,
  document: {
    querySelectorAll: () => Array.from({ length: 43 }, fakeSquare),
    querySelector: () => ({ innerHTML: "", addEventListener() {} }),
  },
  Date,
};
vm.createContext(page);
vm.runInContext(fs.readFileSync(path.join(root, "ui", "app.js"), "utf8") + "\nthis.dateAfterTap = dateAfterTap;", page);
const tap = page.dateAfterTap;
check("tapping a day changes the day", tap("MAR12", "20") === "MAR20");
check("tapping a month keeps the day", tap("MAR12", "JUL") === "JUL12");
check("a month without that day moves to its last day", tap("JAN31", "APR") === "APR30" && tap("MAR30", "FEB") === "FEB29");
check("a day the month doesn't have is ignored", tap("FEB10", "30") === "FEB10" && tap("APR3", "31") === "APR3");
let reachable = true;
for (const d of dates) for (const label of labels) if (!dates.includes(tap(d, label))) reachable = false;
check("every tap from every date lands on a real date", reachable);

let total = 0;
for (const date of dates) {
  const month = date.slice(0, 3);
  const day = date.slice(3);
  const open = [labels.indexOf(month), labels.indexOf(day)].sort((a, b) => a - b);
  const seen = new Set();
  for (const s of solutions[date] || []) {
    total++;
    const where = (ch) => [...s].map((x, i) => (x === ch ? i : -1)).filter((i) => i >= 0);
    check(`${date} length`, s.length === 43);
    check(`${date} shows its month and day`, where("O").join() === open.join());
    check(`${date} solutions are different`, !seen.has(s));
    seen.add(s);
    for (const letter of Object.keys(shapes)) {
      const pts = where(letter).map((i) => cells[i]);
      check(`${date} piece ${letter} is its real shape`, pts.length && shapes[letter].has(norm(pts)));
    }
    check(`${date} uses only the eight pieces`, [...s].every((ch) => ch === "O" || shapes[ch]));
  }
}

console.log(failures.map((f) => "FAIL " + f).join("\n"));
console.log(`${passed} passed, ${failed} failed (${total} solutions checked)`);
process.exit(failed ? 1 : 0);
