const board = document.querySelectorAll(".board .row");
const pool = document.querySelectorAll(".pool .row");

/** "Big lime hollow circle", for a piece's code. */
const pieceName = (code) =>
  `${code[0] === "l" ? "Little" : "Big"} ${code[1] === "l" ? "lime" : "orange"} ${code[2] === "s" ? "solid" : "hollow"} ${code[3] === "s" ? "square" : "circle"}`;

const allPieces = [
  ["llhs", "llsc", "lohs", "losc"],
  ["llss", "llhc", "loss", "lohc"],
  ["blhs", "blsc", "bohs", "bosc"],
  ["blss", "blhc", "boss", "bohc"],
];

// Four in a row, column or diagonal that share at least one trait.
function hasQuarto(board) {
  const numRows = board.length;
  const numCols = board[0].length;
  const groupSize = 4;
  const checkPositions = (positions) => {
    const cells = positions.map(([r, c]) => board[r][c]);
    if (cells.some((cell) => cell === "e")) return false;
    for (let pos = 0; pos < cells[0].length; pos++) {
      const letter = cells[0][pos];
      if (cells.every((cell) => cell[pos] === letter)) {
        return true;
      }
    }
    return false;
  };
  for (let i = 0; i < numRows; i++) {
    for (let j = 0; j <= numCols - groupSize; j++) {
      const positions = Array.from({ length: groupSize }, (_, k) => [
        i,
        j + k,
      ]);
      if (checkPositions(positions)) return true;
    }
  }
  for (let j = 0; j < numCols; j++) {
    for (let i = 0; i <= numRows - groupSize; i++) {
      const positions = Array.from({ length: groupSize }, (_, k) => [
        i + k,
        j,
      ]);
      if (checkPositions(positions)) return true;
    }
  }
  for (let i = 0; i <= numRows - groupSize; i++) {
    for (let j = 0; j <= numCols - groupSize; j++) {
      const positions = Array.from({ length: groupSize }, (_, k) => [
        i + k,
        j + k,
      ]);
      if (checkPositions(positions)) return true;
    }
  }
  for (let i = 0; i <= numRows - groupSize; i++) {
    for (let j = groupSize - 1; j < numCols; j++) {
      const positions = Array.from({ length: groupSize }, (_, k) => [
        i + k,
        j - k,
      ]);
      if (checkPositions(positions)) return true;
    }
  }
  return false;
}

// Who decides the next step: player one gives the first piece, player two places it and
// gives the next, and so on. The board alone says whose step it is.
function playerFor(state) {
  const placed = state.board.flat().filter((cell) => cell !== "e").length;
  const giver = placed % 2 === 0 ? 1 : 2;
  return state.selectedPiece ? (giver === 1 ? 2 : 1) : giver;
}

/** A saved step that makes sense: a 4 × 4 board of real pieces, each used once, and a piece to place that isn't on it. */
function validStep({ state: s }) {
  if (!s || !Array.isArray(s.board) || s.board.length !== 4) return false;
  if (!s.board.every((row) => Array.isArray(row) && row.length === 4)) return false;
  const placed = s.board.flat().filter((c) => c !== "e");
  if (!placed.every((c) => allPieces.flat().includes(c)) || new Set(placed).size !== placed.length) return false;
  if (s.selectedPiece === null || s.selectedPiece === undefined) return true;
  const [r, c] = Array.isArray(s.selectedPiece) ? s.selectedPiece : [];
  return Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < 4 && c >= 0 && c < 4 && !placed.includes(allPieces[r][c]);
}

new MinnieMax({
  el: document.querySelector(".minniemax"),
  localStorageKey: "quartohelper",
  isValidState: validStep, // a save from an older or broken copy: keep the steps that make sense
  initialState: {
    board: [
      ["e", "e", "e", "e"],
      ["e", "e", "e", "e"],
      ["e", "e", "e", "e"],
      ["e", "e", "e", "e"],
    ],
    selectedPiece: null,
  },
  getMoves: ({ state }) => {
    const boardMoves = [];
    const usedPieces = [];
    state.board.forEach((row, r) => {
      row.forEach((cell, c) => {
        if (cell === "e") {
          boardMoves.push(["board", r, c]);
        } else {
          usedPieces.push(cell);
        }
      });
    });
    if (state.selectedPiece) {
      return boardMoves;
    }
    const poolMoves = [];
    allPieces.forEach((row, r) => {
      row.forEach((cell, c) => {
        if (!usedPieces.includes(cell)) {
          poolMoves.push(["pool", r, c]);
        }
      });
    });
    return poolMoves;
  },
  getNextState: ({ state, player, move }) => {
    const [type, r, c] = move;
    const nextState = {
      board: state.board.map((row) => row.slice()),
      selectedPiece: type === "board" ? null : [r, c],
    };
    if (type === "board") {
      nextState.board[r][c] =
        allPieces[state.selectedPiece[0]][state.selectedPiece[1]];
    }
    // Whoever gives a piece hands the turn over: the other player places it, then gives one back.
    return {
      state: nextState,
      player: type === "pool" ? (player === 1 ? 2 : 1) : player,
    };
  },
  // The player who places the piece that makes a Quarto wins; sooner wins score higher.
  getStateScore: ({ state, player, movesRemaining, lastPlayer }) => {
    if (!hasQuarto(state.board)) return 0;
    const score = 1 + movesRemaining;
    return player === lastPlayer ? score : -score;
  },
  getStateKey: ({ state, player }) => state.board.flat().join("") + (state.selectedPiece || "") + player,
  // Over when someone makes a line of four sharing a trait, or the board fills (a draw).
  isGameOver: ({ state }) =>
    hasQuarto(state.board) || state.board.every((row) => row.every((cell) => cell !== "e")),
  onChange: ({ minnie }) => {
    const { state, player } = minnie.getState();
    const usedPieces = [];
    const over = minnie.isGameOver({ state });
    const containerClassList = document.querySelector(".container").classList;
    containerClassList.remove("mode-selecting", "mode-placing");
    containerClassList.add(
      `mode-${state.selectedPiece ? "placing" : "selecting"}`
    );
    containerClassList.toggle("mode-over", over);
    // The player who placed the last piece is still the one to move: they made the Quarto.
    document.querySelector(".step-over").textContent = !over ? "" : hasQuarto(state.board) ? `Player ${player} wins!` : "It's a draw.";
    state.board.forEach((row, r) => {
      const boardCells = Array.from(board[r].children);
      row.forEach((cell, c) => {
        const classList = boardCells[c].classList;
        classList.remove(
          "big",
          "circle",
          "empty",
          "hollow",
          "lime",
          "little",
          "orange",
          "solid",
          "square"
        );
        boardCells[c].setAttribute("aria-label", `${cell === "e" ? "Empty" : pieceName(cell)}, row ${r + 1}, column ${c + 1}`);
        if (cell === "e") {
          classList.add("empty");
        } else {
          classList.add(
            cell[0] === "l" ? "little" : "big",
            cell[1] === "l" ? "lime" : "orange",
            cell[2] === "s" ? "solid" : "hollow",
            cell[3] === "s" ? "square" : "circle"
          );
          usedPieces.push(cell);
        }
      });
    });
    pool.forEach((row, r) => {
      Array.from(row.children).forEach((cell, c) => {
        const classList = cell.classList;
        classList.remove(
          "big",
          "circle",
          "empty",
          "hollow",
          "lime",
          "little",
          "orange",
          "selected",
          "solid",
          "square"
        );
        const pieceCode = allPieces[r][c];
        // A piece on the board leaves an empty spot that can't be picked; the keyboard skips it.
        // Once the game is over, no piece can be picked.
        cell.disabled = usedPieces.includes(pieceCode) || over;
        cell.setAttribute("aria-label", pieceName(pieceCode));
        cell.setAttribute("aria-pressed", String(!!state.selectedPiece && state.selectedPiece[0] === r && state.selectedPiece[1] === c));
        if (usedPieces.includes(pieceCode)) {
          classList.add("empty");
        } else {
          classList.add(
            pieceCode[0] === "l" ? "little" : "big",
            pieceCode[1] === "l" ? "lime" : "orange",
            pieceCode[2] === "s" ? "solid" : "hollow",
            pieceCode[3] === "s" ? "square" : "circle"
          );
        }
        if (
          state.selectedPiece &&
          state.selectedPiece[0] === r &&
          state.selectedPiece[1] === c
        ) {
          classList.add("selected");
        }
      });
    });
    document
      .querySelectorAll(".suggested")
      .forEach((el) => el.classList.remove("suggested"));
    containerClassList.toggle("no-advice", !minnie.shouldShowBestMove()); // "Highlight best move" is off, or MinnieMax is to move
    containerClassList.toggle("ai-turn", minnie.isAiTurn());
    // Playing both sides, MinnieMax gives and places pieces for itself.
    const watching = minnie.aiPlayer === 3;
    document.querySelector(".step-ai").textContent = state.selectedPiece
      ? (watching ? "MinnieMax is placing the piece it was given…" : "MinnieMax is placing the piece you gave it…")
      : (watching ? "MinnieMax is choosing a piece to give…" : "MinnieMax is choosing a piece to give you…");
    if (!minnie.shouldShowBestMove()) return; // "Highlight best move" is off, or MinnieMax is to move
    minnie.getScoredMoves().then((scoredMoves) => {
      // null: the board changed while it was waiting to think. []: the game is over.
      if (!scoredMoves || !scoredMoves.length) {
        return;
      }
      const [type, r, c] = scoredMoves[0].move;
      if (type === "board") {
        board[r].children[c].classList.add("suggested");
      } else {
        pool[r].children[c].classList.add("suggested");
      }
    });
  },
  onReady: ({ minnie }) => {
    // Games saved by older versions named the giver for both steps of a turn: the board says who it is.
    minnie.history = minnie.history.map(({ state }) => ({ state: { ...state, selectedPiece: state.selectedPiece || null }, player: playerFor(state) }));
    board.forEach((row, r) => {
      Array.from(row.children).forEach((cell, c) => {
        cell.addEventListener("click", () => {
          const { state, player } = minnie.getState();
          if (
            !state.selectedPiece ||
            state.board[r][c] !== "e" ||
            minnie.isGameOver({ state }) ||
            minnie.isAiTurn() // MinnieMax is playing this step itself
          ) {
            return;
          }
          const { state: nextState, player: nextPlayer } = minnie.getNextState({
            state,
            player,
            move: ["board", r, c],
          });
          minnie.pushState(nextState, nextPlayer); // redraws through onChange
        });
      });
    });
    pool.forEach((row, r) => {
      Array.from(row.children).forEach((cell, c) => {
        cell.addEventListener("click", () => {
          const { state, player } = minnie.getState();
          const onBoard = state.board.some((row) => row.includes(allPieces[r][c]));
          if (onBoard || minnie.isGameOver({ state }) || minnie.isAiTurn()) {
            return;
          }
          // Playing against MinnieMax, the piece it gave you is yours to place, not to swap.
          if (state.selectedPiece && minnie.aiPlayer) return;
          if (state.selectedPiece && state.selectedPiece[0] === r && state.selectedPiece[1] === c) return; // already this one
          // A piece is already picked: this changes which one, and it's still the same player's turn.
          const { state: nextState, player: nextPlayer } = state.selectedPiece
            ? { state: { ...state, selectedPiece: [r, c] }, player }
            : minnie.getNextState({ state, player, move: ["pool", r, c] });
          minnie.pushState(nextState, nextPlayer); // redraws through onChange
        });
      });
    });
  },
});
