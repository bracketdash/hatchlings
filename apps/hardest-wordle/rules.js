/* Hardest Wordle: Wordle against an answer that never makes up its mind.
 *
 * No word is picked at the start. After each guess the game looks at every word that
 * still fits the colors so far, groups them by the colors each would give this guess,
 * and answers with the biggest group: the colors that rule out the fewest words. Every
 * answer fits at least one real word, so no one can prove there was never an answer.
 * You only win once one word is left and you guess it. (Code Maker plays Mastermind
 * the same way.)
 *
 * Ties go to the colors that show less (fewer greens, then fewer yellows), then to a
 * random one of them, the same one every time for the same game and guess.
 *
 * Needs, loaded first: words/data/wordle.js, words/data/answers.js, words/words.js,
 * logic/codes.js and logic/random.js (or require them in Node).
 */
(function (root) {
  "use strict";

  const HLWords = root.HLWords || require("../../words/words.js");
  const HLCodes = root.HLCodes || require("../../logic/codes.js");
  const HLRandom = root.HLRandom || require("../../logic/random.js");

  let lists = null;
  /** The guesses Wordle accepts, and the two answer pools: Wordle's own answers, or any accepted word. */
  function words() {
    if (lists) return lists;
    const accepted = HLWords.list("wordle");
    lists = {
      guesses: new Set(accepted),
      pools: { wordle: HLWords.list("answers").slice().sort(), any: accepted.slice().sort() },
    };
    return lists;
  }

  const POOLS = { wordle: "Wordle's answers", any: "Any word Wordle takes" };

  /* ---------- colors ---------- */

  // Colors are kept as a string: g green, y yellow, - gray.
  const CODE = { green: "g", yellow: "y", gray: "-" };
  const colorsOf = (guess, answer) => HLCodes.colors(guess, answer).map((c) => CODE[c]).join("");
  const WIN = "ggggg";

  /** The words of a pool that still fit every row ({ word, colors }). */
  function candidates(pool, rows) {
    let list = words().pools[pool] || words().pools.wordle;
    for (const r of rows) list = list.filter((w) => colorsOf(r.word, w) === r.colors);
    return list;
  }

  function hashOf(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) % 2147483646 + 1;
  }
  const seedFor = (pool, rows, extra) => hashOf(JSON.stringify([pool, rows.map((r) => r.word + r.colors), extra]));

  const count = (colors, c) => colors.split(c).length - 1;

  /**
   * Answer a guess as unhelpfully as the rules allow.
   * Returns { colors, win, left, groups }: the colors to show, whether that's the win,
   * how many words fit afterwards, and how the words that fit split between the answers.
   */
  function respond(pool, rows, guess) {
    const fit = candidates(pool, rows);
    if (!fit.length) throw new Error("No word fits the colors so far.");
    const groups = new Map();
    for (const w of fit) {
      const c = colorsOf(guess, w);
      groups.set(c, (groups.get(c) || 0) + 1);
    }
    // The biggest group, never the win while anything else is left; then the one that
    // shows least; then a random one of those, the same every time for this game.
    let best = [];
    let bestKey = null;
    const keyOf = (c, size) => [size, -count(c, "g"), -count(c, "y")];
    const better = (a, b) => { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1; return 0; };
    for (const [c, size] of groups) {
      if (c === WIN && groups.size > 1) continue;
      const key = keyOf(c, size);
      const cmp = bestKey ? better(key, bestKey) : 1;
      if (cmp > 0) { best = [c]; bestKey = key; }
      else if (cmp === 0) best.push(c);
    }
    best.sort();
    const rng = HLRandom.seeded(seedFor(pool, rows, guess));
    const colors = best[Math.floor(rng() * best.length)];
    return {
      colors,
      win: colors === WIN,
      left: groups.get(colors),
      groups: [...groups].map(([c, size]) => ({ colors: c, size })).sort((a, b) => b.size - a.size),
    };
  }

  /** A word that fits every row, to show someone who gives up. */
  function reveal(pool, rows) {
    const fit = candidates(pool, rows);
    if (!fit.length) return null;
    const rng = HLRandom.seeded(seedFor(pool, rows, "reveal"));
    return fit[Math.floor(rng() * fit.length)];
  }

  /* ---------- guesses ---------- */

  const ORDINAL = ["1st", "2nd", "3rd", "4th", "5th"];

  /**
   * What's wrong with a guess, or "" if it's fine. In hard mode, every green must stay
   * where it is and every yellow letter must be used, as in Wordle's own hard mode.
   */
  function problem(word, rows, hard) {
    if (!/^[a-z]{5}$/.test(word)) return "Type five letters.";
    if (!words().guesses.has(word)) return "That's not in the word list.";
    if (!hard) return "";
    for (const r of rows) {
      for (let i = 0; i < 5; i++) {
        if (r.colors[i] === "g" && word[i] !== r.word[i]) return `The ${ORDINAL[i]} letter must be ${r.word[i].toUpperCase()}.`;
      }
      // Each yellow or green letter, as many times as the row shows it.
      const need = {};
      for (let i = 0; i < 5; i++) if (r.colors[i] !== "-") need[r.word[i]] = (need[r.word[i]] || 0) + 1;
      for (const [l, n] of Object.entries(need)) {
        if (count(word, l) < n) return n > 1 ? `The guess must have ${n} ${l.toUpperCase()}s.` : `The guess must have an ${l.toUpperCase()}.`.replace(/an ([^AEFHILMNORSX])/, "a $1");
      }
    }
    return "";
  }

  /** The best color each letter has shown so far, for the keyboard: "g", "y" or "-". */
  function letterStates(rows) {
    const rank = { "-": 1, y: 2, g: 3 };
    const out = {};
    for (const r of rows) {
      for (let i = 0; i < 5; i++) {
        const l = r.word[i];
        const c = r.colors[i];
        if (!out[l] || rank[c] > rank[out[l]]) out[l] = c;
      }
    }
    return out;
  }

  /* ---------- saving ---------- */

  /**
   * A clean saved game: { pool, hard, rows, over, secret }.
   * rows are { word, colors }; over is null, "won" or "gave-up"; secret is the word
   * shown on giving up. Rows that don't fit together (an old or edited save) are cut
   * off at the first one that leaves no word.
   */
  function normalizeGame(saved) {
    const s = saved && typeof saved === "object" ? saved : {};
    const pool = POOLS[s.pool] ? s.pool : "wordle";
    const hard = s.hard === true;
    const rows = [];
    for (const r of Array.isArray(s.rows) ? s.rows.slice(0, 100) : []) {
      const word = String((r && r.word) || "").toLowerCase();
      const colors = String((r && r.colors) || "");
      if (!/^[a-z]{5}$/.test(word) || !/^[gy-]{5}$/.test(colors)) break;
      const next = [...rows, { word, colors }];
      if (!candidates(pool, next).length) break;
      rows.push({ word, colors });
      if (colors === WIN) break;
    }
    const won = rows.length > 0 && rows[rows.length - 1].colors === WIN;
    let over = won ? "won" : s.over === "gave-up" ? "gave-up" : null;
    let secret = over === "gave-up" && typeof s.secret === "string" && candidates(pool, rows).includes(s.secret) ? s.secret : null;
    if (over === "gave-up" && !secret) over = null;
    return { pool, hard, rows, over, secret };
  }

  const api = { POOLS, WIN, words, colorsOf, candidates, respond, reveal, problem, letterStates, normalizeGame };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.HardestWordle = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
