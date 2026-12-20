/* Code Breaker: the page. The rules and the solver live in solver.js. */
(() => {
  "use strict";
  const CB = window.CodeBreaker;
  const STORAGE_KEY = "codebreaker";

  const $ = (id) => document.getElementById(id);
  const el = {
    tabs: document.querySelectorAll("[role=tab]"),
    setup: $("setup"), solver: $("solver"),
    length: $("length"), shorter: $("shorter"), longer: $("longer"),
    low: $("low"), high: $("high"),
    secretRepeats: $("secret-repeats"), guessRepeats: $("guess-repeats"),
    feedback: $("feedback"), feedbackHint: $("feedback-hint"),
    possible: $("possible"), problem: $("problem"), cleared: $("cleared"), clearedText: $("cleared-text"),
    start: $("start"), summary: $("summary"), rows: $("rows"), empty: $("empty"),
    next: $("next"), answer: $("answer"), why: $("why"), use: $("use"),
  };

  let config = CB.normalizeConfig(null);
  let rows = [];          // { code: "1122", bulls, cows }, null where not given yet
  let tab = "setup";
  let cleared = null;     // the guesses a setup change cleared, for "Bring them back"
  const cache = new Map(); // what the solver said for each game so far
  let token = 0;

  /* ---------- saving ---------- */

  function load() {
    const saved = HLStore.read(STORAGE_KEY);
    if (!saved) return;
    try {
      ({ config, rows } = CB.normalizeGame(saved));
      tab = saved.tab === "solver" && !CB.configProblem(config) ? "solver" : "setup";
    } catch (e) { /* a broken save starts fresh */ }
  }

  function save() {
    HLStore.write(STORAGE_KEY, { config, rows, tab });
  }

  /* ---------- the solver, row by row ---------- */

  /** The clues from the rows before `upTo`, skipping any that aren't finished. */
  function cluesBefore(upTo) {
    const out = [];
    for (let i = 0; i < upTo && i < rows.length; i++) {
      const c = CB.rowClue(rows[i], config);
      if (c) out.push(c);
    }
    return out;
  }

  const keyOf = (clues) => JSON.stringify([config, clues.map((c) => [c.code.join(""), c.bulls, c.cows])]);

  function cached(i) { return cache.get(keyOf(cluesBefore(i))) || null; }

  /** Work out what's missing, one game-so-far at a time, so the page stays responsive. */
  function think() {
    const mine = ++token;
    render();
    const todo = [];
    for (let i = 0; i <= rows.length; i++) {
      const k = keyOf(cluesBefore(i));
      if (!cache.has(k) && !todo.includes(k)) todo.push(k);
    }
    // The next guess first: it's what the person is waiting for.
    todo.sort((a, b) => (a === keyOf(cluesBefore(rows.length)) ? -1 : b === keyOf(cluesBefore(rows.length)) ? 1 : 0));
    (function step() {
      if (mine !== token) return;
      const k = todo.shift();
      if (!k) { window.CodeBreakerApp.busy = false; return; }
      window.CodeBreakerApp.busy = true;
      setTimeout(() => {
        if (mine !== token) return;
        const [cfg, clues] = JSON.parse(k);
        cache.set(k, CB.analyze(cfg, clues.map(([code, bulls, cows]) => ({ code: code.split("").map(Number), bulls, cows }))));
        render();
        step();
      }, 0);
    })();
  }

  /* ---------- setup ---------- */

  const FEEDBACK_HINTS = {
    both: "Bulls: right digit, right place. Cows: right digit, wrong place. (Red and white pegs, in a color game.)",
    bulls: "Only how many digits are right and in the right place.",
    cows: "Only how many digits are right but in the wrong place.",
  };

  function renderSetup() {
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
    if (cleared) el.clearedText.textContent = `Changing the setup cleared your ${cleared.rows.length === 1 ? "guess" : `${cleared.rows.length} guesses`}.`;
  }

  /** A new setup starts a fresh game; the old guesses can be brought back until the next change. */
  function changeConfig(next) {
    const before = config;
    config = CB.normalizeConfig(next);
    if (JSON.stringify(before) === JSON.stringify(config)) { renderSetup(); return; }
    if (rows.length) cleared = { config: before, rows };
    rows = [];
    save();
    think();
  }

  el.shorter.addEventListener("click", () => changeConfig({ ...config, length: Math.max(2, config.length - 1) }));
  el.longer.addEventListener("click", () => changeConfig({ ...config, length: Math.min(8, config.length + 1) }));
  el.low.addEventListener("change", () => {
    const low = Number(el.low.value);
    changeConfig({ ...config, low, high: Math.max(config.high, low + 1) });
  });
  el.high.addEventListener("change", () => changeConfig({ ...config, high: Number(el.high.value) }));
  el.secretRepeats.addEventListener("change", () => changeConfig({ ...config, secretRepeats: el.secretRepeats.checked }));
  el.guessRepeats.addEventListener("change", () => changeConfig({ ...config, guessRepeats: el.guessRepeats.checked }));
  el.feedback.addEventListener("change", () => changeConfig({ ...config, feedback: el.feedback.value }));

  $("restore").addEventListener("click", () => {
    if (!cleared) return;
    ({ config, rows } = CB.normalizeGame(cleared));
    cleared = null;
    save();
    think();
  });

  el.start.addEventListener("click", () => showTab("solver"));
  $("change").addEventListener("click", () => showTab("setup"));

  function showTab(name) {
    if (name === "solver" && CB.configProblem(config)) return;
    tab = name;
    if (name === "solver") cleared = null;
    save();
    render();
  }

  el.tabs.forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
  // Left and right arrows move between the tabs, as in any tab list.
  document.querySelector("[role=tablist]").addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const other = tab === "setup" ? "solver" : "setup";
    showTab(other);
    $(`tab-${tab}`).focus();
    e.preventDefault();
  });

  /* ---------- the guesses ---------- */

  function codeHtml(code) {
    return `<span class="code">${code.map((d) => `<i>${d}</i>`).join("")}</span>`;
  }

  function options(select, values, value) {
    const want = values.map(([v, label]) => `${v}|${label}`).join(",");
    if (select.dataset.options !== want) {
      select.innerHTML = values.map(([v, label]) => `<option value="${v}">${label}</option>`).join("");
      select.dataset.options = want;
    }
    select.value = value;
  }

  function buildRow(i) {
    const li = document.createElement("li");
    li.className = "row";
    li.innerHTML = `
      <div class="top">
        <span class="num"></span>
        <input class="hl-input-puzzle entry" inputmode="numeric" autocomplete="off" spellcheck="false" />
        <div class="pick"><span class="pick-code"></span><span class="pick-note"></span></div>
      </div>
      <div class="feedback">
        <label class="f-bulls">Bulls <select data-f="bulls"></select></label>
        <label class="f-cows">Cows <select data-f="cows"></select></label>
      </div>
      <p class="hl-hint row-note"></p>
      <button type="button" class="hl-btn--icon remove"><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg></button>`;
    li.dataset.index = i;
    return li;
  }

  function renderRows() {
    const n = config.length;
    while (el.rows.children.length > rows.length) el.rows.lastChild.remove();
    while (el.rows.children.length < rows.length) el.rows.appendChild(buildRow(el.rows.children.length));
    el.empty.hidden = rows.length > 0;

    // Where things stop fitting, and where the game was won.
    let stuckAt = -1, wonAt = -1;
    for (let i = 0; i < rows.length; i++) {
      const c = CB.rowClue(rows[i], config);
      if (c && c.bulls === n && wonAt < 0) wonAt = i;
      const after = cached(i + 1);
      if (c && stuckAt < 0 && after && after.count === 0) stuckAt = i;
    }

    const blank = [["", "?"]];
    const counts = Array.from({ length: n + 1 }, (_, v) => [String(v), String(v)]);
    rows.forEach((row, i) => {
      const li = el.rows.children[i];
      li.dataset.index = i;
      li.querySelector(".num").textContent = i + 1;
      const input = li.querySelector(".entry");
      input.maxLength = n;
      input.placeholder = "·".repeat(n);
      input.setAttribute("aria-label", `Guess ${i + 1}`);
      if (document.activeElement !== input) input.value = row.code;
      input.style.setProperty("--n", n);

      const bullsSel = li.querySelector('[data-f="bulls"]'), cowsSel = li.querySelector('[data-f="cows"]');
      li.querySelector(".f-bulls").hidden = config.feedback === "cows";
      li.querySelector(".f-cows").hidden = config.feedback === "bulls";
      options(bullsSel, blank.concat(counts), row.bulls === null ? "" : String(row.bulls));
      const cowValues = config.feedback === "cows" ? blank.concat(counts, [["win", "Solved it!"]]) : blank.concat(counts);
      options(cowsSel, cowValues, config.feedback === "cows" && row.bulls === n ? "win" : row.cows === null ? "" : String(row.cows));
      bullsSel.setAttribute("aria-label", `Bulls for guess ${i + 1}`);
      cowsSel.setAttribute("aria-label", `Cows for guess ${i + 1}`);

      // What's wrong with the row, if anything, and how many codes fit after it.
      const { problem } = CB.parseCode(row.code, config);
      const typed = row.code.length > 0;
      const given = config.feedback === "bulls" ? row.bulls !== null : config.feedback === "cows" ? row.cows !== null || row.bulls === n : row.bulls !== null && row.cows !== null;
      const clue = CB.rowClue(row, config);
      let note = "", bad = false;
      if (typed && problem && (row.code.length >= n || document.activeElement !== input)) { note = problem; bad = true; }
      else if (!problem && given && !clue) { note = "That feedback can't happen."; bad = true; }
      else if (i === stuckAt) { note = "No code fits after this one: check it."; bad = true; }
      else if (i === wonAt) note = "Cracked it!";
      else if (clue) {
        const after = cached(i + 1);
        if (after) note = after.exact ? `${after.count.toLocaleString("en")} ${after.count === 1 ? "code fits" : "codes fit"} after this` : `Over ${after.count.toLocaleString("en")} codes fit after this`;
      } else if (!problem && !given) note = "How did it score?";
      const noteEl = li.querySelector(".row-note");
      noteEl.textContent = note;
      noteEl.classList.toggle("is-error", bad);
      input.classList.toggle("is-invalid", bad && !!problem);
      li.classList.toggle("is-stuck", i === stuckAt);
      li.classList.toggle("is-won", i === wonAt);

      // What the helper would have picked before this guess.
      const before = cached(i);
      const pickCode = li.querySelector(".pick-code"), pickNote = li.querySelector(".pick-note");
      if (!before) { pickCode.innerHTML = '<span class="thinking">…</span>'; pickNote.textContent = ""; }
      else if (!before.best) { pickCode.textContent = "—"; pickNote.textContent = "nothing fits"; }
      else {
        pickCode.innerHTML = codeHtml(before.best);
        const same = CB.format(before.best) === row.code;
        pickNote.textContent = same ? "✓ you took it" : before.exact ? `of ${before.count.toLocaleString("en")} left` : `of ${before.count.toLocaleString("en")}+ left`;
        li.classList.toggle("took-pick", same);
      }
      li.querySelector(".remove").setAttribute("aria-label", `Remove guess ${i + 1}`);
    });
    return { stuckAt, wonAt };
  }

  /** Read a row's controls back into the game. */
  // Only the typed guess is read on "input". A dropdown fires "input" before "change",
  // and redrawing then would put the old value back before "change" could read the new one.
  el.rows.addEventListener("input", (e) => {
    const li = e.target.closest(".row");
    if (!li || !e.target.classList.contains("entry")) return;
    const i = Number(li.dataset.index);
    const clean = e.target.value.replace(/\D/g, "").slice(0, config.length);
    if (clean !== e.target.value) e.target.value = clean;
    rows[i] = { ...rows[i], code: clean };
    save();
    think();
  });

  el.rows.addEventListener("change", (e) => {
    const li = e.target.closest(".row");
    if (!li || e.target.tagName !== "SELECT") return;
    const i = Number(li.dataset.index);
    const v = e.target.value;
    if (e.target.dataset.f === "bulls") rows[i] = { ...rows[i], bulls: v === "" ? null : Number(v) };
    else if (v === "win") rows[i] = { ...rows[i], bulls: config.length, cows: null };
    else rows[i] = { ...rows[i], cows: v === "" ? null : Number(v), bulls: config.feedback === "cows" ? null : rows[i].bulls };
    save();
    think();
  });

  // Once the person leaves a guess, say what is wrong with it (after the focus has moved on).
  el.rows.addEventListener("focusout", (e) => { if (e.target.classList.contains("entry")) setTimeout(render, 0); });

  el.rows.addEventListener("click", (e) => {
    const b = e.target.closest(".remove");
    if (!b) return;
    rows.splice(Number(b.closest(".row").dataset.index), 1);
    save();
    think();
  });

  function addRow(code) {
    rows.push({ code, bulls: null, cows: null });
    save();
    think();
    const li = el.rows.lastElementChild;
    if (code) li.querySelector("label:not([hidden]) > select").focus(); // the first menu shown
    else li.querySelector(".entry").focus();
  }

  $("add").addEventListener("click", () => addRow(""));
  el.use.addEventListener("click", () => {
    const a = cached(rows.length);
    if (a && a.best) addRow(CB.format(a.best));
  });
  $("new-game").addEventListener("click", () => {
    if (!rows.length) return;
    rows = [];
    save();
    think();
  });

  /* ---------- the advice ---------- */

  function renderNext({ stuckAt, wonAt }) {
    const a = cached(rows.length);
    el.next.classList.remove("trouble", "done");
    el.use.hidden = false;
    $("new-game").classList.toggle("hl-btn--primary", wonAt >= 0);
    const last = rows[rows.length - 1];
    const waiting = last && !CB.rowClue(last, config) && !CB.parseCode(last.code, config).problem;
    if (wonAt >= 0) {
      el.next.classList.add("done");
      el.answer.textContent = `Cracked in ${wonAt + 1} ${wonAt ? "guesses" : "guess"}!`;
      el.why.textContent = "Start a new game when you're ready.";
      el.use.hidden = true;
    } else if (waiting) {
      el.answer.innerHTML = `How did ${codeHtml(last.code.split(""))} score?`;
      el.why.textContent = `Pick its ${config.feedback === "both" ? "bulls and cows" : config.feedback} to see the next best guess.`;
      el.use.hidden = true;
    } else if (!a) {
      el.answer.textContent = "Working it out…";
      el.why.textContent = "";
      el.use.hidden = true;
    } else if (!a.best) {
      el.next.classList.add("trouble");
      el.answer.textContent = "No code fits";
      el.why.textContent = stuckAt >= 0 ? `Check the feedback for guess ${stuckAt + 1}: after it, nothing fits.` : "Check the feedback for each guess.";
      el.use.hidden = true;
    } else if (a.exact && a.count === 1) {
      el.answer.innerHTML = `It's ${codeHtml(a.best)}`;
      el.why.textContent = "Only one code fits.";
    } else {
      el.answer.innerHTML = `Try ${codeHtml(a.best)}`;
      const left = a.exact ? `${a.count.toLocaleString("en")} codes still fit` : `Over ${a.count.toLocaleString("en")} codes still fit`;
      const avg = a.average !== null && a.count > 2 ? `, and this guess leaves about ${a.average < 10 ? a.average.toFixed(1) : Math.round(a.average).toLocaleString("en")} on average` : "";
      const fit = a.bestFits ? "" : " It can't be the secret itself, but it narrows things down the most.";
      el.why.textContent = `${left}${avg}.${fit}`;
    }
  }

  /* ---------- drawing ---------- */

  function render() {
    renderSetup();
    const problem = CB.configProblem(config);
    if (problem && tab === "solver") tab = "setup";
    el.tabs.forEach((b) => {
      const on = b.dataset.tab === tab;
      b.setAttribute("aria-selected", String(on));
      b.classList.toggle("is-selected", on);
      b.tabIndex = on ? 0 : -1;
    });
    $("tab-solver").disabled = !!problem;
    el.setup.hidden = tab !== "setup";
    el.solver.hidden = tab !== "solver";
    el.next.hidden = tab !== "solver";
    el.summary.textContent = `${CB.describe(config)}; ${CB.FEEDBACK[config.feedback].toLowerCase()}.`;
    if (tab === "solver") renderNext(renderRows());
    window.CodeBreakerApp.analysis = cached(rows.length);
  }

  window.CodeBreakerApp = {
    STORAGE_KEY,
    get config() { return config; },
    get rows() { return rows; },
    get tab() { return tab; },
    pick: (i) => cached(i),
    busy: false,
    analysis: null,
  };
  load();
  think();
})();
