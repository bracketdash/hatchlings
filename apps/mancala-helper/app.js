/** A saved step that makes sense: two stores and two rows of six pits, all whole numbers. */
const count = (n) => Number.isInteger(n) && n >= 0;
const validStep = ({ state }) =>
  !!state &&
  Array.isArray(state.bigPockets) && state.bigPockets.length === 2 && state.bigPockets.every(count) &&
  Array.isArray(state.smolPockets) && state.smolPockets.length === 2 &&
  state.smolPockets.every((row) => Array.isArray(row) && row.length === 6 && row.every(count));

const NAMES = { 1: "Bottom", 2: "Top" };
let scores = null; // MinnieMax's scored moves for the board shown, once they're in

/* The way the stones go round: the top pits right to left, the top player's store,
   the bottom pits left to right, the bottom player's store. Each player skips the other's store. */
const RING = [
  [0, 5], [0, 4], [0, 3], [0, 2], [0, 1], [0, 0], ["big", 0],
  [1, 0], [1, 1], [1, 2], [1, 3], [1, 4], [1, 5], ["big", 1],
];

/** Where the last stone from this pit lands, for the player whose row is myRow. */
function landing(state, [row, col], myRow) {
  const start = RING.findIndex(([r, c]) => r === row && c === col);
  const path = [...RING.slice(start + 1), ...RING.slice(0, start + 1)].filter(([r, c]) => r !== "big" || c === myRow);
  return path[(state.smolPockets[row][col] - 1) % path.length];
}

/** What else the best move does: another turn, or a capture. */
function moveNote(minnie, state, player, move) {
  const next = minnie.getNextState({ state, player, move });
  if (minnie.isGameOver({ state: next.state })) return "";
  if (next.player === player) return " It ends in your store, so you go again.";
  const myRow = player === 1 ? 1 : 0;
  const [r, c] = landing(state, move, myRow);
  // A stone landing on your side always stays there, unless it captured the pit across.
  if (r === myRow && next.state.smolPockets[r][c] === 0) return " It lands in an empty pit of yours and takes the stones across.";
  return "";
}

/** Whose turn it is (or who won), and the hint under the board. */
function drawText(minnie) {
  const { state, player } = minnie.getState();
  const over = minnie.isGameOver({ state });
  const status = document.querySelector("#status");
  status.classList.toggle("is-over", over);
  if (over) {
    // The end: every stone is in a store, so say who won.
    const [top, bottom] = state.bigPockets;
    status.textContent =
      bottom === top ? `It's a draw, ${bottom} each.`
        : bottom > top ? `Bottom player wins, ${bottom} to ${top}.`
          : `Top player wins, ${top} to ${bottom}.`;
  } else {
    status.textContent = `${NAMES[player]} player to move`;
  }
  document.querySelector("#hint").textContent = hintText(minnie, state, player, over);
}

function hintText(minnie, state, player, over) {
  if (over) return "Undo a move or start a new game below.";
  if (minnie.isAiTurn()) return `MinnieMax is choosing the ${NAMES[player].toLowerCase()} player's move…`;
  if (minnie.aiPlayer) return "Your move: tap one of your pits to sow its stones.";
  if (!scores) return "Thinking…";
  if (!scores.length) return "";
  const { move, depth } = scores[0];
  return `Best move, looking ${depth} moves ahead: the highlighted pit.` + moveNote(minnie, state, player, move);
}

new MinnieMax({
  el: document.querySelector(".minniemax"),
  localStorageKey: "mancalahelper",
  players: { 1: "Bottom", 2: "Top" }, // so the control bar offers to play one side against MinnieMax
  movesAhead: 10,
  timeLimit: 3000, // however far ahead it's asked to look, a suggestion within 3 seconds
  isValidState: validStep, // a save from an older or broken copy: keep the steps that make sense
  getStateKey: ({ state, player }) => state.bigPockets.join() + "|" + state.smolPockets.join("|") + "|" + player,
  initialState: {
    bigPockets: [0, 0],
    smolPockets: [
      [4, 4, 4, 4, 4, 4],
      [4, 4, 4, 4, 4, 4],
    ],
  },
  getMoves: ({ state, player }) => {
    const moves = [];
    const smolPocketIndex = player === 1 ? 1 : 0;
    state.smolPockets[smolPocketIndex].forEach((value, index) => {
      if (value > 0) {
        moves.push([smolPocketIndex, index]);
      }
    });
    return moves;
  },
  getNextState: ({ state, player, move }) => {
    const bigPockets = [...state.bigPockets];
    const smolPockets = state.smolPockets.map((r) => [...r]);
    const opponentPlayer = 3 - player;
    const currentRow = player === 1 ? 1 : 0;
    const opponentRow = 1 - currentRow;
    const [row, col] = move;
    let stones = smolPockets[row][col];
    if (stones === 0) {
      return state;
    }
    smolPockets[row][col] = 0;
    const startIdx = RING.findIndex(([r, c]) => r === row && c === col);
    const rotatedRing = [
      ...RING.slice(startIdx + 1),
      ...RING.slice(0, startIdx + 1),
    ];
    let i = 0;
    while (stones > 0) {
      const [r, c] = rotatedRing[i % rotatedRing.length];
      if (r === "big" && c !== currentRow) {
        i++;
        continue;
      }
      if (r === "big") {
        bigPockets[c] = (bigPockets[c] || 0) + 1;
      } else {
        smolPockets[r][c]++;
      }
      stones--;
      i++;
    }
    const [lastR, lastC] = rotatedRing[(i - 1) % rotatedRing.length];
    if (
      lastR === currentRow &&
      smolPockets[lastR][lastC] === 1 &&
      smolPockets[opponentRow][lastC] > 0
    ) {
      const captured = smolPockets[opponentRow][lastC];
      smolPockets[opponentRow][lastC] = 0;
      smolPockets[lastR][lastC] = 0;
      bigPockets[currentRow] = (bigPockets[currentRow] || 0) + captured + 1;
    }
    // Once either side runs out of stones the game ends, and whatever is left
    // on the other side goes into that side's store.
    if (smolPockets.some((pockets) => pockets.every((n) => n === 0))) {
      smolPockets.forEach((pockets, r) => {
        bigPockets[r] += pockets.reduce((sum, n) => sum + n, 0);
        pockets.fill(0);
      });
    }
    const nextPlayer =
      lastR === "big" && lastC === currentRow ? player : opponentPlayer;
    return {
      state: { bigPockets, smolPockets },
      player: nextPlayer,
    };
  },
  getStateScore: ({ state, player }) =>
    state.bigPockets[player === 1 ? 1 : 0] - state.bigPockets[player - 1],
  isGameOver: ({ state }) =>
    state.smolPockets.every((row) => row.every((cell) => cell === 0)),
  onChange: ({ minnie }) => {
    const { state, player } = minnie.getState();
    const containerClassList = document.querySelector(".container").classList;
    containerClassList.remove("one", "two");
    if (player === 1) {
      containerClassList.add("one");
    } else {
      containerClassList.add("two");
    }
    const bigPockets = document.querySelectorAll(".big-pocket");
    state.bigPockets.forEach((value, index) => {
      bigPockets[index].innerHTML = value;
    });
    const rows = document.querySelectorAll(".row");
    state.smolPockets.forEach((row, rowIndex) => {
      row.forEach((cell, cellIndex) => {
        const pit = rows[rowIndex].children[cellIndex];
        pit.innerHTML = cell;
        pit.classList.toggle("empty", cell === 0); // an empty pit can't be played
        pit.setAttribute("aria-label", `${rowIndex ? "Bottom" : "Top"} pit ${cellIndex + 1}: ${cell} ${cell === 1 ? "stone" : "stones"}`);
      });
    });
    document
      .querySelectorAll(".suggested")
      .forEach((el) => el.classList.remove("suggested"));
    containerClassList.toggle("ai-turn", minnie.isAiTurn());
    scores = null;
    drawText(minnie);
    if (minnie.aiPlayer) return; // playing against MinnieMax: no suggestions, it plays its own moves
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
      const [ri, ci] = scoredMoves[0].move;
      rows[ri].children[ci].classList.add("suggested");
    });
  },
  onReady: ({ minnie }) => {
    document.querySelectorAll(".row").forEach((row, ri) => {
      Array.from(row.children).forEach((cell, ci) => {
        cell.addEventListener("click", () => {
          const { state, player } = minnie.getState();
          const isPlayerOne = player === 1;
          if (
            state.smolPockets[ri][ci] === 0 ||
            minnie.isGameOver({ state }) ||
            minnie.isAiTurn() || // MinnieMax is playing this turn itself
            (isPlayerOne && ri === 0) ||
            (!isPlayerOne && ri === 1)
          ) {
            return;
          }
          const { state: nextState, player: nextPlayer } = minnie.getNextState({
            minnie,
            state,
            player,
            move: [ri, ci],
          });
          minnie.pushState(nextState, nextPlayer); // redraws through onChange
        });
      });
    });
  },
});
