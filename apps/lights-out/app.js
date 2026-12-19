/* Lights Out Solver: the page. The rules and the solver live in solver.js.
   The answer is worked out again after every change (it takes well under a
   millisecond), so with "Show the presses" on you can play along: press a
   marked light and its mark goes away. */
(() => {
  "use strict";
  const S = window.LightsOutSolver;
  const STORAGE_KEY = "lightsout";
  const HISTORY_LIMIT = 200;
  const HINTS = {
    setup: "A tap turns one light on or off, to copy your puzzle.",
    play: "A tap presses a light: it and the lights beside it flip.",
  };

  const $ = (id) => document.getElementById(id);
  const boardEl = $("board");
  const bar = $("bar");
  const note = $("note");
  const said = $("said");
  const sizesEl = $("sizes");
  const modesEl = $("modes");
  const showIn = $("show");

  /** A saved board, or a 5 × 5 with every light off: whatever comes in, a good state comes out. */
  function normalize(s) {
    const n = s && S.SIZES.includes(s.size) ? s.size : 5;
    const ok = s && Array.isArray(s.lights) && s.lights.length === n * n && s.lights.every((v) => v === 0 || v === 1);
    return { size: n, lights: ok ? s.lights.slice() : new Array(n * n).fill(0) };
  }

  let state = normalize(null);
  let history = HLStore.history(HISTORY_LIMIT);
  let mode = "setup";
  let show = false;
  let selected = 0;
  let lastSaid = "";

  function load() {
    const saved = HLStore.read(STORAGE_KEY);
    if (!saved || typeof saved !== "object") return;
    state = normalize(saved.state);
    history = HLStore.history(HISTORY_LIMIT, saved.history, normalize);
    if (saved.mode === "play") mode = "play";
    show = saved.show === true;
  }

  function save() {
    HLStore.write(STORAGE_KEY, { state, mode, show, history: history.list }, { shrink: () => history.halve() });
  }

  function change(next) {
    history.push(state);
    state = normalize(next);
    if (selected >= state.lights.length) selected = 0;
    update();
  }

  /* ---------- the board ---------- */

  let squares = [];
  let builtFor = 0;

  function build() {
    const n = state.size;
    if (builtFor === n) return;
    builtFor = n;
    boardEl.style.setProperty("--n", n);
    boardEl.textContent = "";
    squares = Array.from({ length: n * n }, (_, i) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "hl-plain light";
      el.dataset.i = i;
      return boardEl.appendChild(el);
    });
    sizesEl.querySelectorAll("[data-size]").forEach((b) => b.setAttribute("aria-checked", String(+b.dataset.size === n)));
  }

  function draw() {
    build();
    const n = state.size, lights = state.lights;
    const presses = show ? S.solve(n, lights) : null;
    squares.forEach((el, i) => {
      const on = lights[i] === 1, mark = !!presses && presses[i] === 1;
      el.classList.toggle("is-on", on);
      el.classList.toggle("is-press", mark);
      el.tabIndex = i === selected ? 0 : -1;
      el.setAttribute("aria-label", `Row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}: ${on ? "on" : "off"}${mark ? ", press it" : ""}`);
    });
    modesEl.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.mode === mode)));
    $("mode-hint").textContent = HINTS[mode];
    showIn.checked = show;
    $("undo").disabled = !history.canUndo();
    $("clear").disabled = lights.every((v) => !v);

    // What the bar says.
    const left = lights.filter(Boolean).length;
    let how = "", words = "";
    if (show) {
      const count = presses ? presses.filter(Boolean).length : 0;
      if (!left) { how = "is-done"; words = "Every light is off."; }
      else if (!presses) { how = "is-error"; words = "These lights can't all be turned off."; }
      else { how = "is-done"; words = count === 1 ? "Press the marked light." : `Press the ${count} marked lights, in any order.`; }
    } else if (left === 0 && history.canUndo() && mode === "play") {
      how = "is-done"; words = "Every light is off.";
    }
    bar.className = "hl-status-bar" + (how ? " " + how : "");
    note.hidden = !words;
    note.textContent = words;
    if (words !== lastSaid) said.textContent = words;
    lastSaid = words;
  }

  function update() {
    draw();
    save();
  }

  /* ---------- events ---------- */

  boardEl.addEventListener("click", (e) => {
    const el = e.target.closest(".light");
    if (!el) return;
    const i = +el.dataset.i;
    selected = i;
    if (mode === "play") change({ ...state, lights: S.press(state.size, state.lights, i) });
    else {
      const lights = state.lights.slice();
      lights[i] ^= 1;
      change({ ...state, lights });
    }
  });

  modesEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-mode]");
    if (!b || b.dataset.mode === mode) return;
    mode = b.dataset.mode;
    update();
  });

  showIn.addEventListener("change", () => {
    show = showIn.checked;
    update();
  });

  sizesEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-size]");
    const n = b && +b.dataset.size;
    if (!n || n === state.size) return;
    change({ size: n });
  });

  $("undo").addEventListener("click", () => {
    if (!history.canUndo()) return;
    state = normalize(history.undo());
    if (selected >= state.lights.length) selected = 0;
    update();
  });

  $("clear").addEventListener("click", () => change({ size: state.size }));

  /** A random puzzle: some random presses from all off, so it can always be solved. */
  $("random").addEventListener("click", () => {
    const n = state.size, N = n * n;
    let lights;
    do {
      const picks = HLRandom.shuffle([...Array(N).keys()]).slice(0, Math.max(3, Math.round(N * 0.3)));
      const presses = new Array(N).fill(0);
      for (const i of picks) presses[i] = 1;
      lights = S.pressAll(n, new Array(N).fill(0), presses);
    } while (lights.filter(Boolean).length < Math.min(4, N - 1) || lights.join() === state.lights.join());
    mode = "play";
    change({ size: n, lights });
  });

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const to = HLGrid.arrow(selected, e.key, state.size);
    if (to < 0) return;
    e.preventDefault();
    selected = to;
    draw();
    if (boardEl.contains(document.activeElement)) squares[selected].focus();
  });

  load();
  draw();
})();
