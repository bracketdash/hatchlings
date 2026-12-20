// Hardest Mastermind checks: no code is ever picked, but every answer must fit some
// real code, it must always give the pins that leave the most codes, and you only win
// once one code is left and you guess it. Run with: node tests/rules.test.js
const HM = require("../rules.js");
const HLRandom = require("../../../logic/random.js");

const { check, done } = require("../../../tests/check.js").suite();

// Mastermind's pins, counted by hand: red for each peg in its place, then white for
// each color the guess and the code share, less the reds.
function pinsBy(guess, code) {
  let red = 0;
  for (let i = 0; i < 4; i++) if (guess[i] === code[i]) red++;
  let shared = 0;
  for (let c = 1; c <= 6; c++) {
    const g = [...guess].filter((x) => x === String(c)).length;
    const k = [...code].filter((x) => x === String(c)).length;
    shared += Math.min(g, k);
  }
  return [red, shared - red];
}

// Every code, written out the long way.
const every = [];
for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let c = 1; c <= 6; c++) for (let d = 1; d <= 6; d++) every.push(`${a}${b}${c}${d}`);
const fitting = (rows) => every.filter((c) => rows.every((r) => { const [e, n] = pinsBy(r.code, c); return e === r.red && n === r.white; }));
function split(rows, guess) {
  const groups = new Map();
  for (const c of fitting(rows)) {
    const k = pinsBy(guess, c).join();
    groups.set(k, (groups.get(k) || 0) + 1);
  }
  return groups;
}

{
  check("the classic board: 1,296 codes of 4 pegs in 6 colors", HM.ALL.length === 1296 && HM.SLOTS === 4 && HM.COLORS.length === 6);
  check("every code once", new Set(HM.ALL).size === 1296 && HM.ALL.every((c) => every.includes(c)));
  check("the candidates match a count by hand", (() => {
    const rows = [{ code: "1122", red: 1, white: 1 }, { code: "3456", red: 0, white: 2 }];
    return JSON.stringify(HM.candidates(rows)) === JSON.stringify(fitting(rows));
  })());
}

{
  // The answer is always the biggest group, never the win while anything else is left.
  const rng = HLRandom.seeded(5);
  let fine = true, games = 0;
  for (let g = 0; g < 8; g++) {
    const rows = [];
    for (let turn = 0; turn < 10; turn++) {
      const left = fitting(rows);
      const guess = turn < 2 ? every[Math.floor(rng() * every.length)] : left[Math.floor(rng() * left.length)];
      const groups = split(rows, guess);
      const r = HM.respond(rows, guess);
      let most = 0;
      for (const [k, size] of groups) if (k !== "4,0" || groups.size === 1) most = Math.max(most, size);
      if (groups.get(`${r.red},${r.white}`) !== most || r.left !== most) fine = false;
      if (r.win !== (groups.size === 1 && groups.has("4,0"))) fine = false;
      rows.push({ code: guess, red: r.red, white: r.white });
      if (!fitting(rows).length) fine = false;
      if (r.win) break;
    }
    games++;
  }
  check("each answer rules out as few codes as possible, and fits a real code", fine && games === 8);
}

{
  const first = HM.respond([], "1122");
  check("1122 opens with no pins, leaving 256 codes", first.red === 0 && first.white === 0 && first.left === 256);
  const rows = [{ code: "1122", red: 0, white: 0 }];
  check("the same game and guess always get the same pins",
    JSON.stringify(HM.respond(rows, "3344")) === JSON.stringify(HM.respond(rows.map((r) => ({ ...r })), "3344")));
}

{
  // Ties go to fewer red, then fewer white.
  const rows = [{ code: "1122", red: 0, white: 0 }, { code: "3344", red: 1, white: 1 }];
  const groups = split(rows, "3535");
  const r = HM.respond(rows, "3535");
  const ties = [...groups].filter(([, s]) => s === groups.get(`${r.red},${r.white}`)).map(([k]) => k.split(",").map(Number));
  check("of tied groups, it shows the fewest red pins", ties.every(([red]) => red >= r.red), { ties, chosen: r });
}

{
  // You can only win with one code left: play each game by always guessing a code that fits.
  let total = 0, fine = true;
  const starts = ["1122", "1234", "1123", "1111", "3456", "6655", "2211", "1213"];
  for (const start of starts) {
    const rows = [];
    let guess = start;
    for (let turn = 1; turn <= 20; turn++) {
      const before = fitting(rows);
      const r = HM.respond(rows, guess);
      rows.push({ code: guess, red: r.red, white: r.white });
      if (r.win) {
        if (!(before.length === 1 && before[0] === guess)) fine = false;
        total += turn;
        break;
      }
      guess = fitting(rows)[0];
    }
    if (rows[rows.length - 1].red !== 4) fine = false;
  }
  check("a win only when one code is left, and every game can be won", fine);
  check("it's hard: a sensible player needs 6 or more guesses on average", total / starts.length >= 6, total / starts.length);
}

{
  const fine = HM.normalizeGame({ rows: [{ code: "1122", red: 0, white: 0 }] });
  check("a save loads", fine.rows.length === 1 && fine.over === null);
  check("garbage loads as a new game", HM.normalizeGame("nope").rows.length === 0 && HM.normalizeGame({ rows: "x", over: 5 }).over === null);
  const broken = HM.normalizeGame({ rows: [{ code: "1122", red: 0, white: 0 }, { code: "1122", red: 4, white: 0 }, { code: "3344", red: 0, white: 0 }] });
  check("rows that can't both be true are cut off", broken.rows.length === 1, broken.rows);
  check("a bad row ends the game there", HM.normalizeGame({ rows: [{ code: "1122", red: 0, white: 0 }, { code: "7777", red: 0, white: 0 }] }).rows.length === 1);
  check("too many pins is a bad row", HM.normalizeGame({ rows: [{ code: "1234", red: 3, white: 2 }] }).rows.length === 0);
  check("a save ending in 4 red is a win", HM.normalizeGame({ rows: [{ code: "1234", red: 4, white: 0 }] }).over === "won");
  check("giving up needs a code that fits", HM.normalizeGame({ rows: [{ code: "1122", red: 0, white: 0 }], over: "gave-up", secret: "1111" }).over === null);
  const secret = HM.reveal([{ code: "1122", red: 0, white: 0 }]);
  check("the code shown on giving up fits every row", fitting([{ code: "1122", red: 0, white: 0 }]).includes(secret));
  check("and loads back", HM.normalizeGame({ rows: [{ code: "1122", red: 0, white: 0 }], over: "gave-up", secret }).secret === secret);
}

done();
