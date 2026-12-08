// Criss-Cross Solver checks. Run with: node tests/solver.test.js
// Operators are numbered row 1 (0-1), between rows 1 and 2 (2-4), row 2 (5-6),
// between rows 2 and 3 (7-9), row 3 (10-11). Totals: three rows, then three columns.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const fake = () => ({ focus() {}, addEventListener() {}, value: "", className: "", innerHTML: "" });
const sandbox = { document: { querySelectorAll: () => [fake()], querySelector: () => fake() }, setTimeout };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8"), sandbox);
const { solve, fitsAllClues, handleKeyupOperator } = sandbox;

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else {
    failed++;
    console.log("FAIL", name, detail === undefined ? "" : JSON.stringify(detail));
  }
}

const ops = { "+": (a, b) => a + b, "-": (a, b) => a - b, X: (a, b) => a * b, "/": (a, b) => a / b };
// Work out the six totals for a grid and operators, left to right / top to bottom.
function totals(p, o) {
  const run = (a, x, b, y, c) => ops[y](ops[x](a, b), c);
  return [
    run(p[0], o[0], p[1], o[1], p[2]),
    run(p[3], o[5], p[4], o[6], p[5]),
    run(p[6], o[10], p[7], o[11], p[8]),
    run(p[0], o[2], p[3], o[7], p[6]),
    run(p[1], o[3], p[4], o[8], p[7]),
    run(p[2], o[4], p[5], o[9], p[8]),
  ];
}

{
  // Left to right, not times-first: 2 + 3 × 4 is 20 here, not 14.
  const p = [2, 3, 4, 1, 5, 6, 7, 8, 9];
  const o = ["+", "X", "+", "+", "+", "+", "+", "+", "+", "+", "+", "+"];
  check("works strictly left to right", totals(p, o)[0] === 20 && fitsAllClues(o, totals(p, o), p));
}
{
  const p = [8, 1, 6, 3, 5, 7, 4, 9, 2];
  const o = ["+", "-", "X", "+", "-", "-", "+", "+", "X", "+", "X", "-"];
  const s = totals(p, o);
  const found = solve(o, s);
  check("finds numbers that fit", found && fitsAllClues(o, s, found), found);
  check("uses each of 1 to 9 once", found && [...found].sort().join("") === "123456789");
}
{
  // Division through a fraction: 1 ÷ 3 × 9 = 3.
  const p = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const o = ["/", "X", "+", "+", "+", "+", "+", "+", "+", "+", "+", "+"];
  const s = totals(p, o);
  check("division can pass through fractions", fitsAllClues(o, s, p));
}
{
  const o = new Array(12).fill("+");
  check("impossible totals give no answer", solve(o, [1, 1, 1, 1, 1, 1]) === null);
}

// Typing operators: × − ÷ and keyboard stand-ins all work.
const typed = (v) => {
  const target = { value: v, className: "" };
  try {
    handleKeyupOperator({ target });
  } catch (e) {
    // checkBoard touches the page; only the cleaned value matters here.
  }
  return target.value;
};
check("× becomes X", typed("×") === "X");
check("x becomes X", typed("x") === "X");
check("* becomes X", typed("*") === "X");
check("− (minus sign) becomes -", typed("−") === "-");
check("÷ becomes /", typed("÷") === "/");
check("+ stays", typed("+") === "+");
check("letters are dropped", typed("a") === "");

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
