/* Battleship Helper: the page. The rules and the odds live in engine.js. */
(() => {
  "use strict";
  const B = window.Battleship;
  const STORAGE_KEY = "battleshiphelper";
  const HISTORY_LIMIT = 200;

  const $ = (id) => document.getElementById(id);
  const seaEl = $("sea");
  const answerEl = $("answer");
  const whyEl = $("why");
  const askEl = $("ask");
  const reportEl = $("report");
  const resultsEl = $("results");
  const whichEl = $("which");
  const pickEl = $("ships-to-pick");
  const fleetEl = $("fleet");
  const fleetsEl = $("fleets");
  const touchEl = $("touch");
  const oddsEl = $("show-odds");
  const undoEl = $("undo");
  const adviceEl = $("advice");

  let game = B.newGame();
  let history = [];          // earlier games, for Undo
  let analysis = null;       // the odds for `game`, once worked out
  let selected = null;       // the square the result buttons apply to; null means the suggestion
  let choosing = false;      // showing "Which ship sank?"
  let token = 0;

  /* ---------- saving ---------- */

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved) {
        game = B.normalize(saved.game);
        history = Array.isArray(saved.history) ? saved.history.slice(-HISTORY_LIMIT).map(B.normalize) : [];
        oddsEl.checked = !!saved.showOdds;
      }
    } catch (e) { /* a broken save starts fresh */ }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ game, history, showOdds: oddsEl.checked }));
    } catch (e) { /* private mode or full: carry on without saving */ }
  }

  /** Replace the game, keeping the old one for Undo. */
  function change(next) {
    history.push(game);
    if (history.length > HISTORY_LIMIT) history.shift();
    game = next;
    selected = null;
    choosing = false;
    think();
  }

  /* ---------- the board ---------- */

  const cells = [];
  (function buildSea() {
    seaEl.appendChild(document.createElement("span")); // the corner
    for (let c = 0; c < B.SIZE; c++) {
      const label = document.createElement("span");
      label.className = "coord";
      label.textContent = B.COLS[c];
      label.setAttribute("aria-hidden", "true");
      seaEl.appendChild(label);
    }
    for (let r = 0; r < B.SIZE; r++) {
      const label = document.createElement("span");
      label.className = "coord";
      label.textContent = r + 1;
      label.setAttribute("aria-hidden", "true");
      seaEl.appendChild(label);
      for (let c = 0; c < B.SIZE; c++) {
        const cell = r * B.SIZE + c;
        const el = document.createElement("button");
        el.type = "button";
        el.className = "cell";
        el.dataset.cell = cell;
        el.setAttribute("role", "gridcell");
        el.tabIndex = -1;
        el.innerHTML = '<span class="mark"></span><span class="odds"></span>';
        seaEl.appendChild(el);
        cells.push(el);
      }
    }
  })();

  /** The square the result buttons apply to. */
  const target = () => (selected !== null ? selected : analysis && analysis.ok ? analysis.best : null);
  const shotAt = (cell) => game.shots.find((s) => s.cell === cell) || null;
  const percent = (p) => (p > 0 && p < 0.005 ? "<1" : String(Math.round(p * 100)));

  function render() {
    const a = analysis;
    const sunk = new Set(a && a.ok ? a.sunkCells : []);
    const showOdds = oddsEl.checked && a && a.ok && !a.done;
    let top = 0;
    if (showOdds) a.ranked.forEach((c) => { top = Math.max(top, a.odds[c]); });
    const aim = target();
    const best = a && a.ok ? a.best : null;

    cells.forEach((el, cell) => {
      const shot = shotAt(cell);
      el.className = "cell" + (shot ? (shot.hit ? " hit" : " miss") : "") +
        (shot && shot.hit && sunk.has(cell) ? " sunk" : "") +
        (cell === best ? " suggested" : "") +
        (cell === aim ? " aimed" : "");
      const p = a && a.ok ? a.odds[cell] : 0;
      if (showOdds && !shot) {
        el.style.setProperty("--heat", top ? (p / top).toFixed(3) : 0);
        el.lastChild.textContent = p > 0 ? percent(p) : "";
        el.classList.add("heat");
      } else {
        el.style.removeProperty("--heat");
        el.lastChild.textContent = "";
      }
      let label = B.coord(cell) + ": ";
      if (shot) label += shot.sunk !== null ? "sank the " + B.FLEETS[game.fleet].ships[shot.sunk].name : shot.hit ? (sunk.has(cell) ? "hit, sunk ship" : "hit") : "miss";
      else label += a && a.ok && !a.done ? percent(p) + "% chance of a ship" : "not fired at";
      if (cell === best) label += ", suggested";
      el.setAttribute("aria-label", label);
      el.tabIndex = cell === (aim !== null ? aim : 0) ? 0 : -1;
    });

    renderAdvice(aim);
    renderFleet();
    fleetsEl.querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.fleet === game.fleet)));
    touchEl.checked = game.touch;
    undoEl.disabled = !history.length;
    $("new-game").classList.toggle("hl-btn--primary", !!analysis && analysis.done);
  }

  function renderAdvice(aim) {
    const a = analysis;
    adviceEl.classList.toggle("busy", !a);
    adviceEl.classList.toggle("trouble", !!a && !a.ok);
    const shot = aim !== null ? shotAt(aim) : null;
    const ships = B.FLEETS[game.fleet].ships;

    if (!a) {
      answerEl.textContent = "Working out the odds…";
      whyEl.textContent = "";
    } else if (!a.ok) {
      answerEl.textContent = "These marks don't fit any fleet";
      whyEl.textContent = "Something's marked wrong. Check the squares you've marked (a sunk ship has to lie on its hits), or tap Undo.";
    } else if (a.done) {
      answerEl.textContent = "Every ship is sunk!";
      whyEl.textContent = `It took ${game.shots.length} shots, ${game.shots.filter((s) => s.hit).length} of them hits. Tap New game for another.`;
    } else if (selected === null || selected === a.best) {
      answerEl.textContent = "Fire at " + B.coord(a.best);
      whyEl.textContent = reason(a);
    } else if (shot) {
      answerEl.textContent = B.coord(aim) + ": " + (shot.sunk !== null ? "sank the " + ships[shot.sunk].name : shot.hit ? "hit" : "miss");
      whyEl.textContent = "Change it below, or clear it if it was never fired at.";
    } else {
      answerEl.textContent = "Aiming at " + B.coord(aim);
      const best = a.best !== null ? ` The best is ${B.coord(a.best)}, at ${percent(a.odds[a.best])}%.` : "";
      whyEl.textContent = `${percent(a.odds[aim])}% chance of a hit.${best}`;
    }

    const canReport = aim !== null && !(a && a.done && !shot);
    reportEl.hidden = !canReport;
    if (!canReport) return;
    askEl.textContent = shot ? `What happened at ${B.coord(aim)}?` : `Fired at ${B.coord(aim)}? What happened:`;
    const choices = B.sinkChoices(game, aim);
    resultsEl.querySelector('[data-result="sunk"]').disabled = !choices.length;
    resultsEl.querySelector('[data-result="sunk"]').title = choices.length ? "" : "No ship that's still afloat fits a sinking shot here";
    resultsEl.querySelector('[data-result="clear"]').hidden = !shot;
    resultsEl.querySelectorAll("[data-result]").forEach((b) => {
      const r = b.dataset.result;
      b.setAttribute("aria-pressed", String(!!shot && (r === "miss" ? !shot.hit : r === "hit" ? shot.hit && shot.sunk === null : r === "sunk" && shot.sunk !== null)));
    });
    whichEl.hidden = !choosing;
    if (choosing) {
      pickEl.replaceChildren(...choices.map((i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.dataset.ship = i;
        b.innerHTML = `${ships[i].name} <span class="size" aria-label="${ships[i].size} long">${"<i></i>".repeat(ships[i].size)}</span>`;
        return b;
      }));
    }
  }

  /** One line on why the suggestion is the one. */
  function reason(a) {
    const p = percent(a.odds[a.best]);
    const loose = a.hitsAfloat.length;
    if (loose) {
      const hits = loose === 1 ? "a ship that's still afloat" : "ships that are still afloat";
      return `${p}% chance of a hit. You've hit ${hits}: finish ${loose === 1 ? "it" : "them"} off before hunting for more.`;
    }
    const left = a.afloat.map((i) => B.FLEETS[game.fleet].ships[i].size);
    const smallest = Math.min(...left);
    if (!game.shots.length) return `${p}% chance of a hit, the best on the board. Ships cross the middle more often than the edges.`;
    return `${p}% chance of a hit, the best on the board. The smallest ship left is ${smallest} long, so gaps shorter than that are empty.`;
  }

  function renderFleet() {
    const status = B.fleetStatus(game);
    fleetEl.replaceChildren(...status.map((ship) => {
      const li = document.createElement("li");
      li.className = ship.sunk ? "sunk" : "";
      li.innerHTML = `<span class="name">${ship.name}</span><span class="size" aria-hidden="true">${"<i></i>".repeat(ship.size)}</span>`;
      li.setAttribute("aria-label", `${ship.name}, ${ship.size} long, ${ship.sunk ? "sunk" : "afloat"}`);
      return li;
    }));
    const left = status.filter((s) => !s.sunk).length;
    fleetEl.setAttribute("aria-label", `${left} of ${status.length} ships still afloat`);
  }

  /* ---------- thinking ---------- */

  function think() {
    const mine = ++token;
    analysis = null;
    save();
    render();
    // Let the marks show before the odds are worked out.
    setTimeout(() => {
      if (mine !== token) return;
      analysis = B.analyse(game, { budgetMs: 400 });
      render();
    }, 0);
  }

  /* ---------- input ---------- */

  function report(result) {
    const aim = target();
    if (aim === null) return;
    if (result === "sunk") {
      const choices = B.sinkChoices(game, aim);
      if (choices.length === 1) return change(B.mark(game, aim, choices[0]));
      if (!choices.length) return;
      choosing = !choosing;
      return render();
    }
    change(B.mark(game, aim, result));
  }

  seaEl.addEventListener("click", (e) => {
    const el = e.target.closest(".cell");
    if (!el) return;
    const cell = Number(el.dataset.cell);
    selected = analysis && analysis.ok && cell === analysis.best && !shotAt(cell) ? null : cell;
    choosing = false;
    render();
  });

  seaEl.addEventListener("keydown", (e) => {
    const el = e.target.closest(".cell");
    if (!el) return;
    const cell = Number(el.dataset.cell);
    const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -B.SIZE, ArrowDown: B.SIZE };
    if (moves[e.key] !== undefined) {
      const r = Math.floor(cell / B.SIZE), c = cell % B.SIZE;
      const next = cell + moves[e.key];
      const ok = e.key === "ArrowLeft" ? c > 0 : e.key === "ArrowRight" ? c < B.SIZE - 1 : e.key === "ArrowUp" ? r > 0 : r < B.SIZE - 1;
      if (ok) cells[next].focus();
      e.preventDefault();
      return;
    }
    const keys = { m: "miss", h: "hit", s: "sunk" };
    if (keys[e.key.toLowerCase()]) {
      selected = cell;
      report(keys[e.key.toLowerCase()]);
      e.preventDefault();
    }
  });

  resultsEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-result]");
    if (b && !b.disabled) report(b.dataset.result);
  });

  pickEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ship]");
    const aim = target();
    if (b && aim !== null) change(B.mark(game, aim, Number(b.dataset.ship)));
  });

  fleetsEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-fleet]");
    if (!b || b.dataset.fleet === game.fleet) return;
    change(B.newGame(b.dataset.fleet)); // ships are named per fleet, so a new fleet is a new game
  });

  touchEl.addEventListener("change", () => change({ ...game, touch: touchEl.checked }));
  oddsEl.addEventListener("change", () => { save(); render(); });

  undoEl.addEventListener("click", () => {
    if (!history.length) return;
    game = history.pop();
    selected = null;
    choosing = false;
    think();
  });

  $("new-game").addEventListener("click", () => {
    if (!game.shots.length) return;
    change(B.newGame(game.fleet, game.touch));
  });

  load();
  think();

  // For the browser tests.
  window.BattleshipApp = {
    get game() { return game; },
    get analysis() { return analysis; },
    get selected() { return selected; },
    STORAGE_KEY,
  };
})();
