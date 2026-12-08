const chars = "abcdef";
const possibleSolutions = [];
for (let i = 0; i < 6; i++) {
  for (let j = 0; j < 6; j++) {
    for (let k = 0; k < 6; k++) {
      for (let l = 0; l < 6; l++) {
        possibleSolutions.push(chars[i] + chars[j] + chars[k] + chars[l]);
      }
    }
  }
}

const allPegCombos = [
  [0, 0],
  [0, 1],
  [0, 2],
  [0, 3],
  [0, 4],
  [1, 0],
  [1, 1],
  [1, 2],
  [1, 3],
  [2, 0],
  [2, 1],
  [2, 2],
  [3, 0],
  [3, 1],
  [4, 0],
];

// A code could be the secret only if every guess so far would have scored
// exactly the pins it was given.
function fitsClues(history, combo) {
  return history.every(([prevCombo, reds, whites]) => {
    const [r, w] = calculatePegs(prevCombo, combo);
    return r === reds && w === whites;
  });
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

function calculatePegs(guess, solution) {
  let redPegs = 0;
  let whitePegs = 0;
  const guessChars = guess.split("");
  const solutionChars = solution.split("");
  const guessRemaining = [];
  const solutionRemaining = [];
  for (let i = 0; i < 4; i++) {
    if (guessChars[i] === solutionChars[i]) {
      redPegs++;
    } else {
      guessRemaining.push(guessChars[i]);
      solutionRemaining.push(solutionChars[i]);
    }
  }
  for (const guessChar of guessRemaining) {
    const index = solutionRemaining.indexOf(guessChar);
    if (index !== -1) {
      whitePegs++;
      solutionRemaining.splice(index, 1);
    }
  }
  return [redPegs, whitePegs];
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
