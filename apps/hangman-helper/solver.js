/* Hangman solver, shared by the page and the tests.
 *
 * The board is typed the way it looks: known letters, "?" (or "_") for each
 * blank, words split by spaces or hyphens. Under the rules of hangman a
 * guessed letter shows up everywhere it appears, so a blank can't be a letter
 * already on the board, nor one already tried and crossed off.
 *
 * For each word, every dictionary word that fits counts in proportion to how
 * often it's used (about 1 / its rank, by Zipf's law), with a little room left
 * for words that aren't in the dictionary at all. From that the solver works
 * out, for each letter still to try, the chance it's somewhere in the phrase,
 * and how much a guess of it would tell you either way.
 */
(function (root) {
  "use strict";

  const LETTERS = "abcdefghijklmnopqrstuvwxyz";
  // A word's weight is 2 ^ -cost. By Zipf's law a word's share of use is about
  // 1 / its rank; people picking hangman words pick more evenly than that, so
  // rank counts for a little less (rank ^ -0.6), which did best in simulated games.
  const COSTS = {
    rank: 0.6,       // times log2 of the word's rank among the most used words
    contraction: 4,  // DON'T, IT'S
    rare: 13,        // in the big word list, but not among the most used
    unknown: 22,     // room for a word that isn't in any list (a name, say)
  };
  // How often each letter turns up in English, in percent: the guess for unknown words.
  const LETTER_FREQ = [8.2, 1.5, 2.8, 4.3, 12.7, 2.2, 2.0, 6.1, 7.0, 0.15, 0.8, 4.0, 2.4,
    6.7, 7.5, 1.9, 0.1, 6.0, 6.3, 9.1, 2.8, 1.0, 2.4, 0.15, 2.0, 0.07];
  const SURE = 0.999; // a letter this likely is as good as certain
  const TUNING = {
    nearTie: 0.01,   // letters this close in hit chance are told apart by what they would tell you
    exactMax: 12,     // search every line of play once this few words fit
    endgameMax: 300,  // look ahead (likeliest letter after the first guess) once this few fit
  };
  const CONTRACTIONS = `
don't doesn't didn't can't couldn't won't wouldn't shouldn't isn't aren't wasn't weren't hasn't haven't
hadn't i'm i've i'll i'd you're you've you'll you'd he's he'll he'd she's she'll she'd it's it'll we're
we've we'll we'd they're they've they'll they'd that's there's what's who's let's here's where's ain't
o'clock mustn't needn't`.trim().split(/\s+/); // letters this close in hit chance are told apart by what they'd tell you

  /* ---------- word lists ---------- */

  /** Unpack a word list made by bracketdash/wordlist's compress.js. */
  function decompress(compressed) {
    let s = compressed;
    s = s.replace(/([A-Z])/g, (c) => c.toLowerCase() + "$");
    s = s.replace(/([a-z])/g, '"$1":{');
    s = s.replace(/([0-9]+)/g, "$1,").slice(0, -1);
    s = s.replace(/\$([^0-9])/g, "$,$1");
    s = s.replace(/([0-9]+)/g, (c) => "}".repeat(parseInt(c, 10)));
    s = s.replaceAll("$", '"$":1');
    const words = [];
    const stack = [[JSON.parse(s), ""]];
    while (stack.length) {
      const [node, prefix] = stack.pop();
      if (node.$) words.push(prefix);
      for (const ch in node) if (ch !== "$") stack.push([node[ch], prefix + ch]);
    }
    return words;
  }

  /**
   * Build the dictionary: `ranked` is the most used words, most used first;
   * `all` every other word allowed; `contractions` words like don't.
   */
  function buildDictionary({ all = [], ranked = [], contractions = [] } = {}) {
    const cost = new Map();
    const put = (w, c) => {
      if (!/^[a-z]+(?:'[a-z]+)?$/.test(w)) return;
      const old = cost.get(w);
      if (old === undefined || c < old) cost.set(w, c);
    };
    all.forEach((w) => put(w, COSTS.rare));
    contractions.forEach((w) => put(w, COSTS.contraction));
    ranked.forEach((w, i) => put(w, COSTS.rank * Math.log2(i + 1)));
    const byLength = new Map();
    for (const [w, c] of cost) {
      if (!byLength.has(w.length)) byLength.set(w.length, { words: [], weights: [] });
      const bucket = byLength.get(w.length);
      bucket.words.push(w);
      bucket.weights.push(2 ** -c);
    }
    return { cost, byLength, size: cost.size };
  }

  /* ---------- the board ---------- */

  /**
   * Read a board: its words (lower case, "?" for blanks, apostrophes kept) and
   * the letters already showing.
   */
  function readBoard(text) {
    const cleaned = String(text == null ? "" : text).toLowerCase()
      .replace(/[’‘]/g, "'")
      .replace(/_/g, "?")
      .replace(/[^a-z?' \t\r\n-]/g, "");
    const words = cleaned.split(/[\s-]+/)
      .map((w) => w.replace(/^'+|'+$/g, ""))
      .filter((w) => /[a-z?]/.test(w));
    const shown = new Set(cleaned.replace(/[^a-z]/g, ""));
    return { words, shown };
  }

  /** Dictionary words that fit a pattern like "h?ll?", with blanks only from `open` letters. */
  function matches(dict, pattern, open) {
    const bucket = dict.byLength.get(pattern.length);
    const out = [];
    if (!bucket) return out;
    const { words, weights } = bucket;
    next: for (let k = 0; k < words.length; k++) {
      const w = words[k];
      for (let i = 0; i < pattern.length; i++) {
        const p = pattern[i];
        if (p === "?") { if (!open.has(w[i])) continue next; }
        else if (p !== w[i]) continue next;
      }
      out.push([w, weights[k]]);
    }
    return out;
  }

  /** The chance a letter is among `blanks` blanks of a word nobody knows, from English letter frequencies. */
  function guessChance(letter, blanks, open) {
    let total = 0;
    for (const l of open) total += LETTER_FREQ[LETTERS.indexOf(l)];
    if (!total) return 0;
    const q = LETTER_FREQ[LETTERS.indexOf(letter)] / total;
    return 1 - (1 - q) ** blanks;
  }

  const entropy = (masses, total) => {
    let h = 0;
    for (const m of masses) if (m > 0) h -= (m / total) * Math.log2(m / total);
    return h;
  };

  /**
   * What one word says about each open letter: the chance it's in the word
   * (`hit`), how much guessing it tells you about the word (`info`, in bits),
   * and the likeliest words.
   */
  function analyzeWord(dict, pattern, open) {
    const blanks = [];
    for (let i = 0; i < pattern.length; i++) if (pattern[i] === "?") blanks.push(i);
    const found = matches(dict, pattern, open);
    let known = 0;
    for (const [, wt] of found) known += wt;
    const unknown = 2 ** -COSTS.unknown;
    const total = known + unknown;
    // For each letter: the weight of each way it could show up (which blanks it fills).
    const outcomes = {};
    for (const l of open) outcomes[l] = new Map();
    for (const [w, wt] of found) {
      const masks = {};
      // Which blanks each letter fills: a bit per blank (or a list, for very long words).
      for (let b = 0; b < blanks.length; b++) {
        const l = w[blanks[b]];
        masks[l] = blanks.length < 31 ? (masks[l] || 0) | (1 << b) : (masks[l] || "") + b + ",";
      }
      for (const l in masks) {
        const o = outcomes[l];
        o.set(masks[l], (o.get(masks[l]) || 0) + wt);
      }
    }
    const letters = {};
    for (const l of open) {
      let hitKnown = 0;
      for (const m of outcomes[l].values()) hitKnown += m;
      const hitUnknown = unknown * guessChance(l, blanks.length, open);
      const hit = blanks.length ? (hitKnown + hitUnknown) / total : 0;
      const masses = [...outcomes[l].values(), hitUnknown, total - hitKnown - hitUnknown];
      letters[l] = { hit, info: blanks.length ? entropy(masses, total) : 0 };
    }
    const top = found.slice().sort((a, b) => b[1] - a[1]).slice(0, 10)
      .map(([w, wt]) => ({ word: w, share: wt / total }));
    return { pattern, blanks: blanks.length, count: found.length, letters, top, found };
  }

  /**
   * With only a few words left that fit, plan ahead: the letter that leads to
   * the fewest wrong guesses on average before the word is known. (Like _ATCH:
   * guessing the likeliest letter each time can cost a miss per word that fits.)
   *
   * Up to `exactMax` words, every line of play is searched. Up to `endgameMax`,
   * each first guess is scored by playing on with the likeliest letter every
   * time after it, which is never worse than always guessing the likeliest.
   * Returns { letter, misses } or null when there are too many words to plan.
   */
  function planEndgame(found, pattern, open) {
    if (found.length < 2 || found.length > TUNING.endgameMax) return null;
    const blanks = [];
    for (let i = 0; i < pattern.length; i++) if (pattern[i] === "?") blanks.push(i);
    const words = found.map(([w]) => w);
    const weights = found.map(([, wt]) => wt);
    const openList = [...open];

    /** Split words by where a letter shows up: [[where, group, mass], ...]. */
    const split = (idx, l) => {
      const groups = new Map();
      for (const k of idx) {
        let where = "";
        for (const i of blanks) if (words[k][i] === l) where += i + ",";
        let g = groups.get(where);
        if (!g) groups.set(where, (g = [where, [], 0]));
        g[1].push(k);
        g[2] += weights[k];
      }
      return [...groups.values()];
    };
    /** Letters that would split the words, likeliest first. */
    const useful = (idx) => {
      const hits = {};
      for (const k of idx) {
        const seen = new Set();
        for (const i of blanks) seen.add(words[k][i]);
        for (const l of seen) hits[l] = (hits[l] || 0) + weights[k];
      }
      return openList.filter((l) => hits[l] > 0 && split(idx, l).length > 1).sort((a, b) => hits[b] - hits[a]);
    };

    // Expected misses if you always guess the likeliest useful letter.
    const greedyMemo = new Map();
    function greedy(idx) {
      if (idx.length < 2) return 0;
      const key = idx.join(",");
      if (greedyMemo.has(key)) return greedyMemo.get(key);
      const order = useful(idx);
      let value = 0;
      if (order.length) value = score(idx, order[0], greedy);
      greedyMemo.set(key, value);
      return value;
    }
    /** Expected misses: guess `l` now, then play on by `next`. */
    function score(idx, l, next) {
      let total = 0;
      for (const k of idx) total += weights[k];
      let expected = 0;
      for (const [where, group, mass] of split(idx, l)) {
        expected += (mass / total) * ((where === "" ? 1 : 0) + next(group));
      }
      return expected;
    }
    // Every line of play, for small sets.
    const exactMemo = new Map();
    function exact(idx) {
      if (idx.length < 2) return 0;
      const key = idx.join(",");
      if (exactMemo.has(key)) return exactMemo.get(key);
      let bestValue = Infinity;
      for (const l of useful(idx)) bestValue = Math.min(bestValue, score(idx, l, exact));
      if (bestValue === Infinity) bestValue = 0;
      exactMemo.set(key, bestValue);
      return bestValue;
    }

    const all = words.map((_, k) => k);
    const next = all.length <= TUNING.exactMax ? exact : greedy;
    let answer = null;
    for (const l of useful(all)) {
      const misses = score(all, l, next);
      if (!answer || misses < answer.misses - 1e-12) answer = { letter: l, misses };
    }
    return answer;
  }

  /**
   * The advice for a board. `tried` is the letters already guessed that
   * aren't on the board. Returns, for each letter still open, the chance it
   * appears somewhere (`p`) and what guessing it would tell you (`info`, bits),
   * the suggested letter, and what each word could be.
   */
  function analyze(dict, text, tried = []) {
    const { words, shown } = readBoard(text);
    const out = [...(tried || [])].map((l) => String(l).toLowerCase());
    const open = new Set([...LETTERS].filter((l) => !shown.has(l) && !out.includes(l)));
    const blankWords = words.filter((w) => w.includes("?"));
    const result = { letters: {}, best: "", words: [], done: blankWords.length === 0 };
    if (result.done || !open.size) return result;
    const cache = new Map();
    for (const w of blankWords) {
      if (!cache.has(w)) cache.set(w, analyzeWord(dict, w, open));
      result.words.push(cache.get(w));
    }
    for (const l of open) {
      let miss = 1;
      let info = 0;
      for (const a of result.words) {
        miss *= 1 - a.letters[l].hit;
        info += a.letters[l].info;
      }
      result.letters[l] = { p: 1 - miss, info };
    }
    // A letter that's sure to be there costs nothing: take it first.
    const sure = [...open].filter((l) => result.letters[l].p >= SURE)
      .sort((a, b) => result.letters[b].p - result.letters[a].p);
    if (sure.length) {
      for (const a of result.words) delete a.found;
      result.best = sure[0];
      return result;
    }
    // With one word left to work out and only a few words fitting it, plan ahead.
    const unique = [...cache.values()];
    if (unique.length === 1 && result.words.length === 1) {
      const plan = planEndgame(unique[0].found, unique[0].pattern, open);
      if (plan) { result.best = plan.letter; result.plan = plan; }
    }
    for (const a of result.words) delete a.found;
    if (result.best) return result;
    // The likeliest letter; if others are about as likely, the one that tells you most.
    const ranked = [...open].sort((a, b) => result.letters[b].p - result.letters[a].p);
    const pmax = result.letters[ranked[0]].p;
    const close = ranked.filter((l) => result.letters[l].p >= pmax - TUNING.nearTie);
    close.sort((a, b) => result.letters[b].info - result.letters[a].info ||
      result.letters[b].p - result.letters[a].p);
    result.best = close[0];
    return result;
  }

  const api = { LETTERS, COSTS, TUNING, CONTRACTIONS, LETTER_FREQ, decompress, buildDictionary, readBoard, matches, guessChance, analyzeWord, planEndgame, analyze };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.HangmanSolver = api;
})(this);
