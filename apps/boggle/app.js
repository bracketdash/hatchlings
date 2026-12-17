/* Boggle Solver: the page. The rules and the search live in solver.js. */
(() => {
  "use strict";
  const B = window.Boggle;
  const STORAGE_KEY = "boggle";
  const PAGE = 120; // words shown at a time; more on request

  const $ = (id) => document.getElementById(id);
  const el = {
    sizes: $("sizes"), board: $("board"), shake: $("shake"), clear: $("clear"), min: $("min"),
    waiting: $("waiting"), found: $("found"), total: $("total"), sort: $("sort"), words: $("words"), more: $("more"),
  };

  let state = B.normalize(null);
  let trie = null;     // built from the word list the first time a board is full
  let results = null;  // the words on the current board, or null while it isn't full
  let shown = PAGE;
  let lit = -1;        // the word whose path is lit on the board
  let inputs = [];

  /* ---------- saving ---------- */

  function load() {
    try { state = B.normalize(JSON.parse(localStorage.getItem(STORAGE_KEY) || "null")); }
    catch (e) { state = B.normalize(null); }
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* private mode: carry on */ }
  }

  /* ---------- the board ---------- */

  /**
   * SVG links between each pair of cells in a path: short bars across the gap,
   * so the lit cells read as one chain without covering any letter.
   * `center(i)` gives a cell's middle; `tile` is a cell's width.
   */
  function links(path, center, tile) {
    let out = "";
    for (let k = 1; k < path.length; k++) {
      const [x1, y1] = center(path[k - 1]);
      const [x2, y2] = center(path[k]);
      const dx = x2 - x1, dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      const trim = (dx && dy ? 0.56 : 0.4) * tile; // diagonals start out near the corner
      const ux = dx / len, uy = dy / len;
      const f = (v) => Math.round(v * 100) / 100;
      out += `<line x1="${f(x1 + ux * trim)}" y1="${f(y1 + uy * trim)}" x2="${f(x2 - ux * trim)}" y2="${f(y2 - uy * trim)}"/>`;
    }
    return out;
  }

  const show = (cell) => (cell === "qu" ? "Qu" : cell.toUpperCase());

  function buildBoard() {
    const n = state.size;
    el.board.dataset.size = n;
    el.board.style.setProperty("--n", n);
    el.board.innerHTML = "";
    inputs = state.cells.map((cell, i) => {
      const input = document.createElement("input");
      input.className = "hl-tile cell";
      input.type = "text";
      input.autocomplete = "off";
      input.spellcheck = false;
      input.setAttribute("autocapitalize", "characters");
      input.setAttribute("autocorrect", "off");
      input.setAttribute("enterkeyhint", "next");
      input.setAttribute("aria-label", `Row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}`);
      input.dataset.index = i;
      el.board.appendChild(input);
      return input;
    });
    paintBoard();
  }

  function paintBoard() {
    inputs.forEach((input, i) => {
      const cell = state.cells[i];
      if (document.activeElement !== input || input.value !== show(cell)) input.value = cell ? show(cell) : "";
      input.classList.toggle("is-filled", !!cell);
      input.classList.toggle("is-empty", !cell);
      input.classList.toggle("is-qu", cell === "qu");
    });
    paintPath();
  }

  /** Light up the path of word `lit` on the board, with a line from cell to cell. */
  function paintPath() {
    const word = results && lit >= 0 ? results[lit] : null;
    const on = new Set(word ? word.path : []);
    inputs.forEach((input, i) => {
      input.classList.toggle("on-path", on.has(i));
      input.classList.toggle("path-start", !!word && word.path[0] === i);
    });
    el.board.classList.toggle("is-tracing", !!word);
    let trail = el.board.querySelector(".trail");
    if (!word) { if (trail) trail.remove(); }
    else {
      if (!trail) {
        trail = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        trail.setAttribute("class", "trail");
        trail.setAttribute("aria-hidden", "true");
        el.board.appendChild(trail);
      }
      trail.setAttribute("viewBox", `0 0 ${el.board.clientWidth} ${el.board.clientHeight}`);
      const tile = inputs[0].offsetWidth;
      trail.style.setProperty("--link", `${Math.round(tile * 0.24)}px`);
      trail.innerHTML = links(word.path, (i) => [inputs[i].offsetLeft + tile / 2, inputs[i].offsetTop + tile / 2], tile);
    }
    [...el.words.children].forEach((li) => li.classList.toggle("is-lit", Number(li.dataset.index) === lit));
  }

  function setCells(cells) {
    state = { ...state, cells };
    lit = -1;
    shown = PAGE;
    save();
    paintBoard();
    solve();
  }

  /** Put typed or pasted letters in from cell `i` onward; returns the cell after the last one filled. */
  function fill(i, letters) {
    const cells = state.cells.slice();
    let at = i;
    for (const cell of letters) {
      if (at >= cells.length) break;
      cells[at++] = cell;
    }
    setCells(cells);
    return at;
  }

  function focusCell(i) {
    const input = inputs[Math.max(0, Math.min(inputs.length - 1, i))];
    input.focus();
    input.select();
  }

  el.board.addEventListener("focusin", (e) => { if (e.target.matches(".cell")) e.target.select(); });

  el.board.addEventListener("input", (e) => {
    const input = e.target;
    if (!input.matches(".cell")) return;
    const i = Number(input.dataset.index);
    const text = input.value;
    const letters = B.splitCells(text);
    // Most of the time this is one letter typed over the old one. More than that
    // (a phone's autocomplete, or a word typed fast) fills the next cells too.
    if (letters.length > 1 && !/^qu$/i.test(text)) {
      const old = state.cells[i];
      const typed = old && letters[0] === old ? letters.slice(1) : letters;
      focusCell(fill(i, typed));
      return;
    }
    const cell = B.cellValue(text);
    const cells = state.cells.slice();
    cells[i] = cell;
    setCells(cells);
    if (cell && i + 1 < inputs.length) focusCell(i + 1);
  });

  el.board.addEventListener("paste", (e) => {
    const input = e.target;
    if (!input.matches(".cell")) return;
    const letters = B.splitCells((e.clipboardData || window.clipboardData).getData("text"));
    if (!letters.length) return;
    e.preventDefault();
    // A whole board pasted anywhere fills the whole board.
    const start = letters.length >= inputs.length ? 0 : Number(input.dataset.index);
    focusCell(fill(start, letters) - 1);
  });

  el.board.addEventListener("keydown", (e) => {
    const input = e.target;
    if (!input.matches(".cell")) return;
    const i = Number(input.dataset.index);
    const n = state.size;
    const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n };
    if (e.key in moves) {
      const to = i + moves[e.key];
      if (to >= 0 && to < inputs.length) { e.preventDefault(); focusCell(to); }
    } else if (e.key === "Backspace" && !state.cells[i] && i > 0) {
      e.preventDefault();
      const cells = state.cells.slice();
      cells[i - 1] = "";
      setCells(cells);
      focusCell(i - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const empty = state.cells.indexOf("", i + 1);
      if (empty >= 0) focusCell(empty);
      else if (state.cells.indexOf("") >= 0) focusCell(state.cells.indexOf(""));
      else input.blur();
    }
  });

  /* ---------- settings ---------- */

  function paintSettings() {
    for (const b of el.sizes.children) {
      const on = Number(b.dataset.size) === state.size;
      b.classList.toggle("is-selected", on);
      b.setAttribute("aria-checked", on);
      b.tabIndex = on ? 0 : -1;
    }
    el.min.value = String(state.min);
    el.sort.value = state.sort;
  }

  function setSize(size) {
    if (size === state.size) return;
    // Keep what was typed, row by row, as far as it fits.
    const old = state.size;
    const cells = Array.from({ length: size * size }, (_, i) => {
      const r = Math.floor(i / size), c = i % size;
      return r < old && c < old ? state.cells[r * old + c] : "";
    });
    state = B.normalize({ ...state, size, cells, min: B.SIZES[size].min });
    lit = -1;
    shown = PAGE;
    save();
    paintSettings();
    buildBoard();
    solve();
  }

  el.sizes.addEventListener("click", (e) => {
    const b = e.target.closest("[data-size]");
    if (b) setSize(Number(b.dataset.size));
  });
  el.sizes.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const sizes = [4, 5, 6];
    const next = sizes[(sizes.indexOf(state.size) + step + sizes.length) % sizes.length];
    setSize(next);
    el.sizes.querySelector(`[data-size="${next}"]`).focus();
  });

  el.min.addEventListener("change", () => {
    state = { ...state, min: Number(el.min.value) };
    lit = -1;
    shown = PAGE;
    save();
    solve();
  });
  el.sort.addEventListener("change", () => {
    state = { ...state, sort: el.sort.value };
    lit = -1;
    shown = PAGE;
    save();
    solve();
  });
  el.shake.addEventListener("click", () => setCells(B.roll(state.size)));
  el.clear.addEventListener("click", () => {
    setCells(state.cells.map(() => ""));
    focusCell(0);
  });

  /* ---------- the words ---------- */

  function solve() {
    const missing = state.cells.filter((c) => !c).length;
    if (missing) {
      results = null;
      const all = state.cells.length;
      el.waiting.textContent = missing === all
        ? `Fill in all ${all} letters to see the words.`
        : `Fill in all ${all} letters to see the words: ${missing} to go.`;
      el.waiting.hidden = false;
      el.found.hidden = true;
      paintPath();
      return;
    }
    if (!trie) trie = B.compileTrie(HLWords.packed("enable"));
    results = B.solve(state.cells, state.size, trie, { min: state.min }).sort(B.SORTS[state.sort]);
    el.waiting.hidden = true;
    el.found.hidden = false;
    renderWords();
  }

  /** A small picture of the board with the word's path in accent. */
  function miniBoard(path) {
    const n = state.size;
    const unit = 10;
    const on = new Set(path);
    const center = (i) => [(i % n) * unit + unit / 2, Math.floor(i / n) * unit + unit / 2];
    let svg = `<svg class="mini" viewBox="-0.5 -0.5 ${n * unit + 1} ${n * unit + 1}" aria-hidden="true">`;
    state.cells.forEach((cell, i) => {
      const [x, y] = center(i);
      svg += `<rect class="${on.has(i) ? "m-on" : "m-off"}${path[0] === i ? " m-start" : ""}" x="${x - 4.4}" y="${y - 4.4}" width="8.8" height="8.8" rx="1.6"/>`;
    });
    svg += `<g class="m-links">${links(path, center, 8.8)}</g>`;
    state.cells.forEach((cell, i) => {
      const [x, y] = center(i);
      svg += `<text class="${on.has(i) ? "m-on" : "m-off"}" x="${x}" y="${y}">${show(cell)}</text>`;
    });
    return svg + "</svg>";
  }

  function renderWords() {
    const total = results.reduce((sum, w) => sum + w.points, 0);
    const shortest = `${state.min} letters or more`;
    if (!results.length) {
      el.total.textContent = `No words of ${shortest} on this board.`;
      el.words.innerHTML = "";
      el.words.hidden = true;
      el.more.hidden = true;
      el.sort.hidden = true;
      return;
    }
    el.words.hidden = false;
    el.words.dataset.size = state.size;
    el.sort.hidden = false;
    el.total.innerHTML = `<b>${results.length.toLocaleString("en")}</b> ${results.length === 1 ? "word" : "words"}, ` +
      `<b>${total.toLocaleString("en")}</b> ${total === 1 ? "point" : "points"}`;
    el.words.innerHTML = results.slice(0, shown).map((w, i) =>
      `<li tabindex="0" data-index="${i}" aria-label="${w.word}, ${w.points} ${w.points === 1 ? "point" : "points"}">` +
      miniBoard(w.path) +
      `<span class="word">${w.word.toUpperCase()}</span>` +
      `<span class="hl-results__meta">${w.points} ${w.points === 1 ? "pt" : "pts"}</span></li>`).join("");
    const left = results.length - shown;
    el.more.hidden = left <= 0;
    el.more.textContent = `Show ${Math.min(PAGE, left)} more (${left.toLocaleString("en")} left)`;
    paintPath();
  }

  el.more.addEventListener("click", () => {
    shown += PAGE;
    renderWords();
  });

  const pick = (e) => {
    const li = e.target.closest("li[data-index]");
    if (!li) return;
    const i = Number(li.dataset.index);
    if (i !== lit) { lit = i; paintPath(); }
  };
  el.words.addEventListener("mouseover", pick);
  el.words.addEventListener("focusin", pick);
  el.words.addEventListener("click", pick);
  el.words.addEventListener("mouseleave", () => {
    if (el.words.contains(document.activeElement)) return;
    lit = -1;
    paintPath();
  });
  el.words.addEventListener("focusout", (e) => {
    if (el.words.contains(e.relatedTarget)) return;
    lit = -1;
    paintPath();
  });

  /* ---------- start ---------- */

  load();
  paintSettings();
  buildBoard();
  solve();

  window.BoggleApp = {
    STORAGE_KEY,
    get state() { return state; },
    get results() { return results; },
    get lit() { return lit; },
  };
})();
