let thinking = 0; // which position the latest suggestion is for

/** A saved step that makes sense: two stores and two rows of six pits, all whole numbers. */
const count = (n) => Number.isInteger(n) && n >= 0;
const validStep = (h) =>
  h && h.state && (h.player === 1 || h.player === 2) &&
  Array.isArray(h.state.bigPockets) && h.state.bigPockets.length === 2 && h.state.bigPockets.every(count) &&
  Array.isArray(h.state.smolPockets) && h.state.smolPockets.length === 2 &&
  h.state.smolPockets.every((row) => Array.isArray(row) && row.length === 6 && row.every(count));

new MinnieMax({
  el: document.querySelector(".minniemax"),
  localStorageKey: "mancalahelper",
  initialMovesAhead: 9,
  mode: "minimax",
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
    const ring = [
      [0, 5],
      [0, 4],
      [0, 3],
      [0, 2],
      [0, 1],
      [0, 0],
      ["big", 0],
      [1, 0],
      [1, 1],
      [1, 2],
      [1, 3],
      [1, 4],
      [1, 5],
      ["big", 1],
    ];
    const startIdx = ring.findIndex(([r, c]) => r === row && c === col);
    const rotatedRing = [
      ...ring.slice(startIdx + 1),
      ...ring.slice(0, startIdx + 1),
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
    // The end: every stone is in a store, so say who won.
    const result = document.querySelector(".result");
    result.hidden = !minnie.isGameOver({ state });
    if (!result.hidden) {
      const [top, bottom] = state.bigPockets;
      result.textContent =
        bottom === top ? `It's a draw, ${bottom} each.`
          : bottom > top ? `Bottom player wins, ${bottom} to ${top}.`
            : `Top player wins, ${top} to ${bottom}.`;
    }
    const token = ++thinking;
    minnie.getScoredMoves(state, player).then((scoredMoves) => {
      // The board may have changed while it was thinking.
      if (token !== thinking || !scoredMoves.length) {
        return;
      }
      const [ri, ci] = scoredMoves[0].move;
      rows[ri].children[ci].classList.add("suggested");
    });
  },
  onReady: ({ minnie }) => {
    // A save from an older or broken copy: keep the steps that make sense, or start fresh.
    const saved = Array.isArray(minnie.history) ? minnie.history.filter(validStep) : [];
    minnie.history = saved.length ? saved : [{ state: minnie.initialState, player: 1 }];
    document.querySelectorAll(".row").forEach((row, ri) => {
      Array.from(row.children).forEach((cell, ci) => {
        cell.addEventListener("click", () => {
          const { state, player } = minnie.getState();
          const isPlayerOne = player === 1;
          if (
            state.smolPockets[ri][ci] === 0 ||
            minnie.isGameOver({ state }) ||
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
          minnie.pushState(nextState, nextPlayer);
          minnie.onChange({ minnie });
        });
      });
    });
    minnie.onChange({ minnie });
  },
});
