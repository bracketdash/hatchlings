/* Code Maker: the page. The answers come from maker.js; the rules from Code Breaker's solver.js. */
(() => {
  "use strict";
  const CB = window.CodeBreaker;
  const CM = window.CodeMaker;
  const STORAGE_KEY = "codemaker";

  const $ = (id) => document.getElementById(id);
  const el = {
    tabs: document.querySelectorAll("[role=tab]"),
    setup: $("setup"), play: $("play"),
    length: $("length"), shorter: $("shorter"), longer: $("longer"),
    low: $("low"), high: $("high"),
    secretRepeats: $("secret-repeats"), guessRepeats: $("guess-repeats"),
    feedback: $("feedback"), feedbackHint: $("feedback-hint"),
    possible: $("possible"), problem: $("problem"), cleared: $("cleared"), clearedText: $("cleared-text"),
    start: $("start"), summary: $("summary"), legend: $("legend"),
    history: $("history"), placeholder: $("placeholder"), placeholderCode: $("placeholder-code"),
    next: $("next"), entry: $("entry"), slots: $("slots"), keypad: $("keypad"),
    erase: $("erase"), submit: $("submit"), entryHint: $("entry-hint"),
    over: $("over"), overTitle: $("over-title"), overText: $("over-text"),
    undo: $("undo"), giveUp: $("give-up"), newGame: $("new-game"),
  };

  let game = CM.normalizeGame(null); // { config, rows, kept, over, secret }
  let tab = "setup";
  let typed = [];        // the digits of the next guess so far
  let cleared = null;    // the game a setup change cleared, for "Bring them back"
  let busy = false;

  /* ---------- saving ---------- */

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved) {
        game = CM.normalizeGame(saved);
        tab = saved.tab === "play" && !CB.configProblem(game.config) ? "play" : "setup";
      }
    } catch (e) { /* a broken save starts fresh */ }
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...game, tab })); } catch (e) { /* carry on */ }
  }

  const clues = () => [...game.kept, ...game.rows].map((r) => CM.toClue(r, game.config));

  /* ---------- setup ---------- */

  const FEEDBACK_HINTS = {
    both: "Bulls (red pins): right digit, right place. Cows (white pins): right digit, wrong place.",
    bulls: "Only how many digits are right and in the right place.",
    cows: "Only how many digits are right but in the wrong place.",
  };

  function renderSetup() {
    const config = game.config;
    el.length.textContent = config.length;
    el.shorter.disabled = config.length <= 2;
    el.longer.disabled = config.length >= 8;
    el.low.value = String(config.low);
    if (!el.high.options.length) {
      for (let d = 1; d <= 9; d++) el.high.add(new Option(String(d), String(d)));
    }
    [...el.high.options].forEach((o) => { o.disabled = Number(o.value) <= config.low; });
    el.high.value = String(config.high);
    el.secretRepeats.checked = config.secretRepeats;
    el.guessRepeats.checked = config.guessRepeats;
    el.feedback.value = config.feedback;
    el.feedbackHint.textContent = FEEDBACK_HINTS[config.feedback];
    const problem = CB.configProblem(config);
    el.problem.hidden = !problem;
    el.problem.textContent = problem;
    el.possible.textContent = problem ? "" : `${CB.codeCount(config).toLocaleString("en")} possible codes.`;
    el.start.disabled = !!problem;
    el.cleared.hidden = !cleared;
    if (cleared) {
      const n = cleared.rows.length;
      el.clearedText.textContent = `Changing the setup cleared your ${n === 1 ? "guess" : `${n} guesses`}.`;
    }
  }

  /** A new setup starts a fresh game; the old one can be brought back until the next change. */
  function changeConfig(next) {
    const before = game;
    const config = CB.normalizeConfig(next);
    if (JSON.stringify(before.config) === JSON.stringify(config)) { renderSetup(); return; }
    if (before.rows.length) cleared = before;
    game = CM.normalizeGame({ config });
    typed = [];
    save();
    render();
  }

  el.shorter.addEventListener("click", () => changeConfig({ ...game.config, length: Math.max(2, game.config.length - 1) }));
  el.longer.addEventListener("click", () => changeConfig({ ...game.config, length: Math.min(8, game.config.length + 1) }));
  el.low.addEventListener("change", () => {
    const low = Number(el.low.value);
    changeConfig({ ...game.config, low, high: Math.max(game.config.high, low + 1) });
  });
  el.high.addEventListener("change", () => changeConfig({ ...game.config, high: Number(el.high.value) }));
  el.secretRepeats.addEventListener("change", () => changeConfig({ ...game.config, secretRepeats: el.secretRepeats.checked }));
  el.guessRepeats.addEventListener("change", () => changeConfig({ ...game.config, guessRepeats: el.guessRepeats.checked }));
  el.feedback.addEventListener("change", () => changeConfig({ ...game.config, feedback: el.feedback.value }));

  $("restore").addEventListener("click", () => {
    if (!cleared) return;
    game = cleared;
    cleared = null;
    typed = [];
    save();
    render();
  });

  el.start.addEventListener("click", () => showTab("play"));
  $("change").addEventListener("click", () => showTab("setup"));

  function showTab(name) {
    if (name === "play" && CB.configProblem(game.config)) return;
    tab = name;
    if (name === "play") cleared = null;
    save();
    render();
  }

  el.tabs.forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
  // Left and right arrows move between the tabs, as in any tab list.
  document.querySelector("[role=tablist]").addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    showTab(tab === "setup" ? "play" : "setup");
    $(`tab-${tab}`).focus();
    e.preventDefault();
  });

  /* ---------- drawing codes and pins ---------- */

  const tile = (d) => (d === null ? '<i class="blank"></i>' : `<i class="d${d}">${d}</i>`);
  const codeHtml = (digits) => digits.map(tile).join("");

  function pinsHtml(row) {
    const n = game.config.length;
    const bulls = row.bulls || 0;
    const cows = game.config.feedback === "cows" && row.bulls === n ? 0 : row.cows || 0;
    return '<i class="bull"></i>'.repeat(bulls) + '<i class="cow"></i>'.repeat(cows);
  }

  function scoreWords(row) {
    const n = game.config.length;
    if (row.bulls === n) return "all right: cracked it";
    const parts = [];
    if (row.bulls !== null) parts.push(`${row.bulls} ${row.bulls === 1 ? "bull" : "bulls"}`);
    if (row.cows !== null) parts.push(`${row.cows} ${row.cows === 1 ? "cow" : "cows"}`);
    return parts.join(", ");
  }

  /* ---------- the guesses ---------- */

  function renderHistory() {
    const n = game.config.length;
    el.play.dataset.length = n;
    el.next.dataset.length = n;
    el.history.innerHTML = game.rows.map((row, i) => `
      <li class="history-row${row.bulls === n ? " is-won" : ""}" aria-label="Guess ${i + 1}: ${row.code}, ${scoreWords(row)}">
        <span class="num">${i + 1}</span>
        <span class="code">${codeHtml(row.code.split("").map(Number))}</span>
        <span class="pegs" title="${scoreWords(row)}">${pinsHtml(row)}</span>
      </li>`).join("");
    el.placeholder.hidden = game.rows.length > 0;
    el.placeholderCode.innerHTML = codeHtml(Array(n).fill(null));
    const mode = game.config.feedback;
    el.legend.textContent = mode === "bulls"
      ? "Each red pin is a right digit in the right place."
      : mode === "cows"
        ? "Each white pin is a right digit in the wrong place. Guess the whole code to win."
        : "Red pin: a right digit in the right place. White pin: a right digit in the wrong place.";
  }

  /** Whether a digit can go next in the guess. */
  function allowed(d) {
    const c = game.config;
    if (d < c.low || d > c.high || typed.length >= c.length) return false;
    return c.guessRepeats || !typed.includes(d);
  }

  function renderEntry() {
    const c = game.config;
    const over = !!game.over;
    el.entry.hidden = over;
    el.over.hidden = !over;
    el.over.classList.toggle("gave-up", game.over === "gave-up");
    $("next-label").textContent = over ? (game.over === "won" ? "Well played" : "Game over") : "Your next guess";

    el.slots.innerHTML = codeHtml(Array.from({ length: c.length }, (_, i) => (i < typed.length ? typed[i] : null)));
    el.slots.setAttribute("aria-label", typed.length ? `Guess so far: ${typed.join("")}` : "No digits yet");
    const want = `${c.low}-${c.high}`;
    if (el.keypad.dataset.digits !== want) {
      el.keypad.innerHTML = "";
      for (let d = c.low; d <= c.high; d++) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `key d${d}`;
        b.dataset.digit = d;
        b.textContent = d;
        el.keypad.appendChild(b);
      }
      // One row for up to six digits, two even rows for more.
      const count = c.high - c.low + 1;
      el.keypad.style.setProperty("--keys", count <= 6 ? count : Math.ceil(count / 2));
      el.keypad.dataset.digits = want;
    }
    el.keypad.querySelectorAll(".key").forEach((b) => { b.disabled = busy || !allowed(Number(b.dataset.digit)); });
    el.erase.disabled = busy || !typed.length;
    el.submit.disabled = busy || typed.length !== c.length;
    el.entryHint.textContent = busy ? "Checking…"
      : typed.length === c.length ? "Submit it, or erase a digit to change it."
      : !c.guessRepeats ? "Tap or type the digits. A guess can't repeat a digit."
      : "Tap or type the digits.";

    if (game.over === "won") {
      const t = game.rows.length;
      el.overTitle.textContent = `Cracked in ${t} ${t === 1 ? "guess" : "guesses"}!`;
      el.overText.innerHTML = game.secret
        ? `Only <span class="code">${codeHtml(game.secret.split("").map(Number))}</span> fits, and it repeats a digit, so no guess could spell it.`
        : "Start a new game when you're ready.";
    } else if (game.over === "gave-up") {
      el.overTitle.innerHTML = `The code was <span class="code">${codeHtml(game.secret.split("").map(Number))}</span>`;
      el.overText.textContent = "Better luck next time.";
    }
    el.undo.disabled = busy || over || !game.rows.length;
    el.giveUp.disabled = busy || over || !game.rows.length;
    el.newGame.disabled = busy || (!game.rows.length && !over);
    el.newGame.classList.toggle("hl-btn--primary", over);
  }

  function type(d) {
    if (busy || game.over || !allowed(d)) return;
    typed.push(d);
    render();
  }

  function erase() {
    if (busy || !typed.length) return;
    typed.pop();
    render();
  }

  function submit() {
    if (busy || game.over || typed.length !== game.config.length) return;
    const guess = typed.slice();
    busy = true;
    window.CodeMakerApp.busy = true;
    render();
    // Let the page draw "Checking…" first: a long code can take a moment.
    setTimeout(() => {
      const { clue, win, only } = CM.respond(game.config, clues(), guess);
      game.rows.push(CM.toRow(clue));
      if (win) game.over = "won";
      else if (only) { game.over = "won"; game.secret = only.join(""); }
      typed = [];
      busy = false;
      window.CodeMakerApp.busy = false;
      save();
      render();
    }, 20);
  }

  el.keypad.addEventListener("click", (e) => {
    const b = e.target.closest(".key");
    if (b) type(Number(b.dataset.digit));
  });
  el.erase.addEventListener("click", erase);
  el.submit.addEventListener("click", submit);

  // Typing works anywhere on the Play tab, except in the setup's own controls.
  document.addEventListener("keydown", (e) => {
    if (tab !== "play" || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest && e.target.closest("select, input, textarea")) return;
    if (/^[0-9]$/.test(e.key)) { type(Number(e.key)); e.preventDefault(); }
    else if (e.key === "Backspace") { erase(); e.preventDefault(); }
    else if (e.key === "Enter" && !e.target.closest("button")) { submit(); e.preventDefault(); }
  });

  // Undo takes a guess off the board, but its answer still stands: guess it again and
  // you'll get the same pins, as you would from a real secret.
  el.undo.addEventListener("click", () => {
    if (busy || game.over || !game.rows.length) return;
    game.kept.push(game.rows.pop());
    save();
    render();
  });

  el.giveUp.addEventListener("click", () => {
    if (busy || game.over || !game.rows.length) return;
    const secret = CM.reveal(game.config, clues());
    if (!secret) return;
    game.over = "gave-up";
    game.secret = secret.join("");
    typed = [];
    save();
    render();
  });

  el.newGame.addEventListener("click", () => {
    if (busy) return;
    game = CM.normalizeGame({ config: game.config });
    typed = [];
    save();
    render();
  });

  /* ---------- drawing ---------- */

  function render() {
    renderSetup();
    const problem = CB.configProblem(game.config);
    if (problem && tab === "play") tab = "setup";
    el.tabs.forEach((b) => {
      const on = b.dataset.tab === tab;
      b.setAttribute("aria-selected", String(on));
      b.classList.toggle("is-selected", on);
      b.tabIndex = on ? 0 : -1;
    });
    $("tab-play").disabled = !!problem;
    el.setup.hidden = tab !== "setup";
    el.play.hidden = tab !== "play";
    el.next.hidden = tab !== "play";
    el.summary.textContent = `${CB.describe(game.config)}; ${CB.FEEDBACK[game.config.feedback].toLowerCase()}.`;
    if (tab === "play") {
      renderHistory();
      renderEntry();
    }
  }

  window.CodeMakerApp = {
    STORAGE_KEY,
    get game() { return game; },
    get tab() { return tab; },
    get typed() { return typed.slice(); },
    busy: false,
  };
  load();
  render();
})();
