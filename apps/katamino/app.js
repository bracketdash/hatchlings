/* Katamino Solver: the page. The pieces and the solver live in solver.js. */
(() => {
  "use strict";
  const K = window.KataminoSolver;
  const STORAGE_KEY = "katamino";
  const HISTORY_LIMIT = 100;
  const MAX_ANSWERS = 50; // past this, the count says "50+"

  const $ = (id) => document.getElementById(id);
  const boardEl = $("board");
  const picker = $("picker");
  const bar = $("bar");
  const said = $("said");

  /** The pieces in play, as letters in the usual order, from whatever was saved. */
  function normalize(s) {
    const text = s && typeof s.pieces === "string" ? s.pieces : "";
    return { pieces: K.LETTERS.filter((L) => text.includes(L)).join(""), solved: !!(s && s.solved) };
  }

  let state = normalize(null);
  let history = HLStore.history(HISTORY_LIMIT);
  let answers = [];   // the answers found so far
  let shown = 0;      // which one is on the board
  let counting = false;
  let pending = 0;    // so answers for pieces since changed are never shown

  function load() {
    const saved = HLStore.read(STORAGE_KEY);
    if (!saved || typeof saved !== "object") return;
    state = normalize(saved.state);
    history = HLStore.history(HISTORY_LIMIT, saved.history, normalize);
  }

  function save() {
    HLStore.write(STORAGE_KEY, { state, history: history.list });
  }

  function forget() {
    answers = [];
    shown = 0;
    counting = false;
    pending++;
    show("");
  }

  /** Change the pieces in play, keeping the old set for Undo. */
  function change(pieces) {
    history.push(state);
    state = normalize({ pieces });
    forget();
    update();
  }

  /* ---------- drawing ---------- */

  /** A small picture of a piece, for its button. */
  function pictureOf(L) {
    const cells = K.cellsOf(L);
    const h = Math.max(...cells.map((p) => p[0])) + 1, w = Math.max(...cells.map((p) => p[1])) + 1;
    const rects = cells.map(([r, c]) => `<rect x="${c + 0.06}" y="${r + 0.06}" width="0.88" height="0.88" rx="0.14" />`).join("");
    return `<svg viewBox="0 0 ${w} ${h}" width="${w * 9}" height="${h * 9}" aria-hidden="true">${rects}</svg>`;
  }

  for (const L of K.LETTERS) {
    picker.insertAdjacentHTML("beforeend",
      `<button type="button" class="piece" data-piece="${L}" aria-pressed="false" aria-label="Piece ${L}">${pictureOf(L)}<span>${L}</span></button>`);
  }

  function drawBoard() {
    const cols = state.pieces.length;
    boardEl.style.setProperty("--n", Math.max(cols, 1));
    const layout = answers[shown] || null;
    const parts = [];
    // Each piece's letter goes on the square nearest its middle.
    const label = new Set();
    if (layout) {
      for (const L of state.pieces) {
        const sq = [];
        layout.forEach((x, i) => x === L && sq.push(i));
        const mr = sq.reduce((t, i) => t + Math.floor(i / cols), 0) / 5, mc = sq.reduce((t, i) => t + (i % cols), 0) / 5;
        let best = sq[0], d = Infinity;
        for (const i of sq) {
          const e = (Math.floor(i / cols) - mr) ** 2 + ((i % cols) - mc) ** 2;
          if (e < d) { d = e; best = i; }
        }
        label.add(best);
      }
    }
    for (let i = 0; i < K.ROWS * cols; i++) {
      if (!layout) { parts.push('<div class="sq"></div>'); continue; }
      const L = layout[i], r = Math.floor(i / cols), c = i % cols;
      // A gap only where the next square belongs to another piece, so each piece reads as one shape.
      const other = (rr, cc) => rr < 0 || cc < 0 || rr >= K.ROWS || cc >= cols || layout[rr * cols + cc] !== L;
      const gaps = [other(r - 1, c), other(r, c + 1), other(r + 1, c), other(r, c - 1)].map((g) => (g ? "var(--gap)" : "0")).join(" ");
      parts.push(`<div class="sq p-${L}" style="border-width: ${gaps}">${label.has(i) ? L : ""}</div>`);
    }
    boardEl.innerHTML = parts.join("");
    boardEl.setAttribute("aria-label", layout
      ? `Katamino board, 5 by ${cols}, filled with ${[...state.pieces].join(", ")}`
      : cols ? `An empty Katamino board, 5 by ${cols}` : "Katamino board, no pieces picked");
  }

  function draw() {
    const n = state.pieces.length;
    picker.querySelectorAll(".piece").forEach((b) => b.setAttribute("aria-pressed", String(state.pieces.includes(b.dataset.piece))));
    $("size").textContent = state.pieces.length >= 3 ? n : 5;
    $("fewer").disabled = n === 3;
    $("more").disabled = n >= K.LETTERS.length;
    $("count").textContent = n ? `${n} piece${n === 1 ? "" : "s"}: a 5 × ${n} board` : "Tap the pieces in play";
    drawBoard();
    const nav = $("answers");
    nav.hidden = !answers.length;
    if (answers.length) {
      const total = counting ? "…" : answers.length >= MAX_ANSWERS ? `${MAX_ANSWERS}+` : answers.length;
      $("which").textContent = `${shown + 1} of ${total}`;
      $("prev").disabled = shown === 0;
      $("next").disabled = shown >= answers.length - 1;
    }
    $("solve").disabled = !n;
    $("clear").disabled = !n;
    $("undo").disabled = !history.canUndo();
  }

  function update() {
    draw();
    save();
  }

  /** The bar: "" (waiting), "is-busy", "is-done" or "is-error", with words for screen readers. */
  function show(how) {
    bar.className = "hl-status-bar" + (how ? " " + how : "");
    said.textContent = how === "is-done" ? "Solved." : how === "is-error" ? "These pieces can't fill their board." : "";
  }

  /* ---------- solving ---------- */

  /** Show the first answer as soon as it's found, then count the others. */
  function solve() {
    if (!state.pieces) return;
    const mine = ++pending;
    show("is-busy");
    setTimeout(() => {
      if (mine !== pending) return;
      const first = K.solve(state.pieces);
      answers = first ? [first] : [];
      shown = 0;
      state.solved = !!first;
      counting = !!first;
      show(first ? "is-done" : "is-error");
      update();
      if (!first) return;
      setTimeout(() => {
        if (mine !== pending) return;
        const all = K.solveAll(state.pieces, MAX_ANSWERS);
        // Keep the one on show first, so it doesn't jump.
        const key = K.canonical(first, state.pieces.length);
        answers = [first, ...all.filter((a) => K.canonical(a, state.pieces.length) !== key)];
        counting = false;
        draw();
      }, 30);
    }, 30);
  }

  /* ---------- events ---------- */

  picker.addEventListener("click", (e) => {
    const b = e.target.closest(".piece");
    if (!b) return;
    const L = b.dataset.piece;
    change(state.pieces.includes(L) ? state.pieces.replace(L, "") : state.pieces + L);
  });

  $("solve").addEventListener("click", solve);

  $("prev").addEventListener("click", () => { if (shown > 0) { shown--; draw(); } });
  $("next").addEventListener("click", () => { if (shown < answers.length - 1) { shown++; draw(); } });

  $("undo").addEventListener("click", () => {
    if (!history.canUndo()) return;
    state = normalize({ pieces: history.undo().pieces });
    forget();
    update();
  });

  $("clear").addEventListener("click", () => change(""));

  // Random sets: the size starts at the number of pieces picked (5 if fewer than 3).
  // − and + deal a set one piece smaller or bigger; the link deals another of the same size.
  const randomSize = () => (state.pieces.length >= 3 ? state.pieces.length : 5);
  function deal(n) {
    for (let tries = 0; tries < 500; tries++) {
      const set = HLRandom.shuffle(K.LETTERS.slice()).slice(0, n).join("");
      if (normalize({ pieces: set }).pieces !== state.pieces && K.solve(set)) return change(set);
    }
    // All 12 is the only set of 12: it's already on the board.
  }
  $("random").addEventListener("click", () => deal(randomSize()));
  $("fewer").addEventListener("click", () => deal(Math.max(3, randomSize() - 1)));
  $("more").addEventListener("click", () => deal(Math.min(K.LETTERS.length, randomSize() + 1)));

  load();
  draw();
  if (state.solved) solve();
})();
