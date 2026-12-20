'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls. */
const KEY = 'hardest-wordle';
HLSmoke.run({ key: KEY, note: "The answers have their own suite: node tests/rules.test.js." }, async (t) => {
  const { check, section, tick, $, $$ } = t;
  const frame = t.frame;
  let win, doc;

  async function load(saved) {
    await t.load(saved);
    ({ win, doc } = t);
    await tick(30);
  }

  const app = () => win.HardestWordleApp;
  const HW = () => win.HardestWordle;
  const rows = () => app().game.rows;
  const click = node => node.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  const key = k => doc.body.dispatchEvent(new win.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  const tap = k => click($(`.key[data-key="${k}"]`));
  async function guess(word) {
    for (const ch of word) tap(ch);
    tap('enter');
    await tick(20);
  }
  const fitting = () => HW().candidates(app().game.pool, rows());
  const save = (game, extra = {}) => ({ game, next: { pool: game.pool || 'wordle', hard: !!game.hard }, best: {}, ...extra });

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('First visit', async () => {
    check('guess 1, nothing on the board', $('#status').textContent === 'Guess 1' && rows().length === 0);
    check('six rows of five, like Wordle', $$('#board .row').length === 6 && $$('#board .hl-tile').length === 30);
    check('a QWERTY keyboard with Enter and erase', $$('.key').length === 28 && $$('.keys')[0].textContent.trim().startsWith('Q'));
    check('says how to start', /five-letter word/.test($('#hint').textContent));
    check('the count of words that fit', /Wordsthatfit[\d,]+/.test($('#facts').textContent.replace(/\s/g, '')), $('#facts').textContent);
    check('nothing to give up yet', $('#give-up').disabled && $('#again').hidden);
    check('Enter waits for five letters', $('.key[data-key="enter"]').disabled);
  });

  await section('Making a guess', async () => {
    tap('c'); tap('r'); tap('a');
    check('the keys fill the row', app().typed === 'cra' && $('#board .row.is-typing').textContent === 'CRA');
    tap('back');
    check('erase takes one off', app().typed === 'cr');
    key('a'); key('t'); key('e');
    check('typing works too', app().typed === 'crate' && !$('.key[data-key="enter"]').disabled);
    check('no sixth letter', ($('.key[data-key="q"]').disabled) && (key('q'), app().typed === 'crate'));
    key('Enter');
    await tick(20);
    check('Enter submits it', rows().length === 1 && rows()[0].word === 'crate' && app().typed === '');
    check('the opening answer gives nothing away: all gray', rows()[0].colors === '-----', rows()[0].colors);
    check('the row shows it', $$('#board .row')[0].querySelectorAll('.hl-tile.is-absent').length === 5);
    check('and says it in words', $$('#board .row')[0].getAttribute('aria-label') === 'Guess 1: CRATE, gray gray gray gray gray');
    check('the keyboard fades the letters that are out', ['c', 'r', 'a', 't', 'e'].every(k => $(`.key[data-key="${k}"]`).classList.contains('is-absent')));
    check('the count drops, and fits the rules', app().left === fitting().length && app().left > 50, app().left);
    check('guess 2', $('#status').textContent === 'Guess 2');
  });

  await section('Bad words', async () => {
    for (const ch of 'pinkz') key(ch);
    key('Enter');
    await tick(20);
    check('not in the list: turned down', rows().length === 1 && $('#hint').textContent === "That's not in the word list." && $('#hint').classList.contains('is-problem'));
    check('the letters stay to fix', app().typed === 'pinkz');
    key('Backspace');
    check('the message goes once you type', $('#hint').textContent === '' && app().typed === 'pink');
    key('y'); key('Enter');
    await tick(20);
    check('a real word goes in', rows().length === 2 && rows()[1].word === 'pinky');
  });

  await section('Saved', async () => {
    const before = JSON.stringify(rows());
    await load();
    check('a reload keeps the game', JSON.stringify(rows()) === before && $$('#board .row')[1].textContent === 'PINKY');
    check('and the count', app().left === fitting().length);
    await load('{"game": broken');
    check('a broken save starts fresh', rows().length === 0 && $('#status').textContent === 'Guess 1');
    await load(save({ rows: [{ word: 'crate', colors: '-----' }, { word: 'crate', colors: 'ggggg' }] }));
    check('rows that contradict each other are cut off', rows().length === 1);
  });

  await section('Winning', async () => {
    await load(null);
    let n = 0;
    while (!app().game.over && n < 30) {
      const left = fitting();
      const before = left.length;
      await guess(left[0]);
      n++;
      if (!app().game.over) check(`guess ${n}: no win while ${before} words fit`, before > 1);
    }
    check('it gives in once one word is left', app().game.over === 'won' && rows()[rows().length - 1].colors === 'ggggg');
    check('says so', $('#over-title').textContent === `Solved in ${n} guesses` && !$('#over').hidden, $('#over-title').textContent);
    check('a best score is kept', app().best.wordle === n && /best yet/.test($('#over-text').textContent));
    check('the keyboard goes, Play again comes', $('#keyboard').hidden && !$('#again').hidden && $('#give-up').hidden);
    click($('#again'));
    check('Play again starts over', rows().length === 0 && !app().game.over && !$('#keyboard').hidden);
    check('and the best shows', /Best\s*\d/.test($('#facts').textContent));
  });

  await section('Giving up', async () => {
    await guess('sloth');
    click($('#give-up'));
    check('the first tap asks again', !app().game.over && /Tap again/.test($('#give-up').textContent));
    click($('#give-up'));
    const secret = app().game.secret;
    check('the second tap shows a word', app().game.over === 'gave-up' && /^[a-z]{5}$/.test(secret), secret);
    check('one that fits every color', HW().candidates(app().game.pool, rows()).includes(secret));
    check('in the panel', $('#over-title').textContent === `The word was ${secret.toUpperCase()}`);
  });

  await section('New game settings', async () => {
    $('#setup').open = true;
    click($('#pool [role="radio"]:nth-child(2)'));
    $('#hard').checked = true;
    $('#hard').dispatchEvent(new win.Event('change', { bubbles: true }));
    check('the settings wait for a new game', app().game.pool === 'wordle' && /14,855/.test($('#pool-hint').textContent));
    click($('#new'));
    check('a finished game starts over at once', rows().length === 0 && app().game.pool === 'any' && app().game.hard);
    check('hard mode shows', /ModeHard/.test($('#facts').textContent.replace(/\s/g, '')));
    await guess('crate');
    const c = rows()[0].colors;
    check('any word: more words fit', app().left > 1000, app().left);
    // A guess that ignores a shown letter is turned down in hard mode.
    if (c !== '-----') {
      await guess('fuzzy');
      check('hard mode turns down a guess that ignores the colors', rows().length === 1 && /must/.test($('#hint').textContent));
    } else check('hard mode: all gray leaves any guess open', HW().problem('fuzzy', rows(), true) === '');
    for (let i = 0; i < 5; i++) key('Backspace');
    $('#setup').open = true;
    click($('#new'));
    check('mid-game, New game asks first', rows().length === 1 && /Tap again/.test($('#new').textContent));
    click($('#new'));
    check('and then starts over', rows().length === 0);
  });

  await section('Quick taps', async () => {
    await load(null);
    for (let i = 0; i < 12; i++) tap('o');
    check('extra letters are ignored', app().typed === 'ooooo');
    for (let i = 0; i < 9; i++) tap('back');
    check('extra erases too', app().typed === '');
    for (const ch of 'crate') tap(ch);
    tap('enter'); tap('enter'); tap('enter');
    await tick(20);
    check('one guess per Enter', rows().length === 1);
  });

  await section('Fits a phone', async () => {
    await load(save({ rows: [{ word: 'crate', colors: '-----' }, { word: 'sloth', colors: '-----' }] }));
    check('nothing scrolls sideways', doc.documentElement.scrollWidth <= doc.documentElement.clientWidth);
    const kb = $('#keyboard').getBoundingClientRect();
    check('the keyboard fits the width', kb.left >= 0 && kb.right <= doc.documentElement.clientWidth, `${kb.left} ${kb.right}`);
    const board = $('#board').getBoundingClientRect();
    check('the keyboard is under the board', kb.top > board.bottom);
  });

  await section('A big screen', async () => {
    frame.style.width = '1440px';
    await tick(100);
    const board = $('#board').getBoundingClientRect(), kb = $('#keyboard').getBoundingClientRect();
    check('the keyboard sits beside the board', kb.left > board.right, `${kb.left} ${board.right}`);
    frame.style.width = '';
  });
});
