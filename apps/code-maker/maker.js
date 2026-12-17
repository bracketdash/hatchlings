/* Code Maker: the code-maker that never makes up its mind.
 *
 * The game is set up like Code Breaker's (see ../code-breaker/solver.js, whose rules
 * and code search it shares). But no secret is chosen. After each guess, Code Maker
 * looks at every code that still fits the answers so far, groups them by the answer
 * each would give this guess, and gives the answer of the biggest group: the one
 * that rules out the fewest codes. Every answer fits at least one real code, so no
 * one can prove there was never a secret. You only win once a single code is left
 * and you guess it.
 *
 * When far too many codes fit to list, it weighs the answers on a spread-out sample
 * of codes that fit, so every answer it gives still belongs to a real code.
 */
(function (root) {
  "use strict";

  const CB = root.CodeBreaker || require("../code-breaker/solver.js");
  const HLRandom = root.HLRandom || require("../../logic/random.js");

  const STORE = 8000; // codes kept to weigh the answers on
  const WIN = 255;

  function hashOf(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) % 2147483646 + 1;
  }

  /** The same game and guess always get the same answer. */
  const seedFor = (config, clues, extra) =>
    hashOf(JSON.stringify([config, clues.map((c) => [c.code.join(""), c.bulls, c.cows]), extra]));

  /** The part of a score the game reports, as one number (as Code Breaker groups them). */
  function keyOf(guess, code, mode) {
    const s = CB.score(guess, code);
    if (s.bulls === guess.length) return WIN;
    return mode === "bulls" ? s.bulls : mode === "cows" ? s.cows : s.bulls * 16 + s.cows;
  }

  /** The clue a guess gets against a code, with the part the game doesn't report left null. */
  function clueFor(guess, code, mode) {
    const s = CB.score(guess, code);
    const n = guess.length;
    if (s.bulls === n) return { code: guess.slice(), bulls: n, cows: mode === "bulls" ? null : 0 };
    return {
      code: guess.slice(),
      bulls: mode === "cows" ? null : s.bulls,
      cows: mode === "bulls" ? null : s.cows,
    };
  }

  /**
   * Answer a guess as unhelpfully as the rules allow.
   * Returns { clue, win, groups } where groups is how the codes that fit split
   * between the answers (from a sample when there are too many to list).
   */
  function respond(configIn, clues, guess, { store = STORE, maxNodes } = {}) {
    const config = CB.normalizeConfig(configIn);
    const mode = config.feedback;
    const rng = HLRandom.seeded(seedFor(config, clues, guess.join("")));
    const found = CB.candidates(config, clues, { rng, store, maxNodes });
    if (!found.codes.length) throw new Error("No code fits the answers so far.");

    // Group the codes by the answer each would give, keeping one of each to answer from.
    const sizes = new Map(), example = new Map();
    for (const code of found.codes) {
      const k = keyOf(guess, code, mode);
      sizes.set(k, (sizes.get(k) || 0) + 1);
      if (!example.has(k)) example.set(k, code);
    }
    // The biggest group, never the win while anything else is left. Ties go to a
    // random one of them (the same one every time for the same game).
    let best = [], bestSize = -1;
    for (const [k, size] of sizes) {
      if (k === WIN && sizes.size > 1) continue;
      if (size > bestSize) { best = [k]; bestSize = size; }
      else if (size === bestSize) best.push(k);
    }
    best.sort((a, b) => a - b);
    const k = best[Math.floor(rng() * best.length)];
    const scale = found.exact && found.codes.length === found.count ? 1 : found.count / found.codes.length;
    const groups = [...sizes].map(([key, size]) => ({ key, size: Math.round(size * scale) })).sort((a, b) => b.size - a.size);
    // One code left that guesses can't spell (the secret may repeat digits and guesses
    // may not): you've cracked it as surely as if you'd guessed it.
    const only = scale === 1 && sizes.get(k) === 1 && k !== WIN && CB.parseCode(CB.format(example.get(k)), config).problem
      ? example.get(k) : null;
    return { clue: clueFor(guess, example.get(k), mode), win: k === WIN, only, groups, exact: scale === 1 };
  }

  /** A code that fits every answer, to show someone who gives up. */
  function reveal(configIn, clues) {
    const config = CB.normalizeConfig(configIn);
    const rng = HLRandom.seeded(seedFor(config, clues, "reveal"));
    const found = CB.candidates(config, clues, { rng, store: 200 });
    if (!found.codes.length) return null;
    return found.codes[Math.floor(rng() * found.codes.length)];
  }

  /** How many codes still fit (a lower bound when there are too many to count). */
  function remaining(configIn, clues) {
    const found = CB.candidates(CB.normalizeConfig(configIn), clues, { store: 1 });
    return { count: found.count, exact: found.exact };
  }

  /* ---------- saving ---------- */

  /**
   * A clean saved game: { config, rows, kept, over, secret }.
   * rows are the guesses on show, as { code: "1122", bulls, cows }. kept are guesses
   * taken back with Undo: their answers still stand, so guessing again can't catch
   * the game out. over is null, "won" or "gave-up"; secret is the code shown at the end,
   * when it wasn't guessed (on giving up, or when it can't be typed as a guess).
   */
  function normalizeGame(saved) {
    const s = saved && typeof saved === "object" ? saved : {};
    const config = CB.normalizeConfig(s.config);
    const n = config.length;
    const clean = (list) => (Array.isArray(list) ? list : []).slice(0, 60).map((r) => {
      const row = { code: String((r && r.code) || "").replace(/\D/g, "").slice(0, n), bulls: r && r.bulls, cows: r && r.cows };
      if (config.feedback === "bulls") row.cows = null;
      if (config.feedback === "cows" && row.bulls !== n) row.bulls = null;
      return row;
    }).filter((r) => CB.rowClue(r, config));
    const over = s.over === "won" || s.over === "gave-up" ? s.over : null;
    const secret = over && typeof s.secret === "string" && /^\d+$/.test(s.secret) && s.secret.length === n ? s.secret : null;
    return { config, rows: clean(s.rows), kept: clean(s.kept), over: over === "gave-up" && !secret ? null : over, secret };
  }

  const toClue = (row, config) => CB.rowClue(row, config);
  const toRow = (clue) => ({ code: clue.code.join(""), bulls: clue.bulls, cows: clue.cows });

  const api = { STORE, respond, reveal, remaining, normalizeGame, toClue, toRow, clueFor };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CodeMaker = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
