/* Slitherlink Solver: the page. The rules and the solver live in solver.js. */
(() => {
  "use strict";
  const S = window.SlitherlinkSolver;
  const STORAGE_KEY = "slitherlink";
  const HISTORY_LIMIT = 200;
  const MAX_MS = 4000; // past this, the solver gives up rather than freeze the page

  const $ = (id) => document.getElementById(id);
  const boardEl = $("board");
  const svg = $("loop");
  const padEl = $("pad");
  const bar = $("bar");
  const said = $("said");
  const note = $("note");
  const sizesEl = $("sizes");

  /** A saved puzzle, or a fresh 5 × 5 one: whatever comes in, a good state comes out. */
  function normalize(s) {
    const size = s && S.SIZES.includes(s.size) ? s.size : S.SIZES[0];
    const ok = s && Array.isArray(s.cells) && s.cells.length === size * size &&
      s.cells.every((v) => Number.isInteger(v) && v >= -1 && v <= 3);
    return { size, cells: ok ? s.cells.slice() : new Array(size * size).fill(-1), solved: !!(ok && s.solved) };
  }

  let state = normalize(null);
  let history = HLStore.history(HISTORY_LIMIT);
  let selected = 0;   // the square the pad types into
  let answer = null;  // the loop's lines, once solved
  let pending = 0;    // so an answer for a board since changed is never shown

  function load() {
    const saved = HLStore.read(STORAGE_KEY);
    if (!saved || typeof saved !== "object") return;
    state = normalize(saved.state);
    history = HLStore.history(HISTORY_LIMIT, saved.history, normalize);
  }

  function save() {
    HLStore.write(STORAGE_KEY, { state, history: history.list }, { shrink: () => history.halve() });
  }

  /** Take back any answer, and any solve still running. */
  function forget() {
    answer = null;
    pending++;
    show("");
  }

  /** Replace the board, keeping the old one for Undo. */
  function change(next) {
    history.push(state);
    state = normalize({ ...next, solved: false });
    if (selected >= state.cells.length) selected = 0;
    forget();
    update();
  }

  /** Give square `i` the clue `v` (-1 for none). */
  function put(i, v) {
    if (state.cells[i] === v) return;
    const cells = state.cells.slice();
    cells[i] = v;
    change({ ...state, cells });
  }

  const hasClues = () => state.cells.some((v) => v >= 0);

  /* ---------- the board ---------- */

  let squares = [];
  let builtFor = 0;

  function build() {
    if (builtFor === state.size) return;
    builtFor = state.size;
    const n = state.size;
    boardEl.dataset.size = n;
    boardEl.style.setProperty("--n", n);
    squares.forEach((el) => el.remove());
    squares = [];
    for (let i = 0; i < n * n; i++) {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "hl-plain sq";
      el.dataset.i = i;
      boardEl.appendChild(el);
      squares.push(el);
    }
    svg.setAttribute("viewBox", `0 0 ${n} ${n}`);
    sizesEl.querySelectorAll("[data-size]").forEach((b) => b.setAttribute("aria-checked", String(+b.dataset.size === n)));
  }

  function draw() {
    build();
    const { size, cells } = state;
    const shape = S.shape(size);
    squares.forEach((el, i) => {
      const v = cells[i];
      const [r, c] = HLGrid.rowCol(i, size);
      el.textContent = v >= 0 ? v : "";
      el.classList.toggle("is-selected", i === selected);
      el.tabIndex = i === selected ? 0 : -1;
      el.setAttribute("aria-label", `Row ${r + 1}, column ${c + 1}: ${v >= 0 ? `clue ${v}` : "no clue"}`);
    });
    // The loop, then the dots on top of it.
    const lines = (answer || []).map((k) => {
      const [a, b] = shape.ends[k].map((d) => HLGrid.rowCol(d, size + 1));
      return `<line x1="${a[1]}" y1="${a[0]}" x2="${b[1]}" y2="${b[0]}" />`;
    });
    const dots = [];
    for (let r = 0; r <= size; r++) for (let c = 0; c <= size; c++) dots.push(`<circle cx="${c}" cy="${r}" r="0.07" />`);
    svg.innerHTML = `<g class="lines">${lines.join("")}</g><g class="dots">${dots.join("")}</g>`;
    $("undo").disabled = !history.canUndo();
    $("clear").disabled = !hasClues();
    $("solve").disabled = !hasClues();
  }

  function update() {
    draw();
    save();
  }

  /** The bar: "" (waiting), "is-busy", "is-done" or "is-error", and any words to go with it. */
  function show(how, words) {
    bar.className = "hl-status-bar" + (how ? " " + how : "");
    note.hidden = !words;
    note.textContent = words || "";
    said.textContent = how === "is-done" ? `Solved. ${words || ""}`.trim() : how === "is-error" ? words || "No loop fits these clues." : "";
  }

  function solve() {
    if (!hasClues()) return;
    const mine = ++pending;
    show("is-busy");
    setTimeout(() => {
      if (mine !== pending) return;
      const found = S.solveAll(state.size, state.cells, 2, MAX_MS);
      answer = found[0] || null;
      state.solved = !!answer && !found.gaveUp;
      if (!answer && found.gaveUp) show("is-error", "This one was taking too long, so it stopped. Check the clues, or add more.");
      else if (!answer) show("is-error", "No loop fits these clues.");
      else if (found.length > 1) show("is-done", "This puzzle has more than one answer. Here's one.");
      else if (found.gaveUp) show("is-done", "Here's one answer. It ran out of time to check for a second.");
      else show("is-done");
      update();
    }, 30);
  }

  /* ---------- the pad ---------- */

  for (let v = 0; v <= 3; v++) {
    padEl.insertAdjacentHTML("beforeend", `<button type="button" class="hl-key" data-v="${v}">${v}</button>`);
  }
  padEl.insertAdjacentHTML("beforeend",
    '<button type="button" class="hl-key" data-v="-1" aria-label="Erase"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">' +
    '<path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg></button>');

  /* ---------- events ---------- */

  boardEl.addEventListener("click", (e) => {
    const el = e.target.closest(".sq");
    if (!el) return;
    selected = +el.dataset.i;
    draw();
  });

  padEl.addEventListener("click", (e) => {
    const k = e.target.closest("[data-v]");
    if (k) put(selected, +k.dataset.v);
  });

  $("solve").addEventListener("click", solve);

  sizesEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-size]");
    const n = b && +b.dataset.size;
    if (!n || n === state.size) return;
    // Clues that still fit on the new board stay where they were.
    const cells = new Array(n * n).fill(-1);
    state.cells.forEach((v, i) => {
      const [r, c] = HLGrid.rowCol(i, state.size);
      if (v >= 0 && r < n && c < n) cells[r * n + c] = v;
    });
    change({ size: n, cells });
  });

  $("undo").addEventListener("click", () => {
    if (!history.canUndo()) return;
    state = normalize({ ...history.undo(), solved: false });
    if (selected >= state.cells.length) selected = 0;
    forget();
    update();
  });

  $("clear").addEventListener("click", () => change({ ...state, cells: new Array(state.size * state.size).fill(-1) }));

  let lastPuzzle = null;
  $("random").addEventListener("click", () => {
    const text = HLRandom.another(SlitherlinkPuzzles[state.size], lastPuzzle);
    lastPuzzle = text;
    change({ ...state, cells: [...text].map((x) => (x === "." ? -1 : +x)) });
  });

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const to = HLGrid.arrow(selected, e.key, state.size); // stops at the edge
    if (to >= 0) {
      e.preventDefault();
      selected = to;
      draw();
      if (boardEl.contains(document.activeElement)) squares[selected].focus();
      return;
    }
    if (/^[0-3]$/.test(e.key)) put(selected, +e.key);
    else if (e.key === "Backspace" || e.key === "Delete" || e.key === ".") put(selected, -1);
  });

  load();
  draw();
  if (state.solved) solve();
})();
