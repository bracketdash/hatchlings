'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   Wordle Helper saves nothing, so there's no key to put back. */
HLSmoke.run({ note: "The solver has its own suite: node tests/solver.test.js." }, async (t) => {
  const { check, eq, section, tick, $, $$ } = t;
  let win, doc;
  async function load() {
    await t.load(undefined);
    ({ win, doc } = t);
  }

  const rows = () => $$('.row:not(.ai)');
  const boxes = (r) => [...rows()[r].querySelectorAll('.word input')];
  // Letters show in capitals (CSS), whatever case they're stored in.
  const word = (r) => boxes(r).map((i) => i.value || '?').join('').toUpperCase();
  /** A row's colors: g green, y yellow, x gray. */
  const colors = (r) => boxes(r).map((i) => ({ green: 'g', yellow: 'y' })[i.className] || 'x').join('');
  const suggestion = () => $$('.row.ai input').map((i) => i.value).join('').toUpperCase();
  const message = () => ['incomplete', 'unavailable', 'success'].find((m) => !$('#msg-' + m).classList.contains('hidden')) || '';
  const copyOn = () => !$('#btn-copy').classList.contains('disabled');
  const minusOn = () => !$('#btn-minus').classList.contains('disabled');
  const at = () => { const el = doc.activeElement; const r = rows().findIndex((row) => row.contains(el)); return r < 0 ? '-' : `${r}:${boxes(r).indexOf(el)}`; };
  async function press(key, more = {}) {
    doc.activeElement.dispatchEvent(new win.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more }));
    await tick(20);
  }
  async function typeWord(r, text) {
    boxes(r)[0].focus();
    for (const ch of text) await press(ch);
  }
  /** Set a row's colors: g green, y yellow, x gray. */
  async function paint(r, pattern) {
    const cols = [...rows()[r].querySelectorAll('.controls .column')];
    for (let i = 0; i < 5; i++) await t.click(cols[i].querySelector({ g: '.green', y: '.yellow', x: '.gray' }[pattern[i]]));
  }

  /* ------------------------------------------------------------------ */

  await load();

  await section('First visit', async () => {
    check('one empty row of five letters', rows().length === 1 && word(0) === '?????');
    check('the first box is ready to type in', at() === '0:0');
    eq('a first guess is suggested: CRATE', suggestion(), 'CRATE');
    check('Add to guesses is on, Remove row is off', copyOn() && !minusOn());
    t.fitsPhone();
  });

  await section('Typing a guess', async () => {
    await press('c');
    check('a letter goes in as a capital, and moves on', word(0) === 'C????' && at() === '0:1');
    eq('half a guess: the suggestion waits', [message(), suggestion(), copyOn()], ['incomplete', '', false]);
    await press('1');
    await press('!');
    check('only letters go in', word(0) === 'C????' && at() === '0:1');
    for (const ch of 'rate') await press(ch);
    eq('a whole guess, all gray: a suggestion', suggestion(), 'LIONS');
    check('no message under it', message() === '' && copyOn());
    await press('ArrowLeft');
    await press('ArrowLeft');
    eq('arrow keys move', at(), '0:2');
    await press('Backspace');
    check('Backspace clears a letter', word(0) === 'CR?TE' && at() === '0:2', word(0));
    await press('Backspace');
    check('again on an empty box clears the one before', word(0) === 'C??TE' && at() === '0:1', word(0) + ' ' + at());
    await press('r');
    await press('a');
    eq('the guess is whole again', word(0), 'CRATE');
  });

  await section('Colors', async () => {
    await paint(0, 'gxxxx');
    eq('tap green under a letter', colors(0), 'gxxxx');
    eq('green C: a new suggestion', suggestion(), 'CHILD');
    await paint(0, 'xyxxg');
    eq('yellow R, green E', [colors(0), suggestion()], ['xyxxg', 'WORSE']);
    eq('the boxes show their colors', boxes(0).map((b) => b.className), ['', 'yellow', '', '', 'green']);
    await paint(0, 'yyyyy');
    eq('colors no word fits: it says so', [message(), copyOn()], ['unavailable', false]);
    await paint(0, 'ggggg');
    eq('all green: solved', message(), 'success');
  });

  await section('More rows', async () => {
    await load();
    await typeWord(0, 'crate');
    await t.click($('#btn-plus'));
    check('+ adds a row', rows().length === 2 && word(1) === '?????' && minusOn());
    check('and goes to it', at() === '1:0');
    eq('the new row waits to be filled in', message(), 'incomplete');
    await typeWord(1, 'build');
    eq('two all-gray guesses', suggestion(), 'SHOWN');
    await t.click($('#btn-minus'));
    check('− removes the last row', rows().length === 1 && !minusOn() && suggestion() === 'LIONS');
    await t.click($('#btn-minus'));
    eq('but never the first', rows().length, 1);
    await paint(0, 'gxxxx');
    await t.click($('#btn-plus'));
    eq('a new row keeps the green letters', [word(1), colors(1)], ['C????', 'gxxxx']);
    check('in green', boxes(1)[0].className === 'green');
    await t.click($('#btn-minus'));
    await t.click($('#btn-copy'));
    check('Add to guesses puts the suggestion in a new row', rows().length === 2 && word(1) === 'CHILD', word(1));
    await load();
    await t.click($('#btn-copy'));
    eq('on an empty first row it fills that row', [rows().length, word(0)], [1, 'CRATE']);
  });

  await section('Keyboard between rows', async () => {
    await load();
    await typeWord(0, 'crate');
    eq('typing past the last box starts a new row', [rows().length, at()], [1, '0:4']);
    await press('Enter');
    await tick(30);
    check('Enter at the end adds a row', rows().length === 2 && at() === '1:0', at());
    await press('ArrowUp');
    eq('up goes to the row above', at(), '0:0');
    await press('ArrowDown');
    eq('down comes back', at(), '1:0');
    await press('ArrowLeft');
    eq('left from the start goes to the end of the row above', at(), '0:4');
    boxes(1)[0].focus();
    await press('Backspace');
    await tick(30);
    check('Backspace in an empty last row removes it', rows().length === 1, rows().length);
  });

  await section('Typing on a phone', async () => {
    await load();
    const tap = async (i, text) => {
      boxes(0)[i].focus();
      boxes(0)[i].value += text;
      boxes(0)[i].dispatchEvent(new win.InputEvent('input', { bubbles: true, data: text }));
      await tick(10);
    };
    await tap(0, 'c');
    check('a letter from a phone keyboard goes in as a capital and moves on', word(0) === 'C????' && at() === '0:1');
    await tap(1, '7');
    check('a digit is left out', word(0) === 'C????' && at() === '0:1');
    for (const [i, ch] of [[1, 'r'], [2, 'a'], [3, 'n'], [4, 'e']]) await tap(i, ch);
    await paint(0, 'ggggx');
    eq('and the suggestion follows', suggestion(), 'CRANK');
    t.fitsPhone();
  });

  await section('Keyboard', async () => {
    await load();
    const pickers = (r) => [...rows()[r].querySelectorAll('.controls .column > *')];
    t.buttons('every color picker is a button with a name', pickers(0));
    eq('named by letter and color', pickers(0)[4].getAttribute('aria-label'), 'Letter 2: yellow');
    await typeWord(0, 'CRANE');
    await t.click($('#btn-plus'));
    t.buttons('a new guess gets its own', pickers(1));
    await t.click(pickers(0)[0]);
    eq('an earlier guess\'s colors can still be changed', colors(0)[0], 'g');
  });

  await section('A big screen', async () => {
    await t.wide(1440, async () => {
      const panes = $$('.hl-pane').map((p) => p.getBoundingClientRect());
      check('the guesses and the suggestion sit side by side', panes[1].left >= panes[0].right - 1, `${panes[0].right} ${panes[1].left}`);
    });
  });
});
