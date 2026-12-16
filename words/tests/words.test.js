// Checks for the shared word lists. Run with: node words/tests/words.test.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const W = require("../words.js");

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
const sorted = (a) => [...a].sort();

check("a trie packs and unpacks", () => {
  const sample = ["a", "an", "ant", "be", "bee", "zoo"];
  const packed = W.encodeTrie(sample);
  assert.strictEqual(packed, "{ANT3bEE3zoO4");
  assert.deepStrictEqual(sorted(W.trieWords(packed)), sample);
});

check("a parsed trie marks word ends", () => {
  const trie = W.parseTrie(W.encodeTrie(["at", "ate"]));
  assert.strictEqual(trie.a.t.$, 1);
  assert.strictEqual(trie.a.t.e.$, 1);
  assert.strictEqual(trie.a.$, undefined);
});

check("words packed by column come back in the same order", () => {
  const sample = ["crane", "slate", "abbey", "stare", "trace"];
  const packed = W.encodeColumns(sample);
  assert.strictEqual(packed.split(";").length, 5);
  const back = W.decodeColumns(packed);
  assert.deepStrictEqual(sorted(back), sorted(sample));
  // Reversed words, sorted: abbey's "yebba" is last.
  assert.strictEqual(back[back.length - 1], "abbey");
});

for (const name of ["all", "bananagrams", "enable", "wordle"]) {
  check(`the ${name} list matches lists/${name}.txt`, () => {
    const txt = fs.readFileSync(path.join(__dirname, "..", "lists", name + ".txt"), "utf-8").split(/\r?\n/).filter(Boolean);
    assert.deepStrictEqual(sorted(W.list(name)), sorted(txt));
  });
}

check("the data files are what build.js makes", () => {
  for (const name of ["all", "bananagrams", "enable"]) {
    const txt = fs.readFileSync(path.join(__dirname, "..", "lists", name + ".txt"), "utf-8").split(/\r?\n/).filter(Boolean);
    assert.strictEqual(W.packed(name), W.encodeTrie(txt), name);
  }
  const wordle = fs.readFileSync(path.join(__dirname, "..", "lists", "wordle.txt"), "utf-8").split(/\r?\n/).filter(Boolean);
  assert.strictEqual(W.packed("wordle"), W.encodeColumns(wordle));
});

check("every wordle word has five letters", () => {
  assert.ok(W.list("wordle").every((w) => /^[a-z]{5}$/.test(w)));
});

check("the ranked list starts with the most used words", () => {
  const ranked = W.list("ranked");
  assert.ok(ranked.length > 40000);
  assert.deepStrictEqual(ranked.slice(0, 3), ["you", "i", "the"]);
});

check("lists are unpacked once", () => {
  assert.strictEqual(W.list("wordle"), W.list("wordle"));
});

check("an unknown list is an error", () => {
  assert.throws(() => W.list("klingon"), /No word list/);
});

check("contractions have one apostrophe", () => {
  assert.ok(W.CONTRACTIONS.every((w) => /^[a-z]+'[a-z]+$/.test(w)));
  assert.ok(W.CONTRACTIONS.includes("don't"));
});

console.log(`${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
