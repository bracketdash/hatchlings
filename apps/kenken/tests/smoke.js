'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   Squares are numbered row by row from the top left. */
HLSmoke.run({ key: 'kenken', note: 'The solver and the puzzle list have their own suite: node tests/solver.test.js.' }, async (t) => {
  const { check, eq, section, until, $, $$ } = t;

  const squares = () => $$('.sq');
  const size = () => Number($('#board').dataset.size);
  const digits = () => squares().map((s) => Number(s.querySelector('.digit').textContent) || 0);
  const clues = () => squares().map((s) => s.querySelector('.clue-text').textContent);
  const bar = () => $('.hl-status-bar').className.replace('hl-status-bar', '').trim() || 'waiting';
  const settled = () => until(() => bar() !== 'is-busy', { max: 8000 });
  const mode = (m) => t.click($(`#modes [data-mode="${m}"]`));
  const op = (o) => t.click($(`#ops [data-op="${o}"]`));
  async function solve() {
    await t.click($('#solve'));
    await settled();
  }
  /** The cages as drawn, read from the thick edges: a list of square lists. */
  function drawnCages() {
    const n = size(), seen = new Array(n * n).fill(false), out = [];
    const el = squares();
    for (let s = 0; s < n * n; s++) {
      if (seen[s]) continue;
      const part = [s], todo = [s];
      seen[s] = true;
      while (todo.length) {
        const i = todo.pop(), r = Math.floor(i / n), c = i % n;
        const ways = [[r > 0, 'e-top', i - n], [r < n - 1, 'e-bottom', i + n], [c > 0, 'e-left', i - 1], [c < n - 1, 'e-right', i + 1]];
        for (const [ok, edge, j] of ways) if (ok && !el[i].classList.contains(edge) && !seen[j]) { seen[j] = true; part.push(j); todo.push(j); }
      }
      out.push(part.sort((a, b) => a - b));
    }
    return out;
  }
  /** Does the board on screen keep every rule? Written here from scratch from what's drawn. */
  function fits() {
    const n = size(), g = digits(), text = clues();
    if (g.some((v) => !(v >= 1 && v <= n))) return false;
    for (let k = 0; k < n; k++) {
      const row = new Set(), col = new Set();
      for (let j = 0; j < n; j++) { row.add(g[k * n + j]); col.add(g[j * n + k]); }
      if (row.size !== n || col.size !== n) return false;
    }
    return drawnCages().every((cells) => {
      const m = /^(\d+)([+−×÷]?)$/.exec(text[cells[0]]);
      if (!m) return true;
      const want = +m[1], ds = cells.map((i) => g[i]);
      const sum = ds.reduce((a, b) => a + b, 0), prod = ds.reduce((a, b) => a * b, 1), hi = Math.max(...ds), lo = Math.min(...ds);
      if (ds.length === 1) return ds[0] === want;
      return { '+': sum === want, '×': prod === want, '−': hi - lo === want, '÷': hi === lo * want }[m[2]];
    });
  }

  /* ------------------------------------------------------------------ */

  await t.load(null);

  await section('First visit', async () => {
    eq('a 6 × 6 board', squares().length, 36);
    eq('every square its own cage', drawnCages().length, 36);
    check('6 is the size picked', $('#sizes [data-size="6"]').getAttribute('aria-checked') === 'true');
    check('taps draw cages', $('#modes [data-mode="draw"]').getAttribute('aria-checked') === 'true' && !$('#draw').hidden && $('#clue').hidden);
    eq('the bar waits', bar(), 'waiting');
    check('Undo and Clear have nothing to do yet', $('#undo').disabled && $('#clear').disabled);
    check('Solve waits for a puzzle too', $('#solve').disabled);
    t.buttons('every square is a button with a name', squares());
    t.buttons('and every operation', $$('#ops button'));
    t.fitsPhone();
  });

  await section('Drawing cages', async () => {
    await t.click($('#sizes [data-size="3"]'));
    await t.click(squares()[0]);
    await t.click(squares()[1]);
    eq('tap a square, then its neighbor: a cage of two', drawnCages()[0], [0, 1]);
    check('the cage being drawn is lit', squares()[0].classList.contains('is-lit') && squares()[1].classList.contains('is-lit'));
    await t.click(squares()[8]);
    eq('a square that isn\'t next to it starts a new cage', drawnCages().length, 8);
    await t.click(squares()[5]);
    eq('which grows the same way', drawnCages().find((c) => c.includes(8)), [5, 8]);
    await t.click(squares()[8]);
    eq('a tap on one of its squares takes it out again', drawnCages().find((c) => c.includes(5)), [5]);
    await t.click($('#undo'));
    await t.click($('#new-cage'));
    await t.click(squares()[2]);
    await t.click(squares()[5]);
    eq('New cage: the next tap starts fresh, even next door', drawnCages().find((c) => c.includes(2)), [2, 5]);
    // Rows: [0 0 2] [3 4 2] [6 7 8]: finish with cages 3-6, 4-7 and 8 alone.
    await t.click($('#new-cage'));
    await t.click(squares()[3]); await t.click(squares()[6]);
    await t.click($('#new-cage'));
    await t.click(squares()[4]); await t.click(squares()[7]);
    eq('five cages in all', drawnCages().map((c) => c.join('')).sort(), ['01', '25', '36', '47', '8']);
  });

  await section('Clues', async () => {
    await mode('clues');
    check('clue mode shows the clue fields', !$('#clue').hidden && $('#draw').hidden);
    // Answer: 1 2 3 / 2 3 1 / 3 1 2.
    await t.click(squares()[0]); await t.type($('#target'), '3'); await op('+');
    eq('the clue shows in the cage\'s first square', clues()[0], '3+');
    await t.click(squares()[2]); await t.type($('#target'), '3'); await op('*');
    check('− and ÷ are on for a cage of two', !$('#ops [data-op="-"]').disabled);
    await t.click(squares()[3]); await t.type($('#target'), '1'); await op('-');
    await t.click(squares()[4]); await t.type($('#target'), '3'); await op('*');
    await t.click(squares()[8]);
    check('a cage of one has no operations', $('#ops').hidden);
    await t.type($('#target'), '2');
    eq('every clue shows', clues().filter(Boolean), ['3+', '3×', '1−', '3×', '2']);
    await solve();
    eq('Solve: 1 2 3 / 2 3 1 / 3 1 2', [bar(), digits().join('')], ['is-done', '123231312']);
    check('keeping every rule', fits());
    check('with one answer, it says nothing more', $('#note').hidden);
  });

  await section('Wrong clues', async () => {
    await t.click(squares()[8]);
    await t.type($('#target'), '7');
    check('a target too big for the board turns red', squares()[8].classList.contains('is-error') && $('#target').classList.contains('is-invalid'));
    await solve();
    eq('and has no answer', bar(), 'is-error');
    await t.click($('#undo'));
    check('Undo takes it back', !squares()[8].classList.contains('is-error'));
    await t.click(squares()[0]);
    await op('');
    await t.type($('#target'), '2');
    await solve();
    eq('Any: 2 can be 1 × 2 or 2 ÷ 1, and either way it fits', bar(), 'is-done');
  });

  await section('Missing clues', async () => {
    await t.load(null);
    await solve();
    eq('a board with no clues still fills in', bar(), 'is-done');
    check('and says so', !$('#note').hidden && /no clue/.test($('#note').textContent), $('#note').textContent);
  });

  await section('Random puzzles', async () => {
    for (const n of [3, 5, 7, 9]) {
      await t.load(null);
      await t.click($(`#sizes [data-size="${n}"]`));
      await t.click($('#random'));
      check(`${n} × ${n}: a puzzle with its cages`, size() === n && drawnCages().length < n * n && clues().some(Boolean));
      await solve();
      check(`${n} × ${n}: solved, keeping every rule, with one answer`, bar() === 'is-done' && fits() && $('#note').hidden);
    }
    t.fitsPhone('a 9 × 9 still fits a phone');
    const first = clues().join();
    await t.click($('#random'));
    check('another tap, another puzzle', clues().join() !== first);
  });

  await section('Running out of time', async () => {
    await t.load(null);
    await t.click($('#random'));
    // A solver that stops on its time limit, with or without an answer by then.
    const S = t.win.KenKenSolver, real = S.solveAll;
    try {
      S.solveAll = () => Object.assign([], { gaveUp: true });
      await solve();
      check('out of time with nothing: red, and it says it stopped', bar() === 'is-error' && /taking too long/.test($('#note').textContent), $('#note').textContent);
      S.solveAll = (...args) => Object.assign([real(...args)[0]], { gaveUp: true });
      await solve();
      check('out of time after one answer: shown, without claiming there are more', bar() === 'is-done' && !/more than one/i.test($('#note').textContent) && /ran out of time/.test($('#note').textContent), $('#note').textContent);
    } finally { S.solveAll = real; }
  });

  await section('Saving', async () => {
    await t.load(null);
    await t.click($('#random'));
    await solve();
    const before = digits().join();
    await t.load();
    await settled();
    eq('a solved puzzle is solved again after a reload', [bar(), digits().join()], ['is-done', before]);
    check('still in clue mode', !$('#clue').hidden);
    await t.load('{oops');
    eq('a broken save starts fresh', [size(), drawnCages().length], [6, 36]);
    await t.load({ state: { size: 4, cage: 'x' }, mode: 'nope' });
    eq('a save with broken cages starts its size fresh', [size(), drawnCages().length, $('#clue').hidden], [4, 16, true]);
    // A saved cage split in two is mended into two cages.
    await t.load({ state: { size: 3, cage: [0, 1, 0, 3, 4, 5, 6, 7, 8], target: [4, 0, 0, 0, 0, 0, 0, 0, 0], op: ['+', '', '', '', '', '', '', '', ''] } });
    check('a split cage in a save becomes two', drawnCages().every((c) => c.length === 1));
  });

  await section('Quick taps', async () => {
    await t.load(null);
    await t.click($('#random'));
    for (let i = 0; i < 4; i++) t.click($('#solve'), 0);
    await t.click($('#random'), 0);
    await t.click($('#solve'), 0);
    await settled();
    check('the answer shown is for the puzzle shown', bar() === 'is-done' && fits());
  });

  await section('A big screen', async () => {
    await t.wide(1440, async () => {
      const b = $('#board').getBoundingClientRect(), p = $('#modes').getBoundingClientRect();
      check('the controls sit beside the board', p.left > b.right, `${b.right} ${p.left}`);
    });
  });
});
