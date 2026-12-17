'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls. */
(async () => {
  const frame = document.getElementById('app');
  const out = document.getElementById('results');
  const summary = document.getElementById('summary');
  const KEY = 'codebreaker';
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

  /** Wait until every suggestion the page needs is worked out. */
  async function settle() {
    await tick(20);
    for (let i = 0; i < 400 && win.CodeBreakerApp.busy; i++) await tick(25);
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
  const app = () => win.CodeBreakerApp;
  const CB = () => win.CodeBreaker;
  const click = node => node.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  const row = i => $$('.row')[i];
  const answer = () => $('#answer').textContent.replace(/\s+/g, ' ').trim();
  const why = () => $('#why').textContent;
  const note = i => row(i).querySelector('.row-note').textContent;
  const pick = i => row(i).querySelector('.pick-code').textContent;
  /** Pick from a dropdown as a browser does: "input" first, then "change". */
  async function choose(node, value) {
    node.value = value;
    node.dispatchEvent(new win.Event('input', { bubbles: true }));
    node.dispatchEvent(new win.Event('change', { bubbles: true }));
    await settle();
  }
  async function setFeedback(i, bulls, cows) {
    if (bulls !== undefined) await choose(row(i).querySelector('[data-f="bulls"]'), String(bulls));
    if (cows !== undefined) await choose(row(i).querySelector('[data-f="cows"]'), String(cows));
  }
  async function typeGuess(i, text) {
    const input = row(i).querySelector('.entry');
    input.value = text;
    input.dispatchEvent(new win.Event('input', { bubbles: true }));
    // Leave the field, as a person would. (Headless browsers skip focusout on blur, so send it too.)
    input.blur();
    input.dispatchEvent(new win.FocusEvent('focusout', { bubbles: true }));
    await settle();
  }
  const game = (config, rows = [], tab = 'solver') => ({ config, rows, tab });

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('First visit: the setup', async () => {
    check('Setup is the open tab', $('#tab-setup').getAttribute('aria-selected') === 'true' && !$('#setup').hidden && $('#solver').hidden);
    check('no suggestion until the game is set up', $('#next').hidden);
    check('four digits from 1 to 6, with repeats', $('#length').textContent === '4' && $('#low').value === '1' && $('#high').value === '6' &&
      $('#secret-repeats').checked && $('#guess-repeats').checked);
    check('bulls and cows, explained', $('#feedback').value === 'both' && /right digit, wrong place/.test($('#feedback-hint').textContent));
    check('how many codes there are', $('#possible').textContent === '1,296 possible codes.', $('#possible').textContent);
    check('1 can\'t be the highest digit when 1 is the lowest', $('#high option[value="1"]').disabled);
    check('nothing spills past a phone screen', doc.documentElement.scrollWidth <= win.innerWidth, doc.documentElement.scrollWidth);
  });

  await section('Changing the setup', async () => {
    click($('#longer')); click($('#longer')); click($('#longer')); click($('#longer')); click($('#longer'));
    await settle();
    check('codes up to 8 long', $('#length').textContent === '8' && $('#longer').disabled);
    for (let i = 0; i < 8; i++) click($('#shorter'));
    await settle();
    check('and down to 2', $('#length').textContent === '2' && $('#shorter').disabled);
    await choose($('#low'), '0');
    await choose($('#high'), '1');
    check('0 and 1 are two digits', $('#possible').textContent === '4 possible codes.', $('#possible').textContent);
    await choose($('#low'), '1');
    check('starting at 1 moves the highest up to 2', $('#high').value === '2' && app().config.high === 2);
    await choose($('#feedback'), 'bulls');
    check('the hint follows the feedback', /right and in the right place/.test($('#feedback-hint').textContent));
    click($('#longer')); click($('#longer')); click($('#longer'));
    click($('#secret-repeats'));
    await settle();
    check('a code too long for its digits', !$('#problem').hidden && /at least 5 different digits/.test($('#problem').textContent));
    check('can\'t start', $('#start').disabled && $('#tab-solver').disabled);
    click($('#secret-repeats'));
    await settle();
    check('fixing it clears the warning', $('#problem').hidden && !$('#start').disabled);
  });

  await section('Starting to solve', async () => {
    await load(null);
    click($('#start'));
    await settle();
    check('the Solver tab opens', $('#tab-solver').getAttribute('aria-selected') === 'true' && !$('#solver').hidden && $('#setup').hidden);
    check('it sums up the game', /4 digits from 1 to 6, repeats allowed; bulls and cows\./.test($('#summary').textContent));
    check('no guesses yet', !$('#empty').hidden && !$$('.row').length);
    check('a first guess to try', /^Try (1 ?1 ?2 ?3|1 ?1 ?2 ?2)$/.test(answer()), answer());
    check('with how many codes could be the secret', /^1,296 codes still fit/.test(why()), why());
    click($('#use'));
    await settle();
    check('Use this guess copies it into a new row', $$('.row').length === 1 && row(0).querySelector('.entry').value === CB().format(app().pick(0).best));
    check('and asks how it scored', /^How did .* score\?$/.test(answer()) && $('#use').hidden, answer());
    check('the row says it was the helper\'s pick', /you took it/.test(row(0).querySelector('.pick-note').textContent));
    check('and waits for its feedback', note(0) === 'How did it score?', note(0));
  });

  await section('Giving feedback', async () => {
    await setFeedback(0, 0, 2);
    check('the dropdowns keep what was picked', row(0).querySelector('[data-f="bulls"]').value === '0' && row(0).querySelector('[data-f="cows"]').value === '2' &&
      app().rows[0].bulls === 0 && app().rows[0].cows === 2, JSON.stringify(app().rows[0]));
    check('the row says how many codes fit now', /^\d+ codes fit after this$/.test(note(0)), note(0));
    check('the next guess follows', /^Try/.test(answer()) && !$('#use').hidden, answer());
    const left = Number(note(0).match(/\d+/)[0]);
    check('and it agrees with the solver', left === app().analysis.count);
    click($('#add'));
    await settle();
    check('Add my own guess gives an empty row', $$('.row').length === 2 && row(1).querySelector('.entry').value === '');
    check('showing what the helper would have picked there', pick(1).replace(/\s/g, '') === CB().format(app().pick(1).best));
    await typeGuess(1, '6a6x5 5 9');
    check('only digits go in, up to the code length', app().rows[1].code === '6655' && row(1).querySelector('.entry').value === '6655', app().rows[1].code);
    check('a different guess from the pick is shown side by side', /of \d+ left/.test(row(1).querySelector('.pick-note').textContent));
    await typeGuess(1, '667');
    check('a digit out of range is flagged', /Use the digits 1 to 6\.|A guess has 4 digits\./.test(note(1)) && row(1).querySelector('.entry').classList.contains('is-invalid'), note(1));
    await typeGuess(1, '6672');
    check('and says which', note(1) === 'Use the digits 1 to 6.', note(1));
    await typeGuess(1, '6655');
    await setFeedback(1, 3, 1);
    check('feedback that can\'t happen is flagged', note(1) === 'That feedback can\'t happen.', note(1));
    await setFeedback(1, 0, 0);
    check('fixed, it counts', /codes? fits? after this/.test(note(1)), note(1));
  });

  await section('When nothing fits', async () => {
    await load(game({}, [{ code: '1122', bulls: 0, cows: 0 }, { code: '3344', bulls: 0, cows: 0 }, { code: '5566', bulls: 0, cows: 0 }]));
    check('it says so', answer() === 'No code fits' && $('#next').classList.contains('trouble'), answer());
    check('and which guess to check', /guess 3/.test(why()), why());
    check('that row is marked', row(2).classList.contains('is-stuck') && /No code fits after this one/.test(note(2)));
    click(row(2).querySelector('.remove'));
    await settle();
    check('removing it brings the suggestions back', $$('.row').length === 2 && /^It's|^Try/.test(answer()), answer());
  });

  await section('Cracking it', async () => {
    await load(game({}, [{ code: '1122', bulls: 1, cows: 0 }]));
    click($('#add'));
    await settle();
    await typeGuess(1, '1345');
    await setFeedback(1, 4, 0);
    check('four bulls cracks it', answer() === 'Cracked in 2 guesses!' && $('#next').classList.contains('done'), answer());
    check('the row says so', row(1).classList.contains('is-won') && note(1) === 'Cracked it!');
    check('New game stands out', $('#new-game').classList.contains('hl-btn--primary') && $('#use').hidden);
    click($('#new-game'));
    await settle();
    check('New game clears the guesses', !$$('.row').length && /^Try/.test(answer()));
  });

  await section('Setup changes keep a way back', async () => {
    await load(game({}, [{ code: '1122', bulls: 1, cows: 0 }, { code: '3344', bulls: 0, cows: 1 }]));
    click($('#change'));
    await settle();
    check('Change opens the setup', !$('#setup').hidden);
    click($('#longer'));
    await settle();
    check('a new setup clears the guesses', !app().rows.length && app().config.length === 5);
    check('and says so', !$('#cleared').hidden && /cleared your 2 guesses/.test($('#cleared').textContent));
    click($('#restore'));
    await settle();
    check('Bring them back restores the setup and the guesses', app().config.length === 4 && app().rows.length === 2 && $('#cleared').hidden);
  });

  await section('Just bulls, or just cows', async () => {
    await load(game({ feedback: 'bulls' }, [{ code: '1122', bulls: 1 }]));
    check('just bulls: no cows to give', row(0).querySelector('.f-cows').hidden && !row(0).querySelector('.f-bulls').hidden);
    check('and the guess counts', /codes fit after this/.test(note(0)), note(0));
    await load(game({ low: 0, high: 9, secretRepeats: false, guessRepeats: false, feedback: 'cows' }, [{ code: '0123', cows: 2 }]));
    check('just cows: no bulls to give', row(0).querySelector('.f-bulls').hidden && !row(0).querySelector('.f-cows').hidden);
    check('the summary says so', /no repeats; just cows\./.test($('#summary').textContent), $('#summary').textContent);
    const best = app().analysis.best;
    click($('#use'));
    await settle();
    await setFeedback(1, undefined, 'win');
    check('a just-cows game can still be cracked', answer() === 'Cracked in 2 guesses!' && app().rows[1].bulls === 4, answer());
    check('with the helper\'s guess', app().rows[1].code === CB().format(best));
  });

  await section('Saved games', async () => {
    await load(game({ length: 5 }, [{ code: '11223', bulls: 1, cows: 1 }]));
    await load();
    check('the game is still there after a reload', app().config.length === 5 && app().rows.length === 1 && !$('#solver').hidden);
    await load('{not json');
    check('a broken save starts fresh', app().tab === 'setup' && !app().rows.length && app().config.length === 4);
    await load({ config: { length: 99, low: 5, feedback: 'pegs' }, rows: 'x', tab: 'solver' });
    check('a bad save is cleaned up', app().config.length === 4 && app().config.low === 1 && app().config.feedback === 'both' && !app().rows.length);
    await load({ config: { length: 6, secretRepeats: false, high: 4 }, rows: [], tab: 'solver' });
    check('a save that can\'t be solved opens on the setup', app().tab === 'setup' && !$('#problem').hidden);
  });

  await section('Tabs from the keyboard', async () => {
    await load(game({}, []));
    $('#tab-solver').focus();
    $('#tab-solver').dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    await settle();
    check('arrow keys switch tabs', app().tab === 'setup' && doc.activeElement === $('#tab-setup'));
  });

  await section('A big game', async () => {
    await load(game({ length: 8, low: 0, high: 9 }, []));
    const t = Date.now();
    click($('#use'));
    await setFeedback(0, 2, 3);
    check('suggestions come quickly even with 100 million codes', /^Try/.test(answer()) && Date.now() - t < 4000, Date.now() - t);
    check('it says there are too many to count', /^Over [\d,]+ codes still fit/.test(why()), why());
    check('long codes still fit a phone', doc.documentElement.scrollWidth <= win.innerWidth, doc.documentElement.scrollWidth);
  });

  await section('A whole game', async () => {
    await load(game({ length: 4, low: 0, high: 9, secretRepeats: false, guessRepeats: false }, []));
    const secret = [7, 2, 9, 4];
    let guesses = 0;
    while (!$('#next').classList.contains('done') && guesses < 12) {
      click($('#use'));
      await settle();
      guesses++;
      const s = CB().score(app().rows[guesses - 1].code.split('').map(Number), secret);
      await setFeedback(guesses - 1, s.bulls, s.cows);
    }
    check('following the picks cracks it', answer() === `Cracked in ${guesses} ${guesses === 1 ? 'guess' : 'guesses'}!`, answer());
    check('in a handful of guesses', guesses <= 7, guesses);
    check('every pick was taken', $$('.row.took-pick').length === guesses);
  });

  await section('A big screen', async () => {
    await load(game({}, [{ code: '1122', bulls: 0, cows: 1 }]));
    frame.style.width = '1440px';
    await tick(100);
    const rows = $('#rows').getBoundingClientRect(), next = $('#next').getBoundingClientRect();
    check('the next guess sits beside the guesses', next.left > rows.right, `${next.left} ${rows.right}`);
    click($('#tab-setup'));
    await settle();
    const setup = $('#setup').getBoundingClientRect();
    check('the setup sits alone, centered', $('#next').hidden && Math.abs((setup.left + setup.right) / 2 - win.innerWidth / 2) < 40, `${setup.left} ${setup.right} ${win.innerWidth}`);
    frame.style.width = '';
  });

  summary.textContent = failed ? `${failed} failed, ${passed} passed` : `All ${passed} checks passed`;
  summary.className = failed ? 'fail' : 'pass';
  window.testResults = { passed, failed, failures };
})();
