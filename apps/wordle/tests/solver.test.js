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
    fs.readFileSync(path.join(root, "../../words/words.js"), "utf8") +
    "\n" +
    fs.readFileSync(path.join(root, "solver.js"), "utf8"),
  sandbox
);
const { feedback, fitsHistory, nextBestGuess, words } = sandbox.module.exports;

let passed = 0;
let failed = 0;
function check(name, ok) {
  if (ok) {
    passed++;
  } else {
    failed++;
    console.log("FAIL", name);
  }
}
const colours = (s) => s.split("").map((c) => ({ g: "green", y: "yellow", x: "gray" })[c]);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// feedback follows the game's rules for repeated letters.
check("all green", same(feedback("crane", "crane"), colours("ggggg")));
check("all gray", same(feedback("crane", "mouth"), colours("xxxxx")));
check("plain yellow", same(feedback("crane", "react"), colours("yygxy")));
check("extra copy in guess is gray", same(feedback("speed", "abide"), colours("xxyxy")));
check("green claims the copy first", same(feedback("eerie", "crane"), colours("xxyxg")));
check("two copies, both found", same(feedback("llama", "hello"), colours("yyxxx")));
check("one copy, two in guess, second is gray", same(feedback("lolly", "world"), colours("xgxgx")));
check("yellow then green of the same letter", same(feedback("babes", "abbey"), colours("yyggx")));
check("three copies, answer has one", same(feedback("eerie", "theme"), colours("xxxxg").map((c, i) => (i === 0 ? "yellow" : c))));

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

// Nothing fits impossible colours.
check("no word fits contradictory colours", nextBestGuess([["crane", colours("ggggg")], ["crane", colours("xxxxx")]]) === false);

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
