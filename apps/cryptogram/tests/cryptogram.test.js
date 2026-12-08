// Run with: node tests/cryptogram.test.js   (ALL=1 also solves every example puzzle)
"use strict";
const C = require("../cryptogram.js");
const W = require("../words.js");
const { dictionary } = require("./load.js");

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else { failed++; console.log("FAIL " + name + (detail !== undefined ? ": " + JSON.stringify(detail) : "")); }
}
const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), { got, want });

/** A seeded random number generator, so runs repeat. */
function seeded(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}
/** A key that turns plain letters into cipher letters by shifting: plain "a" -> "D" for shift 3. */
function shiftKey(shift) {
  let key = "";
  for (let i = 0; i < 26; i++) key += String.fromCharCode(97 + ((i - shift + 26) % 26));
  return key;
}
const keyIsLegal = (key, allowSelf = false) =>
  C.clashes(key).size === 0 && (allowSelf || C.selfMapped(key).length === 0);

/* ---------- reading a puzzle ---------- */
eq("words keep apostrophes inside words", C.words("Don't stop!"), ["DON'T", "STOP"]);
eq("quote marks around a word aren't part of it", C.words("'HELLO,' SHE SAID"), ["HELLO", "SHE", "SAID"]);
eq("curly apostrophes count", C.words("IT’S"), ["IT'S"]);
eq("hyphens split words", C.words("NINETY-NINE"), ["NINETY", "NINE"]);
eq("digits and symbols are skipped", C.words("1 2 3 GO & 4"), ["GO"]);
eq("nothing to read", C.words(""), []);
eq("null is empty", C.words(null), []);
eq("clean makes capitals", C.clean("abc d!"), "ABC D!");
eq("pattern of HELLO", C.patternOf("HELLO"), "abccd");
eq("STEEP has the same shape", C.patternOf("steep"), "abccd");
eq("pattern keeps apostrophes", C.patternOf("DON'T"), "abc'd");
eq("letter counts", C.letterCounts("Abba, c!").slice(0, 4), [2, 2, 1, 0]);
eq("letter counts cover A-Z", C.letterCounts("xyz").length, 26);

/* ---------- keys and the rules ---------- */
eq("keyFrom a map", C.keyFrom({ A: "b", C: "z" }).slice(0, 3), "b.z");
eq("keyFrom ignores junk", C.keyFrom({ a: "b", AB: "c", D: "EE", E: 5 }), C.BLANK_KEY);
eq("keyFrom of nothing", C.keyFrom(null), C.BLANK_KEY);
eq("clash: two cipher letters as E", [...C.clashes(C.keyFrom({ A: "e", B: "e", C: "f" }))], ["e"]);
eq("no clash", C.clashes(C.keyFrom({ A: "e", B: "f" })).size, 0);
eq("a letter standing for itself", C.selfMapped(C.keyFrom({ Q: "q", R: "s" })), ["Q"]);
eq("decode fills known letters", C.decode("AB, C!", C.keyFrom({ A: "h", B: "i" })), "hi, _!");

for (let s = 1; s <= 300; s++) {
  const key = C.randomKey(seeded(s));
  if (new Set(key).size !== 26 || !/^[a-z]{26}$/.test(key)) { check("random key is a scramble of the alphabet", false, key); break; }
  if (C.selfMapped(key).length) { check("random key: no letter stands for itself", false, key); break; }
}
check("300 random keys are all legal", true);
check("random keys differ", C.randomKey(seeded(1)) !== C.randomKey(seeded(2)));
check("randomKey works with Math.random", keyIsLegal(C.randomKey()));

const plain = "Don't count your chickens — 2 eggs!";
const key = C.randomKey(seeded(42));
const cipher = C.encrypt(plain, key);
eq("encrypt keeps everything but letters", cipher.replace(/[A-Z]/g, "#"), "###'# ##### #### ######## — 2 ####!");
eq("encrypt gives capitals", cipher, cipher.toUpperCase());
eq("decode undoes encrypt", C.decode(cipher, key), plain.toLowerCase());
check("no letter of the cryptogram is itself",
  [...plain.toLowerCase()].every((ch, i) => !/[a-z]/.test(ch) || cipher[i].toLowerCase() !== ch));
check("same letter, same cipher letter, every time",
  [...plain.toLowerCase()].every((ch, i) => [...plain.toLowerCase()].every((d, j) => (ch === d) === (cipher[i] === cipher[j]))));


const tiny = C.buildDictionary({
  ranked: ["the", "a", "to", "be", "we", "is", "of", "it", "and", "hello", "world", "cat", "hat", "bat", "sat", "on", "mat"],
  all: ["abacus", "ox", "zymurgy", "hello"],
  contractions: ["don't", "it's"],
  pairs: ["to be"],
});
eq("most used word costs nothing", tiny.cost.get("the"), 0);
eq("cost grows with rank: log2", tiny.cost.get("to"), Math.round(Math.log2(3) * 100) / 100);
eq("a ranked word keeps its ranked cost", tiny.cost.get("hello"), Math.round(Math.log2(10) * 100) / 100);
eq("rare long words are kept", tiny.cost.get("zymurgy"), C.COSTS.rare);
eq("rare short words are left out", tiny.cost.has("ox"), false);
eq("contractions", tiny.cost.get("don't"), C.COSTS.contraction);
check("pairs are kept", tiny.pairs.has("to be"));
eq("words of a shape, cheapest first", C.candidatesFor(tiny, "abc").map(([w]) => w), ["the", "and", "cat", "hat", "bat", "sat", "mat"]);
eq("no words of an odd shape", C.candidatesFor(tiny, "aaaa"), []);
check("shapes are remembered", C.candidatesFor(tiny, "abc") === C.candidatesFor(tiny, "abc"));
const poss = C.candidatesForWord(tiny, "QRS'T").map(([w]) => w);
check("possessives: CAT'S", poss.includes("cat's"));
eq("possessive cost", C.candidatesForWord(tiny, "QRS'T").find(([w]) => w === "cat's")[1], tiny.cost.get("cat") + C.COSTS.possessive);
eq("a contraction beats a possessive of the same shape", C.candidatesForWord(tiny, "QR'S")[0], ["it's", C.COSTS.contraction]);
check("a possessive must keep the word's shape", !C.candidatesForWord(tiny, "QRQ'S").some(([w]) => w === "cat's"));
eq("empty dictionary", C.buildDictionary().size, 0);
check("odd words are left out", !C.buildDictionary({ ranked: ["ab-c", "Abc", "x2"] }).size);

/* ---------- solving, with the small dictionary ---------- */
const hello = C.encrypt("hello world", shiftKey(3));
const res = C.solve(hello, { dict: tiny });
eq("solves HELLO WORLD", C.decode(hello, res.solutions[0].key), "hello world");
check("searched everything", res.complete);
check("every answer follows the rules", res.solutions.every((s) => keyIsLegal(s.key)));
check("answers are sorted by cost", res.solutions.every((s, i) => i === 0 || res.solutions[i - 1].cost <= s.cost));
check("answers are different", new Set(res.solutions.map((s) => s.key)).size === res.solutions.length);

const catMat = C.encrypt("the cat sat on the mat", shiftKey(5));
const cipherOf = (p) => C.encrypt(p, shiftKey(5));
const fixedRes = C.solve(catMat, { dict: tiny, fixed: { [cipherOf("c")]: "b", [cipherOf("s")]: "s", [cipherOf("m")]: "m" } });
check("letters typed in are kept", fixedRes.solutions.length > 0 &&
  fixedRes.solutions.every((s) => s.key[C.ALPHABET.indexOf(C.encrypt("c", shiftKey(5)))] === "b"));
check("and the rest fits round them", fixedRes.solutions.some((x) => C.decode(catMat, x.key) === "the bat sat on the mat"));
check("answers far worse than the best are left out", fixedRes.solutions.length === 2, fixedRes.solutions.length);
check("every answer keeps them", fixedRes.solutions.every((x) => /^the bat sat .. the mat$/.test(C.decode(catMat, x.key))));
const noWay = C.solve(catMat, { dict: tiny, fixed: { [C.encrypt("c", shiftKey(5))]: "z" } });
check("a typed-in letter no word fits still gives an answer", noWay.solutions.length > 0 &&
  C.decode(catMat, noWay.solutions[0].key).startsWith("the zat"));

eq("clashing letters: no search", C.solve(catMat, { dict: tiny, fixed: { A: "e", B: "e" } }).error, "clash");
eq("a letter standing for itself: no search", C.solve(catMat, { dict: tiny, fixed: { A: "a" } }).error, "self");
eq("unless the rules allow it", C.solve(catMat, { dict: tiny, fixed: { A: "a" }, allowSelf: true }).error, "");
eq("no dictionary", C.solve(catMat, {}).error, "nodict");

// THE with T, H, E as themselves is only allowed when letters may stand for themselves.
const same = C.solve("THE", { dict: tiny });
check("THE can't read as THE by the usual rules", same.solutions.every((s) => C.decode("THE", s.key) !== "the"));
const selfOk = C.solve("THE", { dict: tiny, allowSelf: true });
eq("but it can when allowed", C.decode("THE", selfOk.solutions[0].key), "the");

const named = C.encrypt("hello zxqv", shiftKey(7));
const nres = C.solve(named, { dict: tiny });
eq("a word it doesn't know doesn't block the rest", C.decode(named, nres.solutions[0].key).slice(0, 5), "hello");
check("its letters still get a best guess: no gaps", nres.solutions.every((s) => !C.decode(named, s.key).includes("_")));
check("and the guesses follow the rules", nres.solutions.every((s) => keyIsLegal(s.key)));
// Guesses go to the most used letters left, most used cipher letter first: E, T, A, O, ...
const guessed = C.solve("QQQ R", { dict: C.buildDictionary() }).solutions[0].key;
eq("the most used cipher letter gets E", C.decode("QQQ R", guessed), "eee t");
const notSelf = C.solve("E", { dict: C.buildDictionary() }).solutions[0].key;
eq("a guess never makes a letter itself by the usual rules", C.decode("E", notSelf), "t");
eq("unless allowed", C.decode("E", C.solve("E", { dict: C.buildDictionary(), allowSelf: true }).solutions[0].key), "e");
const taken = C.solve("QR", { dict: C.buildDictionary(), fixed: { R: "e" } }).solutions[0].key;
eq("a guess skips letters already used", C.decode("QR", taken), "te");

const pair = C.solve(C.encrypt("to be", shiftKey(9)), { dict: tiny });
eq("a common pair wins a tie (TO BE, not TO WE)", C.decode(C.encrypt("to be", shiftKey(9)), pair.solutions[0].key), "to be");

const owned = C.encrypt("the cat's hat", shiftKey(11));
const ores = C.solve(owned, { dict: tiny });
eq("possessives solve: THE CAT'S HAT", C.decode(owned, ores.solutions[0].key), "the cat's hat");
check("and cost the word plus a little", ores.solutions[0].cost > 0);

const stopped = C.solve(catMat, { dict: tiny, maxNodes: 3 });
check("a node limit stops the search", !stopped.complete && stopped.nodes <= 3);
let asked = 0;
const early = C.solve(catMat, { dict: tiny, yieldEvery: 1, shouldStop: () => ++asked > 2 });
check("shouldStop stops the search", !early.complete && asked === 3);
check("stopping early still gives the best so far", Array.isArray(early.solutions));
const steps = C.solveSteps(catMat, { dict: tiny, yieldEvery: 1 });
const first = steps.next();
check("solveSteps yields progress", !first.done && typeof first.value.nodes === "number");
eq("an empty puzzle has one empty answer", C.solve("", { dict: tiny }).solutions.map((s) => s.key), [C.BLANK_KEY]);
check("only letters in the puzzle are guessed", C.solve("QR", { dict: C.buildDictionary() }).solutions[0].key.replace(/\./g, "").length === 2);
eq("punctuation only", C.solve("!!! ...", { dict: tiny }).solutions.map((s) => s.key), [C.BLANK_KEY]);

/* ---------- the example puzzles ---------- */
check("plenty of examples", W.QUOTES.length >= 40);
check("examples are ascii text", W.QUOTES.every((q) => /^[A-Za-z ,.;:!?'\-]+$/.test(q.text) && /^[A-Za-z .\-]*$/.test(q.by)));
check("examples are distinct", new Set(W.QUOTES.map((q) => q.text)).size === W.QUOTES.length);
const lengths = W.QUOTES.map((q) => (q.text + q.by).replace(/[^a-z]/gi, "").length);
check("some short examples", lengths.filter((n) => n <= 40).length >= 8);
check("some long examples", lengths.filter((n) => n >= 60).length >= 5);
check("contractions are all words with one apostrophe", W.CONTRACTIONS.every((w) => /^[a-z]+'[a-z]+$/.test(w)));
check("pairs are two words", W.PAIRS.every((p) => /^[a-z']+ [a-z']+$/.test(p)));
check("pairs are distinct", new Set(W.PAIRS).size === W.PAIRS.length, W.PAIRS.filter((p, i) => W.PAIRS.indexOf(p) !== i));

/* ---------- the real word lists ---------- */
const dict = dictionary();
check("big dictionary", dict.size > 300000, dict.size);
check("THE is cheap", dict.cost.get("the") < 2);
check("WORN beats WORM", dict.cost.get("worn") < dict.cost.get("worm"));
check("a name it knows", dict.cost.has("william"));

const timed = (q) => {
  const text = q.text + (q.by ? " — " + q.by : "");
  const cipherText = C.encrypt(text, C.randomKey(seeded(text.length * 31 + 7)));
  const t = Date.now();
  const r = C.solve(cipherText, { dict, maxNodes: 200000 });
  return { text: text.toLowerCase(), cipherText, r, ms: Date.now() - t };
};
const rankOf = ({ text, cipherText, r }) => r.solutions.findIndex((s) => C.decode(cipherText, s.key) === text);

// Long quotes give enough to go on: these should come out right first time.
const longOnes = W.QUOTES.filter((q, i) => lengths[i] >= 75);
let rightFirst = 0;
for (const q of longOnes) {
  const t = timed(q);
  if (rankOf(t) === 0) rightFirst++;
  else console.log("  long example not first: " + C.decode(t.cipherText, t.r.solutions[0].key));
  check("answers follow the rules: " + q.text.slice(0, 30), t.r.solutions.every((s) => keyIsLegal(s.key)));
  check("answers have no gaps: " + q.text.slice(0, 30), t.r.solutions.every((s) => !C.decode(t.cipherText, s.key).includes("_")));
}
check("long examples solve right first time (at least all but one)", rightFirst >= longOnes.length - 1, { rightFirst, of: longOnes.length });

// Typed-in letters steer the solver: two right letters fix an ambiguous short one.
{
  const text = "where there is a will, there is a way.";
  const k = C.randomKey(seeded(99));
  const ct = C.encrypt(text, k);
  const cOf = (p) => C.ALPHABET[k.indexOf(p)];
  const r = C.solve(ct, { dict, fixed: { [cOf("s")]: "s", [cOf("y")]: "y" } });
  eq("two letters typed in settle a short saying", C.decode(ct, r.solutions[0].key), text);
}

if (process.env.ALL) {
  let first = 0, top5 = 0, slow = 0, gaps = 0;
  for (const q of W.QUOTES) {
    const t = timed(q);
    const k = rankOf(t);
    if (k === 0) first++;
    if (k >= 0 && k < 5) top5++;
    if (t.ms > 12000) slow++;
    if (t.r.solutions.some((s) => C.decode(t.cipherText, s.key).includes("_"))) gaps++;
  }
  console.log(`  all examples: ${first} right first, ${top5} in the top 5, of ${W.QUOTES.length}; ${slow} over 12 s`);
  check("most examples have the answer in the top 5", top5 >= Math.floor(W.QUOTES.length * 0.75), { top5 });
  check("most examples come out right first time", first >= Math.floor(W.QUOTES.length * 0.65), { first });
  eq("no example has an answer with gaps", gaps, 0);
}

console.log(passed + " passed, " + failed + " failed");
process.exitCode = failed ? 1 : 0;
