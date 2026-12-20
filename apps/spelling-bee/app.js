/* Spelling Bee Solver: the page. The rules and the search live in bee.js. */
(() => {
  "use strict";
  const B = window.SpellingBee;
  const STORAGE_KEY = "spellingbee";
  const NAMES = ["Center letter", "Top letter", "Top right letter", "Bottom right letter", "Bottom letter", "Bottom left letter", "Top left letter"];

  const $ = (id) => document.getElementById(id);
  const el = {
    hive: $("hive"), random: $("random"), clear: $("clear"), waiting: $("waiting"), solved: $("solved"),
    views: $("views"), answers: $("answers"), hints: $("hints"), total: $("total"), sort: $("sort"),
    words: $("words"), rare: $("rare"), rareTitle: $("rare-title"), rareWords: $("rare-words"),
    found: $("found"), left: $("left"), grid: $("grid"), pairs: $("pairs"),
  };

  let state = B.normalize(HLStore.read(STORAGE_KEY)); // a broken save starts fresh
  let answers = []; // every answer for the current hive, or [] while it isn't complete
  const save = () => HLStore.write(STORAGE_KEY, state);

  const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
  const foundWords = () => state.found.toLowerCase().split(/[^a-z]+/).filter(Boolean);

  /* ---------- the hive ---------- */

  const inputs = Array.from({ length: B.SIZE }, (_, i) => {
    const input = document.createElement("input");
    input.className = "cell" + (i === 0 ? " is-center" : "");
    input.type = "text";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.setAttribute("autocapitalize", "characters");
    input.setAttribute("autocorrect", "off");
    input.setAttribute("enterkeyhint", "next");
    input.setAttribute("aria-label", NAMES[i]);
    input.dataset.index = i;
    el.hive.appendChild(input);
    return input;
  });

  function paintHive() {
    const twice = B.repeats(state.cells.join(""));
    inputs.forEach((input, i) => {
      const cell = state.cells[i];
      if (input.value !== cell.toUpperCase()) input.value = cell.toUpperCase();
      input.classList.toggle("is-error", !!cell && twice.includes(cell));
      input.setAttribute("aria-invalid", !!cell && twice.includes(cell));
    });
  }

  function setCells(cells) {
    state = { ...state, cells };
    save();
    paintHive();
    solve();
  }

  /** Put letters in from cell `i` onward; returns the cell after the last one filled. */
  function fill(i, letters) {
    const cells = state.cells.slice();
    let at = i;
    for (const c of letters) {
      if (at >= cells.length) break;
      cells[at++] = c;
    }
    setCells(cells);
    return at;
  }

  function focusCell(i) {
    const input = inputs[Math.max(0, Math.min(inputs.length - 1, i))];
    input.focus();
    input.select();
  }

  el.hive.addEventListener("focusin", (e) => { if (e.target.matches(".cell")) e.target.select(); });

  el.hive.addEventListener("input", (e) => {
    const input = e.target;
    if (!input.matches(".cell")) return;
    const i = Number(input.dataset.index);
    const letters = B.cleanLetters(input.value);
    // Usually one letter typed over the old one. More than that (autocomplete,
    // or typing fast) runs on into the next cells.
    if (letters.length > 1) {
      const old = state.cells[i];
      const typed = old && letters[0] === old ? letters.slice(1) : letters;
      focusCell(fill(i, typed));
      return;
    }
    const cells = state.cells.slice();
    cells[i] = letters;
    setCells(cells);
    if (letters && i + 1 < inputs.length) focusCell(i + 1);
  });

  el.hive.addEventListener("paste", (e) => {
    const input = e.target;
    if (!input.matches(".cell")) return;
    const letters = B.cleanLetters((e.clipboardData || window.clipboardData).getData("text"));
    if (!letters) return;
    e.preventDefault();
    // All seven pasted anywhere fill the whole hive, the center first.
    const start = letters.length >= B.SIZE ? 0 : Number(input.dataset.index);
    focusCell(fill(start, letters) - 1);
  });

  el.hive.addEventListener("keydown", (e) => {
    const input = e.target;
    if (!input.matches(".cell")) return;
    const i = Number(input.dataset.index);
    if (e.key === "Backspace" && !state.cells[i] && i > 0) {
      e.preventDefault();
      const cells = state.cells.slice();
      cells[i - 1] = "";
      setCells(cells);
      focusCell(i - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const empty = state.cells.indexOf("");
      if (empty >= 0) focusCell(empty);
      else input.blur();
    } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      focusCell(i + (e.key === "ArrowRight" ? 1 : -1));
    }
  });

  el.random.addEventListener("click", () => {
    const letters = B.randomPuzzle(Math.random, state.cells.join(""));
    if (!letters) return;
    // A new puzzle: the words found for the last one don't count here.
    state = { ...state, found: "" };
    el.found.value = "";
    setCells([...letters]);
  });

  el.clear.addEventListener("click", () => {
    state = { ...state, found: "" };
    el.found.value = "";
    setCells(Array(B.SIZE).fill(""));
    focusCell(0);
  });

  /* ---------- the answers ---------- */

  function solve() {
    const letters = state.cells.join("");
    const twice = B.repeats(letters);
    answers = letters.length === B.SIZE && !twice.length ? B.solve(letters) : [];
    el.waiting.hidden = !!answers.length;
    el.solved.hidden = !answers.length;
    if (twice.length) el.waiting.textContent = "Each letter is in the hive only once.";
    else if (letters.length < B.SIZE) el.waiting.textContent = `Fill in all seven letters to see the answers.`;
    else el.waiting.textContent = "No words use these letters.";
    paintAnswers();
    paintHints();
  }

  function wordItem({ word, points, pangram }, found) {
    const li = document.createElement("li");
    li.className = (pangram ? "is-best " : "") + (found.has(word) ? "is-found" : "");
    li.innerHTML = `<span class="word"></span>${pangram ? '<span class="hl-badge hl-badge--accent">Pangram</span>' : ""}<span class="hl-results__meta">${plural(points, "point")}</span>`;
    li.querySelector(".word").textContent = word;
    return li;
  }

  function paintAnswers() {
    const common = answers.filter((a) => a.common);
    const rare = answers.filter((a) => !a.common);
    const found = new Set(foundWords());
    const pangrams = common.filter((a) => a.pangram).length;
    el.total.textContent = common.length
      ? `${plural(common.length, "word")}, ${plural(common.reduce((s, a) => s + a.points, 0), "point")}` + (pangrams ? `, ${plural(pangrams, "pangram")}` : "")
      : "No common words";
    el.words.hidden = !common.length;
    el.words.replaceChildren(...B.order(common, state.sort).map((a) => wordItem(a, found)));
    el.rare.hidden = !rare.length;
    el.rareTitle.textContent = `${plural(rare.length, "rarer word")}`;
    el.rareWords.replaceChildren(...B.order(rare, "az").map(({ word, pangram }) => {
      const li = document.createElement("li");
      li.textContent = word;
      if (pangram) li.className = "is-pangram";
      return li;
    }));
    el.sort.value = state.sort;
  }

  function paintHints() {
    const common = answers.filter((a) => a.common);
    if (!common.length) {
      el.grid.replaceChildren();
      el.pairs.replaceChildren();
      el.left.textContent = "";
      return;
    }
    const h = B.hints(common, foundWords());
    const done = h.words === 0;
    el.left.className = "hl-status " + (done ? "is-done" : "is-quiet");
    el.left.textContent = done
      ? "You found them all!"
      : `${plural(h.words, "word")} and ${plural(h.points, "point")} left` +
        (h.pangrams ? `, with ${plural(h.pangrams, "pangram")}` + (h.perfect ? ` (${h.perfect} perfect)` : "") : "");
    const head = `<thead><tr><th scope="col"></th>${h.lengths.map((n) => `<th scope="col" class="hl-num">${n}</th>`).join("")}<th scope="col" class="hl-num">Σ</th></tr></thead>`;
    const rows = h.firsts.map((f) => {
      const counts = h.lengths.map((n) => h.grid[f][n]);
      const sum = counts.reduce((s, n) => s + n, 0);
      return `<tr${sum ? "" : ' class="is-done"'}><th scope="row">${f.toUpperCase()}</th>${counts.map((n) => `<td class="hl-num">${n || "-"}</td>`).join("")}<td class="hl-num">${sum}</td></tr>`;
    });
    const sums = h.lengths.map((n) => h.firsts.reduce((s, f) => s + h.grid[f][n], 0));
    const foot = `<tfoot><tr><th scope="row">Σ</th>${sums.map((n) => `<td class="hl-num">${n || "-"}</td>`).join("")}<td class="hl-num">${h.words}</td></tr></tfoot>`;
    el.grid.innerHTML = `${head}<tbody>${rows.join("")}</tbody>${foot}`;
    el.pairs.replaceChildren(...h.pairs.map(([p, n]) => {
      const span = document.createElement("span");
      span.textContent = `${p.toUpperCase()}-${n}`;
      return span;
    }));
  }

  el.sort.addEventListener("change", () => {
    state = { ...state, sort: el.sort.value };
    save();
    paintAnswers();
  });

  el.found.addEventListener("input", () => {
    state = { ...state, found: el.found.value.slice(0, 5000) };
    save();
    paintHints();
    paintAnswers();
  });

  /* ---------- Answers or Hints ---------- */

  function paintView() {
    for (const b of el.views.children) {
      const on = b.dataset.view === state.view;
      b.setAttribute("aria-checked", on);
      b.tabIndex = on ? 0 : -1;
    }
    el.answers.hidden = state.view !== "answers";
    el.hints.hidden = state.view !== "hints";
  }

  function setView(view) {
    state = { ...state, view };
    save();
    paintView();
  }

  el.views.addEventListener("click", (e) => {
    const b = e.target.closest("[data-view]");
    if (b) setView(b.dataset.view);
  });
  el.views.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const next = state.view === "answers" ? "hints" : "answers";
    setView(next);
    el.views.querySelector(`[data-view="${next}"]`).focus();
  });

  /* ---------- start ---------- */

  el.found.value = state.found;
  paintHive();
  paintView();
  solve();
  window.SpellingBeeApp = { get state() { return state; }, get answers() { return answers; } };
})();
