'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls. */
HLSmoke.run({ key: 'spellingbee', note: 'The rules have their own suite: node tests/bee.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, load, $, $$ } = t;

  const app = () => t.win.SpellingBeeApp;
  const cells = () => $$('#hive .cell');
  const hive = () => cells().map((c) => c.value).join('');
  const words = () => $$('#words li .word').map((w) => w.textContent);
  const view = (name) => $(`#views [data-view="${name}"]`);
  const saved = (letters, more = {}) => ({ cells: [...letters], ...more });
  /** Type one letter into the cell that has focus, as a keyboard does. */
  const typeHere = (letter) => t.type(t.doc.activeElement, letter);

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('First visit', async () => {
    check('seven empty cells, the center one gold', cells().length === 7 && hive() === '' && cells()[0].classList.contains('is-center') && $$('.is-center').length === 1);
    eq('it asks for the letters', $('#waiting').textContent, 'Fill in all seven letters to see the answers.');
    check('no answers yet', $('#solved').hidden);
    t.fitsPhone();
  });

  await section('Typing the letters', async () => {
    cells()[0].focus();
    for (const c of 'tailno') await typeHere(c);
    check('each letter moves on to the next cell', hive() === 'TAILNO' && t.doc.activeElement === cells()[6]);
    check('still waiting with six', !$('#waiting').hidden);
    await typeHere('r');
    await until(() => !$('#solved').hidden);
    check('all seven: the answers appear', !$('#solved').hidden && $('#waiting').hidden);
    const answers = app().answers.filter((a) => a.common);
    eq('one row for each common answer', words().length, answers.length);
    check('the summary counts words, points and pangrams', $('#total').textContent === `${answers.length} words, ${answers.reduce((s, a) => s + a.points, 0)} points, 3 pangrams`, $('#total').textContent);
    check('pangrams come first, marked', $$('#words li')[0].classList.contains('is-best') && $$('#words li')[0].textContent.includes('Pangram'));
    check('rational is there, with 15 points', $$('#words li').some((li) => li.querySelector('.word').textContent === 'rational' && li.textContent.includes('15 points')));
    check('no word without the center T', words().every((w) => w.includes('t')));
    check('rarer words are tucked away', !$('#rare').hidden && !$('#rare').open && /^\d+ rarer words$/.test($('#rare-title').textContent));
    t.fitsPhone();
  });

  await section('Pasting, fixing and bad input', async () => {
    await load(null);
    await t.paste(cells()[3], 'GACLION');
    eq('all seven pasted anywhere fill the hive from the center', hive(), 'GACLION');
    await until(() => words().length > 0);
    check('and the answers follow', words().every((w) => w.includes('g')));
    await t.paste(cells()[4], 'xyz');
    eq('fewer than seven fill from that cell on', hive(), 'GACLXYZ');
    await t.type(cells()[2], '7');
    eq('anything but a letter is ignored', cells()[2].value, '');
    check('and an empty cell puts the answers away', $('#solved').hidden);
    await t.key(cells()[2], 'Backspace');
    check('Backspace in an empty cell goes back one and clears it', t.doc.activeElement === cells()[1] && hive() === 'GLXYZ');
    await t.type(cells()[1], 'a');
    await t.type(cells()[2], 'g');
    check('a letter twice is marked', cells()[0].classList.contains('is-error') && cells()[2].classList.contains('is-error') && cells()[2].getAttribute('aria-invalid') === 'true');
    eq('and explained', $('#waiting').textContent, 'Each letter is in the hive only once.');
    await t.type(cells()[2], 'c');
    check('fixing it clears the marks', !$$('.cell.is-error').length && !$('#solved').hidden);
  });

  await section('Ordering', async () => {
    await load(saved('tailnor'));
    await t.choose($('#sort'), 'az');
    const az = words();
    check('A to Z', az.every((w, i) => !i || az[i - 1] <= w));
    await t.choose($('#sort'), 'length');
    const long = words();
    check('longest first', long.every((w, i) => !i || long[i - 1].length >= w.length));
    eq('and it\'s kept', app().state.sort, 'length');
  });

  await section('Hints', async () => {
    await load(saved('tailnor'));
    await t.click(view('hints'));
    check('the hints show instead of the answers', !$('#hints').hidden && $('#answers').hidden && view('hints').getAttribute('aria-checked') === 'true');
    const common = app().answers.filter((a) => a.common);
    const sum = () => Number($('#grid tfoot td:last-child').textContent);
    eq('the grid adds up to every common word', sum(), common.length);
    const tRow = [...$$('#grid tbody tr')].find((tr) => tr.querySelector('th').textContent === 'T');
    eq('a row for each first letter, counting its words', Number(tRow.lastElementChild.textContent), common.filter((a) => a.word[0] === 't').length);
    eq('two-letter starts add up too', $$('#pairs span').reduce((s, p) => s + Number(p.textContent.split('-')[1]), 0), common.length);
    await t.type($('#found'), 'Rational, TAIL\nnonsense');
    eq('found words come off the counts', sum(), common.length - 2);
    check('and the count says what\'s left', $('#left').textContent.startsWith(`${common.length - 2} words and`) && $('#left').textContent.includes('2 pangrams'), $('#left').textContent);
    await t.type($('#found'), common.map((a) => a.word).join(' '));
    check('all found: done', $('#left').classList.contains('is-done') && $('#left').textContent === 'You found them all!');
    check('and every row is crossed out', $$('#grid tbody tr').every((tr) => tr.classList.contains('is-done')));
    await t.type($('#found'), 'rational');
    await t.click(view('answers'));
    check('found words are crossed off the answers too', $$('#words li.is-found .word').map((w) => w.textContent).join() === 'rational');
  });

  await section('Random puzzle and Clear', async () => {
    await load(null);
    await t.click($('#random'));
    await until(() => hive().length === 7);
    const first = hive();
    check('a random puzzle fills the hive: seven different letters, no S', first.length === 7 && new Set(first).size === 7 && !first.includes('S'));
    const common = app().answers.filter((a) => a.common);
    check('with a pangram and a fair number of words', common.some((a) => a.pangram) && common.length >= 20 && common.length <= 60, common.length);
    await t.click($('#random'));
    check('another one is different', hive() !== first);
    await t.type($('#found'), 'something');
    await t.click($('#random'));
    check('a new random puzzle starts with no words found', $('#found').value === '' && app().state.found === '');
    await t.type($('#found'), 'something');
    await t.click($('#clear'));
    check('Clear empties the hive and the found words', hive() === '' && $('#found').value === '' && t.doc.activeElement === cells()[0]);
  });

  await section('Saving', async () => {
    await load(saved('tailnor', { view: 'hints', found: 'tail' }));
    check('the letters, the view and the found words come back', hive() === 'TAILNOR' && !$('#hints').hidden && $('#found').value === 'tail');
    await load('{ broken');
    check('a broken save starts fresh', hive() === '' && !$('#waiting').hidden);
    await load({ cells: ['T', 9, 'xy'], view: 'nope', sort: 'sideways' });
    check('a bad save is cleaned up', hive() === 'TY' && $('#sort').value === 'best');
  });

  await section('Quick repeated taps', async () => {
    await load(null);
    for (let i = 0; i < 6; i++) $('#random').click();
    await tick(50);
    const letters = hive().toLowerCase();
    check('the answers match the letters showing', app().answers.length > 0 && app().answers.every((a) => a.word.includes(letters[0]) && [...a.word].every((c) => letters.includes(c))));
    for (let i = 0; i < 5; i++) { view('hints').click(); view('answers').click(); }
    await tick(20);
    check('flipping views fast leaves one showing', !$('#answers').hidden && $('#hints').hidden);
  });

  await section('Keyboard', async () => {
    await load(saved('tailnor'));
    t.buttons('the views and tools are named buttons', [view('answers'), view('hints'), $('#random'), $('#clear')]);
    eq('the cells are named', cells().map((c) => c.getAttribute('aria-label')).slice(0, 2), ['Center letter', 'Top letter']);
    eq('only the chosen view is in the Tab order', [view('answers').tabIndex, view('hints').tabIndex], [0, -1]);
    await t.key(view('answers'), 'ArrowRight');
    check('an arrow key moves to the other view', !$('#hints').hidden && t.doc.activeElement === view('hints'));
    await t.key(cells()[2], 'ArrowLeft');
    check('arrow keys move around the hive', t.doc.activeElement === cells()[1]);
    await t.key(cells()[6], 'Enter');
    check('Enter with every cell full leaves the hive', !cells().includes(t.doc.activeElement));
  });

  await section('A big screen', async () => {
    await load(saved('tailnor'));
    await t.wide(1440, async () => {
      const h = $('#hive').getBoundingClientRect(), w = $('#views').getBoundingClientRect();
      check('the answers sit beside the hive', w.left > h.right, `${w.left} ${h.right}`);
      t.fitsPhone('nothing spills past the screen');
    });
  });
});
