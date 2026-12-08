// Yhatzee Companion scoring checks, against the standard Yahtzee score card.
// Run with: node tests/scoring.test.js
const { pointCombos, getCombos, getSuggestion, isJoker } = require("../companion.js");

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else {
    failed++;
    console.log("FAIL", name, detail === undefined ? "" : JSON.stringify(detail));
  }
}
const index = (name) => pointCombos.findIndex((c) => c.name === name);
const score = (dice, name, used = []) => {
  const joker = isJoker(dice, used);
  return pointCombos[index(name)].getPoints([...dice].sort(), joker);
};

check("thirteen boxes", pointCombos.length === 13);

// Upper section: the total of that number.
check("aces", score([1, 1, 3, 1, 6], "Aces") === 3);
check("sixes", score([6, 6, 6, 2, 6], "Sixes") === 24);
check("fives with none", score([1, 2, 3, 4, 6], "Fives") === 0);

// Of a kind: the total of all five dice.
check("three of a kind", score([3, 3, 3, 5, 6], "3 of a Kind") === 20);
check("four counts as three", score([2, 2, 2, 2, 6], "3 of a Kind") === 14);
check("four of a kind", score([5, 5, 5, 5, 1], "4 of a Kind") === 21);
check("three isn't four", score([5, 5, 5, 4, 1], "4 of a Kind") === 0);
check("Yahtzee counts as four of a kind", score([4, 4, 4, 4, 4], "4 of a Kind") === 20);

// Fixed scores.
check("full house is 25", score([2, 2, 3, 3, 3], "Full House") === 25);
check("two pairs aren't a full house", score([2, 2, 3, 3, 4], "Full House") === 0);
check("small straight is 30", score([1, 2, 3, 4, 6], "Small Straight") === 30);
check("small straight with a repeat", score([1, 2, 2, 3, 4], "Small Straight") === 30);
check("small straight in any order", score([6, 4, 3, 5, 3], "Small Straight") === 30);
check("large straight counts as small", score([2, 3, 4, 5, 6], "Small Straight") === 30);
check("large straight is 40", score([5, 1, 3, 2, 4], "Large Straight") === 40);
check("four in a row isn't large", score([1, 2, 3, 4, 4], "Large Straight") === 0);
check("1 2 3 5 6 isn't a straight", score([1, 2, 3, 5, 6], "Small Straight") === 0);
check("Yahtzee is 50", score([6, 6, 6, 6, 6], "YAHTZEE") === 50);
check("chance is the total", score([1, 3, 4, 6, 6], "Chance") === 20);

// Maximums shown in the table.
const max = (name) => pointCombos[index(name)].max;
check("table maximums", max("Full House") === 25 && max("Small Straight") === 30 && max("Large Straight") === 40 && max("YAHTZEE") === 50 && max("Chance") === 30 && max("Sixes") === 30);

// Joker rule: a second Yahtzee with its upper box filled scores as a full house or straight.
const yahtzeeAndFours = [index("YAHTZEE"), index("Fours")];
check("no joker while the Yahtzee box is open", score([4, 4, 4, 4, 4], "Full House") === 0);
check("no joker while its upper box is open", score([4, 4, 4, 4, 4], "Full House", [index("YAHTZEE")]) === 0);
check("joker full house", score([4, 4, 4, 4, 4], "Full House", yahtzeeAndFours) === 25);
check("joker small straight", score([4, 4, 4, 4, 4], "Small Straight", yahtzeeAndFours) === 30);
check("joker large straight", score([4, 4, 4, 4, 4], "Large Straight", yahtzeeAndFours) === 40);

// Suggestions.
{
  const { combos, message } = getSuggestion([3, 3, 4, 5, 6], [index("Twos")]);
  check("best combo first", combos[0].name === "Small Straight" && combos[0].points === 30, combos[0]);
  check("used combos are left out", !combos.some((c) => c.name === "Twos"));
  check("a sentence comes back", typeof message === "string" && message.length > 10);
}
{
  const everyButYahtzee = pointCombos.map((_, i) => i).filter((i) => i !== index("YAHTZEE"));
  const { combos, message } = getSuggestion([1, 2, 3, 4, 6], everyButYahtzee);
  check("nothing scoring doesn't crash", combos.length === 0 && /Reroll|zero in YAHTZEE/.test(message), message);
}
{
  const all = pointCombos.map((_, i) => i);
  const { message } = getSuggestion([1, 2, 3, 4, 6], all);
  check("all boxes used ends the game", /game is over/.test(message), message);
}
{
  const { message } = getSuggestion([6, 6, 6, 6, 6], []);
  check("takes a Yahtzee", /YAHTZEE for 50/.test(message), message);
}
{
  const combos = getCombos([1, 1, 1, 1, 2], pointCombos);
  check("combos sorted high to low", combos.every((c, i) => i === 0 || combos[i - 1].points >= c.points));
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
