// Scoring and listing codes is shared: logic/codes.js.
const Codes = typeof HLCodes !== "undefined" ? HLCodes : require("../../logic/codes.js");

const possibleSolutions = Codes.allCodes("abcdef", 4).map((code) => code.join(""));
const allPegCombos = Codes.scores(4);
const calculatePegs = Codes.score;

// A code could be the secret only if every guess so far would have scored
// exactly the pins it was given.
function fitsClues(history, combo) {
  return Codes.fits(history, combo);
}

function getPossibleSecretCodes(history) {
  const possibleSecretCodes = [];
  possibleSolutions.forEach((possibleSolution) => {
    if (fitsClues(history, possibleSolution)) {
      possibleSecretCodes.push(possibleSolution);
    }
  });
  return possibleSecretCodes.length;
}

function getFeedback(history, guess) {
  const possibleResults = [];
  // The game keeps its options open: it answers with whichever honest score
  // leaves the most secret codes still possible.
  allPegCombos.forEach(([red, white]) => {
    const possibleSecretCodes = getPossibleSecretCodes([
      ...history,
      [guess, red, white],
    ]);
    if (possibleSecretCodes) {
      possibleResults.push([red, white, possibleSecretCodes]);
    }
  });
  if (!possibleResults.length) {
    return {
      red: 4,
      white: 0,
    };
  }
  possibleResults.sort((a, b) => b[2] - a[2]);
  return {
    red: possibleResults[0][0],
    white: possibleResults[0][1],
  };
}

if (typeof module !== "undefined") {
  module.exports = { getFeedback, fitsClues, calculatePegs, getPossibleSecretCodes };
}
