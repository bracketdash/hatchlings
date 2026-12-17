// Code Maker checks: the code-maker never settles on a secret, but every answer it
// gives must fit some real code, it must always give the least helpful answer, and
// it only lets you win once one code is left. Run with: node tests/maker.test.js
const CB = require("../../code-breaker/solver.js");
const CM = require("../maker.js");
const HLRandom = require("../../../logic/random.js");

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else {
    failed++;
    console.log("FAIL", name, detail === undefined ? "" : JSON.stringify(detail));
  }
}

const cfg = (c) => CB.normalizeConfig(c);
const code = (s) => s.split("").map(Number);

/** Every code the config allows, fitting the clues: the slow, sure way. */
function brute(config, clues) {
  const out = [];
  const n = config.length;
  const k = config.high - config.low + 1;
  for (let i = 0; i < k ** n; i++) {
    const c = [];
    for (let p = n - 1; p >= 0; p--) c.push(config.low + (Math.floor(i / k ** p) % k));
    if (!config.secretRepeats && new Set(c).size !== n) continue;
    if (CB.fits(c, clues, config.feedback)) out.push(c);
  }
  return out;
}

/** How a guess splits the codes that fit, by the clue each would give. */
function split(config, clues, guess) {
  const groups = new Map();
  for (const c of brute(config, clues)) {
    const clue = CM.clueFor(guess, c, config.feedback);
    const k = JSON.stringify([clue.bulls, clue.cows]);
    groups.set(k, (groups.get(k) || 0) + 1);
  }
  return groups;
}

/* ---------- the answers ---------- */

{
  // Classic Mastermind, first guess 1122: the biggest group is 256 codes (one cow).
  const c = cfg({});
  const r = CM.respond(c, [], code("1122"));
  const groups = split(c, [], code("1122"));
  const biggest = Math.max(...groups.values());
  check("first answer leaves the biggest group", groups.get(JSON.stringify([r.clue.bulls, r.clue.cows])) === biggest, { r, biggest });
  check("1122 opening: 256 codes left", biggest === 256);
  check("no win on the first guess", !r.win);
  check("same game, same answer", JSON.stringify(CM.respond(c, [], code("1122")).clue) === JSON.stringify(r.clue));
}

{
  // With one code left, guessing it wins; guessing anything else can't.
  const c = cfg({});
  const clues = [];
  const rand = HLRandom.seeded(11);
  for (let t = 0; t < 30; t++) {
    const left = brute(c, clues);
    if (left.length === 1) {
      const other = left[0].map((d) => (d % 6) + 1);
      const miss = CM.respond(c, clues, other);
      check("a wrong guess never wins", !miss.win);
      const hit = CM.respond(c, clues, left[0]);
      check("the last code left wins", hit.win && hit.clue.bulls === 4, hit);
      break;
    }
    // Guess one of the codes that fit, so the game narrows down.
    const g = left[Math.floor(rand() * left.length)];
    const r = CM.respond(c, clues, g);
    check("no win while codes are left", !r.win || left.length === 1);
    clues.push(r.clue);
  }
}

{
  // Two codes left and you guess one of them: it says the other.
  const c = cfg({ length: 2, low: 1, high: 3 });
  // 13 and 31 both give 0 bulls 2 cows... build a state with exactly two left.
  const clues = [{ code: code("12"), bulls: 0, cows: 1 }, { code: code("33"), bulls: 1, cows: 0 }];
  const left = brute(c, clues).map((x) => x.join(""));
  check("two codes left", left.length === 2, left);
  const r = CM.respond(c, clues, code(left[0]));
  check("guessing one of two never wins", !r.win, r);
  check("the answer points to the other", CB.fits(code(left[1]), [r.clue], c.feedback));
}

/* ---------- honest and stingy, in every kind of game ---------- */

const SETUPS = [
  {},
  { feedback: "bulls" },
  { feedback: "cows" },
  { length: 3, low: 0, high: 5, secretRepeats: false, guessRepeats: false },
  { length: 3, low: 1, high: 4, secretRepeats: false, guessRepeats: true },
  { length: 3, low: 0, high: 4, secretRepeats: true, guessRepeats: false, feedback: "cows" },
  { length: 4, low: 0, high: 5, feedback: "bulls" },
  { length: 2, low: 1, high: 2 },
];

for (const setup of SETUPS) {
  const c = cfg(setup);
  const name = JSON.stringify(setup);
  const rand = HLRandom.seeded(7);
  let honest = true, stingy = true, won = false, turns = 0;
  const guesses = CB.allGuesses(c);
  const clues = [];
  for (; turns < 40 && !won; turns++) {
    const left = brute(c, clues);
    // Mix wild guesses with careful ones, as a person would.
    const careful = left.filter((x) => guesses.some((g) => g.join("") === x.join("")));
    const g = turns % 3 === 2 || !careful.length ? guesses[Math.floor(rand() * guesses.length)] : careful[Math.floor(rand() * careful.length)];
    const r = CM.respond(c, clues, g);
    const after = brute(c, [...clues, r.clue]);
    if (!after.length) honest = false;
    const groups = split(c, clues, g);
    const sizes = [...groups].filter(([k]) => left.length === 1 || JSON.parse(k)[0] !== c.length).map(([, v]) => v);
    if (after.length !== Math.max(...sizes)) stingy = false;
    clues.push(r.clue);
    won = r.win || !!r.only;
    if (r.win && left.length !== 1) honest = false;
    if (r.only && (after.length !== 1 || !CB.parseCode(r.only.join(""), c).problem)) honest = false;
  }
  check(`${name}: every answer fits a real code`, honest);
  check(`${name}: every answer leaves as many codes as it can`, stingy);
  check(`${name}: a player can still win`, won, turns);
}

/* ---------- big games ---------- */

{
  const c = cfg({ length: 8, low: 0, high: 9 });
  const clues = [];
  let slowest = 0;
  for (let t = 0; t < 4; t++) {
    const g = Array.from({ length: 8 }, (_, i) => (i * 3 + t * 7) % 10);
    const t0 = Date.now();
    const r = CM.respond(c, clues, g);
    slowest = Math.max(slowest, Date.now() - t0);
    // Too many to list: the answer must still come from a real code.
    check("8 digits: the answer fits a real code", CB.candidates(c, [...clues, r.clue], { store: 1, maxNodes: 2e6 }).count > 0);
    clues.push(r.clue);
  }
  check("8 digits: answers in good time", slowest < 3000, slowest);
}

{
  // Code Breaker's own solver beats it, given time.
  for (const setup of [{}, { low: 0, high: 9, secretRepeats: false, guessRepeats: false }]) {
    const c = cfg(setup);
    const clues = [];
    let won = false, t = 0;
    for (; t < 15 && !won; t++) {
      const r = CM.respond(c, clues, CB.analyse(c, clues).best);
      clues.push(r.clue);
      won = r.win;
    }
    check(`${JSON.stringify(setup)}: Code Breaker wins in ${t}`, won && t >= 5, t);
  }
}

/* ---------- give up, and saving ---------- */

{
  const c = cfg({});
  const clues = [CM.respond(c, [], code("1122")).clue];
  const secret = CM.reveal(c, clues);
  check("giving up shows a code that fits", secret && CB.fits(secret, clues, c.feedback), secret);
  check("the same code every time", CM.reveal(c, clues).join("") === secret.join(""));
}

{
  const g = CM.normalizeGame(null);
  check("a fresh game", g.rows.length === 0 && g.kept.length === 0 && g.over === null && g.config.length === 4);
  const saved = {
    config: { length: 4, low: 1, high: 6, secretRepeats: true, guessRepeats: true, feedback: "both" },
    rows: [{ code: "1122", bulls: 0, cows: 1 }, { code: "12", bulls: 0, cows: 0 }, { code: "3456", bulls: 3, cows: 1 }, null],
    kept: [{ code: "6543", bulls: 1, cows: 1 }],
    over: "gave-up", secret: "2345",
  };
  const n = CM.normalizeGame(saved);
  check("only finished, possible rows are kept", n.rows.length === 1 && n.rows[0].code === "1122", n.rows);
  check("undone guesses are kept", n.kept.length === 1);
  check("a given-up game keeps its code", n.over === "gave-up" && n.secret === "2345");
  check("a won game keeps a code no guess could spell", CM.normalizeGame({ ...saved, over: "won", secret: "1111" }).secret === "1111");
  check("given up without a code isn't over", CM.normalizeGame({ ...saved, secret: "" }).over === null);
  const cows = CM.normalizeGame({ config: { feedback: "cows" }, rows: [{ code: "1234", bulls: 2, cows: 1 }, { code: "1234", bulls: 4 }] });
  check("just cows: bulls only for a win", cows.rows[0].bulls === null && cows.rows[1].bulls === 4, cows.rows);
  check("garbage loads", CM.normalizeGame("nope").rows.length === 0 && CM.normalizeGame({ rows: "x", over: 5 }).over === null);
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
