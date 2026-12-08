/* Cryptogram rules and solver, shared by the page and the tests.
 *
 * A cryptogram is a simple substitution: every letter of the message is
 * replaced by another letter, the same one every time, and no two letters
 * share a replacement. By the usual rules (the Aristocrat of the American
 * Cryptogram Association and the National Puzzlers' League) no letter stands
 * for itself, and word breaks and punctuation are kept as they are.
 *
 * Cipher letters are upper case ("A"-"Z"). Plain letters are lower case.
 * A key is a 26-character string: the plain letter for each cipher letter
 * A-Z, or "." where it isn't known.
 */
(function (root) {
  "use strict";
  // Shuffling is shared: logic/random.js.
  const { shuffle } = root.HLRandom || require("../../logic/random.js");

  const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const BLANK_KEY = ".".repeat(26);
  // What a word costs a solution: the most likely reading costs the least.
  // A word's cost is about how surprising it is, in bits: by Zipf's law that
  // grows by one each time a word's rank among the most used words doubles.
  const COSTS = {
    rank: 1,         // times log2 of the word's rank among the most used words
    contraction: 4,  // DON'T, IT'S
    rare: 17,        // a real word, but not among the most used (six letters or more)
    possessive: 1,   // added for FATHER'S
    unknown: 24,     // not a word we know (a name, say)
    pair: 4,         // taken off for a very common pair of words, like TO BE
  };
  // How often each letter turns up in English, in percent. Rarer letters cost a little more,
  // which settles ties like SALES or SAVES.
  const LETTER_FREQ = [8.2, 1.5, 2.8, 4.3, 12.7, 2.2, 2.0, 6.1, 7.0, 0.15, 0.8, 4.0, 2.4,
    6.7, 7.5, 1.9, 0.1, 6.0, 6.3, 9.1, 2.8, 1.0, 2.4, 0.15, 2.0, 0.07];
  const LETTER_WEIGHT = 0.1;
  const RARE_MIN_LENGTH = 6;
  const WIDTHS = [2, 4, 8, 32, Infinity];
  const MAX_READINGS = 1000;
  const LETTER_COST = LETTER_FREQ.map((f) => LETTER_WEIGHT * Math.log2(12.7 / f));

  const code = (ch) => ch.charCodeAt(0) - 65;
  const plainCode = (ch) => ch.charCodeAt(0) - 97;

  /* ---------- word lists ---------- */


  /**
   * Build the dictionary the solver uses. `ranked` is the most used words,
   * most used first; `contractions` words like don't; `all` every other word
   * the solver may use. Each word gets a cost: the less used, the more it costs.
   */
  function buildDictionary({ all = [], ranked = [], contractions = [], pairs = [] } = {}) {
    const cost = new Map();
    const put = (w, c) => {
      if (!/^[a-z]+(?:'[a-z]+)?$/.test(w)) return;
      const old = cost.get(w);
      if (old === undefined || c < old) cost.set(w, c);
    };
    // Short rare words (AA, ABS, ...) only add noise: every short word in
    // everyday use is in the ranked list.
    all.forEach((w) => { if (w.length >= RARE_MIN_LENGTH) put(w, COSTS.rare); });
    contractions.forEach((w) => put(w, COSTS.contraction));
    ranked.forEach((w, i) => put(w, Math.round(COSTS.rank * Math.log2(i + 1) * 100) / 100));
    const byLength = new Map();
    for (const [w, c] of cost) {
      if (!byLength.has(w.length)) byLength.set(w.length, []);
      byLength.get(w.length).push([w, c]);
    }
    return { cost, byLength, patterns: new Map(), pairs: new Set(pairs), size: cost.size };
  }

  /* ---------- reading a puzzle ---------- */

  /** A puzzle in capitals, as it is shown and solved. */
  function clean(text) {
    return String(text == null ? "" : text).toUpperCase();
  }

  /** The words of a puzzle, like DON'T or HELLO. Quotes around a word aren't part of it. */
  function words(text) {
    return clean(text).replace(/[’‘]/g, "'").match(/[A-Z]+(?:'[A-Z]+)*/g) || [];
  }

  /** The shape of a word: HELLO and STEEP are both "abccd". */
  function patternOf(word) {
    const seen = {};
    let n = 0;
    let out = "";
    for (const ch of word) {
      if (ch === "'") { out += "'"; continue; }
      if (!(ch in seen)) seen[ch] = String.fromCharCode(97 + n++);
      out += seen[ch];
    }
    return out;
  }

  /** Dictionary words with this shape, cheapest first. */
  function candidatesFor(dict, pattern) {
    let list = dict.patterns.get(pattern);
    if (list) return list;
    list = (dict.byLength.get(pattern.length) || []).filter(([w]) => patternOf(w) === pattern);
    list.sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));
    dict.patterns.set(pattern, list);
    return list;
  }

  /** The words a cipher word could be, including possessives like FATHER'S. */
  function candidatesForWord(dict, cipher) {
    const pattern = patternOf(cipher);
    const list = candidatesFor(dict, pattern).slice();
    if (/^[A-Z]{3,}'[A-Z]$/.test(cipher)) { // CAT'S; IT'S and HE'S are contractions
      const have = new Set(list.map(([w]) => w));
      for (const [b, c] of candidatesFor(dict, patternOf(cipher.slice(0, -2)))) {
        const w = b + "'s";
        if (!have.has(w) && patternOf(w) === pattern) list.push([w, c + COSTS.possessive]);
      }
      list.sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));
    }
    return list;
  }

  /** How many times each cipher letter appears, A-Z. */
  function letterCounts(text) {
    const counts = new Array(26).fill(0);
    for (const ch of clean(text)) if (ch >= "A" && ch <= "Z") counts[code(ch)]++;
    return counts;
  }

  /* ---------- keys ---------- */

  /** A key from a map of cipher letter to plain letter, e.g. { Q: "e" }. */
  function keyFrom(map) {
    const key = BLANK_KEY.split("");
    for (const [c, p] of Object.entries(map || {})) {
      if (/^[A-Z]$/.test(c) && /^[a-z]$/.test(p)) key[code(c)] = p;
    }
    return key.join("");
  }

  /** Plain letters given to more than one cipher letter. */
  function clashes(key) {
    const seen = {};
    const bad = new Set();
    for (const p of key) {
      if (p === ".") continue;
      if (seen[p]) bad.add(p);
      seen[p] = true;
    }
    return bad;
  }

  /** Cipher letters that stand for themselves. */
  function selfMapped(key) {
    const out = [];
    for (let i = 0; i < 26; i++) if (key[i] === ALPHABET[i].toLowerCase()) out.push(ALPHABET[i]);
    return out;
  }

  /** Read the puzzle with a key; unknown letters show as "_". */
  function decode(text, key) {
    return clean(text).replace(/[A-Z]/g, (ch) => {
      const p = key[code(ch)];
      return p && p !== "." ? p : "_";
    });
  }

  /** A random way to scramble the alphabet in which no letter stands for itself. */
  function randomKey(random = Math.random) {
    for (;;) {
      const letters = shuffle("abcdefghijklmnopqrstuvwxyz".split(""), random);
      if (letters.every((p, i) => plainCode(p) !== i)) return letters.join("");
    }
  }

  /**
   * Turn a message into a cryptogram. `key` gives the plain letter for each
   * cipher letter, so encrypting uses it backwards.
   */
  function encrypt(plain, key) {
    const toCipher = {};
    for (let i = 0; i < 26; i++) toCipher[key[i]] = ALPHABET[i];
    return String(plain).toLowerCase().replace(/[a-z]/g, (p) => toCipher[p]);
  }

  /* ---------- the solver ---------- */

  /**
   * Search for the cheapest readings of a puzzle. A generator: it yields
   * progress every so often so a page can keep responding, and returns
   * { solutions: [{ key, cost }], complete, nodes, error }.
   *
   * fixed: letters already worked out ({ Q: "e" }), which every solution keeps.
   * allowSelf: let letters stand for themselves (off by the usual rules).
   * shouldStop: checked now and then; return true to stop early with the
   * best answers so far (as does reaching maxNodes).
   */
  function* solveSteps(text, opts = {}) {
    const { dict, fixed = {}, allowSelf = false, maxSolutions = 12, maxNodes = 200000, yieldEvery = 300, shouldStop = null } = opts;
    const c2p = new Array(26).fill(-1);
    const p2c = new Array(26).fill(-1);
    const fixedKey = keyFrom(fixed);
    for (let c = 0; c < 26; c++) {
      if (fixedKey[c] === ".") continue;
      const p = plainCode(fixedKey[c]);
      if (p2c[p] >= 0) return { solutions: [], complete: true, nodes: 0, error: "clash" };
      if (!allowSelf && p === c) return { solutions: [], complete: true, nodes: 0, error: "self" };
      c2p[c] = p;
      p2c[p] = c;
    }
    if (!dict) return { solutions: [], complete: true, nodes: 0, error: "nodict" };

    const counts = new Map();
    for (const w of words(text)) counts.set(w, (counts.get(w) || 0) + 1);
    const letters = letterCounts(text);
    const sequence = words(text);
    const items = [...counts].map(([cipher, count]) => ({
      cipher,
      count,
      codes: [...cipher].map((ch) => (ch === "'" ? -1 : code(ch))),
      // Only the likeliest readings: a word rarer than these is treated as unknown,
      // and the other words still pin down its letters.
      list: candidatesForWord(dict, cipher).slice(0, MAX_READINGS),
    }));

    const fits = (codes, w) => {
      for (let i = 0; i < codes.length; i++) {
        const c = codes[i];
        if (c < 0) continue;
        const p = w.charCodeAt(i) - 97;
        const m = c2p[c];
        if (m >= 0) { if (m !== p) return false; }
        else if (p2c[p] >= 0 || (!allowSelf && p === c)) return false;
      }
      return true;
    };
    const assign = (codes, w) => {
      const added = [];
      for (let i = 0; i < codes.length; i++) {
        const c = codes[i];
        if (c < 0 || c2p[c] >= 0) continue;
        const p = w.charCodeAt(i) - 97;
        c2p[c] = p;
        p2c[p] = c;
        added.push(c);
      }
      return added;
    };
    const unassign = (added) => {
      for (const c of added) { p2c[c2p[c]] = -1; c2p[c] = -1; }
    };

    const best = [];
    let nodes = 0;
    let stopped = false;
    const bound = () => (best.length < maxSolutions ? Infinity : best[best.length - 1].cost);
    const record = (cost) => {
      const key = c2p.map((p) => (p < 0 ? "." : String.fromCharCode(97 + p))).join("");
      const same = best.find((b) => b.key === key);
      if (same) { same.cost = Math.min(same.cost, cost); }
      else best.push({ key, cost });
      best.sort((a, b) => a.cost - b.cost);
      if (best.length > maxSolutions) best.pop();
    };

    const minOf = (list) => (list.length ? Math.min(list[0][1], COSTS.unknown) : COSTS.unknown);

    /** What's left of a word's readings after the latest guess. */
    const narrow = (r) => {
      const list = r.list.filter(([w]) => fits(r.item.codes, w));
      return { item: r.item, list, min: minOf(list) };
    };

    let width = Infinity; // how many readings of each word this pass may try

    function* search(remaining, cost, added) {
      if (++nodes % yieldEvery === 0) {
        yield { nodes, best: best.slice() };
        if (shouldStop && shouldStop()) stopped = true;
      }
      if (stopped || nodes >= maxNodes) { stopped = true; return; }
      if (!remaining.length) { record(cost); return; }
      // Narrow the words that share a letter with the last guess, and find
      // the word with fewest choices left. Other words' lists may still hold
      // readings that use a plain letter just taken: those are skipped when
      // tried, and meanwhile the lists only make the estimates cautious.
      let lb = 0;
      let pick = 0;
      const next = remaining.map((r) => {
        if (added && !r.item.codes.some((c) => added.includes(c))) {
          lb += r.min * r.item.count;
          return r;
        }
        const n = narrow(r);
        lb += n.min * r.item.count;
        return n;
      });
      if (cost + lb >= bound()) return;
      for (let i = 1; i < next.length; i++) {
        const a = next[i], b = next[pick];
        if (a.list.length < b.list.length ||
            (a.list.length === b.list.length && a.item.codes.length > b.item.codes.length)) pick = i;
      }
      const chosen = next[pick];
      const rest = next.filter((_, i) => i !== pick);
      const restLb = lb - chosen.min * chosen.item.count;
      const tries = Math.min(chosen.list.length, width);
      for (let k = 0; k < tries; k++) {
        const [w, c] = chosen.list[k];
        const total = cost + c * chosen.item.count;
        if (total + restLb >= bound()) break; // the rest cost more
        if (!fits(chosen.item.codes, w)) continue;
        const added = assign(chosen.item.codes, w);
        let withLetters = total;
        for (const a of added) withLetters += letters[a] * LETTER_COST[c2p[a]];
        if (withLetters + restLb < bound()) yield* search(rest, withLetters, added);
        unassign(added);
        if (stopped) return;
      }
      // Or it isn't a word we know (a name, say).
      const total = cost + COSTS.unknown * chosen.item.count;
      if (total + restLb < bound()) yield* search(rest, total, []);
    }

    // Try only the cheapest readings of each word first, then widen: good
    // answers turn up fast, and each pass's best answers prune the next one.
    const start = items.map((item) => narrow({ item, list: item.list }));
    for (width of WIDTHS) {
      yield* search(start, 0, null);
      if (stopped) break;
    }

    // Words the search left as unknown may be rarer words: fill in their
    // missing letters from the whole dictionary, then score every answer
    // the same way and put the best first.
    const finished = [];
    for (const { key } of best) {
      const done = finishKey(dict, items, letters, key, allowSelf);
      if (!finished.some((f) => f.key === done)) finished.push({ key: done, cost: scoreKey(dict, items, letters, done, sequence) });
    }
    finished.sort((a, b) => a.cost - b.cost);
    // Leave out answers far worse than the best: they only add noise.
    const worst = finished.length ? finished[0].cost + COSTS.unknown : 0;
    return { solutions: finished.filter((f) => f.cost <= worst), complete: !stopped, nodes, error: "" };
  }

  /**
   * What a key's reading of the puzzle costs: each word's cost, the letter
   * tie-breaker, less a little for each very common pair of words.
   */
  function scoreKey(dict, items, letters, key, sequence = []) {
    let total = 0;
    for (const item of items) {
      const plain = [...item.cipher].map((ch) => (ch === "'" ? "'" : key[code(ch)])).join("");
      let c = dict.cost.get(plain);
      if (c === undefined && /^[a-z]+'s$/.test(plain)) {
        const base = dict.cost.get(plain.slice(0, -2));
        if (base !== undefined) c = base + COSTS.possessive;
      }
      total += (c === undefined ? COSTS.unknown : c) * item.count;
    }
    for (let i = 0; i < 26; i++) if (key[i] !== ".") total += letters[i] * LETTER_COST[plainCode(key[i])];
    const read = (w) => [...w].map((ch) => (ch === "'" ? "'" : key[code(ch)])).join("");
    for (let i = 1; i < sequence.length; i++) {
      if (dict.pairs && dict.pairs.has(read(sequence[i - 1]) + " " + read(sequence[i]))) total -= COSTS.pair;
    }
    return Math.round(total * 100) / 100;
  }

  /** Fill in letters a key leaves blank, word by word, with the cheapest reading that fits, then guess the rest. */
  function finishKey(dict, items, letters, key, allowSelf) {
    const k = key.split("");
    const used = new Set(k.filter((p) => p !== "."));
    const open = items.filter((it) => [...it.cipher].some((ch) => ch !== "'" && k[code(ch)] === "."));
    open.sort((a, b) => b.cipher.length - a.cipher.length);
    for (const item of open) {
      const reading = candidatesForWord(dict, item.cipher).find(([w]) => {
        const fresh = {};
        for (let i = 0; i < w.length; i++) {
          const ch = item.cipher[i];
          if (ch === "'") continue;
          const have = k[code(ch)];
          if (have !== ".") { if (have !== w[i]) return false; continue; }
          if (used.has(w[i]) && fresh[ch] !== w[i]) return false;
          if (!allowSelf && w[i] === ch.toLowerCase()) return false;
          fresh[ch] = w[i];
        }
        return true;
      });
      if (!reading) continue;
      for (let i = 0; i < reading[0].length; i++) {
        const ch = item.cipher[i];
        if (ch !== "'" && k[code(ch)] === ".") { k[code(ch)] = reading[0][i]; used.add(reading[0][i]); }
      }
    }
    return guessRest(k, letters, used, allowSelf).join("");
  }

  // Plain letters, most used in English first.
  const BY_FREQ = [...Array(26).keys()].sort((a, b) => LETTER_FREQ[b] - LETTER_FREQ[a]);

  /**
   * Letters no word could settle (often in a name) get a best guess, so no
   * answer has gaps: the most used cipher letter left gets the most used
   * plain letter left. `k` is a key as an array; it is changed and returned.
   */
  function guessRest(k, letters, used, allowSelf) {
    const open = [];
    for (let c = 0; c < 26; c++) if (letters[c] && k[c] === ".") open.push(c);
    open.sort((a, b) => letters[b] - letters[a] || a - b);
    for (const c of open) {
      const p = BY_FREQ.find((q) => !used.has(String.fromCharCode(97 + q)) && (allowSelf || q !== c));
      if (p === undefined) continue;
      k[c] = String.fromCharCode(97 + p);
      used.add(k[c]);
    }
    return k;
  }

  /** Run the whole search at once (for tests and small puzzles). */
  function solve(text, opts) {
    const steps = solveSteps(text, opts);
    for (;;) {
      const { value, done } = steps.next();
      if (done) return value;
    }
  }

  const api = {
    ALPHABET, BLANK_KEY, COSTS, LETTER_COST,
    buildDictionary, clean, words, patternOf, candidatesFor, candidatesForWord,
    letterCounts, keyFrom, clashes, selfMapped, decode, randomKey, encrypt, solveSteps, solve,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Cryptogram = api;
})(this);
