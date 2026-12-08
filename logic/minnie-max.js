/* Hatchlings MinnieMax: the look-ahead engine and control bar shared by the
   two-player strategy apps (Boop, Mancala Helper, Quarto, Quixo, Squadro).

   Load it before the app:  <script src="../../logic/minnie-max.js"></script>

   new MinnieMax({
     el,                  // the element that gets the control bar (undo, new game, depth)
     initialState,        // the starting position; player 1 moves first
     initialMovesAhead,   // how many moves to look ahead
     localStorageKey,     // where the game history is saved
     getMoves({ minnie, state, player }),                  // the legal moves
     getNextState({ minnie, state, player, move }),        // { state, player }: the position and who moves next
     getStateScore({ minnie, state, player, movesRemaining, currPlayer }),
     isGameOver({ minnie, state }),
     onChange({ minnie }), onReady({ minnie }),
   });

   getScoredMoves(state, player) resolves to every move with its score;
   pushState(state, player) records a move. */
class MinnieMax {
  constructor(config) {
    const keysToAssign = [
      "el",
      "getMoves",
      "getNextState",
      "getStateScore",
      "initialState",
      "isGameOver",
      "localStorageKey",
      "onChange",
      "onReady",
    ];
    keysToAssign.forEach((key) => {
      if (config[key]) {
        this[key] = config[key];
      }
    });
    this.movesAhead = config.initialMovesAhead;
    this.history = [{ state: config.initialState, player: 1 }];
    this._loadStoredHistory();
    this._addMarkup();
    this._addStyles();
    this._addEventListeners();
    if (this.onReady) {
      this.onReady({ minnie: this });
    }
  }

  getScoredMoves(state, player) {
    const thinkingOrb =
      this.el.shadowRoot.querySelector(".thinking-orb").classList;
    thinkingOrb.add("active");
    return new Promise((resolve) => {
      requestAnimationFrame(() => {
        setTimeout(() => {
          const scoredMoves = [];
          this.getMoves({ minnie: this, state, player }).forEach((move) => {
            const leafScores = [];
            const stack = [
              {
                state,
                movesRemaining: this.movesAhead,
                player,
                first: true,
              },
            ];
            while (stack.length > 0) {
              const {
                state: currState,
                movesRemaining,
                player: currPlayer,
                first,
              } = stack.pop();
              if (movesRemaining < 1) {
                continue;
              }
              const nextMoves = first
                ? [move]
                : this.getMoves({
                    minnie: this,
                    state: currState,
                    player: currPlayer,
                  });
              for (const nextMove of nextMoves) {
                const { state: nextState, player: nextPlayer } =
                  this.getNextState({
                    minnie: this,
                    state: currState,
                    player: currPlayer,
                    move: nextMove,
                  });
                const isTerminal =
                  movesRemaining === 1 ||
                  this.isGameOver({ minnie: this, state: nextState });
                if (isTerminal) {
                  const myScore = this.getStateScore({
                    minnie: this,
                    state: nextState,
                    player,
                    movesRemaining: movesRemaining - 1,
                    currPlayer,
                  });
                  const oppScore = this.getStateScore({
                    minnie: this,
                    state: nextState,
                    player: player === 1 ? 2 : 1,
                    movesRemaining: movesRemaining - 1,
                    currPlayer,
                  });
                  leafScores.push(myScore - oppScore);
                } else {
                  stack.push({
                    state: nextState,
                    movesRemaining: movesRemaining - 1,
                    player: nextPlayer,
                    first: false,
                  });
                }
              }
            }
            const score =
              leafScores.length > 0
                ? leafScores.reduce((sum, s) => sum + s, 0) / leafScores.length
                : 0;
            scoredMoves.push({ move, score });
          });
          thinkingOrb.remove("active");
          resolve(scoredMoves.sort((a, b) => (a.score <= b.score ? 1 : -1)));
        }, 5);
      });
    });
  }

  getState() {
    return this.history[this.history.length - 1];
  }

  pushState(state, player) {
    this.history.push({ state, player });
    if (!localStorage) {
      return;
    }
    const key = this.localStorageKey;
    const quotaExceededError = "QuotaExceededError";
    try {
      localStorage.setItem(key, JSON.stringify(this.history));
    } catch (e) {
      if (e.name === quotaExceededError) {
        while (this.history.length > 0) {
          this.history.shift();
          try {
            localStorage.setItem(key, JSON.stringify(this.history));
            break;
          } catch (e2) {
            if (e2.name !== quotaExceededError) {
              throw e2;
            }
          }
        }
      } else {
        throw e;
      }
    }
  }

  _addEventListeners() {
    const root = this.el.shadowRoot;
    const listeners = {
      down: "decreaseMovesAhead",
      reset: "newGame",
      undo: "popState",
      up: "increaseMovesAhead",
    };
    Object.entries(listeners).forEach(([key, fn]) => {
      root.querySelector(`.${key}`).addEventListener("click", () => {
        this[`_${fn}`]();
      });
    });
  }

  _addMarkup() {
    this.el.attachShadow({ mode: "open" });
    this.el.shadowRoot.innerHTML = `
      <div class="think-x-moves-ahead">
        <div>Think</div>
        <div class="number">
          <div class="up">&#9650;</div>
          <div class="value">${this.movesAhead}</div>
          <div class="down">&#9660;</div>
        </div>
        <div>moves ahead:</div>
        <div class="thinking-orb"></div>
      </div>
      <div class="buttons">
        <div class="reset">New Game</div>
        <div class="undo">Undo Move</div>
      </div>
    `;
  }

  _addStyles() {
    this.el.shadowRoot.innerHTML += `
      <style>
        :host {
          display: block;
        }

        .think-x-moves-ahead {
          align-items: center;
          color: var(--hl-text, #3a4552);
          display: flex;
          flex-direction: row;
          font-size: 16px;
          gap: 12px;
          justify-content: center;
          margin: 24px auto 16px;
          user-select: none;
        }

        /* The ▲ N ▼ stepper. */
        .number {
          background: var(--hl-surface, #fff);
          border: 1px solid var(--hl-line-strong, #c5ccd3);
          border-radius: var(--hl-radius, 8px);
          box-shadow: var(--hl-shadow-sm, 0 1px 2px rgb(16 24 40 / 0.06));
          display: flex;
          flex-direction: column;
          overflow: hidden;
          user-select: none;
          width: 52px;
        }

        .up, .down {
          align-items: center;
          color: var(--hl-muted, #66717d);
          cursor: pointer;
          display: flex;
          font-size: 10px;
          height: 24px;
          justify-content: center;
          transition: background-color var(--hl-ease, 140ms ease), color var(--hl-ease, 140ms ease);
        }

        .up:hover, .down:hover {
          background: var(--hl-surface-2, #f5f7f9);
          color: var(--hl-ink, #1c2530);
        }

        .up:active, .down:active {
          background: var(--hl-surface-3, #eceff3);
        }

        .value {
          border-bottom: 1px solid var(--hl-line, #dde2e7);
          border-top: 1px solid var(--hl-line, #dde2e7);
          color: var(--hl-ink, #1c2530);
          font-size: 28px;
          font-variant-numeric: tabular-nums;
          font-weight: 600;
          line-height: 44px;
          text-align: center;
        }

        /* Glows and swirls while the AI is thinking. */
        .thinking-orb {
          background: var(--hl-surface-3, #eceff3);
          border-radius: 50%;
          flex: none;
          height: 36px;
          overflow: hidden;
          position: relative;
          transition: background-color 0.6s ease, transform 0.6s ease;
          width: 36px;
        }

        .thinking-orb::before {
          animation: swirl 3s linear infinite paused;
          background: conic-gradient(from 0deg, var(--hl-accent, #36658c), var(--hl-accent-press, #244a6a), var(--hl-accent-hover, #2d5677), var(--hl-accent, #36658c));
          border-radius: 50%;
          content: "";
          inset: 0;
          opacity: 0;
          pointer-events: none;
          position: absolute;
          transition: opacity 0.6s ease;
        }

        .thinking-orb.active {
          animation: pulse 3s ease-in-out infinite;
          background: var(--hl-accent, #36658c);
        }

        .thinking-orb.active::before {
          animation-play-state: running;
          opacity: 0.6;
        }

        @keyframes swirl {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        @keyframes pulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.08); }
        }

        @media (prefers-reduced-motion: reduce) {
          .thinking-orb.active,
          .thinking-orb::before {
            animation: none;
          }
        }

        /* New Game / Undo Move, as plain Hatchlings buttons. */
        .buttons {
          align-items: center;
          display: flex;
          gap: 8px;
          justify-content: center;
          margin: 0 auto 24px;
          user-select: none;
        }

        .buttons > div {
          align-items: center;
          background: var(--hl-surface, #fff);
          border: 1px solid var(--hl-line-strong, #c5ccd3);
          border-radius: var(--hl-radius, 8px);
          box-shadow: var(--hl-shadow-sm, 0 1px 2px rgb(16 24 40 / 0.06));
          color: var(--hl-text, #3a4552);
          cursor: pointer;
          display: inline-flex;
          font-size: 14px;
          font-weight: 500;
          height: 34px;
          padding: 0 14px;
          transition: background-color var(--hl-ease, 140ms ease);
        }

        .buttons > div:hover {
          background: var(--hl-surface-2, #f5f7f9);
        }

        .buttons > div:active {
          background: var(--hl-surface-3, #eceff3);
          box-shadow: none;
        }
      </style>
    `;
  }

  _decreaseMovesAhead() {
    if (this.movesAhead > 1) {
      this.movesAhead--;
      this.el.shadowRoot.querySelector(".value").innerHTML = this.movesAhead;
      this._onChange();
    }
  }

  _increaseMovesAhead() {
    this.movesAhead++;
    this.el.shadowRoot.querySelector(".value").innerHTML = this.movesAhead;
    this._onChange();
  }

  _loadStoredHistory() {
    const storedHistory = localStorage?.getItem(this.localStorageKey);
    if (storedHistory) {
      let storedHistoryParsed;
      try {
        storedHistoryParsed = JSON.parse(storedHistory);
      } catch (e) {}
      if (storedHistoryParsed) {
        this.history = storedHistoryParsed;
      }
    }
  }

  _newGame() {
    this.history = [{ state: this.initialState, player: 1 }];
    this._updateLocalStorage();
  }

  _onChange() {
    if (this.onChange) {
      this.onChange({ minnie: this });
    }
  }

  _popState() {
    if (this.history.length < 2) {
      return;
    }
    this.history.pop();
    this._updateLocalStorage();
  }

  _updateLocalStorage() {
    this._onChange();
    if (localStorage) {
      localStorage.setItem(this.localStorageKey, JSON.stringify(this.history));
    }
  }
}
