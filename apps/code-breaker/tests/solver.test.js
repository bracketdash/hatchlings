// Code Breaker solver checks. Run with: node tests/solver.test.js   (GAMES=n for more games per setup)
"use strict";
const CB = require("../solver.js");
const HLCodes = require("../../../logic/codes.js");
const HLRandom = require("../../../logic/random.js");

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else { failed++; console.log("FAIL " + name + (detail !== undefined ? ": " + JSON.stringify(detail) : "")); }
}
const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), { got, want });
const digits = (s) => s.split("").map(Number);
const clue = (code, bulls, cows) => ({ code: digits(code), bulls, cows });

/* ---------- setup ---------- */
const MM = CB.normalizeConfig({});
eq("defaults: four digits from 1 to 6, repeats, bulls and cows", MM, { length: 4, low: 1, high: 6, secretRepeats: true, guessRepeats: true, feedback: "both" });
eq("lengths stay 2 to 8", [CB.normalizeConfig({ length: 1 }).length, CB.normalizeConfig({ length: 9 }).length, CB.normalizeConfig({ length: 8 }).length], [4, 4, 8]);
eq("the lowest digit is 0 or 1", [CB.normalizeConfig({ low: 0 }).low, CB.normalizeConfig({ low: 2 }).low], [0, 1]);
eq("the highest digit is above the lowest", [CB.normalizeConfig({ low: 1, high: 1 }).high, CB.normalizeConfig({ low: 0, high: 1 }).high], [2, 1]);
eq("an unknown feedback mode", CB.normalizeConfig({ feedback: "pegs" }).feedback, "both");
eq("codes in classic Mastermind", CB.codeCount(MM), 1296);
const BC = CB.normalizeConfig({ length: 4, low: 0, high: 9, secretRepeats: false, guessRepeats: false });
eq("codes in Bulls and Cows", CB.codeCount(BC), 5040);
eq("guesses can follow other rules", CB.codeCount({ ...BC, guessRepeats: true }, true), 10000);
eq("no codes when the length outruns the digits", CB.codeCount(CB.normalizeConfig({ length: 5, low: 1, high: 3, secretRepeats: false })), 0);
check("and it says so", /needs at least 5 different digits/.test(CB.configProblem(CB.normalizeConfig({ length: 5, low: 1, high: 3, secretRepeats: false }))));
check("guesses too", /a guess of 5/.test(CB.configProblem(CB.normalizeConfig({ length: 5, low: 1, high: 3, guessRepeats: false }))));
eq("a fine setup", CB.configProblem(MM), "");
eq("in words", [CB.describe(MM), CB.describe(BC)], ["4 digits from 1 to 6, repeats allowed", "4 digits from 0 to 9, no repeats"]);
check("mixed repeat rules in words", /secret may repeat digits, guesses may not/.test(CB.describe({ ...MM, guessRepeats: false })));

/* ---------- reading guesses ---------- */
eq("a guess", CB.parseCode("1 1-2 2", MM), { code: [1, 1, 2, 2], problem: "" });
eq("too short", CB.parseCode("112", MM).problem, "A guess has 4 digits.");
eq("out of range", CB.parseCode("1172", MM).problem, "Use the digits 1 to 6.");
eq("0 when the digits start at 1", CB.parseCode("0123", MM).problem, "Use the digits 1 to 6.");
eq("a repeat when guesses can't repeat", CB.parseCode("1123", BC).problem, "Guesses can't repeat a digit.");
eq("0 is fine from 0", CB.parseCode("0123", BC).problem, "");

/* ---------- scoring ---------- */
{
  const s = (g, c) => { const r = CB.score(digits(g), digits(c)); return [r.bulls, r.cows]; };
  eq("all right", s("1234", "1234"), [4, 0]);
  eq("all wrong", s("1111", "2222"), [0, 0]);
  eq("all there, all misplaced", s("1234", "4321"), [0, 4]);
  eq("a repeat in the guess only counts once", s("1122", "1233"), [1, 1]);
  eq("a repeat in the code only counts once", s("1233", "1122"), [1, 1]);
  eq("bulls come first", s("1112", "1222"), [2, 0]);
  // The fast scorer agrees with the shared one on every pair of a small game.
  const all = CB.allGuesses(CB.normalizeConfig({ length: 3, low: 0, high: 3 }));
  let agree = true;
  for (const g of all) for (const c of all) {
    const a = CB.score(g, c), b = HLCodes.score(g, c);
    if (a.bulls !== b[0] || a.cows !== b[1]) agree = false;
  }
  check("matches HLCodes.score on all 64 × 64 pairs", agree);
}
eq("answers for bulls and cows skip the impossible 3 + 1", CB.feedbackOptions(MM).some(([b, c]) => b === 3 && c === 1), false);
eq("answers for just bulls", CB.feedbackOptions({ ...MM, feedback: "bulls" }), [[0, null], [1, null], [2, null], [3, null], [4, null]]);
eq("answers for just cows", CB.feedbackOptions({ ...MM, feedback: "cows" }).length, 5);
check("a complete clue", CB.clueReady(clue("1122", 1, 1), MM));
check("feedback still to come", !CB.clueReady(clue("1122", 1, null), MM));
check("more bulls and cows than digits", !CB.clueReady(clue("1122", 3, 2), MM));
check("three bulls and a cow can't happen", !CB.clueReady(clue("1122", 3, 1), MM));
check("just bulls needs only bulls", CB.clueReady(clue("1122", 2, null), { ...MM, feedback: "bulls" }));

/* ---------- the codes that fit ---------- */
{
  const r = CB.candidates(MM, []);
  eq("every code fits before any guess", [r.count, r.exact, r.codes.length], [1296, true, 1296]);
  const clues = [clue("1122", 1, 1), clue("1344", 0, 2)];
  const fit = CB.candidates(MM, clues);
  const brute = CB.allGuesses(MM).filter((c) => HLCodes.fits(clues.map((x) => [x.code, x.bulls, x.cows]), c));
  eq("the search finds the same codes as checking them all", fit.codes.map(CB.format).sort(), brute.map(CB.format).sort());
  const noRep = CB.candidates(BC, [clue("0123", 0, 2)]);
  const bruteNoRep = CB.allGuesses(BC).filter((c) => CB.fits(c, [clue("0123", 0, 2)], "both"));
  eq("without repeats too", noRep.count, bruteNoRep.length);
  const bullsOnly = { ...MM, feedback: "bulls" };
  eq("with just bulls", CB.candidates(bullsOnly, [clue("1122", 2, null)]).count,
    CB.allGuesses(MM).filter((c) => CB.score(digits("1122"), c).bulls === 2).length);
  const cowsOnly = { ...BC, feedback: "cows" };
  eq("with just cows", CB.candidates(cowsOnly, [clue("0123", null, 1)]).count,
    CB.allGuesses(BC).filter((c) => CB.score(digits("0123"), c).cows === 1).length);
  eq("nothing fits contradictory clues", CB.candidates(MM, [clue("1111", 4, 0), clue("1111", 0, 0)]).count, 0);
  const big = CB.candidates(CB.normalizeConfig({ length: 8, low: 0, high: 9 }), [clue("01234567", 2, 3)], { rng: HLRandom.seeded(1) });
  check("far too many to list: a sample, and a lower bound", !big.exact && big.codes.length > 500 && big.count >= big.codes.length, [big.codes.length, big.count]);
  check("every sampled code fits", big.codes.every((c) => CB.fits(c, [clue("01234567", 2, 3)], "both")));
  check("and they're spread out", new Set(big.codes.map((c) => c[0])).size >= 8);
  const kept = CB.candidates(MM, [], { store: 100, rng: HLRandom.seeded(2) });
  check("a big exact list is sampled evenly", kept.exact && kept.count === 1296 && kept.codes.length === 100 && new Set(kept.codes.map((c) => c[0])).size === 6);
}

/* ---------- suggestions ---------- */
{
  const first = CB.analyse(MM, []);
  check("Mastermind opens with a pair and two singles, or two pairs", /^(1123|1122)$/.test(CB.format(first.best)), CB.format(first.best));
  eq("Bulls and Cows opens with four different digits", CB.format(CB.analyse(BC, []).best), "0123");
  const one = CB.analyse(MM, [clue("1122", 4, 0)]);
  eq("one code left: that's the guess", [one.count, CB.format(one.best), one.bestFits, one.average], [1, "1122", true, 0]);
  // Find a game with just two codes left, by following the suggestions toward a secret.
  let twoClues = null;
  for (let s = 0; s < 1296 && !twoClues; s += 37) {
    const secret = CB.allGuesses(MM)[s], clues = [];
    for (let t = 0; t < 6; t++) {
      const a = CB.analyse(MM, clues);
      if (a.count === 2) { twoClues = clues.slice(); break; }
      if (a.count < 2) break;
      const sc = CB.score(a.best, secret);
      clues.push({ code: a.best, bulls: sc.bulls, cows: sc.cows });
    }
  }
  const two = twoClues && CB.analyse(MM, twoClues);
  check("with two left, guess one of them", two && two.count === 2 && two.bestFits && two.codes.some((c) => CB.format(c) === CB.format(two.best)), two);
  const cowsOnly = { ...BC, feedback: "cows" };
  check("a guess that didn't win can't be the secret, even with no cows to tell",
    !CB.candidates(cowsOnly, [clue("0251", null, 0)]).codes.some((c) => CB.format(c) === "0251"));
  const none = CB.analyse(MM, [clue("1111", 4, 0), clue("1111", 0, 0)]);
  eq("nothing fits, nothing suggested", [none.count, none.best], [0, null]);
  const mid = CB.analyse(MM, [clue("1122", 0, 1)]);
  check("the average is worked out", mid.exact && mid.average > 0 && mid.average < mid.count, mid.average);
  const again = CB.analyse(MM, [clue("1122", 0, 1)]);
  eq("the same game gives the same advice", CB.format(again.best), CB.format(mid.best));
  const strict = { ...MM, guessRepeats: false };
  const s1 = CB.analyse(strict, [clue("1234", 0, 1)]);
  check("suggestions follow the guess rules", !CB.parseCode(CB.format(s1.best), strict).problem, CB.format(s1.best));
  const loose = { ...BC, guessRepeats: true };
  check("guesses may repeat even when the secret can't", CB.analyse(loose, [clue("0123", 0, 0)]).best.length === 4);
  check("patterns before any guess: 15 for four of six", CB.patternGuesses(MM).length === 15);
  check("and one when guesses can't repeat", CB.patternGuesses(BC).length === 1);
}

/* ---------- whole games ---------- */
const GAMES = Number(process.env.GAMES) || 8;
function play(config, secret) {
  const clues = [];
  for (let turn = 1; turn <= 20; turn++) {
    const a = CB.analyse(config, clues);
    if (!a.best) return { turns: turn, lost: true };
    const s = CB.score(a.best, secret);
    if (s.bulls === config.length) return { turns: turn };
    clues.push({ code: a.best, bulls: config.feedback === "cows" ? null : s.bulls, cows: config.feedback === "bulls" ? null : s.cows });
  }
  return { turns: 20, lost: true };
}
function randomSecret(config, rng) {
  const ds = Array.from({ length: config.high - config.low + 1 }, (_, i) => config.low + i);
  if (!config.secretRepeats) return HLRandom.shuffle(ds, rng).slice(0, config.length);
  return Array.from({ length: config.length }, () => ds[Math.floor(rng() * ds.length)]);
}
let summary = "";
for (const [name, raw, maxAvg, maxWorst] of [
  ["four of six", {}, 5, 6],
  ["bulls and cows", { length: 4, low: 0, high: 9, secretRepeats: false, guessRepeats: false }, 6, 7],
  ["just bulls", { feedback: "bulls" }, 7.5, 9],
  ["just cows", { length: 4, low: 0, high: 9, secretRepeats: false, guessRepeats: false, feedback: "cows" }, 8, 10],
  ["two digits, eight long", { length: 8, low: 0, high: 1 }, 7, 9],
  ["eight of ten", { length: 8, low: 0, high: 9 }, 10, 12],
]) {
  const config = CB.normalizeConfig(raw);
  const rng = HLRandom.seeded(17);
  let total = 0, worst = 0, lost = 0, slowest = 0;
  for (let i = 0; i < GAMES; i++) {
    const t = Date.now();
    const r = play(config, randomSecret(config, rng));
    slowest = Math.max(slowest, (Date.now() - t) / r.turns);
    total += r.turns; worst = Math.max(worst, r.turns); if (r.lost) lost++;
  }
  check(`${name}: cracks every code`, !lost, lost);
  check(`${name}: in few guesses`, total / GAMES <= maxAvg && worst <= maxWorst, [total / GAMES, worst]);
  check(`${name}: quickly`, slowest < 1500, slowest);
  summary += `${name} ${(total / GAMES).toFixed(1)}, `;
}
{
  // Every one of the 1296 four-of-six codes, from the same opening: the strategy never needs more than 6.
  const all = CB.allGuesses(MM);
  let worst = 0, total = 0;
  for (let i = 0; i < all.length; i += 7) { const r = play(MM, all[i]); worst = Math.max(worst, r.turns); total += r.turns; }
  const n = Math.ceil(all.length / 7);
  check("every 7th four-of-six code in 6 guesses or fewer", worst <= 6, worst);
  check("averaging under 4.7", total / n < 4.7, (total / n).toFixed(2));
}

/* ---------- saving ---------- */
{
  eq("nothing saved", CB.normalizeGame(null), { config: MM, rows: [] });
  const g = CB.normalizeGame({ config: { length: 3, feedback: "bulls" }, rows: [{ code: "12a34", bulls: 2, cows: 1 }, { code: 5, bulls: 9 }, null] });
  eq("rows are cleaned up", g.rows, [{ code: "123", bulls: 2, cows: null }, { code: "5", bulls: null, cows: null }, { code: "", bulls: null, cows: null }]);
  eq("a just-cows win is kept as all bulls", CB.normalizeGame({ config: { feedback: "cows" }, rows: [{ code: "1234", bulls: 4, cows: 2 }, { code: "1234", bulls: 2 }] }).rows.map((r) => [r.bulls, r.cows]), [[4, 2], [null, null]]);
  eq("and gives a winning clue", CB.rowClue({ code: "1234", bulls: 4, cows: null }, { ...MM, feedback: "cows" }), clue("1234", 4, 0));
  eq("which leaves only that code", CB.candidates({ ...MM, feedback: "cows" }, [clue("1234", 4, 0)]).count, 1);
  eq("a row's clue", CB.rowClue({ code: "1122", bulls: 1, cows: 0 }, MM), clue("1122", 1, 0));
  eq("an unfinished row gives none", [CB.rowClue({ code: "112", bulls: 1, cows: 0 }, MM), CB.rowClue({ code: "1122", bulls: null, cows: 0 }, MM)], [null, null]);
}

console.log(`${passed} passed, ${failed} failed (average guesses: ${summary.slice(0, -2)})`);
process.exit(failed ? 1 : 0);
