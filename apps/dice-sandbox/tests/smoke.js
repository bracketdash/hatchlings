'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The tray saved in this browser is put back when the run ends. */
HLSmoke.run({ key: 'dicesandbox', note: "The dice come from logic/dice.js, which has its own checks in tests/logic/helpers.test.js." }, async (t) => {
  const { check, eq, section, tick, $, $$ } = t;
  let win, doc;
  /** Reload the page: with nothing saved when called bare, or as t.load takes it (undefined keeps the save). */
  async function load(...saved) {
    await t.load(saved.length ? saved[0] : null);
    ({ win, doc } = t);
  }

  const rows = () => $$('.row');
  const row = (color) => $(`.row.${color}`);
  const dice = (color) => [...row(color).querySelectorAll('.dice > div')];
  const face = (die) => Number(die.querySelector('span').textContent);
  const hidden = (die, control) => die.querySelector('.' + control).classList.contains('hidden');
  /** Roll a die of `color`, making it land on `value` (Math.random is the page's own). */
  async function roll(color, value) {
    const real = win.Math.random;
    if (value) win.Math.random = () => (value - 0.5) / 6;
    try {
      await t.click(row(color).querySelector('.add-button'));
    } finally {
      win.Math.random = real;
    }
  }
  const press = (die, control) => t.click(die.querySelector('.' + control));

  /* ------------------------------------------------------------------ */

  await load();

  await section('First visit', async () => {
    eq('four colors of dice', rows().map((r) => r.className.replace('row ', '')), ['yellow', 'blue', 'pink', 'black']);
    check('no dice yet', $$('.dice > div').length === 0);
    check('each row has a + to roll, drawn, not typed', rows().every((r) => r.querySelector('.add-button svg path') && r.querySelector('.add-button').textContent.trim() === ''));
    t.fitsPhone();
  });

  await section('Rolling', async () => {
    await roll('yellow', 4);
    eq('a tap on + rolls a die in that row', dice('yellow').map(face), [4]);
    check('and only that row', dice('blue').length === 0 && dice('pink').length === 0 && dice('black').length === 0);
    check('a 4 can go up or down', !hidden(dice('yellow')[0], 'increase') && !hidden(dice('yellow')[0], 'decrease'));
    await roll('yellow', 6);
    check('a 6 can only go down', hidden(dice('yellow')[1], 'increase') && !hidden(dice('yellow')[1], 'decrease'));
    await roll('yellow', 1);
    check('a 1 can only go up', !hidden(dice('yellow')[2], 'increase') && hidden(dice('yellow')[2], 'decrease'));
    eq('new dice go on the end', dice('yellow').map(face), [4, 6, 1]);
    await roll('black');
    const seen = new Set();
    for (let i = 0; i < 120; i++) { await roll('blue'); }
    for (const d of dice('blue')) seen.add(face(d));
    check('real rolls land on 1 to 6', [...seen].every((v) => v >= 1 && v <= 6) && face(dice('black')[0]) >= 1, [...seen].join());
    eq('and every face turns up', seen.size, 6);
    t.fitsPhone('a row of 120 dice still fits a phone');
  });

  await section('Changing a die', async () => {
    await load();
    await roll('pink', 5);
    const die = dice('pink')[0];
    await press(die, 'increase');
    eq('+ adds one', face(die), 6);
    check('at 6 the + goes away', hidden(die, 'increase'));
    await press(die, 'increase');
    eq('and 6 is the most', face(die), 6);
    await press(die, 'decrease');
    eq('− takes one off', face(die), 5);
    check('and brings the + back', !hidden(die, 'increase'));
    for (let i = 0; i < 4; i++) await press(die, 'decrease');
    eq('down to 1', face(die), 1);
    check('at 1 the − goes away', hidden(die, 'decrease'));
    await press(die, 'decrease');
    eq('and 1 is the least', face(die), 1);
    await press(die, 'increase');
    check('going up from 1 brings the − back', face(die) === 2 && !hidden(die, 'decrease'));
    await roll('pink', 3);
    await press(dice('pink')[1], 'increase');
    eq('each die changes on its own', dice('pink').map(face), [2, 4]);
    const symbols = dice('pink')[0].querySelectorAll('button svg');
    check('the die\'s +, × and − are drawn, not typed', symbols.length === 3 && [...dice('pink')[0].querySelectorAll('button')].every((b) => b.textContent.trim() === ''));
    await t.click(dice('pink')[0].querySelector('.increase svg'));
    eq('a tap that lands on the drawn + still counts', face(dice('pink')[0]), 3);
    await t.click(row('pink').querySelector('.add-button svg'));
    eq('so does one on the roll button\'s +', dice('pink').length, 3);
  });

  await section('Removing a die', async () => {
    await load();
    await roll('blue', 2);
    await roll('blue', 3);
    await roll('blue', 5);
    await press(dice('blue')[1], 'remove');
    check('× fades the die out', dice('blue')[1].classList.contains('removing'));
    await tick(450);
    eq('then it\'s gone', dice('blue').map(face), [2, 5]);
    await press(dice('blue')[0], 'remove');
    await roll('blue', 6);
    await tick(450);
    eq('rolling while one fades out doesn\'t bring it back', dice('blue').map(face), [5, 6]);
    check('and the new die still works', (await press(dice('blue')[1], 'decrease'), face(dice('blue')[1]) === 5));
  });

  await section('Undo and Clear', async () => {
    await load();
    check('Undo and Clear wait for a die', $('#undo').disabled && $('#clear').disabled);
    await roll('yellow', 3);
    await roll('pink', 5);
    check('a roll turns them on', !$('#undo').disabled && !$('#clear').disabled);
    await press(dice('yellow')[0], 'increase');
    await t.click($('#undo'));
    eq('Undo takes back a nudge', dice('yellow').map(face), [3]);
    await press(dice('pink')[0], 'remove');
    await t.click($('#undo'));
    eq('and brings back a die taken away', dice('pink').map(face), [5]);
    await press(dice('pink')[0], 'increase');
    check('which still works', face(dice('pink')[0]) === 6 && hidden(dice('pink')[0], 'increase'));
    await t.click($('#undo'));
    await t.click($('#undo'));
    eq('and takes back a roll', [dice('yellow').length, dice('pink').length], [1, 0]);
    await t.click($('#clear'));
    check('Clear empties the tray', $$('.dice > div').length === 0 && $('#clear').disabled);
    await t.click($('#undo'));
    eq('and Undo puts it back', dice('yellow').map(face), [3]);
    await t.click($('#undo'));
    check('Undo turns off with nothing left to take back', $$('.dice > div').length === 0 && $('#undo').disabled);
    t.buttons('Undo and Clear are real buttons', [$('#undo'), $('#clear')]);
    t.fitsPhone();
  });

  await section('Saving', async () => {
    await load();
    await roll('yellow', 2);
    await roll('yellow', 6);
    await roll('black', 1);
    await press(dice('yellow')[0], 'increase');
    await press(dice('black')[0], 'remove');
    await load(undefined);
    eq('the tray comes back after a reload, without the die taken away', [dice('yellow').map(face), dice('black').length], [[3, 6], 0]);
    check('each die goes up and down only as far as its face allows', hidden(dice('yellow')[1], 'increase') && !hidden(dice('yellow')[0], 'decrease'));
    await press(dice('yellow')[1], 'decrease');
    eq('and works as before', dice('yellow').map(face), [3, 5]);
    await t.click($('#undo'));
    await t.click($('#undo'));
    eq('Undo is kept too', [dice('yellow').map(face), dice('black').map(face)], [[3, 6], [1]]);
    await load('{oops');
    check('a broken save starts with an empty tray', $$('.dice > div').length === 0 && $('#undo').disabled);
    await load({ tray: { yellow: [4, 9, 'x', 2.5, 1], blue: 'lots', green: [3] }, history: 'none' });
    eq('a strange save keeps only real dice', [dice('yellow').map(face), $$('.dice > div').length, $('#undo').disabled], [[4, 1], 2, true]);
  });

  await section('Keyboard', async () => {
    await load();
    t.buttons('the four + are buttons with names', $$('.add-button'));
    await roll('yellow', 4);
    t.buttons('and so are a die\'s up, remove and down', dice('yellow')[0].querySelectorAll('.increase, .remove, .decrease'));
  });

  await section('A big screen', async () => {
    await load();
    await roll('yellow', 2);
    await t.wide(1440, async () => {
      const r = row('yellow').getBoundingClientRect(), d = dice('yellow')[0].getBoundingClientRect();
      check('the rows stay in a column in the middle', r.left > 200 && r.right < 1240, `${r.left} to ${r.right}`);
      check('the die sits in its row', d.top >= r.top && d.bottom <= r.bottom + 1);
    });
  });
});
