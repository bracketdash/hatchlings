/* Code Breaker: the rules and the solver, shared by the page and the tests.
 *
 * A game is set up by a config:
 *
 *   { length: 2–8, low: 0 | 1, high: 1–9 (above low),
 *     secretRepeats: bool, guessRepeats: bool, feedback: "both" | "bulls" | "cows" }
 *
 * Codes are arrays of digits from low to high. Each guess gets bulls (right
 * digit, right place) and cows (right digit, wrong place); a game may report
 * both, or only one of them. A clue is { code, bulls, cows }, with the one a
 * game doesn't report left null.
 *
 * The solver finds the codes that fit every clue by a search that drops a
 * branch as soon as it can't fit (sampling when far too many fit to list),
 * then suggests the guess that leaves the fewest codes on average.
 */
(function (root) {
  "use strict";

  const HLRandom = root.HLRandom || require("../../logic/random.js");
  const HLCodes = root.HLCodes || require("../../logic/codes.js");

  const DEFAULTS = { length: 4, low: 1, high: 6, secretRepeats: true, guessRepeats: true, feedback: "both" };
  const FEEDBACK = {
    both: "Bulls and cows",
    bulls: "Just bulls",
    cows: "Just cows",
  };
  const STORE = 1500;          // codes kept to weigh guesses against
  const MAX_NODES = 600000;    // search steps before switching to sampling
  const BUDGET = 900000;       // guess × code scorings per suggestion

  /* ---------- setup ---------- */

  /** A valid config from anything: out-of-range values fall back to the defaults. */
  function normalizeConfig(c) {
    const s = c && typeof c === "object" ? c : {};
    const int = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
    const low = s.low === 0 || s.low === 1 ? s.low : DEFAULTS.low;
    let high = int(s.high, 1, 9, DEFAULTS.high);
    if (high <= low) high = low + 1;
    return {
      length: int(s.length, 2, 8, DEFAULTS.length),
      low,
      high,
      secretRepeats: typeof s.secretRepeats === "boolean" ? s.secretRepeats : DEFAULTS.secretRepeats,
      guessRepeats: typeof s.guessRepeats === "boolean" ? s.guessRepeats : DEFAULTS.guessRepeats,
      feedback: FEEDBACK[s.feedback] ? s.feedback : DEFAULTS.feedback,
    };
  }

  const digitCount = (config) => config.high - config.low + 1;

  /** How many codes there are, for the secret or (with forGuess) for guesses. */
  function codeCount(config, forGuess = false) {
    const k = digitCount(config), n = config.length;
    const repeats = forGuess ? config.guessRepeats : config.secretRepeats;
    if (repeats) return k ** n;
    if (n > k) return 0;
    let p = 1;
    for (let i = 0; i < n; i++) p *= k - i;
    return p;
  }

  /** What's wrong with a config, in words, or "" if nothing. */
  function configProblem(config) {
    const k = digitCount(config);
    if (!config.secretRepeats && config.length > k) {
      return `Without repeats, a code of ${config.length} needs at least ${config.length} different digits, and ${config.low} to ${config.high} has ${k}.`;
    }
    if (!config.guessRepeats && config.length > k) {
      return `Without repeats, a guess of ${config.length} needs at least ${config.length} different digits, and ${config.low} to ${config.high} has ${k}.`;
    }
    return "";
  }

  /** The config in a few words: "4 digits from 1 to 6, repeats allowed". */
  function describe(config) {
    const repeats = config.secretRepeats && config.guessRepeats ? "repeats allowed"
      : !config.secretRepeats && !config.guessRepeats ? "no repeats"
      : config.secretRepeats ? "the secret may repeat digits, guesses may not" : "guesses may repeat digits, the secret may not";
    return `${config.length} digits from ${config.low} to ${config.high}, ${repeats}`;
  }

  /* ---------- codes and scoring ---------- */

  /** Read a code typed as digits. Returns { code, problem }: problem is "" when it's a fine guess. */
  function parseCode(text, config) {
    const digits = String(text || "").replace(/\D/g, "").split("").map(Number);
    let problem = "";
    if (digits.length !== config.length) problem = `A guess has ${config.length} digits.`;
    else if (digits.some((d) => d < config.low || d > config.high)) problem = `Use the digits ${config.low} to ${config.high}.`;
    else if (!config.guessRepeats && new Set(digits).size !== digits.length) problem = "Guesses can't repeat a digit.";
    return { code: digits, problem };
  }

  const format = (code) => code.join("");

  // Scratch counts for scoring, reused so scoring a pair makes no garbage.
  const CG = new Int32Array(10), CC = new Int32Array(10);

  /** Bulls and cows for a guess against a code (digit arrays of the same length). */
  function score(guess, code) {
    CG.fill(0);
    CC.fill(0);
    let bulls = 0;
    for (let i = 0; i < guess.length; i++) {
      if (guess[i] === code[i]) bulls++;
      else { CG[guess[i]]++; CC[code[i]]++; }
    }
    let cows = 0;
    for (let d = 0; d < 10; d++) cows += CG[d] < CC[d] ? CG[d] : CC[d];
    return { bulls, cows };
  }

  const WIN = 255;

  /**
   * The part of the score a game reports, as one number, for grouping codes by it.
   * Guessing the secret is always its own result: a game says when you've won, even one
   * that only reports cows (where the winning guess has none).
   */
  function key(guess, code, mode) {
    const s = score(guess, code);
    if (s.bulls === guess.length) return WIN;
    return mode === "bulls" ? s.bulls : mode === "cows" ? s.cows : s.bulls * 16 + s.cows;
  }

  const clueKey = (clue, mode) => (clue.bulls === clue.code.length ? WIN
    : mode === "bulls" ? clue.bulls : mode === "cows" ? clue.cows : clue.bulls * 16 + clue.cows);

  /** The answers a game can give for a guess, as [bulls, cows] (null for the one it doesn't report). */
  function feedbackOptions(config) {
    const n = config.length;
    if (config.feedback === "bulls") return Array.from({ length: n + 1 }, (_, b) => [b, null]);
    if (config.feedback === "cows") return Array.from({ length: n + 1 }, (_, c) => [null, c]);
    return HLCodes.scores(n);
  }

  /** Whether a clue's feedback is complete and possible for this config. */
  function clueReady(clue, config) {
    const n = config.length;
    const ok = (v) => Number.isInteger(v) && v >= 0 && v <= n;
    if (!clue || !Array.isArray(clue.code) || parseCode(clue.code.join(""), config).problem) return false;
    if (config.feedback === "bulls") return ok(clue.bulls);
    if (config.feedback === "cows") return ok(clue.cows) || clue.bulls === n; // a just-cows game marks a win as all bulls
    return ok(clue.bulls) && ok(clue.cows) && clue.bulls + clue.cows <= n && !(clue.bulls === n - 1 && clue.cows === 1);
  }

  /** Whether `code` could be the secret, given the clues. */
  function fits(code, clues, mode) {
    return clues.every((c) => key(c.code, code, mode) === clueKey(c, mode));
  }

  /* ---------- finding the codes that fit ---------- */

  function hashOf(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) % 2147483646 + 1;
  }

  /**
   * The codes that fit every clue: { codes, count, exact }.
   * When the search finishes, count is exact and codes is all of them (or an even sample of
   * up to STORE). When it doesn't, count is a lower bound and codes is a spread-out sample.
   */
  function candidates(config, clues, { rng = Math.random, maxNodes = MAX_NODES, store = STORE } = {}) {
    const n = config.length, low = config.low, high = config.high;
    const mode = config.feedback;
    const repeats = config.secretRepeats;
    // For each clue: how many of each digit the guess holds, and the target counts.
    const C = clues.map((c) => {
      const counts = new Int32Array(10);
      c.code.forEach((d) => { counts[d]++; });
      // A win (all bulls) pins the code down in any mode, so check its bulls even in a just-cows game.
      const win = c.bulls === n;
      return { code: c.code, counts, win, bulls: c.bulls, cows: c.cows, useBulls: mode !== "cows" || win, total: mode === "both" && !win ? c.bulls + c.cows : null };
    });
    const code = new Array(n).fill(0);
    const bulls = new Int32Array(C.length), common = new Int32Array(C.length);
    const seen = C.map(() => new Int32Array(10));
    const used = new Int32Array(10);
    let nodes = 0, count = 0, stopped = false;
    const kept = [];

    // Can the clues still be met with `rest` positions to fill?
    function possible(rest) {
      for (let j = 0; j < C.length; j++) {
        const c = C[j];
        if (c.useBulls) {
          if (bulls[j] > c.bulls || bulls[j] + rest < c.bulls) return false;
        }
        if (c.total !== null) {
          if (common[j] > c.total || common[j] + rest < c.total) return false;
        } else if (mode === "cows" && !c.win) {
          if (common[j] + rest < c.cows) return false;
        }
      }
      return true;
    }

    function place(pos, d, sign) {
      code[pos] = sign > 0 ? d : 0;
      used[d] += sign;
      for (let j = 0; j < C.length; j++) {
        const c = C[j];
        if (c.code[pos] === d) bulls[j] += sign;
        if (sign > 0) { if (seen[j][d] < c.counts[d]) common[j]++; seen[j][d]++; }
        else { seen[j][d]--; if (seen[j][d] < c.counts[d]) common[j]--; }
      }
    }

    function leafFits() {
      if (mode !== "cows") return true; // bulls and totals were checked exactly on the way down
      // A guess that didn't win isn't the secret, even though it scores no cows.
      for (let j = 0; j < C.length; j++) {
        if (C[j].win) continue; // its bulls were checked on the way down
        if (bulls[j] === n || common[j] - bulls[j] !== C[j].cows) return false;
      }
      return true;
    }

    function keep() {
      count++;
      if (kept.length < store) kept.push(code.slice());
      else {
        const r = Math.floor(rng() * count);
        if (r < store) kept[r] = code.slice();
      }
    }

    (function search(pos) {
      if (stopped) return;
      if (++nodes > maxNodes) { stopped = true; return; }
      if (pos === n) { if (leafFits()) keep(); return; }
      for (let d = low; d <= high; d++) {
        if (!repeats && used[d]) continue;
        place(pos, d, 1);
        if (possible(n - pos - 1)) search(pos + 1);
        place(pos, d, -1);
        if (stopped) return;
      }
    })(0);

    if (!stopped) return { codes: kept, count, exact: true };

    // Too many to list: dive down at random, backing up when stuck, for a spread of codes that fit.
    const found = new Map();
    let budget = maxNodes;
    for (let dive = 0; dive < store * 4 && found.size < store && budget > 0; dive++) {
      let steps = 0;
      const order = () => HLRandom.shuffle(Array.from({ length: high - low + 1 }, (_, i) => low + i), rng);
      (function search(pos) {
        if (++steps > 3000 || budget-- <= 0) return true;
        if (pos === n) {
          if (!leafFits()) return false;
          found.set(code.join(""), code.slice());
          return true;
        }
        for (const d of order()) {
          if (!repeats && used[d]) continue;
          place(pos, d, 1);
          const done = possible(n - pos - 1) && search(pos + 1);
          place(pos, d, -1);
          if (done) return true;
        }
        return false;
      })(0);
    }
    return { codes: [...found.values()], count: Math.max(count, found.size), exact: false };
  }

  /* ---------- choosing a guess ---------- */

  /** Every guess allowed by the config, in order. */
  function allGuesses(config) {
    const out = [];
    const n = config.length, code = new Array(n);
    const used = new Int32Array(10);
    (function fill(pos) {
      if (pos === n) { out.push(code.slice()); return; }
      for (let d = config.low; d <= config.high; d++) {
        if (!config.guessRepeats && used[d]) continue;
        code[pos] = d; used[d]++;
        fill(pos + 1);
        used[d]--;
      }
    })(0);
    return out;
  }

  /**
   * One guess of each pattern (1123, 1122, 1234 ...): before any clues every guess
   * with the same pattern of repeats is as good as any other, so these are all worth trying.
   */
  function patternGuesses(config) {
    const out = [], n = config.length, k = digitCount(config);
    const code = new Array(n);
    (function fill(pos, next) {
      if (pos === n) { out.push(code.map((i) => config.low + i)); return; }
      for (let i = 0; i <= next && i < k; i++) {
        if (!config.guessRepeats && i < next) continue;
        code[pos] = i;
        fill(pos + 1, Math.max(next, i + 1));
      }
    })(0, 0);
    return out;
  }

  function randomGuess(config, rng) {
    const digits = Array.from({ length: digitCount(config) }, (_, i) => config.low + i);
    if (!config.guessRepeats) return HLRandom.shuffle(digits, rng).slice(0, config.length);
    return Array.from({ length: config.length }, () => digits[Math.floor(rng() * digits.length)]);
  }

  /**
   * Everything about the game so far: the codes that still fit and the guess to try next.
   *   { count, exact, codes, best, bestFits, average }
   * best is null when no code fits. average is how many codes the best guess leaves on
   * average (only when the count is exact). Repeatable: the same game always gives the same advice.
   */
  function analyse(configIn, clues = []) {
    const config = normalizeConfig(configIn);
    const mode = config.feedback;
    const rng = HLRandom.seeded(hashOf(JSON.stringify([config, clues.map((c) => [c.code, c.bulls, c.cows])])));
    const found = candidates(config, clues, { rng });
    const result = { count: found.count, exact: found.exact, codes: found.codes, best: null, bestFits: false, average: null };
    if (!found.count) return result;
    const valid = (c) => !parseCode(c.join(""), config).problem;
    if (found.exact && found.count <= 2) {
      const pick = found.codes.find(valid);
      if (pick) return { ...result, best: pick, bestFits: true, average: found.count === 1 ? 0 : 0.5 };
    }

    // Weigh guesses against at most STORE codes that fit.
    const S = found.codes;
    const inS = new Set(S.map(format));
    let pool;
    if (!clues.length) pool = patternGuesses(config);
    else if (codeCount(config, true) * S.length <= BUDGET) pool = allGuesses(config);
    else {
      const room = Math.max(60, Math.floor(BUDGET / S.length));
      const seen = new Set();
      pool = [];
      for (const c of S) { if (pool.length >= room / 2) break; if (valid(c)) { pool.push(c); seen.add(format(c)); } }
      for (let tries = 0; pool.length < room && tries < room * 4; tries++) {
        const g = randomGuess(config, rng), f = format(g);
        if (!seen.has(f)) { seen.add(f); pool.push(g); }
      }
    }
    if (pool.length * S.length > BUDGET * 2) pool = HLRandom.shuffle(pool, rng).slice(0, Math.max(60, Math.floor((BUDGET * 2) / S.length)));

    const groups = new Int32Array(WIN + 1);
    let best = null, bestScore = Infinity, bestFits = false;
    for (const g of pool) {
      groups.fill(0);
      for (const c of S) groups[key(g, c, mode)]++;
      let sum = 0;
      for (let i = 0; i < groups.length; i++) sum += groups[i] * groups[i];
      const isFit = inS.has(format(g));
      // A guess that could itself be the answer wins a tie: it might end the game.
      if (sum < bestScore || (sum === bestScore && isFit && !bestFits)) {
        best = g; bestScore = sum; bestFits = isFit;
      }
    }
    const average = found.exact ? bestScore / S.length * (found.count / S.length) : null;
    return { ...result, best, bestFits, average };
  }

  /* ---------- saving ---------- */

  /** A clean saved game: { config, rows }, each row { code: "1122", bulls, cows } with null for not given yet. */
  function normalizeGame(saved) {
    const s = saved && typeof saved === "object" ? saved : {};
    const config = normalizeConfig(s.config);
    const n = config.length;
    const num = (v) => (Number.isInteger(v) && v >= 0 && v <= n ? v : null);
    const rows = (Array.isArray(s.rows) ? s.rows : []).slice(0, 30).map((r) => ({
      code: String((r && r.code) || "").replace(/\D/g, "").slice(0, n),
      bulls: config.feedback === "cows" ? (r && r.bulls === n ? n : null) : num(r && r.bulls),
      cows: config.feedback === "bulls" ? null : num(r && r.cows),
    }));
    return { config, rows };
  }

  /** The clue a row gives, or null if it isn't complete (or isn't possible). */
  function rowClue(row, config) {
    const { code, problem } = parseCode(row.code, config);
    if (problem) return null;
    const clue = config.feedback === "cows" && row.bulls === config.length ? { code, bulls: row.bulls, cows: 0 } : { code, bulls: row.bulls, cows: row.cows };
    return clueReady(clue, config) ? clue : null;
  }

  const api = {
    DEFAULTS, FEEDBACK,
    normalizeConfig, digitCount, codeCount, configProblem, describe,
    parseCode, format, score, feedbackOptions, clueReady, fits,
    candidates, allGuesses, patternGuesses, analyse, normalizeGame, rowClue,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CodeBreaker = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
