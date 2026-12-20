/* Shardkeepers: the page. The rules are in engine.js and the AI in ai.js; this
   file draws the market and runs the turns.

   One game is saved under "shardkeepers" (with who plays each side, the new-game
   choice and the options), so a reload carries on where you were. */
(function () {
  "use strict";

  const E = window.SK.engine;
  const AI = window.SK.ai;

  const KEY = "shardkeepers";
  const NAMES = ["P1", "P2"];
  // The players' colors stay clear of the five shard colors.
  const SIDE_COLOR = ["green", "pink"];
  const SHARD_COLOR = { tide: "blue", ember: "orange", shadow: "purple", heart: "red", light: "yellow" };
  const TARGETS = [{ id: 15, name: "15" }, { id: 20, name: "20" }, { id: 25, name: "25" }];
  const TARGET_HINT = { 15: "A quick race, about 10 turns each.", 20: "The usual race, about 14 turns each.", 25: "A long race, for big decks." };
  const ROMAN = { 1: "I", 2: "II", 3: "III" };
  // How long the AI waits before it acts, and how long it shows its pick before taking it.
  const SPEEDS = [{ think: 700, show: 650 }, { think: 300, show: 300 }, { think: 0, show: 0 }];
  const DEFAULTS = { seats: ["manual", "medium"], setup: { target: 20 }, options: { speed: 0 } };
  const ALL = E.COLORS.concat("prism");

  const $ = (id) => document.getElementById(id);
  const els = {
    status: $("status"), facts: $("facts"), realms: $("realms"), market: $("market"), purse: $("purse"), hint: $("hint"),
    toDeck: $("to-deck"), toHall: $("to-hall"), undo: $("undo"), end: $("end"), again: $("again"),
    seats: $("seats"), scores: $("scores"), results: $("results"), hallsBody: $("halls-body"),
    target: $("target"), targetHint: $("target-hint"), newGame: $("new"), speed: $("speed"),
  };

  const plural = (n, word) => n + " " + word + (n === 1 ? "" : "s");
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const pickFrom = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);
  const name = (c) => E.SHARD[c].name;

  /* ------------------------------------------------------------ saving */

  /** A saved game is only used if it still looks like one; anything else starts fresh. */
  function validState(s) {
    if (!s || typeof s !== "object" || s.v !== 1 || !["play", "over"].includes(s.phase)) return false;
    if (!Array.isArray(s.players) || s.players.length !== 2 || ![0, 1].includes(s.current)) return false;
    const known = (list) => Array.isArray(list) && list.every((k) => E.CARDS[k]);
    if (!s.players.every((p) => ["deck", "hand", "played", "discard", "hall"].every((f) => known(p[f])) && p.pool && p.vault && typeof p.renown === "number")) return false;
    if (!s.market || ![1, 2, 3].every((t) => known(s.market[t]) && known(s.decks[t]))) return false;
    return Array.isArray(s.realms) && s.realms.every((r) => E.REALM_BY_KEY[r.key]);
  }

  function load() {
    const saved = HLStore.read(KEY, {});
    const seatIds = ["manual", "low", "medium", "high"];
    const seats = Array.isArray(saved.seats) ? [0, 1].map((p) => pickFrom(saved.seats[p], seatIds, DEFAULTS.seats[p])) : DEFAULTS.seats.slice();
    const setup = { target: pickFrom((saved.setup || {}).target, TARGETS.map((t) => t.id), DEFAULTS.setup.target) };
    const speed = (saved.options || {}).speed;
    const options = { speed: SPEEDS[speed] ? speed : 0 };
    return { seats, setup, options, state: validState(saved.state) ? saved.state : null };
  }

  const game = Object.assign(load(), {
    undo: [],        // states earlier this turn, for Undo
    selected: null,  // the hero picked in the market (its key)
    showing: null,   // the hero the AI is about to take
    note: null,      // one message for the hint line, until the next tap: { text, error }
    busy: false,     // the AI is playing
    token: 0,        // bumped to cancel the AI's turn
  });

  function save() {
    HLStore.write(KEY, { v: 1, seats: game.seats, setup: game.setup, options: game.options, state: game.state });
  }

  /* ------------------------------------------------------------ who plays */

  const isHuman = (p) => game.seats[p] === "manual";
  const humans = () => [0, 1].filter(isHuman).length;
  const over = () => game.state.phase === "over";
  const myTurn = () => !game.busy && !over() && isHuman(game.state.current);
  /** "You" when one person plays against the AI; P1 or P2 otherwise. */
  const who = (p) => (humans() === 1 && isHuman(p) ? "You" : NAMES[p]);
  /** Whose shards are on show: the side to move. */
  const shown = () => game.state.current;

  /* ------------------------------------------------------------ drawing */

  const dot = (c) => `<span class="shard shard--${c}" aria-hidden="true"></span>`;
  const pips = (spec) => ALL.filter((c) => spec[c]).map((c) => `<span class="pip">${dot(c)}${spec[c]}</span>`).join("");
  const words = (spec) => ALL.filter((c) => spec[c]).map((c) => spec[c] + " " + name(c)).join(", ");

  /** A hero's powers, short, for the card face. */
  function shortPowers(card) {
    const out = [];
    const fx = (spec) => {
      if (!spec) return "";
      const bits = [];
      const made = ALL.filter((c) => spec[c]);
      if (made.length) bits.push("+" + made.map((c) => spec[c] + " " + (c === "prism" ? "Prism" : name(c))).join(" +"));
      if (spec.draw) bits.push("draw " + spec.draw);
      if (spec.renown) bits.push("+" + spec.renown + " renown");
      if (spec.rally) bits.push("+1 recruit");
      if (spec.pilfer) bits.push("pilfer " + spec.pilfer);
      if (spec.purge) bits.push("purge");
      return bits.join(", ");
    };
    const play = fx(card.play);
    if (play) out.push(play[0].toUpperCase() + play.slice(1));
    const ally = fx(card.ally);
    if (ally) out.push("Ally: " + ally);
    const h = card.hall;
    if (h.hand) out.push("Hall: +1 card");
    if (h.dawn) out.push("Hall: +" + ALL.filter((c) => h.dawn[c]).map((c) => h.dawn[c] + " " + name(c)).join(" +") + " a turn");
    if (h.hoard) out.push("Hall: vault +" + h.hoard);
    if (h.rally) out.push("Hall: +1 recruit");
    if (h.pilfer) out.push("Hall: pilfer " + h.pilfer);
    return out;
  }

  /** A hero in words, for the hint and screen readers. */
  function heroText(key) {
    const c = E.CARDS[key];
    const d = E.describe(key);
    const bits = [`${c.name}, ${name(c.color)}, tier ${ROMAN[c.tier]}.`, `Costs ${words(c.cost)}.`, `In your deck: ${d.makes}${d.play ? ", then " + d.play : ""}.`];
    if (d.ally) bits.push(`Ally: ${d.ally}.`);
    bits.push(`In your Hall: ${c.hall.renown ? plural(c.hall.renown, "renown") : "no renown"}${d.hall ? ", and " + d.hall : ""}.`);
    return bits.join(" ");
  }

  function drawMarket() {
    const s = game.state;
    const p = s.current;
    const html = [3, 2, 1].map((t) => {
      const cards = s.market[t].map((key) => {
        const c = E.CARDS[key];
        const deckOk = E.canRecruit(s, key, "deck");
        let cls = "hl-plain hero hero--" + c.color;
        if (!deckOk || over()) cls += " is-dim";
        if (game.selected === key) cls += " is-selected";
        if (game.showing === key) cls += " is-taking";
        const powers = shortPowers(c);
        return `<button type="button" class="${cls}" data-key="${key}" aria-label="${heroText(key)}${deckOk ? "" : ` ${E.shortfall(s, p, key)} short.`}">`
          + `<span class="hero__top"><span class="hero__makes">${pips(c.makes)}</span>${c.hall.renown ? `<span class="hero__renown">${c.hall.renown}</span>` : ""}</span>`
          + `<span class="hero__name">${c.name}</span>`
          + `<span class="hero__power">${powers.join("<br>")}</span>`
          + `<span class="hero__cost">${pips(c.cost)}</span></button>`;
      });
      while (cards.length < 3) cards.push('<span class="hero hero--empty" aria-hidden="true"></span>');
      return `<div class="market__row" role="group" aria-label="Tier ${ROMAN[t]}, ${s.decks[t].length} left"><span class="market__tier" aria-hidden="true">${ROMAN[t]}<small>${s.decks[t].length}</small></span>${cards.join("")}</div>`;
    }).join("");
    if (els.market.dataset.html !== html) {
      els.market.innerHTML = html;
      els.market.dataset.html = html;
    }
  }

  function realmNeed(r) {
    const parts = {
      skyharbor: ["tide", "light"], forge: ["ember", "heart"], market: ["ember", "shadow"], keep: ["tide", "shadow"], heartwood: ["heart", "light"],
    }[r.key];
    if (parts) return parts.map((c) => `<span class="pip">${dot(c)}3</span>`).join("");
    return { library: E.COLORS.map((c) => dot(c)).join(""), bazaar: "14 cards", citadel: "Purge 3", parade: "8 in a turn", hall: "8 in Hall" }[r.key];
  }

  function drawRealms() {
    const s = game.state;
    const p = shown();
    els.realms.innerHTML = s.realms.map((r) => {
      const R = E.REALM_BY_KEY[r.key];
      const got = r.owner != null;
      const near = Math.round(E.realmProgress(s, p, r.key) * 100);
      const label = `${R.name}, ${R.renown} renown: ${R.text}. ` + (got ? `Won over by ${NAMES[r.owner]}.` : `${NAMES[p]} is ${near}% of the way.`);
      return `<div class="realm${got ? " is-won" : ""}" role="img" aria-label="${label}" title="${R.name}: ${R.text}"${got ? ` style="--hl-dot: var(--hl-piece-${SIDE_COLOR[r.owner]})"` : ""}>`
        + `<span class="realm__top"><b>${R.name.replace(/^The /, "")}</b><span class="realm__renown">${R.renown}</span></span>`
        + `<span class="realm__need">${realmNeed(r)}</span>`
        + (got ? `<span class="realm__owner"><span class="hl-dot"></span>${NAMES[r.owner]}</span>` : `<span class="realm__bar"><span style="width: ${near}%"></span></span>`)
        + `</div>`;
    }).join("");
  }

  function drawPurse() {
    const s = game.state;
    const p = shown();
    const pl = s.players[p];
    if (over()) { els.purse.hidden = true; return; }
    els.purse.hidden = false;
    const total = E.poolTotal(pl.pool);
    els.purse.setAttribute("aria-label", `${who(p) === "You" ? "Your" : NAMES[p] + "'s"} shards: ${total ? words(pl.pool) : "none"}. ${plural(pl.recruits, "recruit")} left.`);
    els.purse.innerHTML = ALL.map((c) => `<span class="purse__shard${pl.pool[c] ? "" : " is-none"}">${dot(c)}<b>${pl.pool[c]}</b></span>`).join("")
      + `<span class="purse__recruits"><b>${pl.recruits}</b> recruit${pl.recruits === 1 ? "" : "s"}</span>`;
  }

  function drawStatus() {
    const s = game.state;
    const d = (p) => `<span class="hl-dot hl-dot--${SIDE_COLOR[p]}"></span>`;
    let html;
    if (over()) html = s.winner == null ? "It's a draw" : d(s.winner) + (who(s.winner) === "You" ? "You win!" : NAMES[s.winner] + " wins!");
    else if (!isHuman(s.current)) html = d(s.current) + NAMES[s.current] + " is playing";
    else html = d(s.current) + (who(s.current) === "You" ? "Your turn" : NAMES[s.current] + " to move");
    els.status.classList.toggle("is-over", over());
    if (els.status.innerHTML !== html) els.status.innerHTML = html;
    const fact = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
    const facts = fact("Round", Math.ceil(s.turn / 2)) + fact(NAMES[0], s.players[0].renown) + fact(NAMES[1], s.players[1].renown) + fact("Race to", s.target);
    if (els.facts.innerHTML !== facts) els.facts.innerHTML = facts;
  }

  function drawScores() {
    const s = game.state;
    els.scores.innerHTML = [0, 1].map((p) => {
      const pl = s.players[p];
      const fill = Math.min(100, (pl.renown / s.target) * 100);
      const turn = !over() && s.current === p;
      const vault = E.poolTotal(pl.vault);
      const bits = [plural(E.deckSize(s, p), "card") + " in deck", pl.hall.length + " in Hall"];
      if (vault) bits.push(vault + " in vault");
      const label = humans() === 1 ? `${NAMES[p]} · ${isHuman(p) ? "You" : "AI"}` : NAMES[p];
      return `<div class="hl-score${turn ? " is-turn" : ""}" style="--hl-dot: var(--hl-piece-${SIDE_COLOR[p]})">`
        + `<span class="hl-dot"></span><b>${label}</b><span class="hl-score__value">${pl.renown} / ${s.target} renown</span>`
        + `<div class="hl-score__bar" role="img" aria-label="${pl.renown} of ${s.target} renown"><span style="width: ${fill}%"></span></div>`
        + `<small class="score__more">${bits.join(" · ")}</small></div>`;
    }).join("");
  }

  function drawHalls() {
    const s = game.state;
    els.hallsBody.innerHTML = [0, 1].map((p) => {
      const pl = s.players[p];
      const hall = pl.hall.map((k) => {
        const c = E.CARDS[k];
        return `<li>${dot(c.color)} ${c.name}${c.hall.renown ? ` <span class="hall__renown">${c.hall.renown}</span>` : ""}</li>`;
      }).join("") || "<li class=\"hall__none\">Nobody yet</li>";
      const counts = {};
      E.owned(s, p).forEach((k) => { counts[k] = (counts[k] || 0) + 1; });
      const deck = Object.keys(counts).sort((a, b) => E.CARDS[b].tier - E.CARDS[a].tier || E.CARDS[a].name.localeCompare(E.CARDS[b].name))
        .map((k) => `<li>${dot(E.CARDS[k].color)} ${E.CARDS[k].name}${counts[k] > 1 ? " × " + counts[k] : ""}</li>`).join("");
      return `<h3><span class="hl-dot hl-dot--${SIDE_COLOR[p]}"></span>${NAMES[p]}'s Hall</h3><ul class="hall">${hall}</ul>`
        + `<h3>${NAMES[p]}'s deck <span class="hall__count">${E.deckSize(s, p)}</span></h3><ul class="hall">${deck}</ul>`;
    }).join("");
  }

  /** What to do next, or what just happened. */
  function hintText() {
    const s = game.state;
    if (over()) return { text: verdict() };
    if (game.note) return game.note;
    if (!isHuman(s.current)) return { text: `${NAMES[s.current]} is choosing its heroes.` };
    if (game.selected) {
      const short = E.shortfall(s, s.current, game.selected, "deck");
      return { text: heroText(game.selected) + (short ? ` You're ${short} short.` : "") };
    }
    const pl = s.players[s.current];
    const last = lastPlay();
    if (!pl.recruits) return { text: (last ? last + " " : "") + "No recruits left: end your turn." };
    return { text: (last ? last + " " : "") + "Tap a hero to recruit." };
  }

  /** The line about this turn's hand, from the engine's log. */
  function lastPlay() {
    const s = game.state;
    for (let i = s.log.length - 1; i >= 0; i--) {
      const l = s.log[i];
      if (l.kind === "play" && l.turn === s.turn) return l.text.replace(new RegExp("^" + NAMES[s.current] + " played"), who(s.current) === "You" ? "You played" : NAMES[s.current] + " played");
      if (l.turn < s.turn) break;
    }
    return "";
  }

  function verdict() {
    const s = game.state;
    const [a, b] = s.players.map((p) => p.renown);
    const head = s.winner == null ? "A draw" : `${who(s.winner) === "You" ? "You win" : NAMES[s.winner] + " wins"}, ${Math.max(a, b)} to ${Math.min(a, b)}`;
    return `${head}, after ${plural(Math.ceil(s.turn / 2), "round")}.`;
  }

  function drawHint() {
    const { text, error } = hintText();
    els.hint.textContent = text;
    els.hint.classList.toggle("is-error", !!error);
  }

  function drawActions() {
    const s = game.state;
    const turn = myTurn();
    const show = (el, on) => { el.hidden = !on; };
    const picking = turn && !!game.selected;
    show(els.again, over());
    show(els.end, !over());
    show(els.undo, !over());
    show(els.toDeck, picking);
    show(els.toHall, picking);
    els.end.disabled = !turn;
    els.undo.disabled = !turn || !game.undo.length;
    if (picking) {
      els.toDeck.disabled = !E.canRecruit(s, game.selected, "deck");
      els.toHall.disabled = !E.canRecruit(s, game.selected, "hall");
      const r = E.CARDS[game.selected].hall.renown;
      els.toHall.textContent = `To Hall (+1${r ? `, ${r} renown` : ""})`;
    }
  }

  function drawResults() {
    const s = game.state;
    els.results.hidden = !over();
    if (!over()) return;
    const row = (label, f) => `<tr><td>${label}</td>${[0, 1].map((p) => `<td class="hl-num">${f(p)}</td>`).join("")}</tr>`;
    const hallRenown = (p) => s.players[p].hall.reduce((a, k) => a + E.CARDS[k].hall.renown, 0);
    const realmRenown = (p) => s.realms.filter((r) => r.owner === p).reduce((a, r) => a + E.REALM_BY_KEY[r.key].renown, 0);
    els.results.innerHTML = `<thead><tr><th></th>${[0, 1].map((p) => `<th class="hl-num"><span class="hl-dot hl-dot--${SIDE_COLOR[p]}"></span> ${NAMES[p]}</th>`).join("")}</tr></thead><tbody>`
      + row("Hall", hallRenown) + row("Realms", realmRenown) + row("Powers", (p) => s.players[p].renown - hallRenown(p) - realmRenown(p))
      + row("<b>Renown</b>", (p) => `<b>${s.players[p].renown}</b>`) + row("Deck", (p) => E.deckSize(s, p)) + row("Purged", (p) => s.players[p].purged) + "</tbody>";
  }

  function render() {
    drawStatus();
    drawRealms();
    drawMarket();
    drawPurse();
    drawHint();
    drawActions();
    drawScores();
    drawResults();
    drawHalls();
    seats.thinking(game.busy && !over() ? game.state.current : -1);
  }

  /* ------------------------------------------------------------ playing */

  /** Make a move for the side to move, then draw it. Gives back true if it went through. */
  function apply(action) {
    try {
      game.state = E.dispatch(game.state, action);
    } catch (e) {
      game.note = { text: e.message + ".", error: true };
      render();
      return false;
    }
    const realm = game.state.events.find((e) => e.type === "realm");
    game.note = realm ? { text: `${who(realm.p) === "You" ? "You" : NAMES[realm.p]} won over ${E.REALM_BY_KEY[realm.key].name}!` } : null;
    save();
    render();
    return true;
  }

  /** A move by a person: recruits are kept for Undo until the turn ends. */
  function act(action) {
    const before = game.state;
    game.selected = null;
    if (!apply(action)) return;
    if (action.type === "recruit") game.undo.push(before);
    else game.undo = [];
    after();
  }

  /** After any move: start the AI if it moves next. */
  function after() {
    if (!over() && !isHuman(game.state.current) && !game.busy) aiTurn();
  }

  /** The AI's turn: it shows each hero it picks for a moment, then takes it. */
  async function aiTurn() {
    const token = ++game.token;
    game.busy = true;
    game.selected = null;
    render();
    const speed = () => SPEEDS[game.options.speed];
    await pause(speed().think);
    while (token === game.token && !over() && !isHuman(game.state.current)) {
      const p = game.state.current;
      let action;
      try {
        action = AI.chooseAction(game.state, game.seats[p]);
      } catch (e) {
        action = { type: "end" };
      }
      if (action.type === "recruit" && speed().show) {
        game.showing = action.key;
        render();
        await pause(speed().show);
        game.showing = null;
        if (token !== game.token) return;
      }
      const turnEnds = action.type === "end";
      if (!apply(action) && !apply({ type: "end" })) break;
      game.undo = [];
      if (turnEnds && !isHuman(game.state.current)) await pause(speed().think);
    }
    if (token !== game.token) return;
    game.busy = false;
    game.showing = null;
    render();
  }

  function stopAI() {
    game.token++;
    game.busy = false;
    game.showing = null;
  }

  function newGame() {
    stopAI();
    game.state = E.createGame({ target: game.setup.target });
    game.undo = [];
    game.selected = null;
    game.note = null;
    save();
    render();
    after();
  }

  /* ------------------------------------------------------------ taps */

  function tapHero(key) {
    if (!myTurn()) return;
    game.note = null;
    game.selected = game.selected === key ? null : key;
    render();
  }

  function recruit(to) {
    if (!myTurn() || !game.selected) return;
    const s = game.state;
    if (!E.canRecruit(s, game.selected, to)) {
      const short = E.shortfall(s, s.current, game.selected, to);
      game.note = { error: true, text: s.players[s.current].recruits ? `${plural(short, "shard")} short of that.` : "No recruits left this turn." };
      render();
      return;
    }
    act({ type: "recruit", key: game.selected, to });
  }

  function endTurn() {
    if (!myTurn()) return;
    act({ type: "end" });
  }

  function undo() {
    if (!myTurn() || !game.undo.length) return;
    game.state = game.undo.pop();
    game.selected = null;
    game.note = null;
    save();
    render();
  }

  /* ------------------------------------------------------------ controls */

  els.market.addEventListener("click", (e) => {
    const el = e.target.closest(".hero[data-key]");
    if (el) tapHero(el.dataset.key);
  });
  els.toDeck.addEventListener("click", () => recruit("deck"));
  els.toHall.addEventListener("click", () => recruit("hall"));
  els.undo.addEventListener("click", undo);
  els.again.addEventListener("click", newGame);

  const seats = HLGames.seats(els.seats, {
    sides: NAMES.map((n) => ({ name: n })),
    value: game.seats,
    onPick(p, id) {
      if (game.seats[p] === id) return;
      game.seats[p] = id;
      // A person taking over the side to move stops the AI where it is.
      if (game.state.current === p) {
        stopAI();
        game.undo = [];
        game.selected = null;
        game.note = null;
      }
      save();
      render();
      after();
    },
  });

  HLGames.confirm(els.end, {
    again: "Tap again to end with recruits left",
    when: () => myTurn() && game.state.players[game.state.current].recruits > 0 && E.moves(game.state).length > 1,
    onConfirm: endTurn,
  });

  const targetHint = () => { els.targetHint.textContent = TARGET_HINT[game.setup.target]; };
  HLGames.choice(els.target, {
    label: "Race to",
    options: TARGETS,
    value: game.setup.target,
    onPick(id) { game.setup.target = id; targetHint(); save(); },
  });
  targetHint();
  HLGames.confirm(els.newGame, {
    again: "Tap again to give up this game",
    when: () => !over() && game.state.turn > 2,
    onConfirm: newGame,
  });
  HLGames.choice(els.speed, {
    label: "Speed",
    options: HLGames.SPEEDS.map((n, id) => ({ id, name: n })),
    value: game.options.speed,
    onPick(id) { game.options.speed = id; save(); },
  });

  // Keys: 1-9 pick a hero (top row first), D to deck, H to Hall, E end the turn, Z undo, Esc let go.
  document.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, select, textarea, dialog")) return;
    if (e.altKey) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); undo(); return; }
    if (e.ctrlKey || e.metaKey) return;
    if (/^[1-9]$/.test(k)) {
      const el = els.market.querySelectorAll(".hero[data-key]")[+k - 1];
      if (el) { e.preventDefault(); tapHero(el.dataset.key); }
      return;
    }
    const keys = {
      d: () => recruit("deck"), h: () => recruit("hall"), e: () => els.end.click(), z: undo,
      escape: () => { if (game.selected) { game.selected = null; render(); } },
    };
    if (!keys[k]) return;
    e.preventDefault();
    keys[k]();
  });

  /* ------------------------------------------------------------ start */

  // For the tests and the thumbnails.
  window.SKApp = { game, render, newGame, act, save };

  if (game.state) {
    render();
    after();
  } else newGame();
})();
