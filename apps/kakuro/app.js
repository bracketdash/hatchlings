/* Kakuro Solver: the page. The rules and the solver live in solver.js. */
(() => {
  "use strict";
  const S = window.KakuroSolver;
  const STORAGE_KEY = "kakuro";
  const HISTORY_LIMIT = 200;
  const MAX_MS = 4000; // past this, the solver gives up rather than freeze the page

  const $ = (id) => document.getElementById(id);
  const boardEl = $("board");
  const bar = $("bar");
  const said = $("said");
  const note = $("note");
  const sizesEl = $("sizes");
  const modesEl = $("modes");
  const acrossIn = $("across");
  const downIn = $("down");

  /** A fresh board: the top row and left column black, the rest white. */
  function fresh(n) {
    const white = new Array(n * n).fill(0);
    for (let r = 1; r < n; r++) for (let c = 1; c < n; c++) white[r * n + c] = 1;
    return { size: n, white, across: new Array(n * n).fill(0), down: new Array(n * n).fill(0) };
  }

  /** A saved puzzle, or a fresh 8 × 8: whatever comes in, a good state comes out. */
  function normalize(s) {
    const n = s && S.SIZES.includes(s.size) ? s.size : 8;
    const N = n * n;
    const list = (x, ok) => Array.isArray(x) && x.length === N && x.every(ok);
    if (!s || !list(s.white, (v) => v === 0 || v === 1)) return { ...fresh(n), solved: false };
    const sum = (v) => Number.isInteger(v) && v >= 0 && v <= 45;
    const across = list(s.across, sum) ? s.across.slice() : new Array(N).fill(0);
    const down = list(s.down, sum) ? s.down.slice() : new Array(N).fill(0);
    // A white square has no sums.
    s.white.forEach((w, i) => { if (w) { across[i] = 0; down[i] = 0; } });
    return { size: n, white: s.white.slice(), across, down, solved: !!s.solved };
  }

  let state = normalize(null);
  let history = HLStore.history(HISTORY_LIMIT);
  let mode = "paint";
  let selected = 0;
  let answer = null;
  let pending = 0;

  function load() {
    const saved = HLStore.read(STORAGE_KEY);
    if (!saved || typeof saved !== "object") return;
    state = normalize(saved.state);
    history = HLStore.history(HISTORY_LIMIT, saved.history, normalize);
    if (saved.mode === "sums") mode = "sums";
  }

  function save() {
    HLStore.write(STORAGE_KEY, { state, mode, history: history.list }, { shrink: () => history.halve() });
  }

  /** The runs that start at black square i: { across, down }, each a run or null. */
  function headsAt(i) {
    const out = { across: null, down: null };
    for (const r of S.runs(state.size, state.white, state.across, state.down)) if (r.head === i) out[r.dir] = r;
    return out;
  }

  /** Replace the puzzle, keeping the old one for Undo. Any answer goes. */
  function change(next) {
    history.push(state);
    state = normalize({ ...next, solved: false });
    if (selected >= state.white.length) selected = 0;
    forget();
    update();
  }

  function forget() {
    answer = null;
    pending++;
    show("");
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
    boardEl.textContent = "";
    squares = [];
    for (let i = 0; i < n * n; i++) {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "hl-plain sq";
      el.dataset.i = i;
      el.innerHTML = '<span class="dn"></span><span class="ac"></span><span class="digit"></span>';
      boardEl.appendChild(el);
      squares.push(el);
    }
    sizesEl.querySelectorAll("[data-size]").forEach((b) => b.setAttribute("aria-checked", String(+b.dataset.size === n)));
  }

  function draw() {
    build();
    const { size: n, white, across, down } = state;
    const bad = new Set(S.clashes(n, white, across, down));
    const runs = S.runs(n, white, across, down);
    const heads = new Map();
    for (const r of runs) if (r.head >= 0) heads.set(r.head, { ...(heads.get(r.head) || {}), [r.dir]: r });
    squares.forEach((el, i) => {
      const w = !!white[i], h = heads.get(i) || {};
      const r = Math.floor(i / n) + 1, c = (i % n) + 1;
      el.classList.toggle("white", w);
      el.classList.toggle("black", !w);
      el.classList.toggle("head", !w && !!(h.across || h.down));
      el.classList.toggle("is-selected", mode === "sums" && i === selected);
      el.classList.toggle("is-error", bad.has(i));
      el.querySelector(".digit").textContent = w && answer ? answer[i] : "";
      el.querySelector(".ac").textContent = !w && h.across && across[i] ? across[i] : "";
      el.querySelector(".dn").textContent = !w && h.down && down[i] ? down[i] : "";
      el.tabIndex = i === selected ? 0 : -1;
      let what;
      if (w) what = answer ? `white, ${answer[i]}` : "white";
      else {
        const parts = [];
        if (h.across) parts.push(`across ${across[i] || "no sum yet"}`);
        if (h.down) parts.push(`down ${down[i] || "no sum yet"}`);
        what = parts.length ? `black, ${parts.join(", ")}` : "black";
      }
      el.setAttribute("aria-label", `Row ${r}, column ${c}: ${what}`);
    });
    modesEl.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.mode === mode)));
    drawSums();
    const any = white.some(Boolean);
    $("solve").disabled = !any;
    $("undo").disabled = !history.canUndo();
    const f = fresh(n);
    $("clear").disabled = f.white.every((v, i) => v === white[i]) && !across.some(Boolean) && !down.some(Boolean);
  }

  /** The sum fields: for the selected black square, the runs it heads. */
  function drawSums() {
    const box = $("sums"), hint = $("sums-hint");
    box.hidden = mode !== "sums";
    if (mode !== "sums") return;
    const i = selected, n = state.size;
    const h = state.white[i] ? {} : headsAt(i);
    const fields = [[acrossIn, "across"], [downIn, "down"]];
    for (const [input, dir] of fields) {
      const run = h[dir];
      input.disabled = !run;
      const v = run ? state[dir][i] : 0;
      if (document.activeElement !== input) input.value = v ? v : "";
      const [lo, hi] = run ? S.range(run.cells.length) : [0, 0];
      input.placeholder = run ? `${lo} to ${hi}` : "";
      input.classList.toggle("is-invalid", !!(run && v && (v < lo || v > hi)));
    }
    const where = `row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}`;
    hint.textContent = h.across || h.down
      ? `Sums for the black square at ${where}.`
      : "Tap a black square that starts a run.";
  }

  function update() {
    draw();
    save();
  }

  function show(how, words) {
    bar.className = "hl-status-bar" + (how ? " " + how : "");
    note.hidden = !words;
    note.textContent = words || "";
    said.textContent = how === "is-done" ? `Solved. ${words || ""}`.trim() : how === "is-error" ? words || "No answer fits these sums." : "";
  }

  function solve() {
    if (!state.white.some(Boolean)) return;
    const mine = ++pending;
    show("is-busy");
    setTimeout(() => {
      if (mine !== pending) return;
      const { size, white, across, down } = state;
      const missing = S.runs(size, white, across, down).filter((r) => !r.sum).length;
      const found = S.solveAll(size, white, across, down, 2, MAX_MS);
      answer = found[0] || null;
      state.solved = !!answer && !found.gaveUp;
      if (found.gaveUp && !answer) show("is-error", "This one was taking too long, so it stopped. Check the sums, or add any that are missing.");
      else if (!answer) show("is-error", "No answer fits these sums.");
      else if (found.length > 1) {
        show("is-done", missing ? `${missing === 1 ? "A run has" : `${missing} runs have`} no sum, so there's more than one answer. Here's one.`
          : "This puzzle has more than one answer. Here's one.");
      } else if (found.gaveUp) show("is-done", "Here's one answer. It ran out of time to check for a second.");
      else show("is-done");
      update();
    }, 30);
  }

  /* ---------- events ---------- */

  boardEl.addEventListener("click", (e) => {
    const sq = e.target.closest(".sq");
    if (!sq) return;
    const i = +sq.dataset.i;
    selected = i;
    if (mode === "paint") {
      const white = state.white.slice(), across = state.across.slice(), down = state.down.slice();
      white[i] = white[i] ? 0 : 1;
      across[i] = 0; down[i] = 0;
      change({ ...state, white, across, down });
    } else {
      draw();
      // Straight to the first sum this square needs.
      if (!state.white[i]) {
        const first = !acrossIn.disabled ? acrossIn : !downIn.disabled ? downIn : null;
        if (first && e.detail !== 0) first.focus({ preventScroll: true });
      }
    }
  });

  for (const [input, dir] of [[acrossIn, "across"], [downIn, "down"]]) {
    input.addEventListener("input", () => {
      const v = Math.max(0, Math.min(45, Math.floor(Number(input.value)) || 0));
      if (state[dir][selected] === v) return;
      const list = state[dir].slice();
      list[selected] = v;
      change({ ...state, [dir]: list });
    });
  }

  modesEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-mode]");
    if (!b || b.dataset.mode === mode) return;
    mode = b.dataset.mode;
    update();
  });

  $("solve").addEventListener("click", solve);

  sizesEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-size]");
    const n = b && +b.dataset.size;
    if (!n || n === state.size) return;
    // What fits on the new board stays; new rows and columns start white.
    const old = state.size, next = fresh(n);
    for (let r = 0; r < Math.min(n, old); r++) for (let c = 0; c < Math.min(n, old); c++) {
      const a = r * old + c, z = r * n + c;
      next.white[z] = state.white[a];
      next.across[z] = state.across[a];
      next.down[z] = state.down[a];
    }
    change(next);
  });

  $("undo").addEventListener("click", () => {
    if (!history.canUndo()) return;
    state = normalize({ ...history.undo(), solved: false });
    if (selected >= state.white.length) selected = 0;
    forget();
    update();
  });

  $("clear").addEventListener("click", () => change(fresh(state.size)));

  let lastPuzzle = null;
  $("random").addEventListener("click", () => {
    const text = HLRandom.another(KakuroPuzzles[state.size], lastPuzzle);
    lastPuzzle = text;
    mode = "sums";
    change(S.parse(text));
  });

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches("input")) return;
    const to = HLGrid.arrow(selected, e.key, state.size);
    if (to >= 0) {
      e.preventDefault();
      selected = to;
      draw();
      if (boardEl.contains(document.activeElement)) squares[selected].focus();
    }
  });

  load();
  draw();
  if (state.solved) solve();
})();
