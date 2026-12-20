// Hardest Wordle checks: no word is ever picked, but every answer must fit some real
// word, it must always give the colors that leave the most words, and you only win
// once one word is left and you guess it. Run with: node tests/rules.test.js
const HW = require("../rules.js");
const HLCodes = require("../../../logic/codes.js");
const HLRandom = require("../../../logic/random.js");

const { check, done } = require("../../../tests/check.js").suite();

// Wordle's colors, written out by hand as letters (g, y, -), the slow, sure way: each
// green claims its letter first, then the other letters, left to right.
function colorsBy(guess, answer) {
  const out = ["-", "-", "-", "-", "-"];
  const used = [false, false, false, false, false];
  for (let i = 0; i < 5; i++) if (guess[i] === answer[i]) { out[i] = "g"; used[i] = true; }
  for (let i = 0; i < 5; i++) {
    if (out[i] === "g") continue;
    for (let j = 0; j < 5; j++) {
      if (!used[j] && answer[j] === guess[i]) { out[i] = "y"; used[j] = true; break; }
    }
  }
  return out.join("");
}

/** The words of a pool that fit every row, checked one by one. */
const fitting = (pool, rows) => HW.words().pools[pool].filter((w) => rows.every((r) => colorsBy(r.word, w) === r.colors));

/** How a guess splits the words that fit, by the colors each would give. */
function split(pool, rows, guess) {
  const groups = new Map();
  for (const w of fitting(pool, rows)) {
    const c = colorsBy(guess, w);
    groups.set(c, (groups.get(c) || 0) + 1);
  }
  return groups;
}

const W = HW.words();
const everyday = W.pools.wordle; // the answers

{
  check("the colors match Wordle's, letter for letter", ["crate", "speed", "eerie", "llama", "mamma", "sassy", "array"].every((g) =>
    everyday.slice(0, 300).every((a) => HW.colorsOf(g, a) === colorsBy(g, a))));
  check("Wordle's 2,309 answers", everyday.length === 2309, everyday.length);
  check("every answer is a five-letter word Wordle takes", everyday.every((w) => /^[a-z]{5}$/.test(w) && W.guesses.has(w)));
  check("each answer once, in order", everyday.every((w, i) => i === 0 || everyday[i - 1] < w));
  check("well-known answers are there", ["crate", "house", "water", "light", "music", "happy", "cigar", "rebut"].every((w) => everyday.includes(w)));
  check("words Wordle takes but never picks are guesses, not answers", ["crabs", "baked", "aahed", "zymic"].every((w) => !everyday.includes(w) && W.guesses.has(w)));
  check("the six words the Times took out are guesses, not answers", ["agora", "pupal", "lynch", "fibre", "slave", "wench"].every((w) => !everyday.includes(w) && W.guesses.has(w)));
  check("any word: every word Wordle takes", W.pools.any.length === W.guesses.size);
}

{
  // The answer is always the biggest group, never the win while anything else is left.
  const rng = HLRandom.seeded(11);
  let fine = true, games = 0;
  for (let g = 0; g < 6; g++) {
    const rows = [];
    for (let turn = 0; turn < 8; turn++) {
      const left = fitting("wordle", rows);
      const guess = turn < 2 ? everyday[Math.floor(rng() * everyday.length)] : left[Math.floor(rng() * left.length)];
      const groups = split("wordle", rows, guess);
      const r = HW.respond("wordle", rows, guess);
      let most = 0;
      for (const [c, size] of groups) if (c !== HW.WIN || groups.size === 1) most = Math.max(most, size);
      if (groups.get(r.colors) !== most || r.left !== most) { fine = false; console.log(guess, rows, r, most); }
      if (r.win !== (groups.size === 1 && groups.has(HW.WIN))) fine = false;
      rows.push({ word: guess, colors: r.colors });
      if (!fitting("wordle", rows).length) fine = false;
      if (r.win) break;
    }
    games++;
  }
  check("each answer rules out as few words as possible, and fits a real word", fine && games === 6);
}

{
  const rows = [{ word: "crate", colors: HW.respond("wordle", [], "crate").colors }];
  check("the same game and guess always get the same colors",
    HW.respond("wordle", rows, "sloth").colors === HW.respond("wordle", rows.map((r) => ({ ...r })), "sloth").colors);
  check("the first guess rarely helps: CRATE gets all gray", rows[0].colors === "-----");
  check("the count after an answer is how many words fit", HW.respond("wordle", [], "crate").left === fitting("wordle", rows).length);
}

{
  // Ties go to fewer greens, then fewer yellows.
  const rows = [{ word: "crate", colors: "-----" }, { word: "sloth", colors: "-----" }, { word: "pinky", colors: "----g" }];
  const groups = split("wordle", rows, "dumbo");
  const r = HW.respond("wordle", rows, "dumbo");
  const greens = (c) => c.split("g").length - 1;
  const ties = [...groups].filter(([, s]) => s === groups.get(r.colors)).map(([c]) => c);
  check("of tied groups, it shows the fewest greens", ties.every((c) => greens(c) >= greens(r.colors)), { ties, chosen: r.colors });
}

{
  // You can only win with one word left: play each game by always guessing a word that fits.
  let worst = 0, total = 0;
  const starts = ["crate", "audio", "sling", "pound", "fuzzy", "eerie", "sassy", "wordy"];
  let fine = true;
  for (const start of starts) {
    const rows = [];
    let guess = start;
    for (let turn = 1; turn <= 40; turn++) {
      const before = fitting("wordle", rows);
      const r = HW.respond("wordle", rows, guess);
      rows.push({ word: guess, colors: r.colors });
      if (r.win) {
        if (!(before.length === 1 && before[0] === guess)) fine = false;
        worst = Math.max(worst, turn); total += turn;
        break;
      }
      guess = fitting("wordle", rows)[0];
    }
    if (rows[rows.length - 1].colors !== HW.WIN) fine = false;
  }
  check("a win only when one word is left, and every game can be won", fine);
  check("it's hard: even a sensible player needs 5 or more guesses on average", total / starts.length >= 5, total / starts.length);
}

{
  const rows = [{ word: "crate", colors: "gg-y-" }];
  check("words not in the list are turned down", HW.problem("pinkz", [], false) === "That's not in the word list.");
  check("five letters, no more", HW.problem("cat", [], false) === "Type five letters.");
  check("any word goes in normal mode", HW.problem("pinky", rows, false) === "");
  check("hard mode: greens stay put", HW.problem("brute", rows, true) === "The 1st letter must be C.");
  check("hard mode: yellows must be used", HW.problem("crumb", rows, true) === "The guess must have a T.");
  check("hard mode: an, not a, before a vowel sound", HW.problem("cloud", [{ word: "crate", colors: "g-y--" }], true) === "The guess must have an A.");
  check("hard mode: a guess that uses everything is fine", HW.problem("crust", rows, true) === "");
  check("hard mode: a repeated yellow must be used twice",
    HW.problem("lemon", [{ word: "geese", colors: "-yy--" }], true) === "The guess must have 2 Es.");
}

{
  const states = HW.letterStates([{ word: "crate", colors: "-y--g" }, { word: "rider", colors: "g----" }]);
  check("the keyboard keeps each letter's best color", states.r === "g" && states.c === "-" && states.e === "g" && states.d === "-");
}

{
  const fine = HW.normalizeGame({ pool: "any", hard: true, rows: [{ word: "CRATE", colors: "-----" }] });
  check("a save loads, lowercased", fine.pool === "any" && fine.hard && fine.rows[0].word === "crate");
  check("garbage loads as a new game", HW.normalizeGame("nope").rows.length === 0 && HW.normalizeGame({ rows: "x", over: 5, pool: "?" }).pool === "wordle");
  const broken = HW.normalizeGame({ rows: [{ word: "crate", colors: "-----" }, { word: "crate", colors: "ggggg" }, { word: "sloth", colors: "-----" }] });
  check("rows that can't both be true are cut off", broken.rows.length === 1, broken.rows);
  const bad = HW.normalizeGame({ rows: [{ word: "crate", colors: "-----" }, { word: "xx", colors: "-" }] });
  check("a bad row ends the game there", bad.rows.length === 1);
  const won = HW.normalizeGame({ rows: [{ word: "crate", colors: "ggggg" }] });
  check("a save ending in all green is a win", won.over === "won");
  check("giving up needs a word that fits", HW.normalizeGame({ rows: [{ word: "crate", colors: "-----" }], over: "gave-up", secret: "crate" }).over === null);
  const secret = HW.reveal("wordle", [{ word: "crate", colors: "-----" }]);
  check("the word shown on giving up fits every row", fitting("wordle", [{ word: "crate", colors: "-----" }]).includes(secret));
  check("and loads back", HW.normalizeGame({ rows: [{ word: "crate", colors: "-----" }], over: "gave-up", secret }).secret === secret);
}

check("HLCodes.colors is the one it uses", HW.colorsOf("speed", "abide") === HLCodes.colors("speed", "abide").map((c) => ({ green: "g", yellow: "y", gray: "-" })[c]).join(""));

done();
