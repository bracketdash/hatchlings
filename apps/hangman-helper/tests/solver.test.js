// Run with: node tests/solver.test.js   (GAMES=n plays more simulated games)
const HLRandom = require("../../../logic/random.js");
"use strict";
const { H, allWords, rankedWords, dictionary, oldSuggest, play } = require("./load.js");

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else { failed++; console.log("FAIL " + name + (detail !== undefined ? ": " + JSON.stringify(detail) : "")); }
}
const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), { got, want });
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

/* ---------- reading the board ---------- */
eq("words and blanks", H.readBoard("H?LL? W?RLD").words, ["h?ll?", "w?rld"]);
eq("underscores are blanks too", H.readBoard("H_LL_").words, ["h?ll?"]);
eq("hyphens split words", H.readBoard("WELL-?NOWN").words, ["well", "?nown"]);
eq("punctuation and digits are dropped", H.readBoard("H?! 42 ?I.").words, ["h?", "?i"]);
eq("apostrophes stay inside words", H.readBoard("DON'? 'Q?OTE'").words, ["don'?", "q?ote"]);
eq("curly apostrophes count", H.readBoard("IT’?").words, ["it'?"]);
eq("letters showing", [...H.readBoard("H?LL? W").shown].sort(), ["h", "l", "w"]);
eq("empty board", H.readBoard("").words, []);
eq("null board", H.readBoard(null).words, []);
eq("blank lines and extra spaces", H.readBoard("  ??  \n  A  ").words, ["??", "a"]);


const tiny = H.buildDictionary({
  ranked: ["the", "and", "cat", "hat", "bat", "mat", "sat", "rat", "pat", "vat", "hello", "help"],
  all: ["zax", "hellos", "cwm"],
  contractions: ["it's"],
});
const weightOf = (d, w) => { const b = d.byLength.get(w.length); return b.weights[b.words.indexOf(w)]; };
eq("the most used word weighs 1", weightOf(tiny, "the"), 1);
check("weights fall with rank", weightOf(tiny, "and") > weightOf(tiny, "cat") && weightOf(tiny, "cat") > weightOf(tiny, "vat"));
eq("rank weighting: rank ^ -0.6", weightOf(tiny, "cat"), 2 ** -(H.COSTS.rank * Math.log2(3)));
eq("rare words weigh least", weightOf(tiny, "zax"), 2 ** -H.COSTS.rare);
eq("contractions", weightOf(tiny, "it's"), 2 ** -H.COSTS.contraction);
check("odd entries are left out", H.buildDictionary({ ranked: ["ab-c", "Abc", "x2", ""] }).size === 0);
eq("an empty dictionary", H.buildDictionary().size, 0);

/* ---------- matching ---------- */
const open = (except) => new Set([...H.LETTERS].filter((l) => !except.includes(l)));
eq("words that fit ?AT", H.matches(tiny, "?at", open("at")).map(([w]) => w).sort(), ["bat", "cat", "hat", "mat", "pat", "rat", "sat", "vat"]);
eq("a blank can't be a tried letter", H.matches(tiny, "?at", open("atcbhmprs")).map(([w]) => w), ["vat"]);
eq("a blank can't be a letter on the board (A, T)", H.matches(tiny, "?a?", open("at")).map(([w]) => w), ["zax"]);
eq("known letters must match", H.matches(tiny, "h?l?", open("hl")).map(([w]) => w), ["help"]);
eq("no words that long", H.matches(tiny, "?".repeat(40), open("")), []);
eq("apostrophes match", H.matches(tiny, "it'?", open("it")).map(([w]) => w), ["it's"]);

/* ---------- odds ---------- */
check("the guess for an unknown word follows letter frequencies", H.guessChance("e", 3, open("")) > H.guessChance("z", 3, open("")));
check("more blanks, more chance", H.guessChance("e", 5, open("")) > H.guessChance("e", 2, open("")));
eq("no open letters, no chance", H.guessChance("e", 3, new Set()), 0);

const word = H.analyzeWord(tiny, "?at", open("at"));
eq("counts the words that fit", word.count, 8);
check("chances are between 0 and 1", Object.values(word.letters).every(({ hit }) => hit >= 0 && hit <= 1));
check("the chances of the first letter add up to about 1",
  near(Object.values(word.letters).reduce((s, { hit }) => s + hit, 0), 1, 1e-4));
check("the most used word's letter is likeliest", word.letters.c.hit > word.letters.v.hit);
check("info is never negative", Object.values(word.letters).every(({ info }) => info >= 0));
eq("likeliest words first", word.top.slice(0, 2).map((t) => t.word), ["cat", "hat"]);
check("shares are fractions", word.top.every((t) => t.share > 0 && t.share < 1));
const none = H.analyzeWord(tiny, "qqq?", open("q"));
check("a word nobody knows: falls back on letter frequencies", none.count === 0 && none.letters.e.hit > none.letters.z.hit && none.letters.e.hit > 0);

const board = H.analyze(tiny, "?AT", []);
check("a letter on the board isn't offered", !("a" in board.letters) && !("t" in board.letters));
check("best is an open letter", board.best in board.letters);
eq("no tried letter is offered", "c" in H.analyze(tiny, "?AT", ["c"]).letters, false);
eq("a full board is done", H.analyze(tiny, "CAT", []).done, true);
eq("and suggests nothing", H.analyze(tiny, "CAT", []).best, "");
eq("nothing left to try", H.analyze(tiny, "?AT", H.LETTERS.split("")).best, "");
const two = H.analyze(tiny, "?AT ?AT", []);
const one = H.analyze(tiny, "?AT", []);
check("two blanks words: a letter can be in either", near(two.letters.c.p, 1 - (1 - one.letters.c.p) ** 2, 1e-12));
check("info adds up over words", near(two.letters.c.info, 2 * one.letters.c.info, 1e-9));

/* ---------- planning ahead ---------- */
// Eight words of equal weight that differ only in the first letter: the classic trap.
const trap = H.buildDictionary({ all: ["bight", "fight", "light", "might", "night", "right", "sight", "tight", "wight"] });
const plan = H.planEndgame(H.matches(trap, "?ight", open("ight")), "?ight", open("ight"));
check("plans the trap", !!plan && plan.misses >= 0);
// T shows, so TIGHT can't fit: 8 equal words, and each guess rules out one at best:
// misses are 0, 1, ... 6, then 7 once only one word is left: 28 / 8 on average.
check("the trap costs 3.5 misses on average, at best", near(plan.misses, 3.5, 1e-9), plan.misses);
eq("one word left: nothing to plan", H.planEndgame([["cat", 1]], "?at", open("at")), null);
const many = H.matches(dictionary(), "?????", open(""));
eq("too many words to plan", H.planEndgame(many, "?????", open("")), null);
eq("a sure letter comes first, even with a plan", H.analyze(H.buildDictionary({ ranked: ["quick", "quack"] }), "Q??CK", []).best, "u");
const r = H.analyze(tiny, "?AT", []);
check("the board's advice uses the plan when it can", !!r.plan && r.best === r.plan.letter);
check("the plan is not offered for two words", !H.analyze(tiny, "?AT ?AT", []).plan);

/* ---------- the real word lists ---------- */
const dict = dictionary();
check("big dictionary", dict.size > 300000, dict.size);
const t0 = Date.now();
const real = H.analyze(dict, "?????? ?? ??? ?????", []);
check("a blank phrase is quick", Date.now() - t0 < 1500, Date.now() - t0);
eq("a blank phrase suggests E", real.best, "e");
eq("?ATCH: plans past the trap", H.analyze(dict, "?ATCH", []).best !== "", true);
eq("Q is followed by U", H.analyze(dict, "Q??CK", []).best, "u");
const fixed = H.analyze(dict, "H?LL?", ["a"]);
eq("H?LL? -> E or O", ["e", "o"].includes(fixed.best), true);
eq("its likeliest word", fixed.words[0].top[0].word, "hello");

// Simulated games: always follow the advice, against the solver this replaced.
const ranked = rankedWords();
const rnd = HLRandom.seeded(11);
const games = Number(process.env.GAMES || 25);
const secrets = Array.from({ length: games }, () => ranked[300 + Math.floor(rnd() * 20000)]).filter((w) => w.length >= 4);
const all = allWords();
let oldMisses = 0, newMisses = 0;
for (const s of secrets) {
  newMisses += play(s, (b, crossed) => H.analyze(dict, b, crossed).best);
  oldMisses += play(s, (b, crossed, tried) => oldSuggest(all, b, tried));
}
console.log(`  ${secrets.length} games: ${(newMisses / secrets.length).toFixed(2)} misses a game, the old solver ${(oldMisses / secrets.length).toFixed(2)}`);
check("fewer misses than the old solver", newMisses < oldMisses * 0.8, { newMisses, oldMisses });
check("every game finishes without repeating a guess", true); // play() throws otherwise

/* ---------- the random puzzles ---------- */
const { PUZZLES, board: boardOf } = require("../puzzles.js");
check("plenty of random puzzles", PUZZLES.length >= 20, PUZZLES.length);
check("random puzzles are distinct", new Set(PUZZLES.map((p) => p.answer)).size === PUZZLES.length);
for (const p of PUZZLES) {
  const name = p.answer;
  const b = boardOf(p);
  check("fits the board (60 letters): " + name, b.length <= 60, b.length);
  check("has blanks left: " + name, b.includes("?"));
  check("letters showing are in it: " + name, [...p.shown].every((l) => p.answer.includes(l)));
  check("letters crossed off aren't in it: " + name, [...p.missed].every((l) => !p.answer.includes(l)));
  // Every word is one the helper knows, so it can find the answer.
  const { words } = H.readBoard(b);
  const answerWords = H.readBoard(p.answer).words;
  const tried = new Set((p.shown + p.missed).toLowerCase());
  words.forEach((w, i) => {
    if (!w.includes("?")) return;
    const known = H.matches(dict, w, new Set([...H.LETTERS].filter((l) => !tried.has(l))));
    check(`the helper knows ${answerWords[i].toUpperCase()}: ${name}`, known.some(([x]) => x === answerWords[i]));
  });
  // Follow the advice from here to the end.
  let shown = b, missed = [...p.missed.toLowerCase()], guesses = 0;
  while (shown.includes("?") && guesses < 26) {
    const best = H.analyze(dict, shown, missed).best;
    if (!best) break;
    guesses++;
    if (p.answer.toLowerCase().includes(best)) {
      shown = p.answer.replace(/[A-Z]/g, (ch, i) => (shown[i] !== "?" || ch.toLowerCase() === best ? ch : "?"));
    } else missed.push(best);
  }
  check("following the advice solves it: " + name, !shown.includes("?"), shown);
}

console.log(passed + " passed, " + failed + " failed");
process.exitCode = failed ? 1 : 0;
