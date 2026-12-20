'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   Puzzle Calendar saves nothing, so there's no key to put back. */
HLSmoke.run({ note: 'Every stored solution has its own check: node tests/solutions.test.cjs.' }, async (t) => {
  const { check, eq, section, $, $$ } = t;
  let win, doc;
  async function load() {
    await t.load(undefined);
    ({ win, doc } = t);
  }

  const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const squares = () => $$('.row > button');
  const square = (text) => squares().find((s) => s.textContent.trim() === text);
  /** The squares no piece covers: the date on show. */
  const open = () => squares().filter((s) => !s.classList.contains('covered')).map((s) => s.textContent.trim());
  const showing = () => $('.showing').textContent;
  const layout = () => squares().map((s) => s.dataset.piece || 'O').join('');
  const pretty = (m, d) => `${m[0]}${m.slice(1).toLowerCase()} ${d}`;
  async function tap(text) { await t.click(square(text)); }
  /** Do the pieces make the eight known shapes? Each letter covers one connected patch of 4 to 6 squares. */
  function piecesHold() {
    const rowLengths = [6, 6, 7, 7, 7, 7, 3];
    const at = rowLengths.flatMap((n, r) => Array.from({ length: n }, (_, c) => [r, c]));
    const l = layout();
    const letters = [...new Set(l.replace(/O/g, ''))];
    return letters.length === 8 && letters.every((p) => {
      const mine = at.filter((_, i) => l[i] === p);
      const seen = new Set([0]);
      for (const i of seen) for (const [j, q] of mine.entries()) if (!seen.has(j) && Math.abs(q[0] - mine[i][0]) + Math.abs(q[1] - mine[i][1]) === 1) seen.add(j);
      return mine.length >= 4 && mine.length <= 6 && seen.size === mine.length;
    });
  }

  /* ------------------------------------------------------------------ */

  await load();

  await section('First visit', async () => {
    const now = new win.Date();
    const m = MONTHS[now.getMonth()], d = String(now.getDate());
    eq('43 squares: the months and the days 1 to 31', [squares().length, open().length], [43, 2]);
    eq('opens on today, left showing', open(), [m, d]);
    check('and says which solution this is', new RegExp(`^${pretty(m, d)}: solution 1 of \\d+$`).test(showing()), showing());
    check('eight pieces cover the rest', piecesHold());
    t.fitsPhone();
  });

  await section('Picking a date', async () => {
    await tap('MAR');
    await tap('12');
    eq('tapping a month, then a day, shows that date', open(), ['MAR', '12']);
    check('the line under the board follows', /^Mar 12: solution 1 of \d+$/.test(showing()), showing());
    check('and the pieces lie a new way', piecesHold());
    await tap('31');
    eq('a day the month has', open(), ['MAR', '31']);
    await tap('APR');
    eq('a month too short for the day moves to its last day', open(), ['APR', '30']);
    await tap('31');
    eq('a day the month doesn\'t have is ignored', open(), ['APR', '30']);
    await tap('FEB');
    eq('February goes up to the 29th', open(), ['FEB', '29']);
    await tap('JAN');
    await tap('1');
    eq('January 1', open(), ['JAN', '1']);
    await tap('DEC');
    await tap('25');
    eq('December 25', open(), ['DEC', '25']);
  });

  await section('Flipping through solutions', async () => {
    const total = Number(showing().match(/of (\d+)/)[1]);
    check('a date has more than one solution', total > 1, total);
    const first = layout();
    await t.click($('.next'));
    check('› shows the next one', showing() === `Dec 25: solution 2 of ${total}` && layout() !== first, showing());
    eq('the date stays showing', open(), ['DEC', '25']);
    check('still eight whole pieces', piecesHold());
    await t.click($('.prev'));
    eq('‹ goes back', [showing(), layout()], [`Dec 25: solution 1 of ${total}`, first]);
    await t.click($('.prev'));
    eq('‹ from the first wraps round to the last', showing(), `Dec 25: solution ${total} of ${total}`);
    await t.click($('.next'));
    eq('› from the last wraps to the first', showing(), `Dec 25: solution 1 of ${total}`);
    await t.click($('.next'));
    await tap('26');
    check('a new date starts at its first solution', /^Dec 26: solution 1 of/.test(showing()), showing());
    t.buttons('both arrows are real buttons with names', [$('.prev'), $('.next')]);
    check('their arrows are drawn, not typed, so they sit centered', ['.prev', '.next'].every((s) => $(s).querySelector('svg') && $(s).textContent.trim() === ''));
  });

  await section('Keyboard', async () => {
    await load();
    t.buttons('every square is a button with its month or day', squares());
    eq('the two showing are marked as the date', squares().filter((s) => s.getAttribute('aria-current') === 'date').map((s) => s.textContent.trim()), open());
  });

  await section('A big screen', async () => {
    await t.wide(1440, async () => {
      const b = $('.board').getBoundingClientRect();
      check('the board sits in the middle', Math.abs((b.left + b.right) / 2 - 720) < 40, `${b.left} ${b.right}`);
      const first = squares()[0].getBoundingClientRect();
      check('squares stay square', Math.abs(first.width - first.height) < 2, `${first.width} × ${first.height}`);
    });
  });
});
