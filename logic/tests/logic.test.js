// Checks for the shared logic helpers. Run with: node logic/tests/logic.test.js
const assert = require("assert");
const HLCodes = require("../codes.js");
const HLRandom = require("../random.js");

let passed = 0;
let failed = 0;
function check(name, fn) {
  try {
    fn();
    passed++;
  } catch (e) {
    failed++;
    console.log("FAIL", name, "-", e.message);
  }
}

/* ---------- codes ---------- */
check("all right", () => assert.deepStrictEqual(HLCodes.score("abcd", "abcd"), [4, 0]));
check("all colours, wrong places", () => assert.deepStrictEqual(HLCodes.score("abcd", "dcba"), [0, 4]));
check("a repeat in the guess only scores once", () => assert.deepStrictEqual(HLCodes.score("aabb", "abcc"), [1, 1]));
check("exact takes priority over near", () => assert.deepStrictEqual(HLCodes.score("aaab", "abbb"), [2, 0]));
check("strings and arrays score the same", () =>
  assert.deepStrictEqual(HLCodes.score(["a", "a", "b", "c"], ["c", "a", "a", "d"]), HLCodes.score("aabc", "caad")));
check("6 colours, 4 places: 1296 codes", () => {
  const all = HLCodes.allCodes("abcdef", 4);
  assert.strictEqual(all.length, 1296);
  assert.deepStrictEqual(all[0], ["a", "a", "a", "a"]);
  assert.deepStrictEqual(all[1295], ["f", "f", "f", "f"]);
});
check("fits is exact", () => {
  assert.ok(!HLCodes.fits([["aabb", 0, 1]], "bbaa"));
  assert.ok(HLCodes.fits([["aabb", 0, 1]], "bccc"));
  assert.ok(HLCodes.fits([], "abcd"));
});
check("scores lists every possible result once", () => {
  const scores = HLCodes.scores(4);
  assert.strictEqual(scores.length, 14);
  assert.ok(!scores.some(([e, n]) => e === 3 && n === 1));
  const seen = new Set(HLCodes.allCodes("abcdef", 4).map((c) => HLCodes.score("abcd", c).join()));
  assert.deepStrictEqual([...seen].sort(), scores.map((s) => s.join()).sort());
});

/* ---------- random ---------- */
check("a seed repeats", () => {
  const a = HLRandom.seeded(42), b = HLRandom.seeded(42);
  for (let i = 0; i < 5; i++) assert.strictEqual(a(), b());
});
check("seeded numbers are in [0, 1)", () => {
  const r = HLRandom.seeded(7);
  for (let i = 0; i < 1000; i++) {
    const x = r();
    assert.ok(x >= 0 && x < 1);
  }
});
check("a seed of 0 still works", () => {
  const r = HLRandom.seeded(0);
  assert.notStrictEqual(r(), r());
});
check("shuffle keeps every item and works in place", () => {
  const list = [1, 2, 3, 4, 5, 6, 7, 8];
  const out = HLRandom.shuffle(list, HLRandom.seeded(3));
  assert.strictEqual(out, list);
  assert.deepStrictEqual([...out].sort((x, y) => x - y), [1, 2, 3, 4, 5, 6, 7, 8]);
});
check("shuffle reaches every order", () => {
  const r = HLRandom.seeded(9);
  const seen = new Set();
  for (let i = 0; i < 600; i++) seen.add(HLRandom.shuffle(["a", "b", "c"], r).join(""));
  assert.strictEqual(seen.size, 6);
});

console.log(`${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
