/* Spots helper: the odds engine.
 *
 * Works out, for each face-up trick, how much it is worth to you right now,
 * by playing it out exactly: every roll is averaged over all the ways the
 * dice can land, and at every choice (which dice to keep, whether to roll
 * again, whether to spend a treat on a reroll) it takes the better option.
 *
 * Plain script: works in the browser (window.Spots) and in Node (module.exports).
 */
(function (root) {
  'use strict';

  // ---------- the tricks ----------
  const TRICKS = [
    { id: 'howl', name: 'Howl', color: 'red', text: 'If you have less than 6 dogs, draw the top dog. Then, roll 1 die.' },
    { id: 'rollover', name: 'Roll Over', color: 'red', text: 'Roll all your buried dice. Then, you may roll 1 die.' },
    { id: 'beg', name: 'Beg', color: 'green', text: 'Take 1 treat. Then, take 1 treat for each of your paw prints.' },
    { id: 'chew', name: 'Chew', color: 'green', text: 'Double your number of treats. Then, take 1 treat.' },
    { id: 'gobble', name: 'Gobble', color: 'green', text: 'Take 7 treats. Then, return treats equal to the number in your highest unfilled space.' },
    { id: 'playdead', name: 'Play Dead', color: 'green', text: 'Roll 1 die. Then, if you bury it without busting, take 1 treat per spot on the die.' },
    { id: 'stay', name: 'Stay', color: 'green', text: 'Take 1 treat for each facedown trick except Stay.' },
    { id: 'fetch', name: 'Fetch', color: 'blue', text: 'Roll 8 dice. Place all dice of a number of your choice and discard the rest.' },
    { id: 'guard', name: 'Guard', color: 'blue', text: 'Name a number and roll 4 dice. Discard any die greater than the number you named and place the rest.' },
    { id: 'hunt', name: 'Hunt', color: 'blue', text: 'Roll 2 dice, plus 1 die for each of your paw prints. Place any 2 of them and discard the rest.' },
    { id: 'scavenge', name: 'Scavenge', color: 'blue', text: 'Roll 4 dice. Then, you may discard any die lower than the total of all dice in your yard before placing the rest.' },
    { id: 'search', name: 'Search', color: 'blue', text: 'Roll 7 dice. Place dice with a total of exactly 8 and discard the rest.' },
    { id: 'dig', name: 'Dig', color: 'yellow', text: 'For each of your paw prints, raise or lower a buried die of any player by 1, discarding any 0s. Then, roll 2 dice.' },
    { id: 'retrieve', name: 'Retrieve', color: 'yellow', text: 'Take 1 die and place it with a number from the top dog of the deck. Then, roll 2 dice.' },
    { id: 'track', name: 'Track', color: 'yellow', text: 'Roll 3 dice. When you use a treat, you may reroll only part of your dice.' },
    { id: 'trot', name: 'Trot', color: 'yellow', text: 'You may remove a die on your dogs to place a die in another empty space. Then, roll 2 dice.' },
    { id: 'walk', name: 'Walk', color: 'yellow', text: 'Roll 2 dice. Then, you may roll 1 die.' },
    { id: 'bolt', name: 'Bolt', color: 'purple', text: 'Roll 3 to 12 dice, one at a time. You may stop early if your number of paw prints is not smaller than the number of dice left to be rolled.' },
    { id: 'chase', name: 'Chase', color: 'purple', text: 'Roll 1 die. Then, you may add 1 die to the number of dice you roll and repeat this.' },
    { id: 'dogpile', name: 'Dogpile', color: 'purple', text: 'Roll 3 dice, exactly one of which must be taken from your dogs or your yard. Then, repeat this as many times as you want.' },
    { id: 'run', name: 'Run', color: 'purple', text: 'Roll 3 dice. Then, you may roll 1 die for as many times as you want.' },
    { id: 'sprint', name: 'Sprint', color: 'purple', text: 'Roll 1 die for each of your incomplete dogs. Then, repeat this as many times as you want.' },
  ];
  const TRICK = Object.fromEntries(TRICKS.map(t => [t.id, t]));
  const FIRST_GAME = ['howl', 'walk', 'run', 'rollover', 'fetch', 'beg'];

  // ---------- the dogs: all 32 cards, spaces left to right ----------
  const DOGS = [
    { name: "Raya", spaces: [2, 5, 3], paws: 1 },
    { name: "Bristles", spaces: [2, 1], paws: 0 },
    { name: "Leif, Mudge, & Bucky", spaces: [1, 2, 3], paws: 1 },
    { name: "Lil Beth", spaces: [5, 3], paws: 0 },
    { name: "Zipper", spaces: [6, 4, 5], paws: 1 },
    { name: "Handsome", spaces: [3, 6], paws: 0 },
    { name: "Nutmeg", spaces: [2, 6, 4], paws: 1 },
    { name: "Mayor", spaces: [6, 1], paws: 0 },
    { name: "Mirabelle", spaces: [5, 3, 4], paws: 1 },
    { name: "Wolfgang", spaces: [3, 4, 2], paws: 1 },
    { name: "Missy & Ma'am", spaces: [4, 3], paws: 0 },
    { name: "Frankie", spaces: [5, 4], paws: 0 },
    { name: "Louise", spaces: [2, 6], paws: 0 },
    { name: "Rupert", spaces: [2, 5, 6], paws: 1 },
    { name: "Pierogi, Gyoza, & Momo", spaces: [6, 5, 3], paws: 1 },
    { name: "Goliath", spaces: [2, 1, 6], paws: 1 },
    { name: "Gretchen", spaces: [5, 6], paws: 0 },
    { name: "Wilbur", spaces: [1, 3, 6], paws: 1 },
    { name: "Sundrop & Nori", spaces: [2, 3], paws: 0 },
    { name: "Cabbage, Taters, & Ham", spaces: [4, 5, 1], paws: 1 },
    { name: "Jolene", spaces: [4, 2], paws: 0 },
    { name: "Ursula", spaces: [5, 1], paws: 0 },
    { name: "Eloise", spaces: [4, 1], paws: 0 },
    { name: "Rogue", spaces: [4, 2, 5], paws: 1 },
    { name: "Doog", spaces: [6, 5, 2, 3], paws: 2 },
    { name: "Xerxes", spaces: [5, 2], paws: 0 },
    { name: "Bongo", spaces: [1, 3], paws: 0 },
    { name: "Bitsy", spaces: [4, 6], paws: 0 },
    { name: "Burt", spaces: [1], paws: 0 },
    { name: "Pebble", spaces: [1, 4, 3], paws: 1 },
    { name: "Honcho", spaces: [4, 6, 1], paws: 1 },
    { name: "Gumbo", spaces: [1, 6, 2], paws: 1 },
  ];

  const BUST = 7;        // you bust when your buried dice total MORE than this
  const MAX_DOGS = 6;    // dog cards in front of you, scored and unscored
  const TO_WIN = 6;      // scored dogs

  // ---------- how good a position is ----------
  // Rough worth, in "dice on dogs", of the things a turn can change.
  const W = {
    die: 1,          // a die sitting on an unscored dog (lost if you bust)
    complete: 1,     // a dog with every space filled, waiting to be scored
    scored: 5,       // a dog scored this turn (safe for good)
    newDog: 0.5,     // a fresh dog drawn into your pack
    treat: 0.7,      // a treat in hand (a reroll for later)
    win: 50,
  };
  /** Buried spots cost more the closer you are to busting. */
  function yardCost(y) { return 0.1 * y + 0.06 * Math.max(0, y - 3) ** 2; }

  // ---------- dice outcomes ----------
  // Every way k dice can land, as counts per face [_, n1..n6] with its chance,
  // and the dice those counts stand for: shared, logic/dice.js.
  const HLDice = root.HLDice || require("../../logic/dice.js");
  const outcomes = (k) => HLDice.outcomes(k);
  const diceOf = (counts) => HLDice.diceOf(counts);

  // ---------- positions ----------
  // A position during your turn:
  //   dogs: [{ o: open space values (sorted), f: filled space values (sorted) }]
  //   y, n: total spots and number of buried dice; t: treats
  //   sc: dogs scored this turn; nd: unknown dogs drawn this turn; p: dice placed this turn
  //   bust: true once you've busted (the turn is over)
  //   topTaken: the known top dog of the deck has been drawn this turn
  // Fixed for the turn (ctx): paws, scoredBefore, facedown, deck, top (the top dog's spaces, if known).
  function norm(s) {
    for (const d of s.dogs) { d.o.sort(); d.f.sort(); }
    s.dogs.sort((a, b) => (a.o.join('') + '|' + a.f.join('')).localeCompare(b.o.join('') + '|' + b.f.join('')));
    return s;
  }
  const clone = s => ({ ...s, dogs: s.dogs.map(d => ({ o: d.o.slice(), f: d.f.slice() })) });
  // r counts the extra rolls taken this turn; it's only ever set when a big position is cut short (see analyze).
  const keyOf = s => s.dogs.map(d => d.o.join('') + '.' + d.f.join('')).join('/') + `|${s.y},${s.n},${s.t},${s.sc},${s.nd},${s.p},${s.kept || 0},${s.topTaken ? 1 : 0},${s.r || 0}`;
  const dogCount = (s, ctx) => ctx.scoredBefore + s.sc + s.dogs.length + s.nd;

  function value(s, ctx) {
    let v = s.t * W.treat + s.sc * W.scored + s.nd * W.newDog - yardCost(s.y);
    for (const d of s.dogs) { v += d.f.length * W.die; if (!d.o.length) v += W.complete; }
    if (ctx.scoredBefore + s.sc >= TO_WIN) v += W.win;
    return v;
  }
  /** A finished line of play: its worth plus the numbers shown to the player. */
  function leaf(s, ctx) {
    return { v: value(s, ctx), fill: s.bust ? s.kept || 0 : s.p, bust: s.bust ? 1 : 0, score: s.sc > 0 ? 1 : 0, treats: s.t };
  }
  const ZERO = () => ({ v: 0, fill: 0, bust: 0, score: 0, treats: 0 });
  function addScaled(acc, r, p) { for (const k in acc) acc[k] += r[k] * p; return acc; }
  const better = (a, b) => (b && b.v > a.v + 1e-9 ? b : a);

  function goBust(s) {
    s.bust = true;
    for (const d of s.dogs) { d.o.push(...d.f); d.f = []; }
    s.y = 0; s.n = 0;
    return norm(s);
  }

  /** Put one die on the open space of that number where it does the most good
      (the dog closest to being complete). Returns false if no space fits. */
  function placeDie(s, v) {
    let best = null;
    for (const d of s.dogs) {
      const i = d.o.indexOf(v);
      if (i >= 0 && (!best || d.o.length < best.d.o.length)) best = { d, i };
    }
    if (!best) return false;
    best.d.o.splice(best.i, 1);
    best.d.f.push(v);
    s.p++;
    return true;
  }
  function buryDie(s, v) { s.y += v; s.n++; }

  // ---------- the search ----------
  /** Thrown when a search runs past its budget, so analyze can try a shorter one. */
  const TOO_BIG = { tooBig: true };

  /** ctx.cap, when set, cuts a big position short: at most that many extra rolls
      (Run, Sprint, Chase, Dogpile again, a longer Bolt) and treat rerolls in a turn.
      Stopping early is always allowed, so a cut-short answer is a safe one. */
  function makeSolver(ctx) {
    const memo = new Map();
    const cap = Number.isInteger(ctx.cap) ? ctx.cap : Infinity;
    let work = 0, limit = Infinity;
    const count = () => { if (++work > limit) throw TOO_BIG; };
    /** Roll again (and keep choosing), unless the turn has had its extra rolls. */
    function more(trick, step, s) {
      if (cap < Infinity) { s.r = (s.r || 0) + 1; if (s.r > cap) return stop(s); }
      return node(trick, step, s);
    }
    /** May this position still spend a treat on a reroll? */
    const canReroll = s => s.t > 0 && (cap === Infinity || ctx.t0 - s.t < cap);
    const longestBolt = Math.min(12, 3 + 3 * cap);

    /** Place every die that fits and bury the rest. Busting ends the turn. */
    function placeOrBury(s, dice) {
      for (const v of dice) if (!placeDie(s, v)) buryDie(s, v);
      if (s.y > BUST) return goBust(s);
      return fastScore(norm(s));
    }
    /** Fast and risky: when every face-up dog is full, score them all at once
        and draw new dogs (never above six dog cards). */
    function fastScore(s) {
      if (!s.dogs.length || s.dogs.some(d => d.o.length)) return s;
      const k = s.dogs.length;
      s.sc += k;
      s.dogs = [];
      s.kept = s.p; // dice placed so far are on scored dogs now: busting can't take them
      drawAfterScore(s, k);
      return s;
    }
    function drawAfterScore(s, k) {
      const room = MAX_DOGS - (ctx.scoredBefore + s.sc + s.dogs.length + s.nd);
      for (let i = 0; i < Math.min(k, room); i++) drawDog(s);
    }
    /** Draw the top dog: the one you can see if you said which, otherwise an unknown one. */
    function drawDog(s) {
      if (ctx.top && !s.topTaken) { s.dogs.push({ o: ctx.top.slice(), f: [] }); s.topTaken = true; norm(s); }
      else s.nd++;
    }

    /** Worth of a position at a given step of a trick, playing well from here. */
    function node(trick, step, s) {
      if (s.bust || ctx.scoredBefore + s.sc >= TO_WIN) return leaf(s, ctx);
      const key = trick + ':' + step + ':' + keyOf(s);
      let r = memo.get(key);
      if (!r) { count(); r = STEPS[trick](step, s); memo.set(key, r); }
      return r;
    }
    const stop = s => leaf(s, ctx);

    /** Roll k dice, then for each result take the best of the given choices,
        or (if you have a treat) spend it and roll again. */
    function roll(tag, k, s, choose, opts = {}) {
      if (k <= 0) return best(choose(s, [0, 0, 0, 0, 0, 0, 0]));
      const rkey = 'roll:' + tag + ':' + k + ':' + keyOf(s);
      const hit = memo.get(rkey);
      if (hit) return hit;
      count();
      const rerollAll = canReroll(s) ? roll(tag, k, { ...clone(s), t: s.t - 1 }, choose, opts) : null;
      const acc = ZERO();
      for (const o of outcomes(k)) {
        count();
        let r = best(choose(s, o.counts));
        if (rerollAll) r = better(r, rerollAll);
        if (opts.partial && canReroll(s)) r = better(r, partialReroll(k, s, o.counts, choose));
        addScaled(acc, r, o.p);
      }
      memo.set(rkey, acc);
      return acc;
    }
    /** Track: keep the dice that fit and reroll the others for one treat. */
    function partialReroll(k, s, counts, choose) {
      const keep = [0, 0, 0, 0, 0, 0, 0], open = [0, 0, 0, 0, 0, 0, 0];
      for (const d of s.dogs) for (const v of d.o) open[v]++;
      let kept = 0;
      for (let f = 1; f <= 6; f++) { keep[f] = Math.min(counts[f], open[f]); kept += keep[f]; }
      if (kept === 0 || kept === k) return null;
      const s2 = { ...clone(s), t: s.t - 1 };
      const acc = ZERO();
      for (const o of outcomes(k - kept)) {
        const c = o.counts.map((n, f) => n + keep[f]);
        addScaled(acc, best(choose(s2, c)), o.p);
      }
      return acc;
    }
    function best(results) { let b = null; for (const r of results) if (!b || r.v > b.v + 1e-9) b = r; return b || ZERO(); }

    /** The usual: place what fits, bury the rest, then carry on with next(). */
    const placeAll = next => (s, counts) => [next(placeOrBury(clone(s), diceOf(counts)))];

    const STEPS = {
      howl(step, s) {
        if (step === 'start') {
          const s2 = clone(s);
          if (dogCount(s2, ctx) < MAX_DOGS) drawDog(s2);
          return roll('howl:' + step, 1, s2, placeAll(stop));
        }
      },
      rollover(step, s) {
        if (step === 'start') {
          const s2 = clone(s); const k = s2.n; s2.y = 0; s2.n = 0;
          return roll('rollover:' + step, k, s2, placeAll(x => node('rollover', 'more', x)), { tag: 'ro' });
        }
        return better(stop(s), roll('rollover:' + step, 1, s, placeAll(stop)));
      },
      beg(step, s) { return stop({ ...clone(s), t: s.t + 1 + ctx.paws }); },
      chew(step, s) { return stop({ ...clone(s), t: s.t * 2 + 1 }); },
      gobble(step, s) {
        const high = Math.max(0, ...s.dogs.flatMap(d => d.o));
        return stop({ ...clone(s), t: Math.max(0, s.t + 7 - high) });
      },
      stay(step, s) { return stop({ ...clone(s), t: s.t + ctx.facedown }); },
      playdead(step, s) {
        return roll('playdead:' + step, 1, s, (s0, c) => {
          const v = diceOf(c)[0];
          const placed = clone(s0);
          const opts = [];
          if (placeDie(placed, v)) opts.push(stop(fastScore(norm(placed))));
          const buried = clone(s0); buryDie(buried, v);
          if (buried.y > BUST) opts.push(stop(goBust(buried)));
          else { buried.t += v; opts.push(stop(norm(buried))); }
          return opts;
        });
      },
      fetch(step, s) {
        return roll('fetch:' + step, 8, s, (s0, c) => {
          const opts = [];
          for (let f = 1; f <= 6; f++) if (c[f]) opts.push(stop(placeOrBury(clone(s0), Array(c[f]).fill(f))));
          // You may also name a number you didn't roll: nothing is placed, nothing buried.
          if (c.slice(1).some(n => n === 0)) opts.push(stop(s0));
          return opts;
        });
      },
      guard(step, s) {
        if (step === 'start') {
          let b = null;
          for (let n = 0; n <= 6; n++) b = better(b || node('guard', 'n' + n, s), node('guard', 'n' + n, s));
          return b;
        }
        const n = +step.slice(1);
        return roll('guard:' + step, 4, s, (s0, c) => [stop(placeOrBury(clone(s0), diceOf(c).filter(v => v <= n)))], { tag: 'g' + n });
      },
      hunt(step, s) {
        return roll('hunt:' + step, 2 + ctx.paws, s, (s0, c) => {
          const dice = diceOf(c), opts = [], seen = new Set();
          for (let i = 0; i < dice.length; i++) for (let j = i + 1; j < dice.length; j++) {
            const pair = dice[i] + '' + dice[j];
            if (seen.has(pair)) continue;
            seen.add(pair);
            opts.push(stop(placeOrBury(clone(s0), [dice[i], dice[j]])));
          }
          if (dice.length < 2) opts.push(stop(placeOrBury(clone(s0), dice)));
          return opts;
        });
      },
      scavenge(step, s) {
        return roll('scavenge:' + step, 4, s, (s0, c) => {
          const s1 = clone(s0), y0 = s0.y, rest = [];
          for (const v of diceOf(c).sort((a, b) => b - a)) if (!placeDie(s1, v) && !(v < y0)) rest.push(v);
          return [stop(placeOrBury(s1, rest))];
        });
      },
      search(step, s) {
        return roll('search:' + step, 7, s, (s0, c) => {
          const opts = [], pick = [0, 0, 0, 0, 0, 0, 0];
          (function rec(f, left) {
            if (left === 0) { opts.push(stop(placeOrBury(clone(s0), diceOf(pick)))); return; }
            if (f > 6) return;
            for (let n = 0; n <= c[f] && n * f <= left; n++) { pick[f] = n; rec(f + 1, left - n * f); }
            pick[f] = 0;
          })(1, 8);
          return opts.length ? opts : [stop(s0)];
        });
      },
      dig(step, s) {
        // Each paw print lowers one of your buried dice by 1; a die lowered to 0 is discarded.
        // Lowering the smallest dice first empties the yard fastest: assume they're spread evenly.
        const s2 = clone(s);
        let pips = Math.min(ctx.paws, s2.y), n = s2.n, y = s2.y;
        while (pips > 0 && n > 0) {
          const small = Math.floor(y / n);       // the smallest of n dice adding up to y is at most y/n
          if (small > 0 && small <= pips) { pips -= small; y -= small; n--; }
          else { y -= pips; pips = 0; }
        }
        s2.y = y; s2.n = y ? n : 0;
        return roll('dig:' + step, 2, s2, placeAll(stop));
      },
      retrieve(step, s) {
        // The top dog of the deck is one of the cards not in front of you.
        if (step !== 'start') return roll('retrieve:' + step, 2, s, placeAll(stop));
        const deck = ctx.top ? [ctx.top] : ctx.deck.length ? ctx.deck : [[]];
        const acc = ZERO();
        for (const top of deck) {
          let b = node('retrieve', 'roll', s);
          for (const v of new Set(top)) {
            const s2 = clone(s);
            if (placeDie(s2, v)) b = better(b, node('retrieve', 'roll', fastScore(norm(s2))));
          }
          addScaled(acc, b, 1 / deck.length);
        }
        return acc;
      },
      track(step, s) { return roll('track:' + step, 3, s, placeAll(stop), { partial: true, tag: 'tr' }); },
      trot(step, s) {
        if (step !== 'start') return roll('trot:' + step, 2, s, placeAll(stop));
        let b = node('trot', 'roll', s);
        s.dogs.forEach((a, ai) => a.f.forEach((fv, fi) => s.dogs.forEach((d, bi) => d.o.forEach((ov, oi) => {
          if (ai === bi) return;
          const s2 = clone(s);
          const A = s2.dogs[ai], B = s2.dogs[bi];
          A.f.splice(fi, 1); A.o.push(fv);
          B.o.splice(oi, 1); B.f.push(ov);
          b = better(b, node('trot', 'roll', norm(s2)));
        }))));
        return b;
      },
      walk(step, s) {
        if (step === 'start') return roll('walk:' + step, 2, s, placeAll(x => node('walk', 'more', x)));
        return better(stop(s), roll('walk:' + step, 1, s, placeAll(stop)));
      },
      run(step, s) {
        if (step === 'start') return roll('run:' + step, 3, s, placeAll(x => more('run', 'more', x)));
        return better(stop(s), roll('run:' + step, 1, s, placeAll(x => more('run', 'more', x))));
      },
      sprint(step, s) {
        const k = s.dogs.filter(d => d.o.length).length;
        const go = k ? roll('sprint:' + step, k, s, placeAll(x => more('sprint', 'more', x)), { tag: 'sp' }) : stop(s);
        return step === 'start' ? go : better(stop(s), go);
      },
      chase(step, s) {
        const k = step === 'start' ? 1 : +step.slice(1);
        const go = roll('chase:' + step, k, s, placeAll(x => more('chase', 'k' + (k + 1), x)), { tag: 'c' });
        return step === 'start' ? go : better(stop(s), go);
      },
      dogpile(step, s) {
        // One of the 3 dice comes from your yard (your biggest buried die) or off a dog.
        const starts = [];
        if (s.n) {
          const s2 = clone(s), big = s.n === 1 ? s.y : Math.min(6, Math.ceil(s.y / s.n));
          s2.y -= big; s2.n--;
          starts.push(s2);
        }
        s.dogs.forEach((d, di) => d.f.forEach((fv, fi) => {
          const s2 = clone(s); s2.dogs[di].f.splice(fi, 1); s2.dogs[di].o.push(fv); starts.push(norm(s2));
        }));
        const go = starts.length
          ? best(starts.map(s2 => roll('dogpile:' + step, 3, s2, placeAll(x => more('dogpile', 'more', x)), { tag: 'dp' })))
          : roll('dogpile:' + step, 2, s, placeAll(x => more('dogpile', 'more', x)), { tag: 'dp' });
        return step === 'start' ? go : better(stop(s), go);
      },
      bolt(step, s) {
        if (step === 'start') {
          let b = null;
          for (let k = 3; k <= longestBolt; k++) b = better(b || node('bolt', 'r' + k, s), node('bolt', 'r' + k, s));
          return b;
        }
        const left = +step.slice(1);
        if (left === 0) return stop(s);
        const go = roll('bolt:' + step, 1, s, placeAll(x => node('bolt', 'r' + (left - 1), x)), { tag: 'b' });
        return ctx.paws >= left ? better(stop(s), go) : go;
      },
      score(step, s) {
        const s2 = clone(s);
        const done = s2.dogs.filter(d => !d.o.length).length;
        s2.dogs = s2.dogs.filter(d => d.o.length);
        s2.sc += done;
        drawAfterScore(s2, done);
        return stop(norm(s2));
      },
    };

    /** Stop with TOO_BIG after about n more positions (Infinity: never). */
    const budget = n => { work = 0; limit = n; };
    return { node, value: s => value(s, ctx), budget, longestBolt };
  }

  // How much one trick may search before it's cut short: about a quarter of a
  // second on a laptop. Real positions with a few dogs finish well inside it.
  const BUDGET = 100000;
  const CAPS = [Infinity, 1, 0];

  // ---------- the public part ----------
  /**
   * input: {
   *   dogs: [[{ v: 1..6, filled: bool }, ...], ...]   your unscored dogs and their spaces
   *   deck: [[spaces], ...]   the dog cards that could be on top of the deck (default: all 32)
   *   tricks: ['walk', ...]                           the face-up tricks
   *   facedown: face-down tricks (for Stay; default 6 minus the face-up ones)
   *   top: the spaces of the dog on top of the deck, if you can see it (it lies face up)
   *   treatOn: { trickId: n }   treats lying on a trick tile, yours if you choose it
   *   yard: total spots buried, buried: number of buried dice
   *   treats, paws (paw prints on unscored dogs), scored (dogs already scored)
   * }
   * Returns the moves ranked best first, each with its expected numbers.
   */
  function analyze(input) {
    const dogs = (input.dogs || []).map(sp => ({
      o: sp.filter(x => !x.filled).map(x => x.v),
      f: sp.filter(x => x.filled).map(x => x.v),
    })).filter(d => d.o.length + d.f.length);
    const start = norm({ dogs, y: input.yard || 0, n: input.buried || 0, t: input.treats || 0, sc: 0, nd: 0, p: 0, bust: false });
    const tricks = [...new Set(input.tricks || [])].filter(id => TRICK[id]);
    const ctx = {
      paws: input.paws || 0,
      scoredBefore: input.scored || 0,
      facedown: Number.isInteger(input.facedown) ? input.facedown : Math.max(0, 6 - tricks.length),
      deck: input.deck || DOGS.map(d => d.spaces),
      top: Array.isArray(input.top) && input.top.length ? input.top.slice() : null,
    };
    const solver = makeSolver(ctx);
    const base = solver.value(start);
    const treatOn = input.treatOn || {};
    /** The full search if it fits the budget; if not, shorter ones (the last always finishes). */
    function solve(id, from) {
      for (const cap of CAPS) {
        const sv = cap === Infinity ? solver : makeSolver({ ...ctx, cap, t0: from.t });
        sv.budget(cap === 0 ? Infinity : BUDGET);
        try {
          const r = sv.node(id, 'start', from);
          const t = tips(id, from, ctx, sv);
          if (cap < Infinity) t.push("With this much in play, it looks only a roll or two ahead, so take it as a rough guide.");
          return { ...r, tips: t, rough: cap < Infinity };
        } catch (e) { if (e !== TOO_BIG) throw e; }
      }
    }
    const moves = tricks.map(id => {
      const from = treatOn[id] ? { ...start, t: start.t + treatOn[id] } : start;
      return { id, name: TRICK[id].name, color: TRICK[id].color, bonus: treatOn[id] || 0, ...solve(id, from) };
    });
    solver.budget(Infinity);
    if (dogs.some(d => !d.o.length)) moves.push({ id: 'score', name: 'Score your dogs', color: 'score', ...solver.node('score', 'start', start), tips: tips('score', start, ctx, solver) });
    for (const m of moves) m.gain = m.v - base;
    moves.sort((a, b) => b.v - a.v);
    for (const m of moves) {
      if (m.bonus) m.tips.unshift(`Take the treat${m.bonus > 1 ? 's' : ''} on it first.`);
    }
    return { base, moves };
  }

  // ---------- advice in words ----------
  /** The highest yard total at which rolling again still pays, with the dogs as they are now. */
  function rollAgainUpTo(trick, step, s, solver) {
    let top = -1;
    for (let y = 0; y <= BUST; y++) {
      const s2 = { ...clone(s), y, n: y ? Math.max(1, s.n) : 0 };
      const stopV = solver.value(s2);
      const r = solver.node(trick, step, s2);
      if (r.v > stopV + 1e-6) top = y;
    }
    return top;
  }
  function tips(id, s, ctx, solver) {
    const out = [];
    const open = [...new Set(s.dogs.flatMap(d => d.o))].sort();
    const needs = open.length ? `Your open spaces want ${listOr(open)}.` : '';
    const atRisk = s.dogs.reduce((a, d) => a + d.f.length, 0);
    const again = (trick, step, what, once) => {
      const top = rollAgainUpTo(trick, step, s, solver);
      if (once) {
        if (top < 0) out.push(`Skip ${what} unless the first roll fills a space you need.`);
        else if (top >= BUST) out.push(`Then roll ${what}, whatever your yard shows.`);
        else out.push(`Then roll ${what} if your yard is ${top} or less.`);
        return;
      }
      if (top < 0) out.push(`Stop after the first roll: ${what} isn't worth the risk with your dogs as they are.`);
      else if (top >= BUST && !atRisk) out.push(`Keep going with ${what} while you still have open spaces: with no dice on your dogs, busting costs you little.`);
      else if (top >= BUST) out.push(`Keep going with ${what} while you still have open spaces; it's worth the risk.`);
      else out.push(`Take ${what} while your yard is ${top} or less, then stop.`);
    };
    switch (id) {
      case 'score': out.push('Score every completed dog, then draw a new dog for each one.'); break;
      case 'howl': out.push(dogCount(s, ctx) < MAX_DOGS ? 'Draw the top dog, then roll 1 die.' : 'You already have 6 dogs, so just roll 1 die.'); break;
      case 'rollover': out.push(`Reroll your ${s.n} buried ${s.n === 1 ? 'die' : 'dice'}; they start over, so your yard empties first.`); again('rollover', 'more', 'the extra die', true); break;
      case 'beg': out.push(`Take ${1 + ctx.paws} treats.`); break;
      case 'chew': out.push(`You'll go from ${s.t} to ${s.t * 2 + 1} treats.`); break;
      case 'gobble': { const h = Math.max(0, ...s.dogs.flatMap(d => d.o)); out.push(`Take 7, return ${h}: you gain ${7 - h} treats.`); break; }
      case 'stay': out.push(`Take ${ctx.facedown} treats.`); break;
      case 'playdead': out.push(`Bury the die if your yard can take it (${BUST - s.y} spots of room) for treats; place it only if it finishes a dog.`); break;
      case 'fetch': out.push('After rolling 8, keep the number that fills the most spaces without burying too much. If every number would bust you, name one that was not rolled.'); break;
      case 'guard': out.push(`Name ${bestStep(id, 'n', 0, 6, s, solver)}.`); break;
      case 'hunt': out.push(`Roll ${2 + ctx.paws} dice and keep the best 2 for your open spaces.`); break;
      case 'scavenge': out.push(s.y > 1 ? `Discard any die under ${s.y} that doesn't fit, so it isn't buried.` : 'Your yard is nearly empty, so you can only discard very low dice.'); break;
      case 'search': out.push('Pick the set of dice adding up to 8 that fills the most spaces.'); break;
      case 'dig': out.push(ctx.paws ? `Use your ${ctx.paws} paw print${ctx.paws > 1 ? 's' : ''} to lower your own buried dice, then roll 2.` : 'With no paw prints, this is just "roll 2 dice".'); break;
      case 'retrieve': {
        const open = new Set(s.dogs.flatMap(d => d.o));
        if (ctx.top) {
          const use = [...new Set(ctx.top)].filter(v => open.has(v)).sort();
          out.push(use.length ? `Set a die to ${listOr(use)} from the top dog and place it, then roll 2.` : 'The top dog has no number you need, so just roll 2 dice.');
        } else {
          const hits = ctx.deck.filter(sp => sp.some(v => open.has(v))).length;
          out.push(`Look at the top dog: ${hits} of the ${ctx.deck.length} cards it could be show a number you need. Place that die, then roll 2.`);
        }
        break;
      }
      case 'track': out.push('If you spend a treat, keep the dice that fit and reroll only the others.'); break;
      case 'trot': out.push('Move a die onto the dog closest to finishing if it helps, then roll 2.'); break;
      case 'walk': out.push('Roll 2 dice.'); again('walk', 'more', 'the third die', true); break;
      case 'run': out.push('Roll 3 dice.'); again('run', 'more', 'one more die each time'); break;
      case 'sprint': out.push('Roll a die for each incomplete dog.'); again('sprint', 'more', 'another round'); break;
      case 'chase': out.push('Roll 1 die, then 2, then 3…'); again('chase', 'k2', 'the next, bigger roll'); break;
      case 'dogpile': out.push(s.n ? 'Take your biggest buried die as one of the 3 dice.' : 'Take one die off a dog as one of the 3 dice.'); again('dogpile', 'more', 'another pile'); break;
      case 'bolt': out.push(`Set aside ${bestStep(id, 'r', 3, solver.longestBolt, s, solver)} dice and roll them one at a time.`); break;
    }
    if (needs && !['beg', 'chew', 'gobble', 'stay', 'score'].includes(id)) out.push(needs);
    if (s.t > 0 && !['beg', 'chew', 'gobble', 'stay', 'score'].includes(id)) out.push('Spend a treat to reroll if a roll would make you bust.');
    return out;
  }
  function bestStep(id, prefix, lo, hi, s, solver) {
    let b = lo, bv = -Infinity;
    for (let k = lo; k <= hi; k++) { const v = solver.node(id, prefix + k, s).v; if (v > bv + 1e-9) { bv = v; b = k; } }
    return b;
  }
  function listOr(xs) { return xs.length < 2 ? String(xs[0]) : xs.slice(0, -1).join(', ') + ' or ' + xs[xs.length - 1]; }

  const api = { DOGS, TRICKS, TRICK, FIRST_GAME, BUST, MAX_DOGS, analyze, outcomes, yardCost, W };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Spots = api;
})(this);
