// Checks for the shared logic helpers. Run with: node tests/logic/logic.test.js
const assert = require("assert");
const HLCodes = require("../../logic/codes.js");
const HLRandom = require("../../logic/random.js");

const { check, done } = require("../check.js").suite();

/* ---------- codes ---------- */
check("all right", () => assert.deepStrictEqual(HLCodes.score("abcd", "abcd"), [4, 0]));
check("all colors, wrong places", () => assert.deepStrictEqual(HLCodes.score("abcd", "dcba"), [0, 4]));
check("a repeat in the guess only scores once", () => assert.deepStrictEqual(HLCodes.score("aabb", "abcc"), [1, 1]));
check("exact takes priority over near", () => assert.deepStrictEqual(HLCodes.score("aaab", "abbb"), [2, 0]));
check("strings and arrays score the same", () =>
  assert.deepStrictEqual(HLCodes.score(["a", "a", "b", "c"], ["c", "a", "a", "d"]), HLCodes.score("aabc", "caad")));
check("6 colors, 4 places: 1296 codes", () => {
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

check("another never repeats the last one, and reaches all the others evenly", () => {
  const r = HLRandom.seeded(5);
  const list = ["a", "b", "c", "d"];
  const counts = { a: 0, b: 0, c: 0, d: 0 };
  for (let i = 0; i < 3000; i++) {
    const got = HLRandom.another(list, "b", r);
    assert.notStrictEqual(got, "b");
    counts[got]++;
  }
  assert.strictEqual(counts.b, 0);
  for (const k of ["a", "c", "d"]) assert.ok(counts[k] > 850 && counts[k] < 1150, JSON.stringify(counts));
});

check("another with no last, an unknown last, or only one item to give", () => {
  const r = HLRandom.seeded(6);
  const seen = new Set();
  for (let i = 0; i < 200; i++) seen.add(HLRandom.another(["a", "b", "c"], null, r));
  assert.strictEqual(seen.size, 3);
  assert.strictEqual(HLRandom.another(["only"], "only", r), "only"); // never loops forever
  assert.strictEqual(HLRandom.another([], null, r), undefined);
});

done();
