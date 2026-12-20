/* Hardest Wordle: the page. The answers come from rules.js. */
(() => {
  "use strict";
  const HW = window.HardestWordle;
  const STORAGE_KEY = "hardest-wordle";

  const $ = (id) => document.getElementById(id);
  const els = {
    status: $("status"), facts: $("facts"), board: $("board"), hint: $("hint"), keyboard: $("keyboard"),
    over: $("over"), overTitle: $("over-title"), overText: $("over-text"),
    giveUp: $("give-up"), again: $("again"),
    setup: $("setup"), pool: $("pool"), poolHint: $("pool-hint"), hard: $("hard"), newGame: $("new"),
  };

  let game = HW.normalizeGame(null); // { pool, hard, rows, over, secret }
  let next = { pool: "wordle", hard: false }; // the settings for the next new game
  let best = {};   // fewest guesses to win, by "pool" or "pool-hard"
  let typed = "";  // the letters of the next guess so far
  let left = 0;    // how many words still fit
  let message = "";
  let fresh = -1;  // the row that just came in, to turn its tiles over

  /* ---------- saving ---------- */

  const bestKey = (g) => g.pool + (g.hard ? "-hard" : "");

  function load() {
    const saved = HLStore.read(STORAGE_KEY);
    if (!saved || typeof saved !== "object") return;
    try {
      game = HW.normalizeGame(saved.game);
      next = { pool: HW.POOLS[saved.next && saved.next.pool] ? saved.next.pool : game.pool, hard: saved.next ? saved.next.hard === true : game.hard };
      for (const [k, v] of Object.entries(saved.best && typeof saved.best === "object" ? saved.best : {})) {
        if (/^(wordle|any)(-hard)?$/.test(k) && Number.isInteger(v) && v > 0) best[k] = v;
      }
    } catch (e) { game = HW.normalizeGame(null); /* a broken save starts fresh */ }
  }

  function save() {
    HLStore.write(STORAGE_KEY, { game, next, best });
  }

  /* ---------- playing ---------- */

  const playing = () => !game.over;

  function type(letter) {
    if (!playing() || typed.length >= 5) return;
    typed += letter;
    message = "";
    render();
  }

  function erase() {
    if (!playing() || !typed.length) return;
    typed = typed.slice(0, -1);
    message = "";
    render();
  }

  function submit() {
    if (!playing()) return;
    const problem = HW.problem(typed, game.rows, game.hard);
    if (problem) {
      message = problem;
      shake();
      render();
      return;
    }
    const r = HW.respond(game.pool, game.rows, typed);
    game.rows.push({ word: typed, colors: r.colors });
    fresh = game.rows.length - 1;
    left = r.left;
    typed = "";
    message = "";
    if (r.win) {
      game.over = "won";
      const k = bestKey(game);
      if (!best[k] || game.rows.length < best[k]) best[k] = game.rows.length;
    }
    save();
    render();
  }

  function shake() {
    const row = els.board.querySelector(".row.is-typing");
    if (!row || HLGames.calm()) return;
    row.classList.remove("is-shaking");
    void row.offsetWidth; // start the animation again
    row.classList.add("is-shaking");
  }

  function giveUp() {
    if (!playing() || !game.rows.length) return;
    game.secret = HW.reveal(game.pool, game.rows);
    if (!game.secret) return;
    game.over = "gave-up";
    typed = "";
    message = "";
    save();
    render();
  }

  function newGame() {
    game = HW.normalizeGame({ pool: next.pool, hard: next.hard });
    typed = "";
    message = "";
    fresh = -1;
    left = HW.candidates(game.pool, game.rows).length;
    els.setup.open = false;
    save();
    render();
  }

  /* ---------- drawing ---------- */

  const TILE = { g: "is-correct", y: "is-present", "-": "is-absent" };
  const COLOR_WORD = { g: "green", y: "yellow", "-": "gray" };

  function tile(letter, state, i, isFresh) {
    const delay = isFresh ? ` style="--i:${i}"` : "";
    return `<span class="hl-tile ${state}${isFresh ? " is-fresh" : ""}"${delay}>${letter ? letter.toUpperCase() : ""}</span>`;
  }

  function renderBoard() {
    const rows = game.rows.map((r, n) => {
      const label = `Guess ${n + 1}: ${r.word.toUpperCase()}, ${[...r.colors].map((c) => COLOR_WORD[c]).join(" ")}`;
      return `<div class="row" role="img" aria-label="${label}">${[...r.word].map((l, i) => tile(l, TILE[r.colors[i]], i, n === fresh)).join("")}</div>`;
    });
    if (playing()) {
      const cells = Array.from({ length: 5 }, (_, i) => tile(typed[i], typed[i] ? "is-filled" : "is-empty", i, false));
      rows.push(`<div class="row is-typing" aria-label="Your next guess: ${typed.toUpperCase() || "empty"}">${cells.join("")}</div>`);
    }
    // At least six rows, so a new game looks like Wordle; there's no limit, though.
    while (rows.length < 6) rows.push(`<div class="row" aria-hidden="true">${tile("", "is-empty").repeat(5)}</div>`);
    els.board.innerHTML = rows.join("");
    fresh = -1;
    const typing = els.board.querySelector(".is-typing");
    if (typing && game.rows.length >= 5) typing.scrollIntoView({ block: "nearest" });
  }

  const KEYS = ["qwertyuiop", "asdfghjkl", "+zxcvbnm<"];
  const KEY_STATE = { g: "is-correct", y: "is-present", "-": "is-absent" };
  const BACKSPACE = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" /><path d="M11.5 9.5l5 5M16.5 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>';

  function renderKeyboard() {
    if (!els.keyboard.children.length) {
      els.keyboard.innerHTML = KEYS.map((row) => `<div class="keys">${[...row].map((k) =>
        k === "+" ? '<button type="button" class="key key--wide" data-key="enter">Enter</button>'
        : k === "<" ? `<button type="button" class="key key--wide" data-key="back" aria-label="Erase a letter">${BACKSPACE}</button>`
        : `<button type="button" class="key" data-key="${k}">${k.toUpperCase()}</button>`).join("")}</div>`).join("");
    }
    const states = HW.letterStates(game.rows);
    els.keyboard.querySelectorAll(".key").forEach((b) => {
      const k = b.dataset.key;
      b.classList.remove("is-correct", "is-present", "is-absent");
      if (states[k]) b.classList.add(KEY_STATE[states[k]]);
      b.disabled = !playing() || (k === "enter" ? typed.length !== 5 : k === "back" ? !typed.length : typed.length >= 5);
      if (k.length === 1) b.setAttribute("aria-label", states[k] ? `${k.toUpperCase()}, ${COLOR_WORD[states[k]]}` : k.toUpperCase());
    });
  }

  function render() {
    const n = game.rows.length;
    els.status.textContent = game.over === "won" ? "You found it!" : game.over === "gave-up" ? "Game over" : `Guess ${n + 1}`;
    els.status.classList.toggle("is-over", !!game.over);
    const fact = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
    els.facts.innerHTML = fact("Words that fit", game.over === "won" ? 1 : left.toLocaleString("en"))
      + fact("Best", best[bestKey(game)] || "–")
      + (game.hard ? fact("Mode", "Hard") : "");

    renderBoard();
    renderKeyboard();
    els.keyboard.hidden = !!game.over;

    els.hint.textContent = message || (game.over ? ""
      : n === 0 ? "Type a five-letter word, then press Enter."
      : left === 1 ? "Only one word fits now. Can you find it?"
      : "");
    els.hint.classList.toggle("is-problem", !!message);

    els.over.hidden = !game.over;
    if (game.over === "won") {
      els.overTitle.textContent = `Solved in ${n} ${n === 1 ? "guess" : "guesses"}`;
      const k = bestKey(game);
      els.overText.textContent = best[k] === n ? "That's your best yet." : `Your best is ${best[k]}.`;
    } else if (game.over === "gave-up") {
      els.overTitle.innerHTML = `The word was <b>${game.secret.toUpperCase()}</b>`;
      els.overText.textContent = left > 1 ? `It could have been any of ${left.toLocaleString("en")} words.` : "Better luck next time.";
    }
    els.giveUp.hidden = !!game.over;
    els.giveUp.disabled = !n;
    els.again.hidden = !game.over;

    els.hard.checked = next.hard;
    els.poolHint.textContent = next.pool === "wordle"
      ? "The 2,309 words Wordle picks its answers from."
      : "All 14,855 words Wordle takes, rare ones too.";
    window.HardestWordleApp.left = left;
  }

  /* ---------- controls ---------- */

  els.keyboard.addEventListener("click", (e) => {
    const b = e.target.closest(".key");
    if (!b || b.disabled) return;
    const k = b.dataset.key;
    if (k === "enter") submit();
    else if (k === "back") erase();
    else type(k);
  });

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest && e.target.closest("input, select, textarea, dialog")) return;
    if (/^[a-z]$/i.test(e.key)) { type(e.key.toLowerCase()); e.preventDefault(); }
    else if (e.key === "Backspace") { erase(); e.preventDefault(); }
    else if (e.key === "Enter" && !(e.target.closest && e.target.closest("button, summary"))) { submit(); e.preventDefault(); }
  });

  HLGames.confirm(els.giveUp, { again: "Tap again to give up", onConfirm: giveUp });
  els.again.addEventListener("click", newGame);
  HLGames.confirm(els.newGame, {
    again: "Tap again to give up this game",
    when: () => playing() && game.rows.length > 0,
    onConfirm: newGame,
  });
  const poolChoice = HLGames.choice(els.pool, {
    label: "Answers",
    options: [{ id: "wordle", name: "Wordle's" }, { id: "any", name: "Any word" }],
    value: next.pool,
    onPick(id) { next.pool = id; save(); render(); },
  });
  els.hard.addEventListener("change", () => { next.hard = els.hard.checked; save(); render(); });

  window.HardestWordleApp = {
    STORAGE_KEY,
    get game() { return game; },
    get typed() { return typed; },
    get best() { return { ...best }; },
    left: 0,
    newGame,
  };
  load();
  left = HW.candidates(game.pool, game.rows).length;
  poolChoice.set(next.pool); // it was drawn before the save was read
  render();
})();
