// Checks for the shared grid, dice, combos, store and check helpers, and the runner's file picking. Run with: node tests/logic/helpers.test.js
"use strict";
const assert = require("assert");
const HLCheck = require("../check.js");
const HLGrid = require("../../logic/grid.js");
const HLDice = require("../../logic/dice.js");
const HLCombos = require("../../logic/combos.js");
const HLStore = require("../../logic/store.js");
const HLRandom = require("../../logic/random.js");

const { check, eq, section, done } = HLCheck.suite();

section("check", () => {
  // A suite of its own, reporting to a list rather than the console.
  const seen = [];
  const t = HLCheck.suite({ report: (name, ok) => seen.push([name, ok]) });
  t.check("true passes", true);
  t.check("a function that returns nothing passes", () => {});
  t.check("a function that throws fails", () => assert.ok(false));
  t.check("a function that returns false fails", () => false);
  t.eq("equal arrays", [1, [2]], [1, [2]]);
  t.section("inside", () => t.check("named by section", false));
  eq("each result reported", seen.map(([, ok]) => ok), [true, true, false, false, true, false]);
  eq("counted", [t.results.passed, t.results.failed], [3, 3]);
  check("failures name their section", t.results.failures.some((f) => f.startsWith("inside: named by section")));
  eq("the summary line", t.done("extra").line, "3 passed, 3 failed (extra)");
  process.exitCode = 0; // that suite failed on purpose
});

section("run.js picks files by their path in the repo", () => {
  const path = require("path");
  const { pick, nameOf } = require("../run.js");
  const root = path.join(__dirname, "..", "..");
  const files = ["apps/wordle/tests/solver.test.js", "apps/quixo/tests/quixo.test.js", "tests/shared.test.js"].map((f) => path.join(root, f));
  eq("named from the top of the repo, with forward slashes", nameOf(files[0]), "apps/wordle/tests/solver.test.js");
  eq("no words: every file", pick(files, []).length, 3);
  eq("a word picks the files with it in their path", pick(files, ["wordle", "shared"]).map(nameOf), ["apps/wordle/tests/solver.test.js", "tests/shared.test.js"]);
  // The repo's own folder (hatchlings) is in every full path on disk, but not in these.
  eq("a word from the folders above the repo picks nothing", pick(files, [path.basename(root)]), []);
});

section("grid", () => {
  const { orth, around } = HLGrid.neighbors(4);
  eq("corners, edges and the middle (8-way)", [0, 1, 5].map((i) => around[i].length), [3, 5, 8]);
  eq("corners, edges and the middle (across and down)", [0, 1, 5].map((i) => orth[i].length), [2, 3, 4]);
  eq("listed row by row", around[5], [0, 1, 2, 4, 6, 8, 9, 10]);
  eq("a 6 × 6 middle", HLGrid.neighbors(6).around[14], [7, 8, 9, 13, 15, 19, 20, 21]);
  const wide = HLGrid.neighbors(2, 3);
  eq("a 2 × 3 board", [wide.around.length, wide.orth[1]], [6, [0, 2, 4]]);
  check("kept once worked out", HLGrid.neighbors(4) === HLGrid.neighbors(4, 4));
  eq("at", [HLGrid.at(1, 2, 3), HLGrid.at(-1, 0, 3), HLGrid.at(0, 3, 3)], [5, -1, -1]);
  eq("rowCol", HLGrid.rowCol(7, 3), [2, 1]);
  eq("distance", HLGrid.distance(0, 8, 3), 4);
  eq("arrows stop at the edge", [HLGrid.arrow(0, "ArrowUp", 3), HLGrid.arrow(0, "ArrowRight", 3), HLGrid.arrow(4, "ArrowDown", 3)], [0, 1, 7]);
  eq("other keys", HLGrid.arrow(0, "Enter", 3), -1);
  eq("wrap", [HLGrid.arrow(0, "ArrowUp", 3, 3, { wrap: true }), HLGrid.arrow(2, "ArrowRight", 3, 3, { wrap: true })], [6, 0]);
  eq("flow runs left and right across rows", [HLGrid.arrow(2, "ArrowRight", 3, 3, { flow: true }), HLGrid.arrow(3, "ArrowLeft", 3, 3, { flow: true }),
    HLGrid.arrow(8, "ArrowRight", 3, 3, { flow: true }), HLGrid.arrow(1, "ArrowUp", 3, 3, { flow: true })], [3, 2, 8, 1]);
  const taken = new Set([1, 2]);
  eq("skip passes over taken squares", HLGrid.arrow(0, "ArrowRight", 4, 4, { skip: (i) => taken.has(i) }), 3);
  eq("and stays put when everything that way is taken", HLGrid.arrow(0, "ArrowRight", 3, 3, { skip: (i) => taken.has(i) }), 0);
  const three = HLGrid.lines(3, 3);
  eq("lines: 3 × 3 has 8 lines of three", three.length, 8);
  eq("lines: rows, columns and both diagonals", [three[0], three[1], three[2], three.find((l) => l[0] === 2 && l[1] === 4)], [[0, 1, 2], [0, 3, 6], [0, 4, 8], [2, 4, 6]]);
  eq("lines: four in a row on 7 × 6 (69, as in Connect Four)", HLGrid.lines(4, 7, 6).length, 69);
  eq("lines: five in a row on 6 × 6 (32, as in Pentago)", HLGrid.lines(5, 6).length, 32);
  eq("lines: 4 × 4 has 10 lines of four", HLGrid.lines(4, 4).length, 10);
  check("lines: every run is straight and on the board", HLGrid.lines(4, 7, 6).every((l) => {
    const [r0, c0] = HLGrid.rowCol(l[0], 7), [r1, c1] = HLGrid.rowCol(l[1], 7);
    return l.every((i, k) => i >= 0 && i < 42 && HLGrid.rowCol(i, 7)[0] === r0 + k * (r1 - r0) && HLGrid.rowCol(i, 7)[1] === c0 + k * (c1 - c0));
  }));
  check("lines: kept once worked out", HLGrid.lines(5, 6) === HLGrid.lines(5, 6, 6));
  const rays = HLGrid.rays(8);
  eq("rays: a corner has 3 directions, each 7 long", rays[0].map((r) => r.length), [7, 7, 7]);
  eq("rays: from the corner, across, down and the diagonal, nearest first", rays[0], [[1, 2, 3, 4, 5, 6, 7], [8, 16, 24, 32, 40, 48, 56], [9, 18, 27, 36, 45, 54, 63]]);
  eq("rays: a middle square has all 8", rays[27].length, 8);
  eq("rays: up and to the left from d4", rays[27][0], [18, 9, 0]);
  eq("rays: every square reaches what a queen would (8 × 8: 1456)", rays.reduce((n, r) => n + r.reduce((m, ray) => m + ray.length, 0), 0), 1456);
  eq("rays: on a board wider than tall", HLGrid.rays(3, 2)[0], [[1, 2], [3], [4]]);
  check("rays: kept once worked out", HLGrid.rays(8) === HLGrid.rays(8, 8));
});

section("dice", () => {
  const five = HLDice.outcomes(5);
  eq("five dice land 252 different ways", five.length, 252);
  check("and the chances add up to 1", Math.abs(five.reduce((a, o) => a + o.p, 0) - 1) < 1e-12);
  const yahtzee = five.filter((o) => o.counts.includes(5)).reduce((a, o) => a + o.p, 0);
  check("five of a kind: 6 in 7776", Math.abs(yahtzee - 6 / 7776) < 1e-15, yahtzee);
  check("kept once worked out", HLDice.outcomes(5) === five);
  eq("two four-sided dice", HLDice.outcomes(2, 4).length, 10);
  eq("no dice: one outcome, certain", HLDice.outcomes(0), [{ counts: [0, 0, 0, 0, 0, 0, 0], p: 1 }]);
  eq("diceOf", HLDice.diceOf([0, 1, 0, 2, 0, 0, 0]), [1, 3, 3]);
  eq("countsOf", HLDice.countsOf([3, 1, 3]), [0, 1, 0, 2, 0, 0, 0]);
  const rng = HLRandom.seeded(7);
  const rolls = HLDice.rollMany(600, 6, rng);
  check("rolls are 1 to 6, each turning up", rolls.every((r) => r >= 1 && r <= 6) && new Set(rolls).size === 6);
  eq("a seeded roll repeats", HLDice.rollMany(5, 6, HLRandom.seeded(7)), rolls.slice(0, 5));
  eq("roll is one die of rollMany", HLDice.roll(6, HLRandom.seeded(7)), rolls[0]);
  check("roll stays on the die's faces", Array.from({ length: 200 }, () => HLDice.roll(4)).every((r) => r >= 1 && r <= 4));
});

section("combos", () => {
  eq("choose 2 of 3", HLCombos.combinations(["a", "b", "c"], 2), [["a", "b"], ["a", "c"], ["b", "c"]]);
  eq("choose 0", HLCombos.combinations([1, 2], 0), [[]]);
  eq("choose too many", HLCombos.combinations([1, 2], 3), []);
  eq("5 choose 2", HLCombos.combinations([0, 1, 2, 3, 4], 2).length, 10);
  const rerolls = HLCombos.subsets([0, 1, 2, 3, 4], { max: 4 });
  eq("which of 5 dice to roll again: 30 choices, smallest first", [rerolls.length, rerolls[0], rerolls[5], rerolls[29]], [30, [0], [0, 1], [1, 2, 3, 4]]);
  eq("all subsets", HLCombos.subsets([1, 2, 3], { min: 0 }).length, 8);
  const perms = HLCombos.permutations([1, 2, 3]);
  eq("permutations", [perms.length, perms[0], perms[5]], [6, [1, 2, 3], [3, 2, 1]]);
});

section("store", () => {
  // A stand-in for the browser's localStorage, with a size limit.
  const data = new Map();
  let limit = Infinity;
  globalThis.localStorage = {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { if (v.length > limit) throw new Error("QuotaExceededError"); data.set(k, String(v)); },
    removeItem: (k) => data.delete(k),
  };
  try {
    eq("nothing saved gives the fallback", HLStore.read("x", { fresh: true }), { fresh: true });
    check("a value saves", HLStore.write("x", { a: [1, 2] }));
    eq("and reads back", HLStore.read("x"), { a: [1, 2] });
    data.set("broken", "{not json");
    eq("a broken save gives the fallback", HLStore.read("broken", "fresh"), "fresh");
    HLStore.forget("x");
    eq("forget", HLStore.read("x"), null);

    const h = HLStore.history(3, [1, 2, 3, 4, 5], (n) => n * 10);
    eq("a history starts from a save, keeping the newest", h.list, [30, 40, 50]);
    h.push(60);
    eq("and drops the oldest past its limit", h.list, [40, 50, 60]);
    eq("undo gives the newest", [h.undo(), h.length, h.canUndo()], [60, 2, true]);
    h.clear();
    eq("clear", [h.length, h.canUndo(), h.undo()], [0, false, undefined]);
    eq("a broken history starts empty", HLStore.history(5, "nope").list, []);

    const big = HLStore.history(100);
    for (let i = 0; i < 40; i++) big.push("x".repeat(20));
    limit = 300;
    const state = { board: "abc", history: big.list };
    check("when storage is full, shrink and try again", HLStore.write("big", state, { shrink: () => big.halve() }));
    check("so the save fits, with the newest steps kept", data.get("big").length <= 300 && big.length > 0 && big.length < 40, big.length);
    limit = 5;
    check("and give up when it can't shrink any more", !HLStore.write("big", state, { shrink: () => big.halve() }));
    check("a write without shrink just fails", !HLStore.write("y", "too long"));
  } finally {
    delete globalThis.localStorage;
  }
  eq("without localStorage, reads give the fallback", HLStore.read("x", 7), 7);
  check("and writes do nothing", HLStore.write("x", 1) === false);
});

done();
