// Boggle Solver checks. Run with: node tests/solver.test.js
"use strict";
const B = require("../solver.js");
const W = require("../../../words/words.js");
const HLRandom = require("../../../logic/random.js");

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else { failed++; console.log("FAIL " + name + (detail !== undefined ? ": " + JSON.stringify(detail) : "")); }
}
const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), { got, want });

const WORDS = W.list("enable");
const TRIE = B.compileTrie(W.packed("enable"));

/* ---------- the dictionary ---------- */
{
  const tiny = B.compileTrie(W.encodeTrie(["a", "an", "ant", "be", "bee", "zoo", "zoos", "quit"]));
  eq("a small list reads back", ["a", "an", "ant", "be", "bee", "zoo", "zoos", "quit"].map((w) => B.has(tiny, w)), [true, true, true, true, true, true, true, true]);
  eq("and nothing else", ["b", "ants", "bees", "zo", "", "q", "qui"].map((w) => B.has(tiny, w)), [false, false, false, false, false, false, false]);
  check("every ENABLE word is found", WORDS.every((w) => B.has(TRIE, w)));
  let extra = 0;
  const set = new Set(WORDS);
  for (const w of WORDS) {
    const swapped = w.slice(0, -1) + (w.endsWith("z") ? "q" : "z");
    if (B.has(TRIE, swapped) !== set.has(swapped)) extra++;
  }
  check("and only ENABLE words", extra === 0, extra);
  eq("no names", ["michael", "jennifer", "london"].map((w) => B.has(TRIE, w)), [false, false, false]);
}

/* ---------- cells ---------- */
eq("a typed letter", ["a", "B", " c ", "7", "", "xy"].map(B.cellValue), ["a", "b", "c", "", "", "y"]);
eq("Q is the Qu cube", ["q", "Q", "qu", "QU", "aq"].map(B.cellValue), ["qu", "qu", "qu", "qu", "qu"]);
eq("pasted text", B.splitCells("Quit q-i T"), ["qu", "i", "t", "qu", "i", "t"]);
eq("corners, edges and the middle", [0, 1, 5].map((i) => B.neighbours(4)[i].length), [3, 5, 8]);
eq("the 6 × 6 middle", B.neighbours(6)[14].sort((a, b) => a - b), [7, 8, 9, 13, 15, 19, 20, 21]);

/* ---------- rolling ---------- */
for (const size of [4, 5]) {
  let ok = true;
  for (let seed = 1; seed <= 50 && ok; seed++) {
    const cells = B.roll(size, HLRandom.seeded(seed));
    // Each cell must be a face of a different cube: a bipartite matching (Kuhn's method).
    const dice = B.DICE[size];
    const faces = cells.map((c) => (c === "qu" ? "q" : c));
    const owner = new Array(dice.length).fill(-1);
    const augment = (cell, seen) => {
      for (let d = 0; d < dice.length; d++) {
        if (seen[d] || !dice[d].includes(faces[cell])) continue;
        seen[d] = true;
        if (owner[d] < 0 || augment(owner[d], seen)) { owner[d] = cell; return true; }
      }
      return false;
    };
    const match = () => faces.every((_, cell) => augment(cell, []));
    ok = cells.length === size * size && match();
  }
  check(`a ${size} × ${size} roll uses each cube once`, ok);
}
check("a 6 × 6 roll is all letters", B.roll(6, HLRandom.seeded(3)).every((c) => /^(qu|[a-z])$/.test(c)));
check("rolls differ", B.roll(4, HLRandom.seeded(1)).join("") !== B.roll(4, HLRandom.seeded(2)).join(""));

/* ---------- points ---------- */
eq("4 × 4 points", ["cat", "cats", "catch", "scathe", "catches", "scratchy", "scratches"].map((w) => B.points(w, 4)), [1, 1, 2, 3, 5, 11, 11]);
eq("6 × 6 pays more past 8 letters", ["scratchy", "scratches", "earthquake"].map((w) => B.points(w, 6)), [11, 18, 20]);

/* ---------- the search ---------- */

/** Can `word` be traced on the board? A plain search over the board, written apart from solve(). */
function traceable(cells, size, word) {
  const near = B.neighbours(size);
  const used = new Set();
  const go = (cell, at) => {
    const piece = cells[cell];
    if (!word.startsWith(piece, at)) return false;
    if (at + piece.length === word.length) return true;
    used.add(cell);
    const ok = near[cell].some((n) => !used.has(n) && go(n, at + piece.length));
    used.delete(cell);
    return ok;
  };
  return cells.some((_, i) => go(i, 0));
}

function bruteForce(cells, size, min) {
  const have = {};
  for (const ch of cells.join("")) have[ch] = (have[ch] || 0) + 1;
  const enough = (w) => {
    const need = {};
    for (const ch of w) if ((need[ch] = (need[ch] || 0) + 1) > (have[ch] || 0)) return false;
    return true;
  };
  return WORDS.filter((w) => w.length >= min && enough(w) && traceable(cells, size, w)).sort();
}

{
  let same = true, paths = true, sorted = true, unique = true;
  const cases = [];
  for (let seed = 1; seed <= 12; seed++) {
    const size = [4, 5, 6][seed % 3];
    const min = [3, 4, 5][seed % 3 === 0 ? seed % 2 : 2 - (seed % 2)];
    const rng = HLRandom.seeded(seed);
    cases.push([B.roll(size, rng), size, min]);
  }
  cases.push([B.splitCells("serspatglinesers"), 4, 3]);
  cases.push([B.splitCells("qqqqqqqqqqqqqqqq"), 4, 3]);
  cases.push([B.splitCells("quitxxxxxxxxxxxxx"), 4, 3]);
  for (const [cells, size, min] of cases) {
    const got = B.solve(cells, size, TRIE, { min });
    const want = bruteForce(cells, size, min);
    if (got.map((w) => w.word).sort().join() !== want.join()) { same = false; console.log("  board", cells.join(""), size, min); }
    if (!got.every((w) => B.validPath(cells, size, w.word, w.path))) paths = false;
    if (new Set(got.map((w) => w.word)).size !== got.length) unique = false;
    for (let i = 1; i < got.length; i++) if (B.SORTS.points(got[i - 1], got[i]) > 0) sorted = false;
  }
  check("finds exactly the words a brute-force search finds", same);
  check("every path spells its word, through touching cells, each once", paths);
  check("each word once", unique);
  check("best words first", sorted);
}
{
  const cells = B.splitCells("quitxxxxxxxxxxxxx");
  const words = B.solve(cells, 4, TRIE).map((w) => w.word);
  check("the Qu cube spells qu", words.includes("quit") && words.includes("quiz") === false, words);
  eq("its path uses one cell for qu", B.solve(cells, 4, TRIE).find((w) => w.word === "quit").path, [0, 1, 2]);
  const top = B.solve(B.splitCells("serspatglinesers"), 4, TRIE);
  check("a famous board", top.length > 1000 && top.some((w) => w.word === "integrals"), top.length);
  eq("the shortest word counts", B.solve(B.splitCells("catsxxxxxxxxxxxx"), 4, TRIE, { min: 4 }).map((w) => w.word), ["cats"]);
  eq("an unfinished board finds nothing", B.solve(["c", "a", "t", ""].concat(Array(12).fill("x")), 4, TRIE), []);
  eq("nor a board of the wrong size", B.solve(B.splitCells("catsxxxxx"), 4, TRIE), []);
  eq("a bad path is caught", [B.validPath(B.splitCells("catsxxxxxxxxxxxx"), 4, "cat", [0, 1, 2]),
    B.validPath(B.splitCells("catsxxxxxxxxxxxx"), 4, "cat", [0, 1, 3]), B.validPath(B.splitCells("caxxxxxxtxxxxxxx"), 4, "cat", [0, 1, 8]),
    B.validPath(B.splitCells("acxxxxxxxxxxxxxx"), 4, "aca", [0, 1, 0])], [true, false, false, false]);
  eq("A to Z", B.solve(B.splitCells("catsxxxxxxxxxxxx"), 4, TRIE).sort(B.SORTS.az).map((w) => w.word), ["cat", "cats", "tax"]);
}
{
  let slowest = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const cells = B.roll(6, HLRandom.seeded(seed));
    const t = Date.now();
    B.solve(cells, 6, TRIE, { min: 3 });
    slowest = Math.max(slowest, Date.now() - t);
  }
  check("a 6 × 6 board takes well under a second", slowest < 300, slowest);
  const t = Date.now();
  B.solve(B.splitCells("eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee".replace(/e/g, (_, i) => "aesrtlni"[i % 8])), 6, TRIE, { min: 3 });
  check("even a board full of common letters", Date.now() - t < 1500, Date.now() - t);
}

/* ---------- saving ---------- */
eq("nothing saved", B.normalize(null), { size: 4, cells: Array(16).fill(""), min: 3, sort: "points" });
eq("a 5 × 5 game", B.normalize({ size: 5, cells: ["Q", "a", "7"], min: 5, sort: "az" }).cells.slice(0, 4), ["qu", "a", "", ""]);
eq("a 5 × 5 game starts at 4 letters", B.normalize({ size: 5 }).min, 4);
eq("nonsense is cleaned up", B.normalize({ size: 9, cells: "abc", min: 12, sort: "x" }), { size: 4, cells: Array(16).fill(""), min: 3, sort: "points" });

console.log(passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
