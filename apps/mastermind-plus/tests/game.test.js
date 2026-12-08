// Mastermind+ checks: the computer may change its secret as you play, but its
// pins must always fit at least one real code. Run with: node tests/game.test.js
const HLRandom = require("../../../logic/random.js");
const { getFeedback, fitsClues, calculatePegs, getPossibleSecretCodes } = require("../game.js");

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else {
    failed++;
    console.log("FAIL", name, detail === undefined ? "" : JSON.stringify(detail));
  }
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

check("all right", same(calculatePegs("abcd", "abcd"), [4, 0]));
check("all colours, wrong places", same(calculatePegs("abcd", "dcba"), [0, 4]));
check("a repeat in the guess only scores once", same(calculatePegs("aabb", "abcc"), [1, 1]));
check("red takes priority over white", same(calculatePegs("aaab", "abbb"), [2, 0]));

// fitsClues is exact: before the fix, "bbaa" passed for "aabb" scored 0 red 1 white.
check("too much overlap doesn't fit", !fitsClues([["aabb", 0, 1]], "bbaa"));
check("exact overlap fits", fitsClues([["aabb", 0, 1]], "bccc"));
check("no history: all 1296 codes", getPossibleSecretCodes([]) === 1296);

// Play many games with a simple consistent guesser; the pins must always leave
// at least one code, and the guesser must always win.
const rand = HLRandom.seeded(5);
const colours = "abcdef";
let honest = true;
let won = 0;
let longest = 0;
const GAMES = 25;
for (let g = 0; g < GAMES; g++) {
  const history = [];
  let guess = Array.from({ length: 4 }, () => colours[Math.floor(rand() * 6)]).join("");
  for (let t = 1; t <= 20; t++) {
    const { red, white } = getFeedback(history, guess);
    history.push([guess, red, white]);
    const left = getPossibleSecretCodes(history);
    if (red === 4) {
      won++;
      longest = Math.max(longest, t);
      break;
    }
    if (!left) {
      honest = false;
      break;
    }
    // Next guess: the first code that still fits.
    let next = null;
    for (let i = 0; i < 1296 && !next; i++) {
      const code = [3, 2, 1, 0].map((p) => colours[Math.floor(i / 6 ** p) % 6]).join("");
      if (fitsClues(history, code)) next = code;
    }
    guess = next;
  }
}
check("pins always fit some real code", honest);
check("a careful player always wins", won === GAMES, won);
check("it does make you work for it", longest >= 5, longest);

console.log(`${passed} passed, ${failed} failed (longest game ${longest} guesses)`);
process.exit(failed ? 1 : 0);
