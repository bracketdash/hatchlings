// Wordle Helper solver checks. Run with: node tests/solver.test.js
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const sandbox = { module: { exports: {} } };
vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(path.join(root, "../../words/data/wordle.js"), "utf8") +
    "\n" +
    fs.readFileSync(path.join(root, "../../words/data/answers.js"), "utf8") +
    "\n" +
    fs.readFileSync(path.join(root, "../../words/data/ranked.js"), "utf8") +
    "\n" +
    fs.readFileSync(path.join(root, "../../words/words.js"), "utf8") +
    "\n" +
    fs.readFileSync(path.join(root, "../../logic/codes.js"), "utf8") +
    "\n" +
    fs.readFileSync(path.join(root, "solver.js"), "utf8"),
  sandbox
);
const { feedback, fitsHistory, nextBestGuess, words, commonness, answers } = sandbox.module.exports;

const { check, done } = require("../../../tests/check.js").suite();
const colors = (s) => s.split("").map((c) => ({ g: "green", y: "yellow", x: "gray" })[c]);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// feedback follows the game's rules for repeated letters.
check("all green", same(feedback("crane", "crane"), colors("ggggg")));
check("all gray", same(feedback("crane", "mouth"), colors("xxxxx")));
check("plain yellow", same(feedback("crane", "react"), colors("yygxy")));
check("extra copy in guess is gray", same(feedback("speed", "abide"), colors("xxyxy")));
check("green claims the copy first", same(feedback("eerie", "crane"), colors("xxyxg")));
check("two copies, both found", same(feedback("llama", "hello"), colors("yyxxx")));
check("one copy, two in guess, second is gray", same(feedback("lolly", "world"), colors("xgxgx")));
check("yellow then green of the same letter", same(feedback("babes", "abbey"), colors("yyggx")));
check("three copies, answer has one", same(feedback("eerie", "theme"), colors("xxxxg").map((c, i) => (i === 0 ? "yellow" : c))));

// The old solver wrongly demanded two A's here: A green in the first guess,
// then a yellow A elsewhere in the second.
const history = [
  ["about", feedback("about", "aloft")],
  ["crane", feedback("crane", "aloft")],
];
check("aloft is in the list", words.includes("aloft"));
check("aloft fits a green-then-yellow A", fitsHistory("aloft", history));
check("solver still finds a word", typeof nextBestGuess(history) === "string");

// Every suggestion fits the history, and playing the suggestions reaches the answer.
const sample = ["crane", "aloft", "speed", "eerie", "mamma", "fuzzy", "civic", "light", "night", "sassy"].filter((w) => words.includes(w));
check("sample words are in the list", sample.length >= 8);
for (const answer of sample) {
  const h = [];
  let guess = "crate";
  let turns = 0;
  while (guess !== answer && turns < 12) {
    h.push([guess, feedback(guess, answer)]);
    guess = nextBestGuess(h);
    turns++;
    if (!guess || !fitsHistory(guess, h)) {
      break;
    }
  }
  check(`solves ${answer} (${turns} guesses after crate)`, guess === answer);
}

// Suggestions are Wordle's own answers while any fit. (It once suggested SOOLS here.)
check("2,309 answers to rank by", answers.size === 2309);
check("the first suggestion is one of Wordle's answers", answers.has(nextBestGuess([])), nextBestGuess([]));
const allGray = nextBestGuess([["crate", colors("xxxxx")]]);
check("after an all-gray CRATE, it suggests one of Wordle's answers", answers.has(allGray), allGray);

// A word from outside the list (the Times sometimes picks one) is still found: once no
// answer fits, it falls back to common words.
for (const outside of ["crabs", "baked", "lynch"]) {
  const h = [];
  let guess = "crate", turns = 0;
  while (guess !== outside && turns < 12) {
    h.push([guess, feedback(guess, outside)]);
    guess = nextBestGuess(h);
    turns++;
  }
  check(`finds ${outside.toUpperCase()}, which isn't one of the answers (${turns} guesses after crate)`, guess === outside && !answers.has(outside));
}

// Played from CRATE on a spread of Wordle's answers, it solves most in 3 or 4 guesses,
// hardly ever more than 6. (Ranked by common words instead, it averaged 4.0 on these.)
const sampleAnswers = [...answers].filter((_, i) => i % 40 === 7);
const turnsFor = (answer) => {
  const h = [];
  for (let n = 1; n <= 12; n++) {
    const guess = n === 1 ? "crate" : nextBestGuess(h);
    if (guess === answer) return n;
    h.push([guess, feedback(guess, answer)]);
  }
  return 13;
};
const turns = sampleAnswers.map(turnsFor);
const average = turns.reduce((a, b) => a + b, 0) / turns.length;
check(`averages at most 3.8 guesses on ${turns.length} of Wordle's answers (${average.toFixed(2)})`, average <= 3.8);
check("at most 2 of them take more than 6 guesses", turns.filter((n) => n > 6).length <= 2, turns.filter((n) => n > 6).length);

// Nothing fits impossible colors.
check("no word fits contradictory colors", nextBestGuess([["crane", colors("ggggg")], ["crane", colors("xxxxx")]]) === false);

done();
