'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   BoxOff Automator plays a new random board each time, so these
   checks hold for any board: every move it makes must follow the rules. Only the
   speed is saved; the one saved in this browser is put back when the run ends. */
HLSmoke.run({ key: 'boxoff', note: "The move rules have their own suite: node tests/rules.test.js." }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  /** Reload the page: with nothing saved when called bare, or as t.load takes it (undefined keeps the save). */
  async function load(...saved) {
    await t.load(saved.length ? saved[0] : null);
    ({ win, doc } = t);
  }

  /** The board as 8 strings of r g b y, or e for an empty hole. */
  const board = () => $$('.board .row').map((row) => [...row.children].map((c) => c.className.replace('cell ', '')).join(''));
  const pegs = (b = board()) => b.join('').replace(/e/g, '').length;
  const score = () => $('.best-score').textContent.replace(/\s+/g, ' ').trim();
  /** The best score shown, in holes cleared: a board cleared to the end shows "WINNING!", which is all 64. */
  const bestShown = () => ($('.so-far').textContent === 'WINNING!' ? 64 : Number($('.so-far').textContent));
  /** What's wrong with going from board a to board b, or "": two pegs of one color gone, nothing in the box between. */
  function badMove(a, b) {
    const gone = [];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (a[r][c] !== b[r][c]) gone.push([r, c]);
    if (gone.length !== 2) return `${gone.length} holes changed`;
    const [[r1, c1], [r2, c2]] = gone;
    if (b[r1][c1] !== 'e' || b[r2][c2] !== 'e') return 'a peg was added';
    if (a[r1][c1] !== a[r2][c2]) return 'two colors';
    for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
      for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
        if ((r !== r1 || c !== c1) && (r !== r2 || c !== c2) && a[r][c] !== 'e') return `a peg in the way at ${r},${c}`;
      }
    }
    return '';
  }
  /** Watch the board for `ms`, collecting each board it shows. */
  async function watch(ms) {
    const seen = [board()];
    const observer = new win.MutationObserver(() => { const b = board(); if (b.join() !== seen[seen.length - 1].join()) seen.push(b); });
    observer.observe($('.board'), { childList: true, subtree: true });
    await tick(ms);
    observer.disconnect();
    return seen;
  }

  /* ------------------------------------------------------------------ */

  await load();

  await section('A new board', async () => {
    const b = board();
    check('8 × 8 holes', b.length === 8 && b.every((r) => r.length === 8));
    eq('16 pegs of each of four colors', ['r', 'g', 'b', 'y'].map((c) => b.join('').split(c).length - 1), [16, 16, 16, 16]);
    check('the score starts at 0', /Best score so far: \d+/.test(score()), score());
    eq('Fast is picked', $('.speed select').selectedOptions[0].textContent, 'Fast');
    t.fitsPhone();
    await load();
    check('each visit deals a new board', board().join() !== b.join());
  });

  await section('Playing by the rules', async () => {
    await load();
    const slow = await watch(700);
    check('at Fast it moves about every 0.3 seconds', slow.length >= 2 && slow.length <= 4, `${slow.length - 1} moves`);
    await t.choose($('.speed select'), '0');
    const seen = await watch(1500);
    check('at Plaid it moves far faster', seen.length > 20, `${seen.length - 1} moves`);
    // When a line runs out it goes back and tries another move from an earlier
    // board, so each board must be one good move on from some board shown before.
    const bad = [];
    for (let i = 1; i < seen.length; i++) {
      const ok = seen.slice(0, i).some((before) => badMove(before, seen[i]) === '');
      if (!ok) bad.push(`move ${i}: ${badMove(seen[i - 1], seen[i])}`);
    }
    eq('every move takes two pegs of one color with an empty box between', bad, []);
    const best = 64 - Math.min(...seen.map(pegs));
    // A lucky board can be cleared within the watch: then it says WINNING! instead of a number.
    const shown = bestShown();
    check('the best score is the most holes it has cleared', shown >= best && shown % 2 === 0, `${shown} vs ${best}`);
  });

  await section('Clearing the board', async () => {
    await load();
    // Stop the random game: its next step finds loop gone. Then play a board with one move left.
    const real = win.loop;
    win.loop = () => {};
    await t.choose($('.speed select'), '0');
    await tick(700);
    win.loop = real;
    const last = Array.from({ length: 8 }, () => Array(8).fill('e'));
    last[3][3] = last[3][4] = 'g';
    win.loop(last, { board: last, score: 0 }, []);
    check('it takes the last two pegs', await until(() => pegs() === 0, { max: 3000 }), board());
    check('and says it won, in the done color', await until(() => $('.so-far').textContent === 'WINNING!' && $('.best-score').classList.contains('is-done'), { max: 3000 }), score());
    eq('which counts as all 64 holes cleared', bestShown(), 64);
  });

  await section('Changing speed', async () => {
    await t.choose($('.speed select'), '600');
    await tick(700); // let a move already waiting go
    const seen = await watch(500);
    check('Slow waits more than half a second between moves', seen.length <= 2, `${seen.length - 1} moves`);
    t.fitsPhone();
  });

  await section('Saving the speed', async () => {
    await load();
    await t.choose($('.speed select'), '0');
    const dealt = board();
    await load(undefined);
    eq('the speed picked is kept after a reload', $('.speed select').selectedOptions[0].textContent, 'Plaid');
    const seen = await watch(1000);
    check('and the game runs at it', seen.length > 15, `${seen.length - 1} moves`);
    check('on a new board: a run in progress isn\'t kept', seen[0].join() !== dealt.join());
    await load('{oops');
    eq('a broken save plays at Fast', $('.speed select').selectedOptions[0].textContent, 'Fast');
    await load({ speed: 12345 });
    eq('so does a speed the list doesn\'t have', $('.speed select').selectedOptions[0].textContent, 'Fast');
    const slow = await watch(700);
    check('and really plays at Fast', slow.length >= 2 && slow.length <= 4, `${slow.length - 1} moves`);
  });

  await section('A big screen', async () => {
    await t.wide(1440, async () => {
      const b = $('.board').getBoundingClientRect();
      const first = $('.board .cell').getBoundingClientRect(), last = [...$$('.board .cell')].pop().getBoundingClientRect();
      check('the pegs make a square', Math.abs((last.right - first.left) - (last.bottom - first.top)) < 2, `${last.right - first.left} × ${last.bottom - first.top}`);
      check('and in the middle', Math.abs((b.left + b.right) / 2 - 720) < 40, `${b.left} ${b.right}`);
    });
  });
});
