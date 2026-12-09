/* Sudoku Solver: the page. The rules, the solver and the hints live in engine.js. */
(() => {
  "use strict";
  const S = window.Sudoku;
  const STORAGE_KEY = "sudokusolver";
  const HISTORY_LIMIT = 200;

  const $ = (id) => document.getElementById(id);
  const boardEl = $("board");
  const padEl = $("pad");
  const adviceEl = $("advice");
  const answerEl = $("answer");
  const stepsEl = $("steps");
  const whyEl = $("why");
  const actionsEl = $("actions");
  const sizesEl = $("sizes");
  const diagonalEl = $("diagonal");
  const windowsEl = $("windows");
  const candsEl = $("show-candidates");

  let state = S.normalize(null);
  let history = [];      // earlier states, for Undo
  let analysis = null;   // S.analyse(state)
  let selected = 0;      // the square the number pad types into

  /* ---------- saving ---------- */

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved) {
        state = S.normalize(saved.state);
        history = Array.isArray(saved.history) ? saved.history.slice(-HISTORY_LIMIT).map(S.normalize) : [];
        candsEl.checked = !!saved.showCandidates;
      }
    } catch (e) { /* a broken save starts fresh */ }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ state, history, showCandidates: candsEl.checked }));
    } catch (e) { /* private mode or full: carry on without saving */ }
  }

  /** Replace the state, keeping the old one for Undo. */
  function change(next) {
    history.push(state);
    if (history.length > HISTORY_LIMIT) history.shift();
    state = S.normalize(next);
    if (selected >= state.grid.length) selected = 0;
    update();
  }

  function withGrid(grid, by) {
    return { ...state, grid, by };
  }

  /** Put `digit` (0 to clear) in `cell`, typed by the person. */
  function put(cell, digit) {
    if (state.grid[cell] === digit && !state.by[cell]) return;
    const grid = state.grid.slice(), by = state.by.slice();
    grid[cell] = digit;
    by[cell] = 0;
    change(withGrid(grid, by));
  }

  /* ---------- the board ---------- */

  let cells = [];
  let builtFor = "";

  function build() {
    const L = analysis.layout;
    if (builtFor === L.key) return;
    builtFor = L.key;
    boardEl.textContent = "";
    boardEl.dataset.size = L.size;
    // A narrow spacer track between boxes, so the boxes stand apart.
    const tracks = (box) => Array.from({ length: L.size }, (_, i) => (i && i % box === 0 ? "var(--box-gap) var(--cell)" : "var(--cell)")).join(" ");
    boardEl.style.gridTemplateColumns = tracks(L.boxW);
    boardEl.style.gridTemplateRows = tracks(L.boxH);
    const onDiagonal = new Set(), inWindow = new Set();
    L.units.forEach((u) => {
      if (u.kind === "diagonal") u.cells.forEach((c) => onDiagonal.add(c));
      if (u.kind === "window") u.cells.forEach((c) => inWindow.add(c));
    });
    cells = [];
    for (let c = 0; c < L.cells; c++) {
      const r = Math.floor(c / L.size), k = c % L.size;
      const el = document.createElement("button");
      el.type = "button";
      el.className = "hl-cell cell";
      el.dataset.cell = c;
      el.setAttribute("role", "gridcell");
      el.style.gridRow = r + Math.floor(r / L.boxH) + 1;
      el.style.gridColumn = k + Math.floor(k / L.boxW) + 1;
      el.classList.toggle("on-diagonal", onDiagonal.has(c));
      el.classList.toggle("in-window", inWindow.has(c));
      boardEl.appendChild(el);
      cells.push(el);
    }
    padEl.textContent = "";
    padEl.style.setProperty("--hl-keys-cols", L.size === 9 ? 5 : L.size + 1); // 9 × 9 in two rows; the others in one
    for (let d = 1; d <= L.size; d++) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "hl-key";
      b.dataset.digit = d;
      b.innerHTML = `<span>${d}</span><small></small>`;
      padEl.appendChild(b);
    }
    const erase = document.createElement("button");
    erase.type = "button";
    erase.className = "hl-key erase";
    erase.dataset.digit = 0;
    erase.setAttribute("aria-label", "Erase");
    erase.innerHTML = "<span>⌫</span><small>erase</small>";
    padEl.appendChild(erase);
  }

  function renderBoard() {
    const L = analysis.layout;
    const { grid, by } = state;
    const h = analysis.mode === "hint" ? analysis.hint : null;
    const zone = new Set(h && h.unit != null ? L.units[h.unit].cells : []);
    const marked = new Set(h ? h.steps.flatMap((s) => s.cells || []) : []);
    const bad = new Set(analysis.mode === "clash" ? analysis.clashes.flatMap((x) => x.cells) : []);
    const suspect = new Set(analysis.mode === "none" ? analysis.suspects : []);
    const cand = candsEl.checked ? S.candidates(L, grid) : null;
    const same = grid[selected];
    const across = L.size === 4 ? 2 : 3;

    cells.forEach((el, c) => {
      const v = grid[c];
      el.classList.toggle("is-given", !!v && !by[c]);
      el.classList.toggle("is-solved", !!v && !!by[c]);
      el.classList.toggle("is-selected", c === selected);
      el.classList.toggle("is-suggested", !!h && h.cell === c);
      el.classList.toggle("is-error", bad.has(c));
      el.classList.toggle("suspect", suspect.has(c));
      el.classList.toggle("zone", zone.has(c) && h.cell !== c);
      el.classList.toggle("marked", marked.has(c));
      el.classList.toggle("same", !!same && v === same && c !== selected);
      if (v) {
        el.textContent = v;
      } else if (h && h.cell === c) {
        el.innerHTML = `<span class="ghost">${h.digit}</span>`;
      } else if (cand && cand[c]) {
        const ds = new Set(S.digitsOf(cand[c]));
        el.innerHTML = `<span class="cands" style="--across:${across}">${Array.from({ length: L.size }, (_, i) => `<i>${ds.has(i + 1) ? i + 1 : ""}</i>`).join("")}</span>`;
      } else {
        el.textContent = "";
      }
      el.setAttribute("aria-label", `${S.cellName(L, c)}: ${v || "empty"}`);
      el.tabIndex = c === selected ? 0 : -1;
    });

    const counts = new Array(L.size + 1).fill(0);
    grid.forEach((v) => { counts[v]++; });
    padEl.querySelectorAll(".hl-key").forEach((b) => {
      const d = Number(b.dataset.digit);
      if (!d) return;
      const left = L.size - counts[d];
      b.querySelector("small").textContent = left > 0 ? `${left} left` : "done";
      b.classList.toggle("is-used", left <= 0);
    });
  }

  /* ---------- the advice ---------- */

  function show(answer, why, { steps = [], actions = false, trouble = false } = {}) {
    answerEl.textContent = answer;
    whyEl.textContent = why;
    stepsEl.textContent = "";
    steps.forEach((t) => {
      const li = document.createElement("li");
      li.textContent = t;
      stepsEl.appendChild(li);
    });
    stepsEl.hidden = !steps.length;
    actionsEl.hidden = !actions;
    adviceEl.classList.toggle("trouble", trouble);
  }

  const count = (n) => `${n} number${n === 1 ? "" : "s"}`;

  function renderAdvice() {
    const a = analysis;
    switch (a.mode) {
      case "empty":
        show("Type in your puzzle", "Tap a square, then a number (or use your keyboard). Or tap Example for one to try.");
        break;
      case "clash":
        show(a.title, "Change one of the red squares.", { trouble: true });
        break;
      case "none":
        show("This puzzle has no answer",
          a.suspects.length ? `${a.suspects.length === 1 ? "The marked square is" : "One of the marked squares is"} probably wrong: check it against your puzzle.`
            : "One of the numbers is wrong somewhere: check them against your puzzle.",
          { trouble: true });
        break;
      case "open":
        show("Keep typing it in", `${count(a.filled)} so far, and more than one answer still fits. Hints start once only one does.`);
        break;
      case "unknown":
        show("Keep typing it in", `${count(a.filled)} so far: too few to check yet.`);
        break;
      case "solved":
        show("Solved!", a.title);
        break;
      default:
        show(a.words.answer, a.words.why, { steps: a.words.steps, actions: true });
        $("fill").textContent = `Fill in the ${a.hint.digit}`;
    }
    $("example").classList.toggle("hl-btn--primary", a.mode === "empty" || a.mode === "solved");
  }

  /* ---------- the controls ---------- */

  function renderControls() {
    sizesEl.querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(Number(b.dataset.size) === state.size)));
    diagonalEl.checked = state.diagonal;
    windowsEl.checked = state.windows;
    $("windows-row").hidden = state.size !== 9;
    document.querySelectorAll(".range").forEach((el) => { el.textContent = `1 to ${state.size}`; });
    $("undo").disabled = !history.length;
    $("clear").disabled = !state.grid.some(Boolean);
  }

  function update() {
    analysis = S.analyse(state);
    build();
    renderBoard();
    renderAdvice();
    renderControls();
    save();
    window.SudokuApp.analysis = analysis;
  }

  boardEl.addEventListener("click", (e) => {
    const el = e.target.closest(".cell");
    if (!el) return;
    selected = Number(el.dataset.cell);
    renderBoard();
  });

  padEl.addEventListener("click", (e) => {
    const b = e.target.closest(".hl-key");
    if (!b) return;
    put(selected, Number(b.dataset.digit));
  });

  $("fill").addEventListener("click", () => {
    if (analysis.mode !== "hint") return;
    const { cell, digit } = analysis.hint;
    const grid = state.grid.slice(), by = state.by.slice();
    grid[cell] = digit;
    by[cell] = 1;
    selected = cell;
    change(withGrid(grid, by));
  });

  $("solve-all").addEventListener("click", () => {
    if (analysis.mode !== "hint") return;
    const grid = state.grid.slice(), by = state.by.slice();
    analysis.solution.forEach((v, c) => { if (!grid[c]) { grid[c] = v; by[c] = 1; } });
    change(withGrid(grid, by));
  });

  sizesEl.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || Number(b.dataset.size) === state.size) return;
    selected = 0;
    change({ ...state, size: Number(b.dataset.size), grid: null, by: null });
  });

  diagonalEl.addEventListener("change", () => change({ ...state, diagonal: diagonalEl.checked }));
  windowsEl.addEventListener("change", () => change({ ...state, windows: windowsEl.checked }));
  candsEl.addEventListener("change", () => { renderBoard(); save(); });

  $("undo").addEventListener("click", () => {
    if (!history.length) return;
    state = history.pop();
    if (selected >= state.grid.length) selected = 0;
    update();
  });

  $("clear").addEventListener("click", () => {
    selected = 0;
    change({ ...state, grid: null, by: null });
  });

  $("example").addEventListener("click", () => {
    const grid = S.generate(state.size, state);
    selected = grid.indexOf(0);
    change({ ...state, grid, by: null });
  });

  /* ---------- keyboard and pasting ---------- */

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest && e.target.closest("input, select, textarea")) return;
    const n = state.size;
    const r = Math.floor(selected / n), c = selected % n;
    const moves = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
    if (moves[e.key]) {
      const [dr, dc] = moves[e.key];
      const nr = Math.min(n - 1, Math.max(0, r + dr)), nc = Math.min(n - 1, Math.max(0, c + dc));
      selected = nr * n + nc;
      renderBoard();
      if (boardEl.contains(document.activeElement)) cells[selected].focus();
      e.preventDefault();
      return;
    }
    if (/^[1-9]$/.test(e.key) && Number(e.key) <= n) { put(selected, Number(e.key)); e.preventDefault(); return; }
    if (["0", ".", " ", "Backspace", "Delete"].includes(e.key)) {
      if (e.key === " " && e.target.closest && e.target.closest("button:not(.cell)")) return;
      put(selected, 0);
      e.preventDefault();
    }
  });

  document.addEventListener("paste", (e) => {
    const text = (e.clipboardData || window.clipboardData).getData("text");
    for (const size of [state.size, 9, 6, 4]) {
      const grid = S.parse(text, size);
      if (grid) {
        e.preventDefault();
        selected = 0;
        change({ ...state, size, grid, by: null });
        return;
      }
    }
  });

  window.SudokuApp = { STORAGE_KEY, get state() { return state; }, get selected() { return selected; }, analysis: null };
  load();
  update();
})();
