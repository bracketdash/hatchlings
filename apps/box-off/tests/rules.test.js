// BoxOff Automator checks. Run with: node tests/rules.test.js
// A move removes two pegs of one colour when every other space in the
// rectangle they mark out is already empty.
const { getMoves, newBoard } = require("../app.js");

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else {
    failed++;
    console.log("FAIL", name, detail === undefined ? "" : JSON.stringify(detail));
  }
}
const board = (...rows) => rows.map((r) => r.replace(/\./g, "e").split(""));
const key = (m) => m.map((p) => p.join(",")).join(" ");
const keys = (b) => getMoves(b).map(key).sort();

check("neighbours of one colour can go", keys(board("rr", "gb")).join("|") === "0,0 0,1");
check("different colours can't", keys(board("rg", "by")).length === 0);
check("a peg inside the box blocks it", keys(board("rgr", "...", "...")).length === 0);
check("an empty box between them is fine", keys(board("r.r", "...", "...")).join("|") === "0,0 0,2");
check("corners of a clear rectangle", keys(board("r..", "...", "..r")).join("|") === "0,0 2,2");
check("any peg in the rectangle blocks a diagonal pair", keys(board("r..", ".g.", "..r")).length === 0);
check("the other diagonal works too", keys(board("..b", "...", "b..")).join("|") === "0,2 2,0");

{
  let seed = 9;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const b = newBoard(rand);
  const counts = {};
  b.flat().forEach((c) => (counts[c] = (counts[c] || 0) + 1));
  check("an 8×8 board", b.length === 8 && b.every((r) => r.length === 8));
  check("sixteen of each colour, so every peg has partners", Object.keys(counts).length === 4 && Object.values(counts).every((n) => n === 16), counts);
  check("shuffled, not in stripes", b[0].some((c) => c !== b[0][0]));
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
