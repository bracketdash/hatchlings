// Shuffling is shared: logic/random.js.
const { shuffle } = typeof HLRandom !== "undefined" ? HLRandom : require("../../logic/random.js");

let moveDelay = 300;

function getMoves(board) {
  const moves = [];
  const rows = board.length;
  const cols = board[0].length;
  for (let r1 = 0; r1 < rows; r1++) {
    for (let c1 = 0; c1 < cols; c1++) {
      const color = board[r1][c1];
      if (color === "e") {
        continue;
      }
      for (let r2 = r1; r2 < rows; r2++) {
        for (let c2 = r2 === r1 ? c1 + 1 : 0; c2 < cols; c2++) {
          if (board[r2][c2] !== color) {
            continue;
          }
          let blocked = false;
          for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
            for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
              if ((r === r1 && c === c1) || (r === r2 && c === c2)) {
                continue;
              }
              if (board[r][c] !== "e") {
                blocked = true;
                break;
              }
            }
            if (blocked) {
              break;
            }
          }
          if (!blocked) {
            moves.push([
              [r1, c1],
              [r2, c2],
            ]);
          }
        }
      }
    }
  }
  return moves;
}

// Sixteen pegs of each color, shuffled, so every color pairs up and a clear board is possible.
function newBoard(random = Math.random) {
  const pegs = shuffle(["r", "g", "b", "y"].flatMap((color) => new Array(16).fill(color)), random);
  return new Array(8).fill(null).map((_, r) => pegs.slice(r * 8, r * 8 + 8));
}

// Only the speed is saved. A run can't be picked up again: it's the board plus
// every move still untried on the way back to the deal, and a new deal is the point.
const STORAGE_KEY = "boxoff";

function init() {
  const speed = document.querySelector(".speed select");
  const saved = HLStore.read(STORAGE_KEY);
  // A speed the list no longer has is left as it is (Fast).
  if (saved && [...speed.options].some((o) => o.value === String(saved.speed))) {
    speed.value = String(saved.speed);
  }
  moveDelay = Number(speed.value);
  speed.addEventListener("change", (event) => {
    moveDelay = Number(event.target.value);
    HLStore.write(STORAGE_KEY, { speed: moveDelay }); // private mode: carry on
  });
  const board = newBoard();
  loop(board, { board, score: 0 }, []);
}

function loop(board, best, history) {
  updateDOM(board);
  const empties = board.flat().filter((cell) => cell === "e").length;
  if (empties === 64) {
    document.querySelector(".so-far").innerHTML = "WINNING!";
    document.querySelector(".best-score").classList.add("is-done");
    return;
  }
  if (empties > best.score) {
    best = { board, score: empties };
    document.querySelector(".so-far").innerHTML = empties;
  }
  let newBoard = board.map((row) => row.slice());
  let moves = getMoves(board);
  let i = 0;
  if (!moves.length) {
    while (history.length) {
      const prev = history.pop();
      if (prev.i + 1 < prev.moves.length) {
        i = prev.i + 1;
        board = prev.board.map((row) => row.slice());
        moves = prev.moves;
        history.push({ board, moves, i });
        newBoard = board.map((row) => row.slice());
        break;
      }
    }
    if (!moves.length || !moves[i]) {
      updateDOM(best.board);
      document.querySelector(".best-score").innerHTML =
        `No moves left to try. Best score: <span class="so-far">${best.score}</span> of 64`;
      return;
    }
  } else {
    history.push({ board, moves, i });
  }
  newBoard[moves[i][0][0]][moves[i][0][1]] = "e";
  newBoard[moves[i][1][0]][moves[i][1][1]] = "e";
  setTimeout(() => {
    loop(newBoard, best, history);
  }, moveDelay);
}

function updateDOM(state) {
  let html = "";
  state.forEach((row) => {
    html += '<div class="row">';
    row.forEach((cell) => {
      html += `<div class="cell ${cell}"></div>`;
    });
    html += "</div>";
  });
  document.querySelector(".board").innerHTML = html;
}

if (typeof document !== "undefined" && document.querySelector(".board")) {
  init();
}
if (typeof module !== "undefined") {
  module.exports = { getMoves, newBoard };
}
