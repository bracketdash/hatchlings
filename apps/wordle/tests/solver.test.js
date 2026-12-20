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
    fs.readFileSync(path.join(root, "../../words/data/ranked.js"), "utf8") +
    "\n" +
    fs.readFileSync(path.join(root, "../../words/words.js"), "utf8") +
    "\n" +
    fs.readFileSync(path.join(root, "../../logic/codes.js"), "utf8") +
    "\n" +
    fs.readFileSync(path.join(root, "solver.js"), "utf8"),
  sandbox
);
const { feedback, fitsHistory, nextBestGuess, words, commonness } = sandbox.module.exports;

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

// Suggestions are everyday words, since Wordle's answers are. (It once suggested SOOLS here.)
const common = (w) => commonness.has(w) && commonness.get(w) < 20000;
check("the first suggestion is a common word", common(nextBestGuess([])), nextBestGuess([]));
const allGray = nextBestGuess([["crate", colors("xxxxx")]]);
check("after an all-gray CRATE, it suggests a common word", common(allGray), allGray);

// Played from scratch on common words, it solves most in about 4 guesses, hardly ever more than 6.
const everyday = [...commonness.keys()].filter((_, i) => i % 50 === 7).slice(0, 60);
const turnsFor = (answer) => {
  const h = [];
  for (let n = 1; n <= 12; n++) {
    const guess = nextBestGuess(h);
    if (guess === answer) return n;
    h.push([guess, feedback(guess, answer)]);
  }
  return 13;
};
const turns = everyday.map(turnsFor);
const average = turns.reduce((a, b) => a + b, 0) / turns.length;
check(`averages at most 4.2 guesses on ${turns.length} common words (${average.toFixed(2)})`, average <= 4.2);
check("at most 2 of them take more than 6 guesses", turns.filter((n) => n > 6).length <= 2, turns.filter((n) => n > 6).length);

// Nothing fits impossible colors.
check("no word fits contradictory colors", nextBestGuess([["crane", colors("ggggg")], ["crane", colors("xxxxx")]]) === false);

done();
