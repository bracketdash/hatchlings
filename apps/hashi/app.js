/* Hashi Solver: the page. The rules and the solver live in solver.js. */
(() => {
  "use strict";
  const S = window.HashiSolver;
  const STORAGE_KEY = "hashi";
  const HISTORY_LIMIT = 200;

  const $ = (id) => document.getElementById(id);
  const boardEl = $("board");
  const svg = $("bridges");
  const padEl = $("pad");
  const bar = $("bar");
  const said = $("said");
  const note = $("note");
  const sizesEl = $("sizes");

  /** A saved puzzle, or a fresh 7 × 7 one: whatever comes in, a good state comes out. */
  function normalize(s) {
    const size = s && S.SIZES.includes(s.size) ? s.size : S.SIZES[0];
    const ok = s && Array.isArray(s.cells) && s.cells.length === size * size &&
      s.cells.every((v) => Number.isInteger(v) && v >= 0 && v <= 8);
    return { size, cells: ok ? s.cells.slice() : new Array(size * size).fill(0), solved: !!(ok && s.solved) };
  }

  let state = normalize(null);
  let history = HLStore.history(HISTORY_LIMIT);
  let selected = 0;   // the square the number pad types into
  let answer = null;  // the bridges, once solved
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

  /** Replace the board, keeping the old one for Undo. Any answer goes. */
  function change(next) {
    history.push(state);
    state = normalize({ ...next, solved: false });
    if (selected >= state.cells.length) selected = 0;
    answer = null;
    pending++;
    show("");
    update();
  }

  /** Put an island needing `n` bridges (0 for water) on square `i`. */
  function put(i, n) {
    if (state.cells[i] === n) return;
    const cells = state.cells.slice();
    cells[i] = n;
    change({ ...state, cells });
  }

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
    const bad = new Set(S.hopeless(size, cells));
    squares.forEach((el, i) => {
      const v = cells[i];
      const [r, c] = HLGrid.rowCol(i, size);
      el.textContent = v || "";
      el.classList.toggle("island", !!v);
      el.classList.toggle("is-selected", i === selected);
      el.classList.toggle("is-error", bad.has(i));
      el.tabIndex = i === selected ? 0 : -1;
      el.setAttribute("aria-label", `Row ${r + 1}, column ${c + 1}: ${v ? `island ${v}` : "water"}`);
    });
    // Water dots first, then the bridges over them.
    const under = new Set();
    const lines = [];
    for (const b of answer || []) {
      const [r1, c1] = HLGrid.rowCol(b.a, size), [r2, c2] = HLGrid.rowCol(b.b, size);
      const across = r1 === r2;
      for (let k = b.a + (across ? 1 : size); k < b.b; k += across ? 1 : size) under.add(k);
      const offsets = b.n === 2 ? [-0.11, 0.11] : [0];
      for (const o of offsets) {
        const [dx, dy] = across ? [0, o] : [o, 0];
        lines.push(`<line x1="${c1 + 0.5 + dx}" y1="${r1 + 0.5 + dy}" x2="${c2 + 0.5 + dx}" y2="${r2 + 0.5 + dy}" />`);
      }
    }
    const dots = cells.map((v, i) => {
      if (v || under.has(i)) return "";
      const [r, c] = HLGrid.rowCol(i, size);
      return `<circle cx="${c + 0.5}" cy="${r + 0.5}" r="0.06" />`;
    }).join("");
    svg.innerHTML = `<g class="dots">${dots}</g><g class="lines">${lines.join("")}</g>`;
    $("undo").disabled = !history.canUndo();
    $("clear").disabled = !cells.some(Boolean);
    $("solve").disabled = !cells.some(Boolean);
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
    said.textContent = how === "is-done" ? `Solved. ${words || ""}`.trim() : how === "is-error" ? words || "No answer fits these islands." : "";
  }

  function solve() {
    if (!state.cells.some(Boolean)) return;
    const mine = ++pending;
    show("is-busy");
    setTimeout(() => {
      if (mine !== pending) return;
      const found = S.solveAll(state.size, state.cells, 2).answers;
      answer = found[0] || null;
      state.solved = !!answer;
      if (!answer) show("is-error", "No answer fits these islands.");
      else if (found.length > 1) show("is-done", "This puzzle has more than one answer. Here's one.");
      else show("is-done");
      update();
    }, 30);
  }

  /* ---------- the number pad ---------- */

  for (let n = 1; n <= 8; n++) {
    padEl.insertAdjacentHTML("beforeend", `<button type="button" class="hl-key" data-n="${n}">${n}</button>`);
  }
  padEl.insertAdjacentHTML("beforeend",
    '<button type="button" class="hl-key" data-n="0" aria-label="Erase"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">' +
    '<path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg></button>');

  /* ---------- events ---------- */

  boardEl.addEventListener("click", (e) => {
    const el = e.target.closest(".sq");
    if (!el) return;
    selected = +el.dataset.i;
    draw();
  });

  padEl.addEventListener("click", (e) => {
    const k = e.target.closest("[data-n]");
    if (k) put(selected, +k.dataset.n);
  });

  $("solve").addEventListener("click", solve);

  sizesEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-size]");
    const n = b && +b.dataset.size;
    if (!n || n === state.size) return;
    // Islands that still fit on the new board stay where they were.
    const cells = new Array(n * n).fill(0);
    state.cells.forEach((v, i) => {
      const [r, c] = HLGrid.rowCol(i, state.size);
      if (v && r < n && c < n) cells[r * n + c] = v;
    });
    change({ size: n, cells });
  });

  $("undo").addEventListener("click", () => {
    if (!history.canUndo()) return;
    state = normalize({ ...history.undo(), solved: false });
    if (selected >= state.cells.length) selected = 0;
    answer = null;
    pending++;
    show("");
    update();
  });

  $("clear").addEventListener("click", () => change({ ...state, cells: new Array(state.size * state.size).fill(0) }));

  let lastPuzzle = null;
  $("random").addEventListener("click", () => {
    const text = HLRandom.another(HashiPuzzles[state.size], lastPuzzle);
    lastPuzzle = text;
    change({ ...state, cells: text.split("").map(Number) });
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
    if (/^[1-8]$/.test(e.key)) put(selected, +e.key);
    else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") put(selected, 0);
  });

  load();
  draw();
  if (state.solved) solve();
})();
