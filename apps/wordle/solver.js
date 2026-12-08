function decompress(compressed) {
  const words = [];
  const places = compressed
    .split(";")
    .map((place) =>
      place
        .match(/([a-z])([0-9]+)?/g)
        .map((match) => [
          match[0],
          match.length > 1 ? parseInt(match.slice(1)) : 1,
        ])
    );
  const counts = [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ];
  places[0].forEach(([char, num]) => {
    for (let a = 0; a < num; a++) {
      let word = char;
      for (let b = 1; b < 5; b++) {
        word += places[b][counts[b][0]][0];
        counts[b][1]++;
        if (counts[b][1] >= places[b][counts[b][0]][1]) {
          counts[b][1] = 0;
          counts[b][0]++;
        }
      }
      words.push(word);
    }
  });
  return words.map((w) => w.split("").reverse().join(""));
}

const words = decompress(compressed);

// The colours Wordle shows for `guess` when the answer is `answer`. Greens are
// marked first; each other letter turns yellow only while the answer still has
// an unclaimed copy of it, so repeated letters come out the way the game does them.
function feedback(guess, answer) {
  const colors = new Array(5).fill("gray");
  const unclaimed = {};
  for (let i = 0; i < 5; i++) {
    if (guess[i] === answer[i]) {
      colors[i] = "green";
    } else {
      unclaimed[answer[i]] = (unclaimed[answer[i]] || 0) + 1;
    }
  }
  for (let i = 0; i < 5; i++) {
    if (colors[i] !== "green" && unclaimed[guess[i]] > 0) {
      colors[i] = "yellow";
      unclaimed[guess[i]]--;
    }
  }
  return colors;
}

// A word could still be the answer if every guess so far would have got
// exactly the colours the game gave it.
function fitsHistory(word, history) {
  return history.every(([guess, colors]) =>
    feedback(guess, word).every((color, i) => color === colors[i])
  );
}

function getEmptySlots(green) {
  let emptySlots = [];
  let index;
  let start = 0;
  while ((index = green.indexOf(".", start)) > -1) {
    emptySlots.push(index);
    start = index + 1;
  }
  return emptySlots;
}

function getFrequencyDist(wordset) {
  const alpha = "abcdefghijklmnopqrstuvwxyz".split("");
  const freqs = {};
  Array.from(Array(5).keys()).forEach((osition) => {
    freqs[`p${osition}`] = alpha.reduce((o, l) => {
      o[l] = 0;
      return o;
    }, {});
  });
  wordset.forEach((word) => {
    Array.from(Array(5).keys()).forEach((osition) => {
      freqs[`p${osition}`][word[osition]]++;
    });
  });
  Array.from(Array(5).keys()).forEach((osition) => {
    freqs[`p${osition}`] = Object.keys(freqs[`p${osition}`]).map((letter) => [
      letter,
      freqs[`p${osition}`][letter],
    ]);
    freqs[`p${osition}`].sort((a, b) =>
      a[1] > b[1] ? -1 : a[1] < b[1] ? 1 : 0
    );
  });
  return freqs;
}

function filteredByCommonLetter(wordset, posFreqs, pos) {
  if (wordset.length === 1) {
    return wordset;
  }
  const letter = posFreqs.shift()[0];
  const attempt = wordset.filter((w) => w[pos] === letter);
  return attempt.length
    ? attempt
    : filteredByCommonLetter(wordset, posFreqs, pos);
}

// The letters already pinned in place, with "." for each open spot.
function greensFromHistory(history) {
  const green = ".....".split("");
  history.forEach(([guess, colors]) => {
    colors.forEach((color, i) => {
      if (color === "green") {
        green[i] = guess[i];
      }
    });
  });
  return green.join("");
}

function nextBestGuess(history) {
  let results = words.filter((word) => fitsHistory(word, history));
  if (!results.length) {
    return false;
  }
  const freqs = getFrequencyDist(results);
  const emptySlots = getEmptySlots(greensFromHistory(history));
  emptySlots.sort((a, b) => {
    const aa = freqs[`p${a}`][0][1];
    const bb = freqs[`p${b}`][0][1];
    return aa > bb ? -1 : aa < bb ? 1 : 0;
  });
  emptySlots.forEach((osition) => {
    results = filteredByCommonLetter(results, freqs[`p${osition}`], osition);
  });
  return results[0];
}

if (typeof module !== "undefined") {
  module.exports = { feedback, fitsHistory, nextBestGuess, words };
}
