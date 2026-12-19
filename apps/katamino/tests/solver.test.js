// Katamino Solver checks. Run with: node tests/solver.test.js
// The solver is checked against facts about pentominoes, and against a plain
// search written here from scratch: list every place each piece could go, then
// pick one place per piece so that none overlap and the board is full.
const { check, eq, section, done } = require("../../../tests/check.js").suite();
const K = require("../solver.js");

/** Every different way a piece can lie, worked out here the long way: all 8 turns and flips of its picture. */
function plainShapes(picture) {
  const rows = picture.length, cols = picture[0].length;
  const pts = [];
  picture.forEach((line, r) => [...line].forEach((ch, c) => ch === "#" && pts.push([r, c])));
  const views = [
    ([r, c]) => [r, c], ([r, c]) => [r, cols - 1 - c], ([r, c]) => [rows - 1 - r, c], ([r, c]) => [rows - 1 - r, cols - 1 - c],
    ([r, c]) => [c, r], ([r, c]) => [c, rows - 1 - r], ([r, c]) => [cols - 1 - c, r], ([r, c]) => [cols - 1 - c, rows - 1 - r],
  ];
  const out = new Set();
  for (const v of views) out.add(pts.map(v).map((p) => p.join(",")).sort().join(" "));
  return [...out].map((s) => s.split(" ").map((p) => p.split(",").map(Number)));
}

/** All the ways to fill the 5 × N board with these pieces, mirror images counted once. */
function plainAnswers(letters) {
  const cols = letters.length, N = 5 * cols;
  const places = letters.map((L) => {
    const list = [];
    for (const shape of plainShapes(K.PIECES[L])) {
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < cols; c++) {
          const sq = shape.map(([dr, dc]) => [r + dr, c + dc]);
          if (sq.every(([a, b]) => a < 5 && b < cols)) list.push(sq.map(([a, b]) => a * cols + b));
        }
      }
    }
    return list;
  });
  const grid = new Array(N).fill("");
  const found = new Set();
  (function go(k) {
    if (k === letters.length) {
      // Mirror images: the four ways the board turns over onto itself.
      const view = (fr, fc) => grid.map((_, i) => {
        const r = Math.floor(i / cols), c = i % cols;
        return grid[(fr ? 4 - r : r) * cols + (fc ? cols - 1 - c : c)];
      }).join("");
      found.add([view(0, 0), view(0, 1), view(1, 0), view(1, 1)].sort()[0]);
      return;
    }
    for (const sq of places[k]) {
      if (sq.some((i) => grid[i])) continue;
      sq.forEach((i) => (grid[i] = letters[k]));
      go(k + 1);
      sq.forEach((i) => (grid[i] = ""));
    }
  })(0);
  return found;
}

section("The pieces", () => {
  eq("twelve pentominoes", K.LETTERS.join(""), "FILNPTUVWXYZ");
  check("each has 5 squares", K.LETTERS.every((L) => K.cellsOf(L).length === 5));
  eq("63 ways to lie between them, as every pentomino book says", K.LETTERS.reduce((t, L) => t + K.shapes(L).length, 0), 63);
  eq("X looks the same every way, I two ways, F eight", [K.shapes("X").length, K.shapes("I").length, K.shapes("F").length], [1, 2, 8]);
  check("the solver's ways to lie match the long way round", K.LETTERS.every((L) => K.shapes(L).length === plainShapes(K.PIECES[L]).length));
});

section("The rules", () => {
  const answer = K.solve("LPV");
  check("L, P and V fill a 5 × 3", answer && K.check([..."LPV"], answer));
  check("a layout with a square left out isn't an answer", !K.check([..."LPV"], answer.map((x, i) => (i ? x : "P"))));
  check("nor is one with a piece that isn't in play", !K.check([..."LPV"], answer.map((x) => (x === "V" ? "Z" : x))));
  check("nor the wrong length", !K.check([..."LPV"], answer.slice(1)));
  eq("X can't go anywhere on a 5 × 3 with I and L", K.solve("ILX"), null);
  eq("no pieces, no board", K.solve(""), null);
  eq("one piece alone can't fill a 5 × 1... unless it's I", [K.solve("L"), K.solve("I")], [null, ["I", "I", "I", "I", "I"]]);
  eq("a letter given twice counts once", K.solve("LLPV") && K.solve("LLPV").length, 15);
});

section("Against a plain search", () => {
  // Every set of 3, 4 and 5 pieces: the same number of answers both ways.
  let sets = 0, answers = 0;
  const L = K.LETTERS;
  for (let m = 0; m < 1 << 12; m++) {
    const set = L.filter((_, i) => (m >> i) & 1);
    if (set.length < 3 || set.length > 5) continue;
    sets++;
    const plain = plainAnswers(set);
    const mine = K.solveAll(set.join(""), 1000);
    const mineKeys = new Set(mine.map((a) => K.canonical(a, set.length)));
    if (mine.length !== plain.size || [...plain].some((k) => !mineKeys.has(k)) || !mine.every((a) => K.check(set, a))) {
      check(`the set ${set.join("")}`, false, `solver ${mine.length}, plain ${plain.size}`);
      return;
    }
    answers += plain.size;
  }
  check(`every set of 3 to 5 pieces agrees (${sets} sets, ${answers} answers)`, sets === 220 + 495 + 792 && answers > 50, answers);
});

section("Bigger boards", () => {
  const t0 = Date.now();
  const all = K.solveAll(K.LETTERS.join(""), 5000);
  eq("all twelve on a 5 × 12: the well-known 1,010 answers", all.length, 1010);
  check("each one keeps the rules", all.every((a) => K.check(K.LETTERS, a)));
  check("each one different, mirror images counted once", new Set(all.map((a) => K.canonical(a, 12))).size === 1010);
  check("found within 20 seconds", Date.now() - t0 < 20000, Date.now() - t0);
  const t1 = Date.now();
  check("the first answer for all twelve comes quickly", K.solve("FILNPTUVWXYZ") && Date.now() - t1 < 500, Date.now() - t1);
});

done();
