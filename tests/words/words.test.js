// Checks for the shared word lists. Run with: node tests/words/words.test.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const W = require("../../words/words.js");

const { check, done } = require("../check.js").suite();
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

for (const name of ["all", "bananagrams", "enable", "wordle", "answers"]) {
  check(`the ${name} list matches lists/${name}.txt`, () => {
    const txt = fs.readFileSync(path.join(__dirname, "..", "..", "words", "lists", name + ".txt"), "utf-8").split(/\r?\n/).filter(Boolean);
    assert.deepStrictEqual(sorted(W.list(name)), sorted(txt));
  });
}

check("the data files are what build.js makes", () => {
  for (const name of ["all", "bananagrams", "enable"]) {
    const txt = fs.readFileSync(path.join(__dirname, "..", "..", "words", "lists", name + ".txt"), "utf-8").split(/\r?\n/).filter(Boolean);
    assert.strictEqual(W.packed(name), W.encodeTrie(txt), name);
  }
  for (const name of ["wordle", "answers"]) {
    const txt = fs.readFileSync(path.join(__dirname, "..", "..", "words", "lists", name + ".txt"), "utf-8").split(/\r?\n/).filter(Boolean);
    assert.strictEqual(W.packed(name), W.encodeColumns(txt), name);
  }
});

check("every Wordle answer is a five-letter word Wordle takes, each once", () => {
  const wordle = new Set(W.list("wordle"));
  const answers = W.list("answers");
  assert.strictEqual(answers.length, 2309);
  assert.strictEqual(new Set(answers).size, answers.length);
  assert.ok(answers.every((w) => /^[a-z]{5}$/.test(w) && wordle.has(w)));
  // The six the New York Times took out of the original list.
  assert.ok(!["agora", "pupal", "lynch", "fibre", "slave", "wench"].some((w) => answers.includes(w)));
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

/* ---------- flat tries ---------- */

check("a flat trie finds exactly the words it was packed from", () => {
  const sample = ["a", "an", "ant", "ants", "be", "bee", "zoo"];
  const t = W.compileTrie(W.encodeTrie(sample));
  for (const w of sample) assert.ok(t.has(w), w);
  for (const w of ["", "b", "z", "zo", "ann", "bees", "x"]) assert.ok(!t.has(w), w);
  assert.strictEqual(t.size, 1 + 10); // the root, then a n t s b e e z o o
  assert.strictEqual(t.parent, null);
});

check("a flat trie steps letter by letter, in alphabetical order", () => {
  const t = W.compileTrie(W.encodeTrie(["ab", "ad", "ba"]));
  const a = t.step(0, 0);
  assert.ok(a > 0 && t.letter[a] === 0 && !t.end[a]);
  assert.ok(t.end[t.step(a, 3)]);
  assert.strictEqual(t.step(a, 2), -1); // no "ac": stops at d without looking further
  assert.strictEqual(t.find("ad"), t.step(a, 3));
});

check("with parents, each node knows its parent, depth and letters", () => {
  const t = W.compileTrie(W.encodeTrie(["cab", "cat"]), { parents: true });
  const n = t.find("cab");
  assert.strictEqual(t.depth[n], 3);
  assert.strictEqual(t.maxDepth, 3);
  assert.strictEqual(t.parent[t.parent[t.parent[n]]], 0);
  assert.strictEqual(t.mask[n], (1 << 2) | (1 << 0) | (1 << 1)); // c, a, b
});

check("a flat trie of a real list matches the list", () => {
  const words = W.list("enable");
  const t = W.compileTrie(W.packed("enable"));
  let ends = 0;
  for (let n = 1; n < t.size; n++) ends += t.end[n];
  assert.strictEqual(ends, words.length);
  for (let i = 0; i < words.length; i += 997) assert.ok(t.has(words[i]), words[i]);
  assert.ok(!t.has("qzx"));
});

/* ---------- word costs ---------- */

check("ranked words cost log2 of their rank, the first nothing", () => {
  const c = W.wordCosts({ ranked: ["the", "of", "and", "to"] });
  assert.deepStrictEqual([...c.values()], [0, 1, Math.log2(3), 2]);
  const halved = W.wordCosts({ ranked: ["the", "of", "and"], rank: 0.5, decimals: 2 });
  assert.strictEqual(halved.get("and"), 0.79);
});

check("a word keeps its lowest cost, and odd entries are skipped", () => {
  const c = W.wordCosts({ ranked: ["the", "don't"], contractions: ["don't", "it's"], all: ["the", "ox", "zebra", "Bob", "a-b"],
    rare: 13, rareMinLength: 3 });
  assert.strictEqual(c.get("don't"), 1);    // ranked beats contraction
  assert.strictEqual(c.get("it's"), 4);
  assert.strictEqual(c.get("zebra"), 13);
  assert.ok(!c.has("ox") && !c.has("Bob") && !c.has("a-b"));
});

check("every list in FORMATS has its data file, and unpacks by its format", () => {
  for (const [name, format] of Object.entries(W.FORMATS)) {
    assert.ok(fs.existsSync(path.join(__dirname, "..", "..", "words", "data", name + ".js")), name);
    assert.ok(["trie", "columns", "spaced"].includes(format), format);
  }
  assert.deepStrictEqual(sorted(Object.keys(W.FORMATS)), sorted(fs.readdirSync(path.join(__dirname, "..", "..", "words", "data")).map((f) => f.slice(0, -3))));
});

check("letter frequencies cover a to z and add up to about 100", () => {
  assert.strictEqual(W.LETTER_FREQ.length, 26);
  const total = W.LETTER_FREQ.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(total - 100) < 1, total);
});

done();
