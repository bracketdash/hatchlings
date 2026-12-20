/* Hardest Mastermind: the page. The answers come from rules.js. */
(() => {
  "use strict";
  const HM = window.HardestMastermind;
  const STORAGE_KEY = "hardest-mastermind";
  const N = HM.SLOTS;

  const $ = (id) => document.getElementById(id);
  const els = {
    status: $("status"), facts: $("facts"), board: $("board"), hint: $("hint"),
    entry: $("entry"), palette: $("palette"), erase: $("erase"), check: $("check"),
    over: $("over"), overTitle: $("over-title"), overText: $("over-text"),
    giveUp: $("give-up"), again: $("again"),
  };

  let game = HM.normalizeGame(null); // { rows, over, secret }
  let typed = "";  // the pegs of the next guess so far, as digits 1 to 6
  let left = HM.ALL.length;
  let fresh = -1;  // the row that just came in, to drop its pins in one by one

  /* ---------- saving ---------- */

  function load() {
    const saved = HLStore.read(STORAGE_KEY);
    if (!saved || typeof saved !== "object") return;
    try {
      game = HM.normalizeGame(saved.game);
    } catch (e) { game = HM.normalizeGame(null); /* a broken save starts fresh */ }
  }

  function save() {
    HLStore.write(STORAGE_KEY, { game });
  }

  /* ---------- playing ---------- */

  const playing = () => !game.over;

  function place(d) {
    if (!playing() || typed.length >= N) return;
    typed += d;
    render();
  }

  function erase() {
    if (!playing() || !typed.length) return;
    typed = typed.slice(0, -1);
    render();
  }

  function check() {
    if (!playing() || typed.length !== N) return;
    const r = HM.respond(game.rows, typed);
    game.rows.push({ code: typed, red: r.red, white: r.white });
    fresh = game.rows.length - 1;
    left = r.left;
    typed = "";
    if (r.win) game.over = "won";
    save();
    render();
  }

  function giveUp() {
    if (!playing() || !game.rows.length) return;
    game.secret = HM.reveal(game.rows);
    if (!game.secret) return;
    game.over = "gave-up";
    typed = "";
    save();
    render();
  }

  function newGame() {
    game = HM.normalizeGame(null);
    typed = "";
    fresh = -1;
    left = HM.ALL.length;
    save();
    render();
  }

  /* ---------- drawing ---------- */

  const NAME = (d) => HM.COLORS[d - 1];
  const peg = (d) => (d ? `<i class="peg c${d}"></i>` : '<i class="peg hole"></i>');
  const pegsOf = (code) => Array.from({ length: N }, (_, i) => peg(code[i] ? Number(code[i]) : 0)).join("");
  const pinWords = (r) => r.red === N ? "4 red: cracked it" : `${r.red} red, ${r.white} white`;

  function pinsHtml(r, isFresh) {
    const pins = [...Array(r.red).fill("red"), ...Array(r.white).fill("white")];
    while (pins.length < N) pins.push("none");
    return pins.map((p, i) => `<i class="pin pin--${p}${isFresh ? " is-fresh" : ""}"${isFresh ? ` style="--i:${i}"` : ""}></i>`).join("");
  }

  function renderBoard() {
    const rows = game.rows.map((r, n) => {
      const label = `Guess ${n + 1}: ${[...r.code].map((d) => NAME(Number(d))).join(", ")}; ${pinWords(r)}`;
      return `<div class="row${r.red === N ? " is-won" : ""}" role="img" aria-label="${label}"><span class="num">${n + 1}</span><span class="code">${pegsOf(r.code)}</span><span class="pins">${pinsHtml(r, n === fresh)}</span></div>`;
    });
    if (playing()) {
      const label = typed ? `Your next guess so far: ${[...typed].map((d) => NAME(Number(d))).join(", ")}` : "Your next guess: empty";
      rows.push(`<div class="row is-typing" aria-label="${label}"><span class="num">${game.rows.length + 1}</span><span class="code">${pegsOf(typed)}</span><span class="pins"></span></div>`);
    }
    // At least six rows, so a new game looks like a board; there's no limit, though.
    while (rows.length < 6) rows.push(`<div class="row" aria-hidden="true"><span class="num"></span><span class="code">${pegsOf("")}</span><span class="pins"></span></div>`);
    els.board.innerHTML = rows.join("");
    fresh = -1;
    const typing = els.board.querySelector(".is-typing");
    if (typing && game.rows.length >= 5) typing.scrollIntoView({ block: "nearest" });
  }

  function renderEntry() {
    if (!els.palette.children.length) {
      els.palette.innerHTML = HM.COLORS.map((name, i) =>
        `<button type="button" class="hl-plain swatch c${i + 1}" data-color="${i + 1}" aria-label="${name[0].toUpperCase() + name.slice(1)} (${i + 1})"></button>`).join("");
    }
    els.palette.querySelectorAll(".swatch").forEach((b) => { b.disabled = typed.length >= N; });
    els.erase.disabled = !typed.length;
    els.check.disabled = typed.length !== N;
  }

  function render() {
    const n = game.rows.length;
    els.status.textContent = game.over === "won" ? "You cracked it!" : game.over === "gave-up" ? "Game over" : `Guess ${n + 1}`;
    els.status.classList.toggle("is-over", !!game.over);
    els.facts.innerHTML = `<div><dt>Codes that fit</dt><dd>${game.over === "won" ? 1 : left.toLocaleString("en")}</dd></div>`;

    renderBoard();
    renderEntry();
    els.entry.hidden = !!game.over;

    els.hint.textContent = game.over ? ""
      : n === 0 ? "Tap 4 colors (or type 1 to 6), then Check."
      : left === 1 ? "Only one code fits now. Can you find it?"
      : typed.length === N ? "Check it, or erase a peg to change it."
      : "";

    els.over.hidden = !game.over;
    if (game.over === "won") {
      els.overTitle.textContent = `Cracked in ${n} ${n === 1 ? "guess" : "guesses"}`;
      els.overText.textContent = "Play again when you're ready.";
    } else if (game.over === "gave-up") {
      els.overTitle.innerHTML = `The code was <span class="code">${pegsOf(game.secret)}</span>`;
      els.overText.textContent = left > 1 ? `It could have been any of ${left.toLocaleString("en")} codes.` : "Better luck next time.";
    }
    els.giveUp.hidden = !!game.over;
    els.giveUp.disabled = !n;
    els.again.hidden = !game.over;
    window.HardestMastermindApp.left = left;
  }

  /* ---------- controls ---------- */

  els.palette.addEventListener("click", (e) => {
    const b = e.target.closest(".swatch");
    if (b && !b.disabled) place(b.dataset.color);
  });
  els.erase.addEventListener("click", erase);
  els.check.addEventListener("click", check);

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest && e.target.closest("input, select, textarea, dialog")) return;
    if (/^[1-6]$/.test(e.key)) { place(e.key); e.preventDefault(); }
    else if (e.key === "Backspace") { erase(); e.preventDefault(); }
    else if (e.key === "Enter" && !(e.target.closest && e.target.closest("button"))) { check(); e.preventDefault(); }
  });

  HLGames.confirm(els.giveUp, { again: "Tap again to give up", onConfirm: giveUp });
  els.again.addEventListener("click", newGame);

  window.HardestMastermindApp = {
    STORAGE_KEY,
    get game() { return game; },
    get typed() { return typed; },
    left: 0,
    newGame,
  };
  load();
  left = HM.candidates(game.rows).length;
  render();
})();
