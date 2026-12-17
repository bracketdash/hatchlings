// Word Finder: the search against a plain filter over the whole word list.
// Run from the app's folder: node tests/finder.test.js
const W = require("../../../words/words.js");
const F = require("../finder.js");
const { check, eq, section, done } = require("../../../tests/check.js").suite();

const TRIE = W.compileTrie(W.packed("all"));
const ALL = W.list("all");
const SORTED = [...ALL].sort();

/* ---------- the rules, written out the slow, obvious way ---------- */

const count = (s) => { const m = {}; for (const c of s) m[c] = (m[c] || 0) + 1; return m; };

/** Do the clues ("?" any letter) fit somewhere in the word? Returns where, or -1. */
function cluesAt(word, clues) {
  for (let at = 0; at + clues.length <= word.length; at++) {
    let ok = true;
    for (let i = 0; i < clues.length && ok; i++) ok = clues[i] === "?" || clues[i] === word[at + i];
    if (ok) return at;
  }
  return -1;
}

/** The letters the word uses beyond its clues, as counts. */
function used(word, clues) {
  const m = count(word);
  for (const c of clues.replaceAll("?", "")) m[c]--;
  return m;
}

function fits(word, { clues = "", length = 0, lengthType = "exact", letters = "", lettersType = "somere" }) {
  if (cluesAt(word, clues) < 0) return false;
  if (length && lengthType === "exact" && word.length !== length) return false;
  if (length && lengthType === "min" && word.length < length) return false;
  if (length && lengthType === "max" && word.length > length) return false;
  if (!letters) return true;
  const u = used(word, clues), t = count(letters);
  const has = Object.keys(u).filter((c) => u[c] > 0);
  switch (lettersType) {
    case "somere": return has.every((c) => t[c]);
    case "someno": return has.every((c) => u[c] <= (t[c] || 0));
    case "allre": return has.every((c) => t[c]) && Object.keys(t).every((c) => u[c] > 0);
    case "allno": return has.every((c) => u[c] <= (t[c] || 0)) && Object.keys(t).every((c) => u[c] > 0);
    case "none": return has.every((c) => !t[c]);
  }
  throw new Error("unknown letters type " + lettersType);
}

const slow = (q, max = 100) => {
  const all = SORTED.filter((w) => fits(w, q));
  return { words: all.slice(0, max), more: all.length > max };
};

/* ---------- checks ---------- */

section("The word list", () => {
  check("every word is found with no limits", (() => {
    const { words } = F.find(TRIE, { max: Infinity });
    return words.length === ALL.length && words.every((w, i) => w === SORTED[i]);
  })());
});

section("Matches the plain filter", () => {
  const queries = [
    { clues: "w?rd" },
    { clues: "qu", length: 4 },
    { clues: "?a?e", length: 6, lengthType: "min" },
    { clues: "??z", length: 4, lengthType: "max" },
    { clues: "zz" },
    { clues: "x?x" },
    { length: 2 },
    { length: 3, lengthType: "max" },
    { length: 21, lengthType: "min" },
    { letters: "aeprs", length: 5, lettersType: "someno" },
    { letters: "aeprs", lettersType: "allno" },
    { letters: "aeprs", lettersType: "allre", length: 7, lengthType: "max" },
    { letters: "cat", lettersType: "somere" },
    { letters: "aab", lettersType: "allno" },
    { letters: "aab", lettersType: "someno", length: 3, lengthType: "min" },
    { clues: "q", letters: "uit", lettersType: "allno" },
    { clues: "q", letters: "uiz", lettersType: "someno" },
    { clues: "ing", letters: "str", lettersType: "allre", length: 8, lengthType: "max" },
    { clues: "str", letters: "aeiou", lettersType: "none" },
    { clues: "e", letters: "e", lettersType: "allno" },
    { clues: "a?a", letters: "n", lettersType: "allno" },
    { letters: "etaoinshrdlu", lettersType: "none" },
    { clues: "?" },
    { clues: "zzzzz" },
  ];
  for (const q of queries) eq(JSON.stringify(q), F.find(TRIE, q), slow(q));
  for (const q of queries.slice(0, 6)) eq(`${JSON.stringify(q)}, no limit`, F.find(TRIE, { ...q, max: Infinity }), slow(q, Infinity));
});

section("The first 100", () => {
  const blank = F.find(TRIE, {});
  eq("a blank search shows exactly 100", blank.words.length, 100);
  check("and says there are more", blank.more);
  eq("in A to Z order", blank.words, SORTED.slice(0, 100));
  const few = F.find(TRIE, { clues: "zz", max: 5 });
  eq("a smaller limit is kept", few.words.length, 5);
  check("with more to show", few.more);
  const exact = F.find(TRIE, { clues: "xyl", length: 5 });
  check("a short list says there are no more", !exact.more && exact.words.length < 100);
  const words = F.find(TRIE, { clues: "?", max: Infinity }).words;
  check("no word comes twice", new Set(words).size === words.length);
});

section("Letters", () => {
  // The letters a word uses are the ones the clues don't account for.
  check("QUIT uses I and T beyond the clue QU", F.find(TRIE, { clues: "qu", letters: "it", lettersType: "allno", max: Infinity }).words.includes("quit"));
  check("two A tiles: BAA uses both", F.find(TRIE, { letters: "aab", lettersType: "allno", max: Infinity }).words.includes("baa"));
  check("two A tiles: BA counts, as it uses every letter given", F.find(TRIE, { letters: "aab", lettersType: "allno", max: Infinity }).words.includes("ba"));
  check("order doesn't matter: TCA finds CAT and ACT", ["act", "cat"].every((w) => F.find(TRIE, { letters: "tca", lettersType: "allno", max: Infinity }).words.includes(w)));
  check("but no letter more often than it's given: not TACT", !F.find(TRIE, { letters: "tca", lettersType: "allno", max: Infinity }).words.includes("tact"));
  check("repeats allowed: BAA with just A and B", F.find(TRIE, { letters: "ab", lettersType: "allre", max: Infinity }).words.includes("baa"));
  check("no repeats: not BAA with just A and B", !F.find(TRIE, { letters: "ab", lettersType: "someno", max: Infinity }).words.includes("baa"));
  check("none: no word with an E", F.find(TRIE, { letters: "e", lettersType: "none", max: 500 }).words.every((w) => !w.includes("e")));
  eq("usesLetters: some, repeats", [F.usesLetters(["a", "a"], ["a"], "somere"), F.usesLetters(["b"], ["a"], "somere")], [true, false]);
  eq("usesLetters: some, no repeats", [F.usesLetters(["a"], ["a", "a"], "someno"), F.usesLetters(["a", "a"], ["a"], "someno")], [true, false]);
  eq("usesLetters: all, no repeats", [F.usesLetters(["b", "a"], ["a", "b"], "allno"), F.usesLetters(["a"], ["a", "a"], "allno"), F.usesLetters(["a", "a"], ["a"], "allno")], [true, true, false]);
});

section("Before the list loads", () => {
  eq("no trie yet: nothing, and nothing more", F.find(null, { clues: "cat" }), { words: [], more: false });
});

done();
