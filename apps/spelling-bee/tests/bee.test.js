// Spelling Bee Solver checks. Run with: node tests/bee.test.js
"use strict";
const B = require("../bee.js");
const W = require("../../../words/words.js");
const HLRandom = require("../../../logic/random.js");

const { check, eq, section, done } = require("../../../tests/check.js").suite();

const ENABLE = W.list("enable");
const COMMON = new Set(W.list("ranked"));

/** The game's rules, written out plainly: 4 letters or more, only the hive's letters, and the center one. */
function brute(letters) {
  return ENABLE.filter((w) => w.length >= 4 && w.includes(letters[0]) && [...w].every((c) => letters.includes(c)));
}

section("letters", () => {
  eq("typed letters: lowercase a to z, at most seven", ["TaIl", " t-a i ", "abcdefghij", "", null, "7!"].map(B.cleanLetters), ["tail", "tai", "abcdefg", "", "", ""]);
  eq("letters typed twice are pointed out", [B.repeats("tailnor"), B.repeats("tailnat"), B.repeats("aaabbc")], [[], ["a", "t"], ["a", "b"]]);
});

section("points", () => {
  eq("a 4-letter word is 1 point", B.points("tail", false), 1);
  eq("longer words are 1 a letter", [B.points("trail", false), B.points("tortilla", false)], [5, 8]);
  eq("a pangram is 7 more", [B.points("rational", true), B.points("totalitarian", true)], [15, 19]);
});

section("the answers match the rules, for any letters", () => {
  const puzzles = ["tailnor", "gaclion", "yablcek", "mpucote", "xenoplh"];
  for (const letters of puzzles) {
    const got = B.solve(letters);
    eq(`${letters}: exactly the words the rules allow`, got.map((a) => a.word).sort(), brute(letters).sort());
    const all = new Set(letters);
    check(`${letters}: pangrams are the words with all seven`, got.every((a) => a.pangram === (new Set(a.word).size === 7 && [...all].every((c) => a.word.includes(c)))));
    check(`${letters}: points follow the rules`, got.every((a) => a.points === (a.word.length === 4 ? 1 : a.word.length) + (a.pangram ? 7 : 0)));
    check(`${letters}: common means among the most used words`, got.every((a) => a.common === COMMON.has(a.word)));
  }
  const tail = B.solve("tailnor");
  check("TAILNOR: rational and totalitarian are pangrams", ["rational", "totalitarian"].every((w) => tail.find((a) => a.word === w).pangram));
  check("and tail counts, but no word without T", tail.some((a) => a.word === "tail") && !tail.some((a) => a.word === "lion"));
  check("no 3-letter words", !tail.some((a) => a.word.length < 4));
  eq("most points first", tail.slice(0, 2).map((a) => a.word), ["antitotalitarian", "nontotalitarian"]);
  eq("letters given twice: no answers", B.solve("tailnot"), []);
  eq("fewer than seven: no answers", B.solve("tailn"), []);
  eq("upper case and spaces are fine", B.solve(" T A I L N O R ").length, tail.length);
});

section("ordering", () => {
  const list = [{ word: "tail", points: 1 }, { word: "trail", points: 5 }, { word: "rational", points: 15 }, { word: "iota", points: 1 }];
  eq("best first, then A to Z", B.order(list, "best").map((a) => a.word), ["rational", "trail", "iota", "tail"]);
  eq("A to Z", B.order(list, "az").map((a) => a.word), ["iota", "rational", "tail", "trail"]);
  eq("longest first", B.order(list, "length").map((a) => a.word), ["rational", "trail", "iota", "tail"]);
  eq("the list given isn't changed", list[0].word, "tail");
});

section("hints", () => {
  const answers = B.solve("tailnor").filter((a) => a.common);
  const h = B.hints(answers);
  eq("every word counted once in the grid", h.firsts.reduce((s, f) => s + h.lengths.reduce((t, n) => t + h.grid[f][n], 0), 0), answers.length);
  eq("and once in the two-letter starts", h.pairs.reduce((s, [, n]) => s + n, 0), answers.length);
  const wrong = h.firsts.flatMap((f) => h.lengths.filter((n) => h.grid[f][n] !== answers.filter((a) => a.word[0] === f && a.word.length === n).length).map((n) => f + n));
  eq("each grid count is the words of that first letter and length", wrong, []);
  eq("totals", [h.words, h.points, h.pangrams], [answers.length, answers.reduce((s, a) => s + a.points, 0), answers.filter((a) => a.pangram).length]);
  eq("a perfect pangram uses each letter once", h.perfect, answers.filter((a) => a.pangram && a.word.length === 7).length);
  const found = B.hints(answers, ["Rational", "tail ", "nonsense"]);
  eq("found words come off; words that aren't answers don't", [found.words, found.found, found.pangrams], [h.words - 2, 2, h.pangrams - 1]);
  eq("the grid keeps its rows and columns as words are found", [found.firsts, found.lengths], [h.firsts, h.lengths]);
  const all = B.hints(answers, answers.map((a) => a.word));
  eq("all found: nothing left", [all.words, all.points, all.pairs], [0, 0, []]);
});

section("random puzzles", () => {
  const rng = HLRandom.seeded(7);
  let last = "";
  for (let i = 0; i < 6; i++) {
    const letters = B.randomPuzzle(rng, last);
    const answers = B.solve(letters);
    const common = answers.filter((a) => a.common);
    check(`puzzle ${i + 1} (${letters}): seven different letters, no S`, letters.length === 7 && !B.repeats(letters).length && !letters.includes("s"));
    check(`puzzle ${i + 1}: a common pangram and 20 to 60 common words`, common.some((a) => a.pangram) && common.length >= 20 && common.length <= 60, common.length);
    check(`puzzle ${i + 1}: not the last one again`, letters !== last);
    last = letters;
  }
  eq("the same seed, the same puzzle", B.randomPuzzle(HLRandom.seeded(3)), B.randomPuzzle(HLRandom.seeded(3)));
});

section("saves", () => {
  eq("nothing saved", B.normalize(null), { cells: ["", "", "", "", "", "", ""], view: "answers", sort: "best", found: "" });
  eq("a good save", B.normalize({ cells: ["t", "a", "i", "l", "n", "o", "r"], view: "hints", sort: "az", found: "tail" }),
    { cells: ["t", "a", "i", "l", "n", "o", "r"], view: "hints", sort: "az", found: "tail" });
  eq("a broken one", B.normalize({ cells: ["T", 5, "xy", null], view: "nope", sort: 3, found: {} }),
    { cells: ["t", "", "y", "", "", "", ""], view: "answers", sort: "best", found: "" });
  eq("not even an object", B.normalize("garbage").cells.join(""), "");
});

done();
