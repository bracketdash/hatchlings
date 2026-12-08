// Mastermind Helper solver checks. Run with: node tests/solver.test.js
const { nextBestGuess, calculateFeedback, generateAllPossibleCodes } = require("../solver.js");

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else {
    failed++;
    console.log("FAIL", name, detail === undefined ? "" : JSON.stringify(detail));
  }
}
const fb = (g, c) => calculateFeedback(g.split(""), c.split(""));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Scoring: red for right colour in the right place, white for right colour elsewhere.
check("all right", same(fb("abcd", "abcd"), [4, 0]));
check("all wrong", same(fb("aaaa", "bbbb"), [0, 0]));
check("all colours, wrong places", same(fb("abcd", "dcba"), [0, 4]));
check("a repeat in the guess only scores once", same(fb("aabb", "abcc"), [1, 1]));
check("a repeat in the code only scores once", same(fb("abcc", "aabb"), [1, 1]));
check("red takes priority over white", same(fb("aaab", "abbb"), [2, 0]));
check("mixed", same(fb("abcd", "abdf"), [2, 1]));

check("1296 codes", generateAllPossibleCodes(["a", "b", "c", "d", "e", "f"], 4).length === 1296);

// The first guess is a two-pair opener, as in Knuth's strategy.
const first = nextBestGuess([]);
check("opens with two pairs", first && new Set(first).size === 2 && first[0] === first[1] && first[2] === first[3], first);

// Play every 20th secret and make sure the solver always finds it, and quickly.
const all = generateAllPossibleCodes(["a", "b", "c", "d", "e", "f"], 4);
let worst = 0;
let total = 0;
let games = 0;
let lost = 0;
for (let i = 0; i < all.length; i += 20) {
  const secret = all[i];
  const board = [];
  let turns = 0;
  for (;;) {
    const guess = nextBestGuess(board);
    turns++;
    if (!guess) {
      lost++;
      break;
    }
    const [r, w] = calculateFeedback(guess, secret);
    if (r === 4) break;
    board.push([...guess, r, w]);
    if (turns > 10) {
      lost++;
      break;
    }
  }
  worst = Math.max(worst, turns);
  total += turns;
  games++;
}
check("finds every sampled secret", lost === 0, lost);
check("never needs more than 6 guesses", worst <= 6, worst);
check("averages under 5 guesses", total / games < 5, (total / games).toFixed(2));

// Contradictory pins leave nothing to suggest.
check("impossible clues give no suggestion", nextBestGuess([["a", "a", "a", "a", 4, 0], ["a", "a", "a", "a", 0, 0]]) === null);

console.log(`${passed} passed, ${failed} failed (average ${(total / games).toFixed(2)} guesses, worst ${worst})`);
process.exit(failed ? 1 : 0);
