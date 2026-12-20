'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls. */
const KEY = 'hardest-mastermind';
HLSmoke.run({ key: KEY, note: "The answers have their own suite: node tests/rules.test.js." }, async (t) => {
  const { check, section, tick, $, $$ } = t;
  const frame = t.frame;
  let win, doc;

  async function load(saved) {
    await t.load(saved);
    ({ win, doc } = t);
    await tick(30);
  }

  const app = () => win.HardestMastermindApp;
  const HM = () => win.HardestMastermind;
  const rows = () => app().game.rows;
  const click = node => node.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  const key = k => doc.body.dispatchEvent(new win.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  const color = d => $(`.swatch[data-color="${d}"]`);
  async function guess(code) {
    for (const d of code) click(color(d));
    click($('#check'));
    await tick(20);
  }
  const fitting = () => HM().candidates(rows());

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('First visit', async () => {
    check('guess 1, an empty board', $('#status').textContent === 'Guess 1' && rows().length === 0);
    check('six rows of four holes', $$('#board .row').length === 6 && $$('#board .peg.hole').length === 24);
    check('six colors to pick', $$('.swatch').length === 6 && $$('.swatch')[0].getAttribute('aria-label') === 'Red (1)');
    check('all 1,296 codes fit', /Codesthatfit1,296/.test($('#facts').textContent.replace(/\s/g, '')), $('#facts').textContent);
    check('no setup to do', !$('details') && !$('select') && !$('#tab-setup'));
    check('says how to start', /4 colors/.test($('#hint').textContent));
    check('nothing to check, erase or give up yet', $('#check').disabled && $('#erase').disabled && $('#give-up').disabled);
  });

  await section('Making a guess', async () => {
    click(color(1)); click(color(1)); click(color(2));
    check('the colors fill the row', app().typed === '112' && $('#board .row.is-typing').querySelectorAll('.peg.c1').length === 2);
    click($('#erase'));
    check('erase takes one off', app().typed === '11');
    key('2'); key('2');
    check('typing 1 to 6 works too', app().typed === '1122' && !$('#check').disabled);
    check('no fifth peg', color(3).disabled && (key('3'), app().typed === '1122'));
    key('Enter');
    await tick(20);
    check('Enter checks it', rows().length === 1 && rows()[0].code === '1122' && app().typed === '');
    check('the opening answer gives nothing away: no pins', rows()[0].red === 0 && rows()[0].white === 0);
    check('the row says it in words', $$('#board .row')[0].getAttribute('aria-label') === 'Guess 1: red, red, blue, blue; 0 red, 0 white');
    check('256 codes still fit', app().left === 256 && app().left === fitting().length);
    await guess('3344');
    const r = rows()[1];
    check('the pins show', $$('#board .row')[1].querySelectorAll('.pin--red').length === r.red && $$('#board .row')[1].querySelectorAll('.pin--white').length === r.white);
    check('every answer fits a real code', fitting().length > 0 && fitting().length === app().left);
  });

  await section('Saved', async () => {
    const before = JSON.stringify(rows());
    await load();
    check('a reload keeps the game', JSON.stringify(rows()) === before && app().left === fitting().length);
    await load('{"game": broken');
    check('a broken save starts fresh', rows().length === 0 && $('#status').textContent === 'Guess 1');
    await load({ game: { rows: [{ code: '1122', red: 0, white: 0 }, { code: '1122', red: 4, white: 0 }] } });
    check('rows that contradict each other are cut off', rows().length === 1);
  });

  await section('Winning', async () => {
    await load(null);
    let n = 0;
    while (!app().game.over && n < 20) {
      const before = fitting().length;
      await guess(fitting()[0]);
      n++;
      if (!app().game.over) check(`guess ${n}: no win while ${before} codes fit`, before > 1);
    }
    check('it gives in once one code is left', app().game.over === 'won' && rows()[rows().length - 1].red === 4);
    check('says so', $('#over-title').textContent === `Cracked in ${n} guesses` && !$('#over').hidden, $('#over-title').textContent);
    check('the winning row is marked', $$('#board .row.is-won').length === 1);
    check('the colors go, Play again comes', $('#entry').hidden && !$('#again').hidden && $('#give-up').hidden);
    click($('#again'));
    check('Play again starts over', rows().length === 0 && !app().game.over && !$('#entry').hidden && app().left === 1296);
  });

  await section('Giving up', async () => {
    await guess('1234');
    click($('#give-up'));
    check('the first tap asks again', !app().game.over && /Tap again/.test($('#give-up').textContent));
    click($('#give-up'));
    const secret = app().game.secret;
    check('the second tap shows a code', app().game.over === 'gave-up' && /^[1-6]{4}$/.test(secret), secret);
    check('one that fits every answer', fitting().includes(secret));
    check('drawn in the panel', $('#over-title').querySelectorAll('.peg').length === 4);
  });

  await section('Quick taps', async () => {
    await load(null);
    for (let i = 0; i < 9; i++) click(color(5));
    check('extra pegs are ignored', app().typed === '5555');
    for (let i = 0; i < 7; i++) click($('#erase'));
    check('extra erases too', app().typed === '');
    for (const d of '1122') click(color(d));
    click($('#check')); click($('#check')); click($('#check'));
    await tick(20);
    check('one guess per Check', rows().length === 1);
  });

  await section('Fits a phone', async () => {
    await load({ game: { rows: [{ code: '1122', red: 0, white: 0 }, { code: '3344', red: 0, white: 1 }] } });
    check('nothing scrolls sideways', doc.documentElement.scrollWidth <= doc.documentElement.clientWidth);
    const board = $('#board').getBoundingClientRect(), pal = $('#palette').getBoundingClientRect();
    check('the colors fit the width', pal.left >= 0 && pal.right <= doc.documentElement.clientWidth, `${pal.left} ${pal.right}`);
    check('the colors are under the board', pal.top > board.bottom);
  });

  await section('A big screen', async () => {
    frame.style.width = '1440px';
    await tick(100);
    const board = $('#board').getBoundingClientRect(), pal = $('#palette').getBoundingClientRect();
    check('the colors sit beside the board', pal.left > board.right, `${pal.left} ${pal.right}`);
    frame.style.width = '';
  });
});
