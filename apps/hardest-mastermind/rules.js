/* Hardest Mastermind: Mastermind against a code-maker that never makes up its mind.
 *
 * The classic board: a code of 4 pegs, each one of 6 colors, repeats allowed, so 1,296
 * codes. No code is picked at the start. After each guess the game looks at every code
 * that still fits the key pins so far, groups them by the pins each would give this
 * guess, and answers with the biggest group: the pins that rule out the fewest codes.
 * Every answer fits at least one real code, so no one can prove there was never a
 * secret. You only win once one code is left and you guess it. (Hardest Wordle plays
 * Wordle the same way.)
 *
 * Ties go to the pins that show less (fewer red, then fewer white), then to a random
 * one of them, the same one every time for the same game and guess.
 *
 * A code is a string of 4 digits from 1 to 6, one per color (see COLORS).
 * Needs, loaded first: logic/codes.js and logic/random.js (or require them in Node).
 */
(function (root) {
  "use strict";

  const HLCodes = root.HLCodes || require("../../logic/codes.js");
  const HLRandom = root.HLRandom || require("../../logic/random.js");

  const SLOTS = 4;
  const COLORS = ["red", "blue", "green", "yellow", "purple", "orange"]; // 1 to 6
  const ALL = HLCodes.allCodes("123456", SLOTS).map((c) => c.join(""));

  /** The codes that still fit every row ({ code, red, white }). */
  function candidates(rows) {
    let list = ALL;
    for (const r of rows) list = list.filter((c) => { const [e, n] = HLCodes.score(r.code, c); return e === r.red && n === r.white; });
    return list;
  }

  function hashOf(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) % 2147483646 + 1;
  }
  const seedFor = (rows, extra) => hashOf(JSON.stringify([rows.map((r) => `${r.code}${r.red}${r.white}`), extra]));

  /**
   * Answer a guess as unhelpfully as the rules allow.
   * Returns { red, white, win, left, groups }: the pins to show, whether that's the win,
   * how many codes fit afterwards, and how the codes that fit split between the answers.
   */
  function respond(rows, guess) {
    const fit = candidates(rows);
    if (!fit.length) throw new Error("No code fits the pins so far.");
    const groups = new Map();
    for (const c of fit) {
      const [e, n] = HLCodes.score(guess, c);
      const k = e * 10 + n;
      groups.set(k, (groups.get(k) || 0) + 1);
    }
    const WIN = SLOTS * 10;
    // The biggest group, never the win while anything else is left; then the one that
    // shows least (fewer red, then fewer white); then a random one of those.
    let best = [];
    let bestKey = null;
    const better = (a, b) => { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1; return 0; };
    for (const [k, size] of groups) {
      if (k === WIN && groups.size > 1) continue;
      const key = [size, -Math.floor(k / 10), -(k % 10)];
      const cmp = bestKey ? better(key, bestKey) : 1;
      if (cmp > 0) { best = [k]; bestKey = key; }
      else if (cmp === 0) best.push(k);
    }
    best.sort((a, b) => a - b);
    const k = best[Math.floor(HLRandom.seeded(seedFor(rows, guess))() * best.length)];
    return {
      red: Math.floor(k / 10),
      white: k % 10,
      win: k === WIN,
      left: groups.get(k),
      groups: [...groups].map(([key, size]) => ({ red: Math.floor(key / 10), white: key % 10, size })).sort((a, b) => b.size - a.size),
    };
  }

  /** A code that fits every row, to show someone who gives up. */
  function reveal(rows) {
    const fit = candidates(rows);
    if (!fit.length) return null;
    return fit[Math.floor(HLRandom.seeded(seedFor(rows, "reveal"))() * fit.length)];
  }

  const isCode = (code) => typeof code === "string" && /^[1-6]{4}$/.test(code);

  /**
   * A clean saved game: { rows, over, secret }.
   * rows are { code, red, white }; over is null, "won" or "gave-up"; secret is the code
   * shown on giving up. Rows that don't fit together (an old or edited save) are cut off
   * at the first one that leaves no code.
   */
  function normalizeGame(saved) {
    const s = saved && typeof saved === "object" ? saved : {};
    const rows = [];
    for (const r of Array.isArray(s.rows) ? s.rows.slice(0, 100) : []) {
      const row = { code: r && r.code, red: r && r.red, white: r && r.white };
      if (!isCode(row.code) || !Number.isInteger(row.red) || !Number.isInteger(row.white)) break;
      if (row.red < 0 || row.white < 0 || row.red + row.white > SLOTS) break;
      if (!candidates([...rows, row]).length) break;
      rows.push(row);
      if (row.red === SLOTS) break;
    }
    const won = rows.length > 0 && rows[rows.length - 1].red === SLOTS;
    let over = won ? "won" : s.over === "gave-up" ? "gave-up" : null;
    const secret = over === "gave-up" && isCode(s.secret) && candidates(rows).includes(s.secret) ? s.secret : null;
    if (over === "gave-up" && !secret) over = null;
    return { rows, over, secret };
  }

  const api = { SLOTS, COLORS, ALL, candidates, respond, reveal, normalizeGame, isCode };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.HardestMastermind = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
