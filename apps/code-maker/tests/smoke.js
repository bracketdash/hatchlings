'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls. */
(async () => {
  const frame = document.getElementById('app');
  const out = document.getElementById('results');
  const summary = document.getElementById('summary');
  const KEY = 'codemaker';
  let win, doc, passed = 0, failed = 0;
  const failures = [];

  function check(name, cond, detail = '') {
    const li = document.createElement('li');
    li.className = cond ? 'pass' : 'fail';
    li.textContent = (cond ? '✓ ' : '✗ ') + name + (cond || !detail ? '' : ` (${detail})`);
    out.appendChild(li);
    if (cond) passed++;
    else { failed++; failures.push(name + (detail ? ` (${detail})` : '')); }
  }
  async function section(name, fn) {
    const h = document.createElement('li');
    h.style.listStyle = 'none';
    h.style.marginTop = '8px';
    h.innerHTML = `<b>${name}</b>`;
    out.appendChild(h);
    try { await fn(); } catch (err) { check(`${name}: no errors`, false, err.message); console.error(err); }
  }
  const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));

  /** Wait until the code-maker has answered. */
  async function settle() {
    await tick(10);
    for (let i = 0; i < 400 && win.CodeMakerApp.busy; i++) await tick(25);
    await tick(10);
  }
  async function load(saved) {
    if (saved === null) localStorage.removeItem(KEY);
    else if (typeof saved === 'string') localStorage.setItem(KEY, saved);
    else if (saved) localStorage.setItem(KEY, JSON.stringify(saved));
    await new Promise(res => { frame.onload = res; frame.src = '../index.html?t=' + Date.now(); });
    win = frame.contentWindow;
    doc = win.document;
    await settle();
  }

  const $ = s => doc.querySelector(s);
  const $$ = s => [...doc.querySelectorAll(s)];
  const app = () => win.CodeMakerApp;
  const CB = () => win.CodeBreaker;
  const click = node => node.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  const key = (k) => doc.body.dispatchEvent(new win.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  const digit = d => $(`.key[data-digit="${d}"]`);
  async function guess(text) {
    for (const ch of text) click(digit(ch));
    click($('#submit'));
    await settle();
  }
  const rows = () => app().game.rows;
  const clues = () => [...app().game.kept, ...app().game.rows].map(r => ({ code: r.code.split('').map(Number), bulls: r.bulls, cows: r.cows }));
  const fitting = () => CB().candidates(app().game.config, clues(), { store: 5000 });
  const play = (config, extra = {}) => ({ config, rows: [], kept: [], tab: 'play', ...extra });
  const mid = el => { const r = el.getBoundingClientRect(); return (r.left + r.right) / 2; };

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('Setup', async () => {
    check('starts on the setup tab', !$('#setup').hidden && $('#play').hidden && $('#next').hidden);
    check('classic Mastermind by default', $('#length').textContent === '4' && $('#low').value === '1' && $('#high').value === '6');
    check('counts the codes', $('#possible').textContent === '1,296 possible codes.', $('#possible').textContent);
    click($('#longer'));
    check('a longer code', app().game.config.length === 5 && $('#possible').textContent === '7,776 possible codes.');
    click($('#shorter'));
    $('#secret-repeats').checked = false;
    $('#secret-repeats').dispatchEvent(new win.Event('change', { bubbles: true }));
    $('#guess-repeats').checked = false;
    $('#guess-repeats').dispatchEvent(new win.Event('change', { bubbles: true }));
    check('no repeats: 360 codes', $('#possible').textContent === '360 possible codes.', $('#possible').textContent);
    for (let i = 0; i < 4; i++) click($('#longer'));
    check('7 different digits from 6 is a problem', !$('#problem').hidden && $('#start').disabled && $('#tab-play').disabled);
    for (let i = 0; i < 4; i++) click($('#shorter'));
    check('and back is fine', $('#problem').hidden && !$('#start').disabled);
    click($('#start'));
    check('Start playing opens the play tab', !$('#play').hidden && !$('#next').hidden && app().tab === 'play');
    check('the summary says the setup', $('#summary').textContent === '4 digits from 1 to 6, no repeats; bulls and cows.', $('#summary').textContent);
  });

  await section('Making a guess', async () => {
    await load(play({ length: 4, low: 1, high: 6, secretRepeats: true, guessRepeats: true, feedback: 'both' }));
    check('a key for each digit', $$('.key').map(b => b.textContent).join('') === '123456');
    check('an empty row waits', !$('#placeholder').hidden && $$('#placeholder .blank').length === 4);
    check('nothing to submit yet', $('#submit').disabled && $('#erase').disabled && $('#undo').disabled && $('#give-up').disabled);
    click(digit(1)); click(digit(1)); click(digit(2));
    check('the keys fill the slots', app().typed.join('') === '112' && $$('#slots .blank').length === 1 && $$('#slots .d1').length === 2);
    click($('#erase'));
    check('erase takes one off', app().typed.join('') === '11');
    key('2'); key('2');
    check('typing works too', app().typed.join('') === '1122');
    check('a full guess can be submitted', !$('#submit').disabled && digit(3).disabled);
    key('Enter');
    await settle();
    check('Enter submits it', rows().length === 1 && rows()[0].code === '1122' && app().typed.length === 0);
    const r = rows()[0];
    check('the opening answer is the stingy one: 1 cow', r.bulls === 0 && r.cows === 1, JSON.stringify(r));
    const row = $('#history .history-row');
    check('the row shows the guess', row.querySelectorAll('.code > i').length === 4 && row.querySelector('.code').textContent === '1122');
    check('and its pins', row.querySelectorAll('.pegs .bull').length === r.bulls && row.querySelectorAll('.pegs .cow').length === r.cows);
    check('and says them in words', row.getAttribute('aria-label') === 'Guess 1: 1122, 0 bulls, 1 cow', row.getAttribute('aria-label'));
    check('the empty row goes', $('#placeholder').hidden);
    await guess('3456');
    await guess('6543');
    check('every answer fits a real code', fitting().count > 0);
    check('three rows', $$('#history .history-row').length === 3);
  });

  await section('Saved, and Undo keeps its word', async () => {
    const before = JSON.stringify(rows());
    await load();
    check('a reload keeps the game', JSON.stringify(rows()) === before && app().tab === 'play');
    const last = rows()[2];
    click($('#undo'));
    check('Undo takes the guess off', rows().length === 2 && app().game.kept.length === 1);
    await guess(last.code);
    check('guess it again: the same answer', JSON.stringify(rows()[2]) === JSON.stringify(last), JSON.stringify(rows()[2]));
  });

  await section('No repeats', async () => {
    await load(play({ length: 4, low: 0, high: 9, secretRepeats: false, guessRepeats: false, feedback: 'both' }));
    check('ten keys, in two rows of five', $$('.key').length === 10 && getComputedStyle($('#keypad')).gridTemplateColumns.split(' ').length === 5);
    click(digit(7));
    check('a used digit is off', digit(7).disabled && !digit(8).disabled);
    click(digit(7));
    check('and can\'t be typed again', app().typed.join('') === '7');
    check('the hint says why', /can't repeat/.test($('#entry-hint').textContent));
  });

  await section('Winning', async () => {
    // Two digits from 1 to 2: four codes. Guess what still fits until it gives in.
    await load(play({ length: 2, low: 1, high: 2, secretRepeats: true, guessRepeats: true, feedback: 'both' }));
    let n = 0;
    while (!app().game.over && n < 8) {
      const left = fitting();
      const before = left.count;
      await guess(left.codes[0].join(''));
      n++;
      if (!app().game.over) check(`guess ${n}: no win while ${before} codes fit`, before > 1);
    }
    check('it gives in once one code is left', app().game.over === 'won' && rows()[rows().length - 1].bulls === 2);
    check('says so', $('#over-title').textContent === `Cracked in ${n} guesses!` && !$('#over').hidden && $('#entry').hidden, $('#over-title').textContent);
    check('the winning row is marked', $$('.history-row.is-won').length === 1);
    check('only New game is left', $('#undo').disabled && $('#give-up').disabled && !$('#new-game').disabled && $('#new-game').classList.contains('hl-btn--primary'));
    click($('#new-game'));
    check('New game starts over', rows().length === 0 && !app().game.over && !$('#entry').hidden);
  });

  await section('Giving up', async () => {
    await load(play({ length: 4, low: 1, high: 6, secretRepeats: true, guessRepeats: true, feedback: 'both' }));
    await guess('1234');
    click($('#give-up'));
    const secret = app().game.secret;
    check('it shows a code', app().game.over === 'gave-up' && /^[1-6]{4}$/.test(secret), secret);
    check('one that fits every answer', CB().fits(secret.split('').map(Number), clues(), 'both'));
    check('in the panel', $('#over-title').textContent.replace(/\s/g, '') === `Thecodewas${secret}` && $('#over').classList.contains('gave-up'));
    check('no more guesses', $('#entry').hidden);
  });

  await section('Just bulls, just cows', async () => {
    await load(play({ length: 4, low: 1, high: 6, secretRepeats: true, guessRepeats: true, feedback: 'bulls' }));
    await guess('1234');
    check('just bulls: red pins only', rows()[0].cows === null && $$('.pegs .cow').length === 0);
    check('the legend says so', /red pin/.test($('#legend').textContent) && !/White/.test($('#legend').textContent));
    await load(play({ length: 4, low: 1, high: 6, secretRepeats: true, guessRepeats: true, feedback: 'cows' }));
    await guess('1234');
    check('just cows: white pins only', rows()[0].bulls === null && $$('.pegs .bull').length === 0);
  });

  await section('Changing the setup', async () => {
    await load(play({ length: 4, low: 1, high: 6, secretRepeats: true, guessRepeats: true, feedback: 'both' }));
    await guess('1122');
    click($('#change'));
    click($('#longer'));
    check('a new setup clears the game', rows().length === 0 && !$('#cleared').hidden && $('#cleared-text').textContent === 'Changing the setup cleared your guess.');
    click($('#restore'));
    check('Bring them back', rows().length === 1 && app().game.config.length === 4 && $('#cleared').hidden);
  });

  await section('Long codes on a phone', async () => {
    await load(play({ length: 8, low: 0, high: 9, secretRepeats: true, guessRepeats: true, feedback: 'both' }));
    await guess('01234567');
    await guess('89012345');
    check('the answers came', rows().length === 2 && fitting().count > 0);
    const pegs = $('.history-row .pegs').getBoundingClientRect();
    check('the pins fit the screen', pegs.right <= doc.documentElement.clientWidth - 8, `${pegs.right} ${doc.documentElement.clientWidth}`);
    check('nothing scrolls sideways', doc.documentElement.scrollWidth <= doc.documentElement.clientWidth);
  });

  await section('A big screen', async () => {
    await load(play({ length: 4, low: 1, high: 6, secretRepeats: true, guessRepeats: true, feedback: 'both' }));
    await guess('1122');
    frame.style.width = '1440px';
    await tick(100);
    const hist = $('#history').getBoundingClientRect(), next = $('#next').getBoundingClientRect();
    check('the next guess sits beside the guesses', next.left > hist.right, `${next.left} ${hist.right}`);
    click($('#tab-setup'));
    const setup = $('#setup').getBoundingClientRect();
    check('the setup sits alone, centered', $('#next').hidden && Math.abs(mid($('#setup')) - win.innerWidth / 2) < 40, `${setup.left} ${setup.right} ${win.innerWidth}`);
    frame.style.width = '';
  });

  localStorage.removeItem(KEY);
  summary.textContent = failed ? `${failed} failed, ${passed} passed` : `All ${passed} checks passed`;
  summary.className = failed ? 'fail' : 'pass';
  window.testResults = { passed, failed, failures };
})();
