function findTriplets(board, pieces) {
  const rows = board.length;
  const cols = board[0].length;
  const matches = [];
  const directions = [
    [0, 1],
    [1, 0],
    [1, 1],
    [-1, 1],
  ];
  const isMatch = (cell) => pieces.includes(cell);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!isMatch(board[r][c])) {
        continue;
      }
      for (let [dr, dc] of directions) {
        const sequence = [[r, c, board[r][c]]];
        for (let i = 1; i < 3; i++) {
          const nr = r + dr * i;
          const nc = c + dc * i;
          if (
            nr >= 0 &&
            nr < rows &&
            nc >= 0 &&
            nc < cols &&
            isMatch(board[nr][nc])
          ) {
            sequence.push([nr, nc, board[nr][nc]]);
          } else {
            break;
          }
        }
        if (sequence.length === 3) {
          matches.push(sequence);
        }
      }
    }
  }
  return matches;
}

const PIECE_NAMES = { e: "Empty", o: "Lime kitten", O: "Lime cat", t: "Orange kitten", T: "Orange cat" };
const NAMES = { 1: "Lime", 2: "Orange" };
const DOTS = { 1: "hl-dot--lime", 2: "hl-dot--orange" };
const WIN = 10000; // getStateScore adds this for a win, so a score past it is a win MinnieMax can force
let selectedPiece = false; // the piece picked up from the pile, waiting for a square
let scores = null; // MinnieMax's scored moves for the board shown, once they're in

/** Who won: three cats in a row, or all eight cats on the bed. A boop that makes both wins for the mover. */
function winnerOf(board, player) {
  const has = (cat) => board.flat().filter((c) => c === cat).length === 8 || findTriplets(board, [cat]).length > 0;
  const lime = has("O");
  const orange = has("T");
  return lime && orange ? 3 - player : lime ? 1 : 2;
}

/** Whose turn it is (or who won), and the hint under the bed. */
function drawText(minnie) {
  const { state, player } = minnie.getState();
  const drawn = minnie.isDrawByRepetition(); // the same position came up a third time
  const over = minnie.isGameOver({ state }) || drawn;
  const status = document.querySelector("#status");
  status.classList.toggle("is-over", over);
  if (drawn) status.textContent = "A draw: the same position came up three times.";
  else if (over) status.textContent = `${NAMES[winnerOf(state.board, player)]} wins!`;
  else status.innerHTML = `<span class="hl-dot ${DOTS[player]}"></span>${NAMES[player]} to move`;
  document.querySelector("#hint").textContent = hintText(minnie, player, over);
}

function hintText(minnie, player, over) {
  if (over) return "Undo a move or start a new game below.";
  if (minnie.isAiTurn()) return `MinnieMax is choosing ${NAMES[player]}'s move…`;
  if (selectedPiece) return "Now tap an empty square to put it there.";
  if (!minnie.shouldShowBestMove()) return "Your move: tap a kitten or cat from your pile, then a square.";
  if (!scores) return "Thinking…";
  if (!scores.length) return "";
  const { score, depth } = scores[0];
  if (score >= WIN) return `${NAMES[player]} can force a win: the ringed piece on the ringed square.`;
  if (score <= -WIN) return `${NAMES[3 - player]} can force a win from here. The ringed move holds out longest.`;
  return `Best move, looking ${depth} moves ahead: the ringed piece on the ringed square.`;
}

/** A saved step that makes sense: a 6 × 6 board of known pieces, and four piece counts. */
const validStep = ({ state }) =>
  !!state && Array.isArray(state.board) && state.board.length === 6 &&
  state.board.every((row) => Array.isArray(row) && row.length === 6 && row.every((c) => ["e", "o", "O", "t", "T"].includes(c))) &&
  Array.isArray(state.pieces) && state.pieces.length === 4 && state.pieces.every((n) => Number.isInteger(n) && n >= 0 && n <= 8);

new MinnieMax({
  el: document.querySelector(".minniemax"),
  localStorageKey: "boophelper",
  isValidState: validStep, // a save from an older or broken copy: keep the steps that make sense
  getStateKey: ({ state, player }) => state.board.flat().join("") + state.pieces.join() + player,
  initialState: {
    board: [
      ["e", "e", "e", "e", "e", "e"],
      ["e", "e", "e", "e", "e", "e"],
      ["e", "e", "e", "e", "e", "e"],
      ["e", "e", "e", "e", "e", "e"],
      ["e", "e", "e", "e", "e", "e"],
      ["e", "e", "e", "e", "e", "e"],
    ],
    pieces: [8, 0, 8, 0],
  },
  getMoves: ({ state, player }) => {
    const moves = [];
    const pieces = [];
    const isPlayerOne = player === 1;
    if (state.pieces[isPlayerOne ? 0 : 2] > 0) {
      pieces.push(isPlayerOne ? "o" : "t");
    }
    if (state.pieces[isPlayerOne ? 1 : 3] > 0) {
      pieces.push(isPlayerOne ? "O" : "T");
    }
    if (pieces.length) {
      pieces.forEach((piece) => {
        state.board.forEach((row, rowIndex) => {
          row.forEach((cell, cellIndex) => {
            if (cell === "e") {
              moves.push([rowIndex, cellIndex, piece]);
            }
          });
        });
      });
    }
    return moves;
  },
  getNextState: ({ state, player, move }) => {
    const next = {
      board: state.board.map((row) => row.slice()),
      pieces: state.pieces.slice(),
    };
    const pieceMap = ["o", "O", "t", "T"];
    next.pieces[pieceMap.indexOf(move[2])]--;
    next.board[move[0]][move[1]] = move[2];
    const pushedCells = [
      [-1, -1],
      [-1, 0],
      [-1, 1],
      [0, -1],
      [0, 1],
      [1, -1],
      [1, 0],
      [1, 1],
    ];
    pushedCells.forEach(([rowDelta, cellDelta]) => {
      const startingRow = move[0] + rowDelta;
      const startingCell = move[1] + cellDelta;
      if (
        startingRow < 0 ||
        startingRow > 5 ||
        startingCell < 0 ||
        startingCell > 5
      ) {
        return;
      }
      const targetCell = next.board[startingRow][startingCell];
      if (
        targetCell === "e" ||
        !(
          move[2] === "O" ||
          move[2] === "T" ||
          targetCell === "o" ||
          targetCell === "t"
        )
      ) {
        return;
      }
      const endingRow = startingRow + rowDelta;
      const endingCell = startingCell + cellDelta;
      if (endingRow < 0 || endingRow > 5 || endingCell < 0 || endingCell > 5) {
        next.board[startingRow][startingCell] = "e";
        next.pieces[pieceMap.indexOf(targetCell)]++;
      } else if (next.board[endingRow][endingCell] === "e") {
        next.board[startingRow][startingCell] = "e";
        next.board[endingRow][endingCell] = targetCell;
      }
    });
    const nextPlayer = player === 1 ? 2 : 1;
    // Three cats in a row wins, so nothing graduates; isGameOver ends the game.
    if (findTriplets(next.board, ["O"]).length || findTriplets(next.board, ["T"]).length) {
      return { state: next, player: nextPlayer };
    }
    // Any other line of three graduates: kittens come back as cats, cats come
    // back as cats. Each player's line graduates, even one an opponent's boop made.
    // (With more than one line to pick from, the helper takes the first.)
    [
      ["o", "O"],
      ["t", "T"],
    ].forEach((mine) => {
      const triplets = findTriplets(next.board, mine);
      if (triplets.length) {
        triplets[0].forEach(([r, c, p]) => {
          next.board[r][c] = "e";
          next.pieces[pieceMap.indexOf(p.toUpperCase())]++;
        });
      }
    });
    // All eight pieces on the bed and none in hand: at the start of their
    // turn, the player graduates one kitten (the first one found).
    const handIndex = nextPlayer === 1 ? 0 : 2;
    if (next.pieces[handIndex] + next.pieces[handIndex + 1] === 0) {
      const kitten = nextPlayer === 1 ? "o" : "t";
      const row = next.board.findIndex((cells) => cells.includes(kitten));
      if (row > -1) {
        next.board[row][next.board[row].indexOf(kitten)] = "e";
        next.pieces[handIndex + 1]++;
      }
    }
    return { state: next, player: nextPlayer };
  },
  getStateScore: ({ state, player, movesRemaining }) => {
    const isPlayerOne = player === 1;
    const myLittle = isPlayerOne ? "o" : "t";
    const myBig = isPlayerOne ? "O" : "T";
    let numLittlesOnBoard = 0;
    let numBigsOnBoard = 0;
    state.board.forEach((row) => {
      row.forEach((cell) => {
        if (cell === myLittle) {
          numLittlesOnBoard++;
        } else if (cell === myBig) {
          numBigsOnBoard++;
        }
      });
    });
    let points =
      state.pieces[isPlayerOne ? 1 : 3] * 2 +
      numLittlesOnBoard +
      numBigsOnBoard * 3;
    if (
      numBigsOnBoard === 8 ||
      (numBigsOnBoard > 2 && findTriplets(state.board, [myBig]).length)
    ) {
      points += 10000 + movesRemaining;
    }
    if (findTriplets(state.board, [myBig === "O" ? "T" : "O"]).length) {
      points -= 10000 + movesRemaining;
    }
    return points;
  },
  isGameOver: ({ state }) => {
    let numOs = 0;
    let numTs = 0;
    state.board.forEach((row) => {
      row.forEach((cell) => {
        if (cell === "O") {
          numOs++;
        } else if (cell === "T") {
          numTs++;
        }
      });
    });
    if (numOs === 8 || numTs === 8) {
      return true;
    } else if (
      (numOs > 2 && findTriplets(state.board, ["O"]).length) ||
      (numTs > 2 && findTriplets(state.board, ["T"]).length)
    ) {
      return true;
    }
    return false;
  },
  onChange: ({ minnie }) => {
    const { state, player } = minnie.getState();
    selectedPiece = false; // the pile is redrawn, so a picked-up piece goes back
    document.querySelector(".container").classList.remove("piece-selected");
    const rows = document.querySelectorAll(".row");
    state.board.forEach((row, rowIndex) => {
      row.forEach((cell, cellIndex) => {
        const square = rows[rowIndex].children[cellIndex];
        square.setAttribute("aria-label", `${PIECE_NAMES[cell]}, row ${rowIndex + 1}, column ${cellIndex + 1}`);
        const classes = square.classList;
        classes.remove("empty", "little", "big", "one", "two", "suggested");
        switch (cell) {
          case "e":
            classes.add("empty");
            break;
          case "o":
            classes.add("little", "one");
            break;
          case "t":
            classes.add("little", "two");
            break;
          case "O":
            classes.add("big", "one");
            break;
          case "T":
            classes.add("big", "two");
            break;
        }
      });
    });
    const pieces = document.querySelector(".pieces");
    [0, 1].forEach((playerIndex) => {
      Array.from(pieces.children[playerIndex].children).forEach(
        (piece, pieceIndex) => {
          const classes = piece.classList;
          classes.remove("little", "big", "selected", "suggested");
          const littles = state.pieces[2 * playerIndex];
          if (littles > pieceIndex) {
            classes.add("little");
          } else if (littles + state.pieces[2 * playerIndex + 1] > pieceIndex) {
            classes.add("big");
          }
          // An empty place in the pile: nothing to pick, so the keyboard skips it.
          piece.disabled = !classes.contains("little") && !classes.contains("big");
          piece.setAttribute("aria-label", piece.disabled ? "" : PIECE_NAMES[(playerIndex ? "t" : "o")[classes.contains("big") ? "toUpperCase" : "toLowerCase"]()]);
        }
      );
    });
    document.querySelector(".container").classList.toggle("ai-turn", minnie.isAiTurn());
    scores = null;
    drawText(minnie);
    if (!minnie.shouldShowBestMove()) return; // "Highlight best move" is off, or MinnieMax is to move
    minnie.getScoredMoves().then((scoredMoves) => {
      // null: the board changed while it was waiting to think. []: the game is over.
      if (!scoredMoves) {
        return;
      }
      scores = scoredMoves;
      drawText(minnie);
      if (!scoredMoves.length) {
        return;
      }
      const [ri, ci, piece] = scoredMoves[0].move;
      rows[ri].children[ci].classList.add("suggested");
      document
        .querySelector(
          `.pieces > div:nth-child(${player}) .${
            piece === "O" || piece === "T" ? "big" : "little"
          }`
        )
        .classList.add("suggested");
    });
  },
  onReady: ({ minnie }) => {
    document.querySelectorAll(".row").forEach((row, ri) => {
      Array.from(row.children).forEach((cell, ci) => {
        cell.addEventListener("click", () => {
          if (!selectedPiece || !cell.classList.contains("empty")) {
            return;
          }
          const { state, player } = minnie.getState();
          if (minnie.isGameOver({ state }) || minnie.isDrawByRepetition()) {
            return;
          }
          const { state: nextState, player: nextPlayer } = minnie.getNextState({
            state,
            player,
            move: [ri, ci, selectedPiece],
          });
          minnie.pushState(nextState, nextPlayer); // redraws through onChange
        });
      });
    });
    document.querySelectorAll(".pieces > div").forEach((hand, playerIndex) => {
      hand.querySelectorAll("button").forEach((piece) => {
        piece.addEventListener("click", ({ target }) => {
          const classes = target.classList;
          if (!classes.contains("big") && !classes.contains("little")) {
            return;
          }
          // Only the player whose turn it is can pick up a piece, not while MinnieMax plays its own,
          // and not once the game is a draw.
          if (playerIndex !== minnie.getState().player - 1 || minnie.isAiTurn() || minnie.isDrawByRepetition()) {
            return;
          }
          if (selectedPiece) {
            document.querySelector(".selected").classList.remove("selected");
          } else {
            document
              .querySelector(".container")
              .classList.add("piece-selected");
          }
          if (classes.contains("little")) {
            selectedPiece = playerIndex ? "t" : "o";
          } else {
            selectedPiece = playerIndex ? "T" : "O";
          }
          target.classList.add("selected");
          drawText(minnie);
        });
      });
    });
  },
});
