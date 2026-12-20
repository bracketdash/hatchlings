/* Hitori Solver: the page. The rules and the solver live in solver.js. */
(() => {
  "use strict";
  const S = window.HitoriSolver;
  const STORAGE_KEY = "hitori";
  const HISTORY_LIMIT = 200;
  const MAX_MS = 4000; // past this, the solver gives up rather than freeze the page

  const $ = (id) => document.getElementById(id);
  const boardEl = $("board");
  const padEl = $("pad");
  const bar = $("bar");
  const said = $("said");
  const note = $("note");
  const sizesEl = $("sizes");

  /** A saved puzzle, or an empty 8 × 8: whatever comes in, a good state comes out. */
  function normalize(s) {
    const n = s && S.SIZES.includes(s.size) ? s.size : 8;
    const ok = s && Array.isArray(s.cells) && s.cells.length === n * n && s.cells.every((v) => Number.isInteger(v) && v >= 0 && v <= n);
    return { size: n, cells: ok ? s.cells.slice() : new Array(n * n).fill(0), solved: !!(ok && s.solved) };
  }

  let state = normalize(null);
  let history = HLStore.history(HISTORY_LIMIT);
  let selected = 0;   // the square the numbers go into
  let pendingOne = -1; // on boards of 10 and 12, a typed 1 that a second digit could make 10, 11 or 12
  let answer = null;
  let pending = 0;

  function load() {
    const saved = HLStore.read(STORAGE_KEY);
    if (!saved || typeof saved !== "object") return;
    state = normalize(saved.state);
    history = HLStore.history(HISTORY_LIMIT, saved.history, normalize);
  }

  function save() {
    HLStore.write(STORAGE_KEY, { state, history: history.list }, { shrink: () => history.halve() });
  }

  function change(next) {
    history.push(state);
    state = normalize({ ...next, solved: false });
    if (selected >= state.cells.length) selected = 0;
    forget();
    update();
  }

  function forget() {
    answer = null;
    pending++;
    show("");
  }

  /** Put a number in a square (0 to empty it). */
  function put(i, v) {
    if (state.cells[i] === v) return;
    const cells = state.cells.slice();
    cells[i] = v;
    change({ ...state, cells });
  }

  /** Put a number in the selected square and move on to the next. */
  function enter(v) {
    put(selected, v);
    if (selected < state.cells.length - 1) selected++;
    draw();
    focusSelected();
  }

  /* ---------- the board ---------- */

  let squares = [];
  let builtFor = 0;

  function build() {
    const n = state.size;
    if (builtFor === n) return;
    builtFor = n;
    boardEl.style.setProperty("--n", n);
    boardEl.dataset.size = n;
    boardEl.textContent = "";
    squares = Array.from({ length: n * n }, (_, i) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "hl-plain sq";
      el.dataset.i = i;
      el.appendChild(document.createElement("span"));
      return boardEl.appendChild(el);
    });
    sizesEl.querySelectorAll("[data-size]").forEach((b) => b.setAttribute("aria-checked", String(+b.dataset.size === n)));
    // The pad offers the numbers this size uses, and an eraser.
    padEl.textContent = "";
    for (let v = 1; v <= n; v++) padEl.insertAdjacentHTML("beforeend", `<button type="button" class="hl-key" data-n="${v}">${v}</button>`);
    padEl.insertAdjacentHTML("beforeend",
      '<button type="button" class="hl-key" data-erase aria-label="Erase"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">' +
      '<path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg></button>');
    padEl.style.setProperty("--hl-keys-cols", n + 1 <= 7 ? n + 1 : Math.ceil((n + 1) / 2));
  }

  function draw() {
    build();
    const n = state.size;
    squares.forEach((el, i) => {
      const v = state.cells[i], shaded = !!answer && answer[i] === 1;
      el.firstChild.textContent = v || "";
      el.classList.toggle("is-selected", i === selected);
      el.classList.toggle("is-shaded", shaded);
      el.classList.toggle("is-kept", !!answer && !shaded);
      el.tabIndex = i === selected ? 0 : -1;
      const r = Math.floor(i / n) + 1, c = (i % n) + 1;
      el.setAttribute("aria-label", `Row ${r}, column ${c}: ${v || "empty"}${answer ? (shaded ? ", shade it" : ", keep it") : ""}`);
    });
    $("undo").disabled = !history.canUndo();
    $("clear").disabled = state.cells.every((v) => !v);
    $("solve").disabled = state.cells.every((v) => !v);
  }

  function update() {
    draw();
    save();
  }

  function focusSelected() {
    if (boardEl.contains(document.activeElement)) squares[selected].focus();
  }

  function show(how, words) {
    bar.className = "hl-status-bar" + (how ? " " + how : "");
    note.hidden = !words;
    note.textContent = words || "";
    said.textContent = how === "is-done" ? `Solved. ${words || ""}`.trim() : how === "is-error" ? words || "No shading fits this board." : "";
  }

  function solve() {
    const mine = ++pending;
    show("is-busy");
    setTimeout(() => {
      if (mine !== pending) return;
      const { size, cells } = state;
      const empty = cells.filter((v) => !v).length;
      answer = null;
      state.solved = false;
      if (empty) {
        show("is-error", empty === 1 ? "One square is still empty." : `${empty} squares are still empty.`);
      } else {
        const found = S.solveAll(size, cells, 2, MAX_MS);
        answer = found[0] || null;
        state.solved = !!answer && !found.gaveUp;
        if (!answer && found.gaveUp) show("is-error", "This one was taking too long, so it stopped. Check the numbers.");
        else if (!answer) show("is-error", "No shading fits this board. Check the numbers.");
        else if (found.length > 1) show("is-done", "This puzzle has more than one answer. Here's one.");
        else if (found.gaveUp) show("is-done", "Here's one answer. It ran out of time to check for a second.");
        else show("is-done");
      }
      update();
    }, 30);
  }

  /* ---------- events ---------- */

  boardEl.addEventListener("click", (e) => {
    const sq = e.target.closest(".sq");
    if (!sq) return;
    selected = +sq.dataset.i;
    pendingOne = -1;
    draw();
  });

  padEl.addEventListener("click", (e) => {
    const k = e.target.closest(".hl-key");
    if (!k) return;
    pendingOne = -1;
    if (k.hasAttribute("data-erase")) put(selected, 0);
    else enter(+k.dataset.n);
  });

  $("solve").addEventListener("click", solve);

  sizesEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-size]");
    const n = b && +b.dataset.size;
    if (!n || n === state.size) return;
    // Numbers that still fit on the new board stay where they were.
    const old = state.size, cells = new Array(n * n).fill(0);
    for (let r = 0; r < Math.min(n, old); r++) for (let c = 0; c < Math.min(n, old); c++) {
      const v = state.cells[r * old + c];
      if (v <= n) cells[r * n + c] = v;
    }
    pendingOne = -1;
    change({ size: n, cells });
  });

  $("undo").addEventListener("click", () => {
    if (!history.canUndo()) return;
    state = normalize({ ...history.undo(), solved: false });
    if (selected >= state.cells.length) selected = 0;
    pendingOne = -1;
    forget();
    update();
  });

  $("clear").addEventListener("click", () => { selected = 0; pendingOne = -1; change({ size: state.size }); });

  let lastPuzzle = null;
  $("random").addEventListener("click", () => {
    const text = HLRandom.another(HitoriPuzzles[state.size], lastPuzzle);
    lastPuzzle = text;
    pendingOne = -1;
    change(S.parse(text));
  });

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const n = state.size;
    const to = HLGrid.arrow(selected, e.key, n);
    if (to >= 0) {
      e.preventDefault();
      selected = to;
      pendingOne = -1;
      draw();
      focusSelected();
      return;
    }
    if (/^[0-9]$/.test(e.key)) {
      const d = +e.key;
      // A 1 just typed on a board of 10 or 12, then a second digit: 10, 11 or 12.
      if (pendingOne >= 0) {
        const at = pendingOne;
        pendingOne = -1;
        if (10 + d <= n) {
          selected = at;
          enter(10 + d);
          return;
        }
        selected = Math.min(at + 1, n * n - 1);
      }
      if (d === 0) { put(selected, 0); return; }
      if (d > n) return;
      if (d === 1 && n >= 10) {
        // Wait to see if a second digit follows.
        pendingOne = selected;
        put(selected, 1);
        return;
      }
      enter(d);
    } else if (e.key === "Backspace" || e.key === "Delete") {
      pendingOne = -1;
      put(selected, 0);
    } else if (e.key === "Enter" && pendingOne >= 0) {
      // Done with the 1: on to the next square.
      selected = Math.min(pendingOne + 1, n * n - 1);
      pendingOne = -1;
      draw();
      focusSelected();
    }
  });

  load();
  draw();
  if (state.solved) solve();
})();
