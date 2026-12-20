/* Cornered!: the page. The rules are in engine.js, the computer in ai.js and the
   sound effects in sound.js; this file draws the board and runs the turns.

   One game is saved under "cornered" (with who plays each side, the new-game
   choices and the options), so a reload carries on where you were. */
(function () {
  "use strict";

  const E = window.Cornered.Engine;
  const AI = window.Cornered.AI;
  const Sound = window.Cornered.Sound;
  const R = E.RULES;
  const TER = E.TERRAIN;

  const KEY = "cornered";
  const ARMY = ["Azure", "Ember"];
  const COLOR = ["blue", "orange"];
  const LEVELS = ["easy", "normal", "hard"].map((id) => ({ id, name: AI.LEVELS[id].name }));
  const LENGTHS = {
    quick: { name: "Quick", glory: 15, rounds: 20 },
    standard: { name: "Standard", glory: 20, rounds: 30 },
    epic: { name: "Epic", glory: 30, rounds: 40 },
  };
  // Speed: how long the computer thinks, a troop takes to march, and the pause between its orders.
  const SPEEDS = [{ think: 650, march: 330, gap: 420 }, { think: 300, march: 170, gap: 200 }, { think: 0, march: 0, gap: 0 }];
  const DEFAULTS = {
    seats: ["you", "normal"],
    setup: { map: "classic", length: "standard", first: "random" },
    options: { speed: 0, sound: true, odds: true, ask: true, patterns: false, names: false },
  };

  const SVG = (path, cls) => `<svg class="${cls || "icon"}" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
  const ICONS = {
    keep: '<path d="M3 21V9h2V5h2.5v2h2V5h5v2h2V5H19v4h2v12h-6.5v-4.5a2.5 2.5 0 0 0-5 0V21z"/>',
    hill: '<path d="M1 20c2.5-5 5-8 8.5-8 2.2 0 3.6 1.2 4.8 2.6C15.6 12 17.2 10 19 10c2 0 3.2 3.5 4 10z"/>',
    rock: '<path d="M1 21L8.5 6l3.5 6 2.5-4L23 21z"/>',
    village: '<path d="M3 11.5L12 4l9 7.5V21h-6v-6H9v6H3z"/>',
    crown: '<path d="M2.5 8.5l5 4L12 4l4.5 8.5 5-4L19.5 18h-15z"/><path d="M4.5 19.5h15V22h-15z"/>',
    shield: '<path d="M12 2l8 3v6.2c0 5-3.4 9.3-8 10.8-4.6-1.5-8-5.8-8-10.8V5z"/>',
    cut: '<path fill-rule="evenodd" d="M12 2L1 21h22zM11 9h2v6h-2zm0 8h2v2h-2z"/>',
  };

  const $ = (id) => document.getElementById(id);
  const els = {
    status: $("status"), facts: $("facts"), tray: $("tray"), board: $("board"), hint: $("hint"),
    send: $("send"), sendN: $("send-n"), sendLess: $("send-less"), sendMore: $("send-more"),
    auto: $("auto"), fortify: $("fortify"), undo: $("undo"), done: $("done"), end: $("end"), again: $("again"),
    seats: $("seats"), scores: $("scores"), results: $("results"),
    map: $("map"), length: $("length"), lengthHint: $("length-hint"), first: $("first"), newGame: $("new"),
    speed: $("speed"), log: $("log"),
    opt: { sound: $("opt-sound"), odds: $("opt-odds"), ask: $("opt-ask"), patterns: $("opt-patterns"), names: $("opt-names") },
  };

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const plural = (n, word) => n + " " + word + (n === 1 ? "" : "s");
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  /* ------------------------------------------------------------ saving */

  /** A saved game is only used if it still looks like one; anything else starts fresh. */
  function validState(s) {
    return !!s && typeof s === "object" && s.size === R.SIZE && Array.isArray(s.tiles) && s.tiles.length === s.size * s.size
      && s.tiles.every((t) => t && TER[t.terrain] && (t.owner === -1 || t.owner === 0 || t.owner === 1) && t.troops >= 0 && t.troops <= R.CAP)
      && Array.isArray(s.keeps) && s.keeps.length === 2 && Array.isArray(s.glory) && Array.isArray(s.log) && s.stats
      && ["muster", "orders", "over"].includes(s.phase) && (s.current === 0 || s.current === 1);
  }
  const pickFrom = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

  function load() {
    const saved = HLStore.read(KEY, {});
    const seatIds = ["you"].concat(LEVELS.map((l) => l.id));
    const seats = Array.isArray(saved.seats) ? [0, 1].map((p) => pickFrom(saved.seats[p], seatIds, DEFAULTS.seats[p])) : DEFAULTS.seats.slice();
    const s = saved.setup || {};
    const setup = {
      map: pickFrom(s.map, E.MAPS.map((m) => m.id).concat("random"), DEFAULTS.setup.map),
      length: pickFrom(s.length, Object.keys(LENGTHS), DEFAULTS.setup.length),
      first: pickFrom(s.first, ["random", 0, 1], DEFAULTS.setup.first),
    };
    const o = saved.options || {};
    const options = {};
    for (const k of Object.keys(DEFAULTS.options)) options[k] = typeof o[k] === typeof DEFAULTS.options[k] ? o[k] : DEFAULTS.options[k];
    if (!SPEEDS[options.speed]) options.speed = 0;
    return { seats, setup, options, state: validState(saved.state) ? saved.state : null };
  }

  const game = Object.assign(load(), {
    undo: [],         // states earlier this turn, for Undo
    selected: null,   // the picked tile, in Orders
    send: null,       // how many troops to send from it (null: all but one)
    hover: null,      // the tile under the pointer, for the battle odds
    note: null,       // one message for the hint line, until the next tap: { text, error }
    busy: false,      // the computer is playing, or troops are marching
    token: 0,         // bumped to cancel the computer's turn
  });

  function save() {
    HLStore.write(KEY, { v: 1, seats: game.seats, setup: game.setup, options: game.options, state: game.state });
  }

  /* ------------------------------------------------------------ who plays */

  const isHuman = (p) => game.seats[p] === "you";
  const humans = () => [0, 1].filter(isHuman).length;
  const over = () => game.state.phase === "over";
  const humanTurn = () => !over() && isHuman(game.state.current);
  const canAct = () => humanTurn() && !game.busy;
  /** "You" when one person plays against the computer; the army's name otherwise. */
  const who = (p) => (humans() === 1 && isHuman(p) ? "You" : ARMY[p]);

  /* ------------------------------------------------------------ the board */

  let tiles = [];

  function buildBoard() {
    const s = game.state;
    els.board.style.setProperty("--cols", s.size);
    els.board.innerHTML = s.tiles.map((t, i) => `<button type="button" class="hl-plain tile" role="gridcell" data-i="${i}" tabindex="${i === s.keeps[0] ? 0 : -1}">`
      + `<span class="ter">${ICONS[t.terrain] ? SVG(ICONS[t.terrain]) : ""}</span><span class="num"></span>`
      + `<span class="fort">${SVG(ICONS.shield)}</span><span class="cut">${SVG(ICONS.cut)}</span><span class="odds"></span><span class="name">${E.tileName(s, i)}</span></button>`).join("");
    tiles = [...els.board.children].map((el) => ({ el, num: el.querySelector(".num"), odds: el.querySelector(".odds") }));
  }

  /** The tiles to ring: where a troop can go (Muster), or where the picked tile can march (Orders). */
  function marks() {
    const s = game.state;
    const placeable = new Set();
    const targets = new Set();
    if (canAct() && s.phase === "muster") E.placeableTiles(s).forEach((i) => placeable.add(i));
    if (canAct() && s.phase === "orders" && game.selected != null) E.targetsFrom(s, game.selected).forEach((i) => targets.add(i));
    return { placeable, targets };
  }

  function drawBoard() {
    const s = game.state;
    const sup = [E.supplied(s, 0), E.supplied(s, 1)];
    const { placeable, targets } = marks();
    const n = sendCount();
    const supporting = new Set();
    if (game.hover != null && targets.has(game.hover) && s.tiles[game.hover].owner === 1 - s.current) {
      E.supporters(s, game.selected, game.hover, s.current).forEach((i) => supporting.add(i));
    }
    els.board.classList.toggle("is-live", canAct());
    s.tiles.forEach((t, i) => {
      const { el, num, odds } = tiles[i];
      let cls = "hl-plain tile t-" + t.terrain + (t.owner >= 0 ? " own-" + t.owner : " empty");
      if (t.fort) cls += " is-fort";
      if (t.owner >= 0 && !sup[t.owner][i]) cls += " is-cut";
      if (placeable.has(i)) cls += " is-placeable";
      if (i === game.selected) cls += " is-picked";
      if (supporting.has(i)) cls += " is-support";
      let oddsText = "";
      if (targets.has(i)) {
        if (t.owner === s.current || t.owner === -1) cls += " is-target";
        else {
          const f = E.forecast(s, game.selected, i, n);
          cls += " is-target is-attack " + (f.win ? "is-win" : "is-lose");
          oddsText = f.attack + "–" + f.defense;
        }
      }
      if (el.classList.contains("is-flash")) cls += " is-flash";
      if (el.className !== cls) el.className = cls;
      const troops = t.owner >= 0 ? String(t.troops) : "";
      if (num.textContent !== troops) num.textContent = troops;
      if (odds.textContent !== oddsText) odds.textContent = oddsText;
      el.setAttribute("aria-label", describe(i, sup, targets.has(i) ? oddsText : ""));
      el.disabled = false;
    });
  }

  function describe(i, sup, odds) {
    const s = game.state;
    const t = s.tiles[i];
    let text = E.tileName(s, i) + ", " + TER[t.terrain].name;
    if (t.owner >= 0) {
      text += ", " + ARMY[t.owner] + " " + plural(t.troops, "troop");
      if (t.fort) text += ", fortified";
      if (!sup[t.owner][i]) text += ", cut off";
    } else if (t.terrain !== "rock") text += ", empty";
    if (i === game.selected) text += ", picked";
    if (odds) text += ", attack " + odds.replace("–", " against ");
    return text;
  }

  /** Light up tiles for a moment, to show where something happened. */
  function flash(list) {
    if (HLGames.calm() || !SPEEDS[game.options.speed].march) return;
    for (const i of list) {
      const el = tiles[i] && tiles[i].el;
      if (!el) continue;
      el.classList.remove("is-flash");
      void el.offsetWidth; // restart the animation
      el.classList.add("is-flash");
      setTimeout(() => el.classList.remove("is-flash"), 900);
    }
  }

  /* ------------------------------------------------------------ the words around the board */

  function drawStatus() {
    const s = game.state;
    const dot = (p) => `<span class="hl-dot hl-dot--${COLOR[p]}"></span>`;
    let html;
    if (over()) {
      if (s.winner === -1) html = "It's a draw";
      else html = dot(s.winner) + (who(s.winner) === "You" ? "You win!" : ARMY[s.winner] + " wins!");
    } else if (!isHuman(s.current)) html = dot(s.current) + ARMY[s.current] + " is playing";
    else html = dot(s.current) + (who(s.current) === "You" ? "Your turn" : ARMY[s.current] + " to move");
    els.status.classList.toggle("is-over", over());
    if (els.status.innerHTML !== html) els.status.innerHTML = html;

    const fact = (label, value, cls) => `<div${cls ? ` class="${cls}"` : ""}><dt>${label}</dt><dd>${value}</dd></div>`;
    let facts = fact("Round", s.round + (s.maxRounds ? " / " + s.maxRounds : ""));
    if (over()) facts += fact("Glory to win", s.gloryTarget);
    else if (s.phase === "muster") facts += fact("To place", s.reinforcements) + fact("Then orders", s.ordersLeft);
    else facts += fact("Orders left", s.ordersLeft) + fact("Momentum", s.momentumUsed ? "used" : "ready", s.momentumUsed ? "is-used" : "");
    if (els.facts.innerHTML !== facts) els.facts.innerHTML = facts;
  }

  function reason() {
    const s = game.state;
    if (s.winner === -1) return "Both sides ended level on Glory, tiles and troops.";
    const w = who(s.winner);
    switch (s.winReason) {
      case "keep": return `${w} stormed the enemy Keep in round ${s.round}.`;
      case "glory": return `${w} reached ${s.gloryTarget} Glory in round ${s.round}.`;
      case "score": return `The rounds ran out with ${w === "You" ? "you" : w} ahead on Glory.`;
      default: return "";
    }
  }

  /** What to do next, or what just happened. */
  function hintText() {
    const s = game.state;
    if (over()) return { text: reason() };
    if (game.note) return game.note;
    if (!humanTurn()) return { text: `${ARMY[s.current]} (${AI.LEVELS[game.seats[s.current]].name}) is choosing its orders.` };
    const forecast = hoverForecast();
    if (forecast) return { text: forecast };
    if (s.phase === "muster") return { text: `Tap a ringed tile to add a troop: ${s.reinforcements} to place.` };
    if (s.ordersLeft <= 0) return { text: "No orders left. End your turn." };
    if (game.selected == null) return { text: "Tap one of your tiles to move or attack from it, or to fortify it." };
    if (s.tiles[game.selected].troops < 2) return { text: "A lone troop can't march. Fortify it, or pick another tile." };
    return { text: `Send ${plural(sendCount(), "troop")} to a ringed tile. Red ones are attacks.` };
  }

  /** The odds of the attack under the pointer, in words. */
  function hoverForecast() {
    const s = game.state;
    const to = game.hover;
    if (to == null || game.selected == null || s.phase !== "orders" || !E.targetsFrom(s, game.selected).includes(to)) return null;
    const n = sendCount();
    const f = E.forecast(s, game.selected, to, n);
    const name = E.tileName(s, to);
    if (f.kind === "claim") return `Claim ${name} with ${plural(n, "troop")}.`;
    if (f.kind === "reinforce") return `Move ${plural(f.sent, "troop")} to ${name}.`;
    const sum = `${f.attack} against ${f.defense}`;
    if (f.win) return f.isKeep ? `Attack ${name}: ${sum}. The Keep falls, and you win!` : `Attack ${name}: ${sum}. You take it and move in with ${f.atkLeft}.`;
    return `Attack ${name}: ${sum}. Repelled${f.minToWin ? `; send ${f.minToWin} or more to win` : ""}.`;
  }

  function drawHint() {
    const { text, error } = hintText();
    els.hint.textContent = text;
    els.hint.classList.toggle("is-error", !!error);
  }

  function sendMax() {
    return game.selected == null ? 0 : Math.max(0, game.state.tiles[game.selected].troops - 1);
  }
  function sendCount() {
    const max = sendMax();
    return game.send == null ? max : Math.min(Math.max(game.send, 1), max);
  }

  function drawActions() {
    const s = game.state;
    const can = canAct();
    const muster = !over() && s.phase === "muster";
    const orders = !over() && s.phase === "orders";
    els.auto.hidden = els.done.hidden = !muster;
    els.fortify.hidden = !orders;
    els.end.hidden = !orders;
    els.undo.hidden = over();
    els.again.hidden = !over();
    els.auto.disabled = els.done.disabled = els.end.disabled = !can;
    els.fortify.disabled = !can || s.ordersLeft <= 0 || game.selected == null || s.tiles[game.selected].fort;
    els.undo.disabled = !can || !game.undo.length;
    const max = sendMax();
    els.send.hidden = !(can && orders && max >= 2 && s.ordersLeft > 0);
    if (!els.send.hidden) {
      const n = sendCount();
      els.sendN.textContent = n;
      els.sendLess.disabled = n <= 1;
      els.sendMore.disabled = n >= max;
    }
  }

  function drawScores() {
    const s = game.state;
    els.scores.innerHTML = [0, 1].map((p) => {
      const g = s.glory[p];
      const rate = E.gloryRate(s, p);
      const fill = Math.min(100, (g / s.gloryTarget) * 100);
      const next = over() ? 0 : Math.min(100 - fill, (rate / s.gloryTarget) * 100);
      const sup = E.supplied(s, p);
      const cut = s.tiles.filter((t, i) => t.owner === p && !sup[i]).length;
      const bits = [plural(E.countTiles(s, p), "tile"), plural(E.countTroops(s, p), "troop")];
      if (!over()) bits.push("+" + E.computeIncome(s, p).total + " troops" + (rate ? " and +" + rate + " Glory" : "") + " next turn");
      if (cut) bits.push(`<span class="warn">${cut} cut off</span>`);
      const turn = !over() && s.current === p;
      const label = ARMY[p] + (isHuman(p) ? (humans() === 1 ? " · You" : "") : " · " + AI.LEVELS[game.seats[p]].name);
      return `<div class="hl-score${turn ? " is-turn" : ""}" style="--hl-dot: var(--hl-piece-${COLOR[p]})">`
        + `<span class="hl-dot"></span><b>${esc(label)}</b><span class="hl-score__value">${g} / ${s.gloryTarget} Glory</span>`
        + `<div class="hl-score__bar" role="img" aria-label="${g} of ${s.gloryTarget} Glory"><span style="width: ${fill}%"></span><span class="is-next" style="width: ${next}%"></span></div>`
        + `<small>${bits.join(" · ")}</small></div>`;
    }).join("");
  }

  function drawResults() {
    const s = game.state;
    els.results.hidden = !over();
    if (!over()) return;
    const st = s.stats;
    const row = (label, a, b, fewer) => {
      const cls = (x, y) => "hl-num" + ((fewer ? x < y : x > y) ? " best" : "");
      return `<tr><td>${label}</td><td class="${cls(a, b)}">${a}</td><td class="${cls(b, a)}">${b}</td></tr>`;
    };
    const a = E.score(s, 0);
    const b = E.score(s, 1);
    els.results.innerHTML = `<thead><tr><th></th><th class="hl-num">${ARMY[0]}</th><th class="hl-num">${ARMY[1]}</th></tr></thead><tbody>`
      + row("Glory", a.glory, b.glory) + row("Tiles held", a.tiles, b.tiles) + row("Troops", a.troops, b.troops)
      + row("Tiles captured", st.captures[0], st.captures[1]) + row("Attacks won", st.attackWins[0], st.attackWins[1])
      + row("Enemy troops defeated", st.killed[0], st.killed[1]) + row("Troops lost", st.lost[0], st.lost[1], true) + "</tbody>";
  }

  let logShown = "";
  function drawLog() {
    const s = game.state;
    const key = s.log.length + ":" + (s.log.length ? s.log[s.log.length - 1].text : "");
    if (key === logShown) return;
    logShown = key;
    const lines = s.log.slice(-80).reverse().map((e) => {
      const win = /^Victory: (.*)$/.exec(e.text);
      const text = win ? `<b>${ARMY[e.player]} wins:</b> ${esc(win[1])}` : esc(e.text);
      return `<li style="--hl-dot: var(--hl-piece-${COLOR[e.player]})"><span class="hl-dot" title="${ARMY[e.player]}"></span><span class="hl-log__when">R${e.round}</span><span>${text}</span></li>`;
    });
    els.log.innerHTML = lines.join("") || '<li class="is-empty">Nothing has happened yet.</li>';
  }

  function render() {
    drawBoard();
    drawStatus();
    drawHint();
    drawActions();
    drawScores();
    drawResults();
    drawLog();
    seats.thinking(game.busy && !over() && !isHuman(game.state.current) ? game.state.current : -1);
  }

  /* ------------------------------------------------------------ sound */

  function sounds(events) {
    const played = new Set();
    const map = { place: "place", move: "move", claim: "claim", battle: "attack", capture: "capture", repelled: "repelled", fortify: "fortify", glory: "glory", momentum: "momentum", attrition: "attrition", desert: "attrition" };
    for (const e of events) {
      const name = map[e.type];
      if (name && !played.has(name)) { played.add(name); Sound.play(name); }
    }
  }

  /** What an order did, in a few words, for the hint line. */
  function sayResult(events) {
    const s = game.state;
    const battle = events.find((e) => e.type === "battle");
    const name = (i) => E.tileName(s, i);
    if (battle) {
      const you = who(battle.player) === "You";
      const won = events.some((e) => e.type === "capture");
      const momentum = events.some((e) => e.type === "momentum");
      const sum = `, ${battle.attack} against ${battle.defense}.`;
      if (won) return (you ? "Captured " : ARMY[battle.player] + " captured ") + name(battle.to) + sum + (momentum ? " Momentum gives the order back." : "");
      return (you ? "Your attack on " : ARMY[battle.player] + "'s attack on ") + name(battle.to) + " was repelled" + sum;
    }
    return null;
  }

  /* ------------------------------------------------------------ playing */

  /**
   * Make one move for whoever's turn it is: march the troops across first, then
   * change the game, then draw it. Gives back the engine's result.
   */
  async function play(action) {
    const s = game.state;
    const speed = SPEEDS[game.options.speed];
    if (action.type === "move" && speed.march && s.tiles[action.from]) {
      const n = action.n != null ? action.n : s.tiles[action.from].troops - 1;
      // the troops leave at once; the rest changes when they arrive
      tiles[action.from].num.textContent = s.tiles[action.from].troops - n;
      await HLGames.fly(els.tray, tiles[action.from].el, tiles[action.to].el, { text: n, dot: `var(--hl-piece-${COLOR[s.current]})`, ms: speed.march });
    }
    const r = E.apply(game.state, action);
    if (!r.ok) return r;
    sounds(r.events);
    const at = action.type === "move" ? [action.to] : action.type === "fortify" || action.type === "place" ? [action.idx] : [];
    flash(at.concat(r.events.filter((e) => e.type === "desert" || e.type === "attrition").map((e) => e.idx)));
    return r;
  }

  /** A move by the person playing: kept for Undo within the turn. */
  async function act(action) {
    if (!canAct()) return;
    const before = JSON.stringify(game.state);
    game.busy = true;
    game.note = null;
    render();
    const r = await play(action);
    game.busy = false;
    if (!r.ok) {
      game.note = { text: r.error, error: true };
      Sound.play("error");
      render();
      return;
    }
    if (action.type === "end") game.undo = [];
    else game.undo.push(before);
    if (action.type === "move") {
      // keep the army picked when it marches on with troops to spare
      const dst = game.state.tiles[action.to];
      game.selected = game.state.phase === "orders" && game.state.ordersLeft > 0 && dst.owner === game.state.current && dst.troops >= 2 ? action.to : null;
      game.send = null;
    } else if (action.type === "fortify") game.selected = null;
    game.note = (() => { const t = sayResult(r.events); return t ? { text: t } : null; })();
    after(action.type === "end");
  }

  /** After any change: save, draw, and start the computer if it's its turn. */
  function after(turnEnded) {
    if (turnEnded) {
      game.undo = [];
      game.selected = null;
      game.send = null;
    }
    save();
    render();
    if (over()) {
      if (turnEnded || !game.finished) {
        game.finished = true;
        Sound.play(humans() === 1 ? (isHuman(game.state.winner) ? "victory" : "defeat") : "victory");
      }
      return;
    }
    if (!isHuman(game.state.current)) computerTurn();
    else if (turnEnded) Sound.play("turn");
  }

  /** The computer plays the whole turn, one order at a time, at the chosen speed. */
  async function computerTurn() {
    const token = ++game.token;
    const p = game.state.current;
    game.busy = true;
    game.selected = null;
    game.note = null;
    render();
    await pause(SPEEDS[game.options.speed].think);
    if (token !== game.token) return;
    let plan;
    try {
      plan = AI.planTurn(game.state, game.seats[p]);
    } catch (e) {
      plan = [];
    }
    plan.push({ type: "end" });
    for (const action of plan) {
      if (token !== game.token) return;
      let r = await play(action);
      if (token !== game.token) return;
      if (!r.ok) r = await play({ type: "end" });
      const said = sayResult(r.events);
      if (said) game.note = { text: said };
      save();
      render();
      if (over() || game.state.current !== p) break;
      await pause(action.type === "place" ? SPEEDS[game.options.speed].gap / 3 : SPEEDS[game.options.speed].gap);
    }
    if (token !== game.token) return;
    game.busy = false;
    after(true);
  }

  /** Stop the computer mid-turn (a new game, or a person taking over its side). */
  function stopComputer() {
    game.token++;
    game.busy = false;
  }

  function newGame() {
    stopComputer();
    const L = LENGTHS[game.setup.length];
    const first = game.setup.first === "random" ? (Math.random() < 0.5 ? 0 : 1) : game.setup.first;
    game.state = E.createGame({ mapId: game.setup.map, firstPlayer: first, gloryTarget: L.glory, maxRounds: L.rounds });
    game.undo = [];
    game.selected = null;
    game.send = null;
    game.note = { text: (game.setup.first === "random" ? `Coin toss: ${who(first) === "You" ? "you go" : ARMY[first] + " goes"} first. ` : "") + `${game.state.map.name}, first to ${L.glory} Glory.` };
    game.finished = false;
    logShown = "";
    buildBoard();
    after(false);
    if (humanTurn()) Sound.play("turn");
  }

  /* ------------------------------------------------------------ taps */

  function tap(i, fill) {
    const s = game.state;
    if (over()) return;
    if (!humanTurn()) {
      game.note = { text: `It's ${ARMY[s.current]}'s turn. Set its row to You to play it yourself.` };
      render();
      return;
    }
    if (!canAct()) return;
    const t = s.tiles[i];
    if (s.phase === "muster") {
      if (E.placeableTiles(s).includes(i)) act({ type: "place", idx: i, count: fill ? R.CAP : 1 });
      else {
        game.note = { error: true, text: t.owner !== s.current ? "Place troops on your own ringed tiles." : t.troops >= R.CAP ? `That tile is full (${R.CAP} troops at most).` : "That tile is cut off from your Keep, so it can't take troops." };
        Sound.play("error");
        render();
      }
      return;
    }
    if (game.selected != null && E.targetsFrom(s, game.selected).includes(i)) {
      act({ type: "move", from: game.selected, to: i, n: sendCount() });
      return;
    }
    game.note = null;
    if (t.owner === s.current && game.selected !== i) {
      game.selected = i;
      game.send = null;
      Sound.play("select");
    } else if (game.selected != null) {
      game.selected = null;
      game.send = null;
      Sound.play("deselect");
    }
    render();
  }

  function adjustSend(d) {
    const max = sendMax();
    if (!canAct() || max < 2) return;
    game.send = Math.min(Math.max(sendCount() + d, 1), max);
    Sound.play("click");
    render();
  }

  function fortify() {
    const s = game.state;
    if (!canAct() || s.phase !== "orders") return;
    if (game.selected == null) {
      game.note = { error: true, text: "Pick one of your tiles to fortify first." };
      render();
      return;
    }
    act({ type: "fortify", idx: game.selected });
  }

  /** Let the computer place this turn's troops, as a Captain would. */
  async function autoPlace() {
    const s = game.state;
    if (!canAct() || s.phase !== "muster") return;
    const before = JSON.stringify(s);
    const events = [];
    for (const a of AI.planTurn(s, "normal", s.turn).filter((x) => x.type === "place")) {
      const r = E.apply(s, a);
      if (r.ok) events.push(...r.events);
    }
    if (s.phase === "muster") events.push(...E.endMuster(s).events);
    sounds(events);
    flash(events.filter((e) => e.type === "place").map((e) => e.idx));
    game.undo.push(before);
    game.note = null;
    after(false);
  }

  function undo() {
    if (!canAct() || !game.undo.length) return;
    game.state = JSON.parse(game.undo.pop());
    game.selected = null;
    game.send = null;
    game.note = null;
    Sound.play("undo");
    save();
    render();
  }

  /** What would go to waste by ending the turn now, if anything. */
  function unused() {
    const s = game.state;
    if (s.phase === "muster" && s.reinforcements > 0) return plural(s.reinforcements, "troop") + " unplaced";
    if (s.phase === "orders" && s.ordersLeft > 0) return plural(s.ordersLeft, "order") + " unused";
    return null;
  }

  /* ------------------------------------------------------------ controls */

  els.board.addEventListener("click", (e) => {
    const el = e.target.closest(".tile");
    if (el) tap(+el.dataset.i, e.shiftKey);
  });
  els.board.addEventListener("contextmenu", (e) => {
    if (game.selected == null) return;
    e.preventDefault();
    game.selected = null;
    game.send = null;
    render();
  });
  els.board.addEventListener("pointerover", (e) => {
    const el = e.target.closest(".tile");
    const i = el ? +el.dataset.i : null;
    if (i === game.hover) return;
    game.hover = i;
    if (game.selected != null) { drawBoard(); drawHint(); }
  });
  els.board.addEventListener("pointerleave", () => {
    game.hover = null;
    if (game.selected != null) { drawBoard(); drawHint(); }
  });
  els.board.addEventListener("keydown", (e) => {
    const el = e.target.closest(".tile");
    if (!el) return;
    const i = +el.dataset.i;
    const n = HLGrid.arrow(i, e.key, game.state.size);
    if (n < 0) return;
    e.preventDefault();
    el.tabIndex = -1;
    tiles[n].el.tabIndex = 0;
    tiles[n].el.focus();
    game.hover = n;
    if (game.selected != null) { drawBoard(); drawHint(); }
  });

  els.sendLess.addEventListener("click", () => adjustSend(-1));
  els.sendMore.addEventListener("click", () => adjustSend(1));
  els.auto.addEventListener("click", autoPlace);
  els.done.addEventListener("click", () => canAct() && act({ type: "endMuster" }));
  els.fortify.addEventListener("click", fortify);
  els.undo.addEventListener("click", undo);
  els.again.addEventListener("click", newGame);
  HLGames.confirm(els.end, {
    again: () => "End turn? " + unused(),
    when: () => game.options.ask && canAct() && !!unused(),
    onConfirm: () => act({ type: "end" }),
  });

  const seats = HLGames.seats(els.seats, {
    sides: ARMY.map((name, p) => ({ name, color: COLOR[p] })),
    levels: LEVELS,
    value: game.seats,
    onPick(p, id) {
      if (game.seats[p] === id) return;
      game.seats[p] = id;
      // A person taking over the side that's playing stops the computer where it is.
      if (!over() && game.state.current === p) {
        stopComputer();
        game.undo = [];
        game.selected = null;
        game.note = null;
      }
      save();
      render();
      if (!over() && game.state.current === p && !isHuman(p) && !game.busy) computerTurn();
    },
  });

  // New game: the battlefield, the length and who goes first apply from the next game.
  els.map.innerHTML = E.MAPS.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join("") + '<option value="random">A random one</option>';
  els.map.value = game.setup.map;
  els.map.addEventListener("change", () => { game.setup.map = els.map.value; save(); });
  const lengthHint = () => {
    const L = LENGTHS[game.setup.length];
    els.lengthHint.textContent = `First to ${L.glory} Glory, or the most after ${L.rounds} rounds.`;
  };
  HLGames.choice(els.length, {
    label: "Length",
    options: Object.keys(LENGTHS).map((id) => ({ id, name: LENGTHS[id].name })),
    value: game.setup.length,
    onPick(id) { game.setup.length = id; lengthHint(); save(); },
  });
  lengthHint();
  HLGames.choice(els.first, {
    label: "First move",
    options: [{ id: 0, name: ARMY[0] }, { id: 1, name: ARMY[1] }, { id: "random", name: "Coin toss" }],
    value: game.setup.first,
    onPick(id) { game.setup.first = id; save(); },
  });
  HLGames.confirm(els.newGame, {
    again: "Tap again to give up this game",
    when: () => !over() && (game.state.turn > 2 || game.undo.length > 0),
    onConfirm: newGame,
  });

  // Options.
  HLGames.choice(els.speed, {
    label: "Speed",
    options: HLGames.SPEEDS.map((name, id) => ({ id, name })),
    value: game.options.speed,
    onPick(id) { game.options.speed = id; save(); },
  });
  function applyOptions() {
    const o = game.options;
    Sound.enabled = o.sound;
    document.body.classList.toggle("no-odds", !o.odds);
    document.body.classList.toggle("patterns", o.patterns);
    document.body.classList.toggle("tile-names", o.names);
  }
  for (const [k, box] of Object.entries(els.opt)) {
    box.checked = game.options[k];
    box.addEventListener("change", () => {
      game.options[k] = box.checked;
      applyOptions();
      save();
      if (k === "sound" && box.checked) Sound.play("click");
    });
  }
  applyOptions();

  // Keys: E end turn, F fortify, A auto-place, D done placing, Z undo, [ ] troops to send, M sound, Esc let go.
  document.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, select, textarea, dialog")) return;
    if (e.altKey) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); undo(); return; }
    if (e.ctrlKey || e.metaKey) return;
    const click = (b) => { if (!b.hidden && !b.disabled) b.click(); };
    const keys = {
      e: () => click(els.end), f: fortify, a: () => click(els.auto), d: () => click(els.done), z: undo,
      "[": () => adjustSend(-1), "-": () => adjustSend(-1), "]": () => adjustSend(1), "=": () => adjustSend(1), "+": () => adjustSend(1),
      m: () => { els.opt.sound.click(); },
      escape: () => { if (game.selected != null) { game.selected = null; game.send = null; render(); } },
    };
    if (!keys[k]) return;
    e.preventDefault();
    keys[k]();
  });

  /* ------------------------------------------------------------ start */

  // For the tests and the thumbnails.
  window.CorneredApp = { game, render, newGame, tap, act: (a) => act(a), save };

  if (game.state) {
    game.finished = over();
    buildBoard();
    after(false);
  } else newGame();
})();
