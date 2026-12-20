'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The grid saved in this browser is put back when the run ends. */
HLSmoke.run({ key: 'pathfinder', note: 'The solver and the puzzle list have their own suite: node tests/solver.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  /** Reload the page: with nothing saved when called bare, or as t.load takes it (undefined keeps the save). */
  async function load(...saved) {
    await t.load(saved.length ? saved[0] : null);
    ({ win, doc } = t);
  }

  const squares = () => $$('.grid input');
  const values = () => squares().map((i) => i.value);
  const solvedOnes = () => squares().filter((i) => i.classList.contains('solved')).length;
  const bar = () => $('.hl-status-bar').className.replace('hl-status-bar', '').trim() || 'waiting';
  // How the shared bar is drawn: its height and color, and a token's color to compare it with.
  const drawn = async () => { await new Promise((r) => setTimeout(r, 300)); const s = getComputedStyle($('.hl-status-bar')); return [s.height, s.backgroundColor]; }; // after its 140ms color fade
  const shade = (token) => { const d = $('.hl-status-bar').ownerDocument, i = d.createElement('i'); i.style.background = `var(${token})`; d.body.append(i); const c = getComputedStyle(i).backgroundColor; i.remove(); return c; };
  async function complete() {
    await t.click($('.button'));
    await until(() => bar() !== 'is-busy', { max: 10000 });
  }
  async function type(i, text) {
    const el = squares()[i];
    el.focus();
    el.value = text;
    el.dispatchEvent(new win.InputEvent('input', { bubbles: true, data: text }));
    await tick(5);
  }
  async function enter(clues) {
    for (let i = 0; i < 36; i++) await type(i, clues[i] ? String(clues[i]) : '');
  }
  /** 1 to 36 once each, every number next to the one before it. */
  function isPath(v = values().map(Number)) {
    if ([...v].sort((a, b) => a - b).join() !== Array.from({ length: 36 }, (_, i) => i + 1).join()) return false;
    for (let n = 1; n < 36; n++) {
      const a = v.indexOf(n), b = v.indexOf(n + 1);
      if (Math.abs(Math.floor(a / 6) - Math.floor(b / 6)) + Math.abs((a % 6) - (b % 6)) !== 1) return false;
    }
    return true;
  }
  const keeps = (clues) => clues.every((c, i) => !c || values()[i] === String(c));
  // A snake through the rows, and a few of its numbers as clues.
  const SNAKE = Array.from({ length: 36 }, (_, i) => { const r = Math.floor(i / 6), c = i % 6; return r * 6 + (r % 2 ? 6 - c : c + 1); });
  const CLUES = SNAKE.map((n) => ([1, 9, 14, 22, 30, 36].includes(n) ? n : 0));

  /* ------------------------------------------------------------------ */

  await load();

  await section('First visit', async () => {
    eq('a 6 × 6 grid of empty squares', [squares().length, values().every((v) => v === '')], [36, true]);
    check('each one takes numbers', squares().every((i) => i.type === 'number' && i.inputMode === 'numeric'));
    await complete();
    eq('Complete does nothing with no clues', [bar(), values().every((v) => v === '')], ['waiting', true]);
    t.fitsPhone();
  });

  await section('Completing a grid', async () => {
    await enter(CLUES);
    await complete();
    eq('the bar turns green', bar(), 'is-done');
    eq('the shared status bar draws it: a 6px green bar', await drawn(), ['6px', shade('--hl-success')]);
    check('the grid fills with a path from 1 to 36', isPath());
    check('keeping every clue', keeps(CLUES));
    eq('the numbers it found are marked, the clues aren\'t', solvedOnes(), 30);
    await type(squares().findIndex((i) => i.classList.contains('solved')), '5');
    eq('changing a found number unmarks it', solvedOnes(), 29);
  });

  await section('Changing a clue and completing again', async () => {
    await load();
    await enter(CLUES);
    await complete();
    // The same squares, numbered from the other end: the old answer no longer fits.
    const reversed = CLUES.map((c) => (c ? 37 - c : 0));
    for (let i = 0; i < 36; i++) if (reversed[i]) await type(i, String(reversed[i]));
    await complete();
    check('it keeps the new clues', keeps(reversed));
    check('the numbers it found last time don\'t count as clues', bar() === 'is-done' && isPath(), values().join());
  });

  await section('Clues that can\'t work', async () => {
    const cases = [
      ['two of the same number', { 0: 5, 20: 5 }],
      ['a number above 36', { 0: 40 }],
      ['1 and 3 too far apart', { 0: 1, 35: 3 }],
      ['1 and 2 not touching', { 0: 1, 2: 2 }],
    ];
    for (const [label, clues] of cases) {
      await load();
      for (const [i, v] of Object.entries(clues)) await type(Number(i), String(v));
      await complete();
      check(`${label}: the bar turns red`, bar() === 'is-error' && solvedOnes() === 0, bar());
    }
  });

  await section('Random puzzles', async () => {
    await load();
    const seen = [];
    for (let i = 0; i < 3; i++) {
      await t.click($('#random'));
      const clues = values().map((v) => Number(v) || 0);
      check(`puzzle ${i + 1}: some clues, the rest blank, the bar reset`, clues.filter(Boolean).length >= 5 && clues.includes(0) && bar() === 'waiting');
      seen.push(clues.join());
      await complete();
      check(`puzzle ${i + 1}: completes to a path keeping its clues`, bar() === 'is-done' && isPath() && keeps(clues));
    }
    check('never the same one twice in a row', seen.every((s, i) => !i || s !== seen[i - 1]));
    t.fitsPhone();
  });

  await section('Clearing the grid', async () => {
    await load();
    check('Clear is off with nothing to clear', $('#clear').disabled);
    eq('each square says where it is', [squares()[0].getAttribute('aria-label'), squares()[35].getAttribute('aria-label')], ['Row 1, column 1', 'Row 6, column 6']);
    await type(3, '7');
    check('typing a number turns Clear on', !$('#clear').disabled);
    await enter(CLUES);
    await complete();
    eq('it says so for screen readers', $('#said').textContent, 'Solved.');
    t.buttons('Complete and Clear are real buttons', [$('.button'), $('#clear')]);
    await t.click($('#clear'));
    eq('Clear empties every square and resets the bar', [values().every((v) => v === ''), solvedOnes(), bar(), $('#said').textContent], [true, 0, 'waiting', '']);
    check('and turns itself off', $('#clear').disabled);
    await type(0, '1');
    await type(2, '2');
    await complete();
    eq('a red bar says why', $('#said').textContent, 'No path fits these numbers.');
    t.fitsPhone();
  });

  await section('Undo', async () => {
    await load();
    check('Undo waits for a change', $('#undo').disabled);
    await type(0, '1');
    await type(0, '12');
    await type(7, '5');
    await t.click($('#undo'));
    eq('Undo takes back the last square typed in', [values()[0], values()[7]], ['12', '']);
    await t.click($('#undo'));
    eq('typing 12 in one go is one step', values()[0], '');
    check('then there\'s nothing left to undo', $('#undo').disabled);
    await type(0, '3');
    squares()[0].dispatchEvent(new win.FocusEvent('focusout', { bubbles: true })); // moving on, as a blur does
    await type(0, '4');
    await t.click($('#undo'));
    eq('coming back to a square is a new step', values()[0], '3');
    await t.click($('#random'));
    await complete();
    await t.click($('#undo'));
    eq('Undo takes back a random puzzle, answer and all', [values().filter(Boolean), solvedOnes(), bar()], [['3'], 0, 'waiting']);
    await t.click($('#clear'));
    await t.click($('#undo'));
    eq('and a Clear', values()[0], '3');
    t.buttons('Undo is a real button', [$('#undo')]);
  });

  await section('Saving', async () => {
    await load();
    await enter(CLUES);
    await load(undefined);
    check('the clues come back after a reload', keeps(CLUES) && solvedOnes() === 0 && bar() === 'waiting');
    check('with Undo', !$('#undo').disabled);
    await complete();
    const answer = values().join();
    await load(undefined);
    await until(() => bar() !== 'is-busy' && bar() !== 'waiting', { max: 10000 });
    eq('a completed grid is completed again after a reload', [bar(), values().join(), solvedOnes()], ['is-done', answer, 30]);
    await type(squares().findIndex((i) => i.classList.contains('solved')), '');
    await load(undefined);
    check('once a clue changes, a reload shows just the clues', keeps(CLUES) && solvedOnes() === 0 && bar() === 'waiting');
    await t.click($('#clear'));
    await load(undefined);
    check('a cleared grid stays clear, with its Undo', values().every((v) => v === '') && !$('#undo').disabled);
    await load('{oops');
    check('a broken save starts with an empty grid', values().every((v) => v === '') && $('#undo').disabled && bar() === 'waiting');
    await load({ state: { cells: [1, 2, 'x'], solved: true }, history: 'none' });
    check('a strange save starts empty too', values().every((v) => v === '') && $('#undo').disabled && bar() === 'waiting');
  });

  await section('A big screen', async () => {
    await t.wide(1440, async () => {
      const g = $('.grid').getBoundingClientRect();
      check('the grid is square', Math.abs(g.width - g.height) < 3, `${g.width} × ${g.height}`);
      check('and in the middle', Math.abs((g.left + g.right) / 2 - 720) < 40, `${g.left} ${g.right}`);
    });
  });
});
