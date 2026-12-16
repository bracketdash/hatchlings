'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls. */
(async () => {
  const frame = document.getElementById('app');
  const out = document.getElementById('results');
  const summary = document.getElementById('summary');
  const KEY = 'boggle';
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

  async function load(saved) {
    if (saved === null) localStorage.removeItem(KEY);
    else if (typeof saved === 'string') localStorage.setItem(KEY, saved);
    else if (saved) localStorage.setItem(KEY, JSON.stringify(saved));
    await new Promise(res => { frame.onload = res; frame.src = '../index.html?t=' + Date.now(); });
    win = frame.contentWindow;
    doc = win.document;
    await tick(20);
  }

  const $ = s => doc.querySelector(s);
  const $$ = s => [...doc.querySelectorAll(s)];
  const app = () => win.BoggleApp;
  const cells = () => $$('#board .cell');
  const values = () => cells().map(c => c.value).join(' ');
  const words = () => $$('#words li .word').map(w => w.textContent);
  const click = node => node.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  /** Type into a cell as a keyboard does: the new text replaces the selected old one. */
  async function type(i, text) {
    const input = cells()[i];
    input.focus();
    input.value = text;
    input.dispatchEvent(new win.InputEvent('input', { bubbles: true, data: text }));
    await tick(10);
  }
  async function key(i, k) {
    const input = cells()[i];
    input.focus();
    input.dispatchEvent(new win.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    await tick(10);
  }
  async function paste(i, text) {
    const input = cells()[i];
    input.focus();
    const data = new win.DataTransfer();
    data.setData('text', text);
    input.dispatchEvent(new win.ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    await tick(20);
  }
  async function choose(node, value) {
    node.value = value;
    node.dispatchEvent(new win.Event('input', { bubbles: true }));
    node.dispatchEvent(new win.Event('change', { bubbles: true }));
    await tick(20);
  }
  const board = (text, more = {}) => ({ size: 4, cells: [...text], ...more });

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('First visit', async () => {
    check('a 4 × 4 board, empty', cells().length === 16 && values().trim() === '' && $('[data-size="4"]').getAttribute('aria-checked') === 'true');
    check('it asks for the letters', !$('#waiting').hidden && $('#waiting').textContent === 'Fill in all 16 letters to see the words.' && $('#found').hidden);
    check('shortest word is 3 letters', $('#min').value === '3');
    check('nothing spills past a phone screen', doc.documentElement.scrollWidth <= win.innerWidth, doc.documentElement.scrollWidth);
  });

  await section('Typing a board', async () => {
    await type(0, 'c');
    check('a letter shows in capitals', cells()[0].value === 'C' && app().state.cells[0] === 'c');
    check('and moves on to the next square', doc.activeElement === cells()[1]);
    check('it counts down', /15 to go/.test($('#waiting').textContent), $('#waiting').textContent);
    await type(1, 'q');
    check('Q is the Qu cube', cells()[1].value === 'Qu' && app().state.cells[1] === 'qu');
    await type(1, 'Qua');
    check('typing over a square replaces it', cells()[1].value === 'A' && app().state.cells[1] === 'a', cells()[1].value);
    await type(2, '7');
    check('only letters go in', cells()[2].value === '' && app().state.cells[2] === '' && doc.activeElement === cells()[2]);
    await type(2, 'tsx');
    check('a few letters at once fill the next squares', values().startsWith('C A T S X'), values());
    await key(5, 'Backspace');
    check('Backspace on an empty square clears the one before and goes back', app().state.cells[4] === '' && doc.activeElement === cells()[4]);
    await key(4, 'ArrowDown');
    check('arrow keys move around', doc.activeElement === cells()[8]);
    await key(8, 'Enter');
    check('Enter goes to the next empty square', doc.activeElement === cells()[9]);
  });

  await section('Pasting a board', async () => {
    await paste(5, 'SERS PATG LINE SERS');
    check('a whole board fills from the top, wherever it\'s pasted', values() === 'S E R S P A T G L I N E S E R S', values());
    check('the words appear', !$('#found').hidden && $('#waiting').hidden);
    check('with the total', $('#total').textContent === '1,126 words, 3,601 points', $('#total').textContent);
    check('best first', words()[0] === 'ELATERINS' && $$('#words li .hl-results__meta')[0].textContent === '11 pts', words()[0]);
    check('120 at a time', words().length === 120 && /Show 120 more \(1,006 left\)/.test($('#more').textContent), $('#more').textContent);
    click($('#more'));
    check('Show more adds the next lot', words().length === 240);
    await choose($('#sort'), 'az');
    check('A to Z', words()[0] === 'AEGIS' || words().slice(0, 5).every((w, i, a) => !i || a[i - 1] <= w), words().slice(0, 3).join());
    await choose($('#sort'), 'short');
    check('shortest first', words()[0].length === 3);
    await choose($('#sort'), 'points');
    await paste(0, 'quit');
    check('a few letters pasted fill from that square', values().startsWith('Qu I T S P'), values());
  });

  await section('Each word\'s path', async () => {
    await load(board('catsxxxxxxxxxxxx'));
    check('the right words', words().join() === 'CATS,CAT,TAX', words().join());
    const minis = $$('#words .mini');
    check('each word has a small board', minis.length === 3 && minis[0].querySelectorAll('rect').length === 16);
    check('with its path in blue', [...minis[0].querySelectorAll('rect')].map(r => r.classList.contains('m-on') ? 1 : 0).join('') === '1111000000000000');
    check('linked square to square', minis[0].querySelectorAll('line').length === 3);
    check('the first letter marked', minis[2].querySelector('rect.m-start') === minis[2].querySelectorAll('rect')[2], 'TAX starts at T');
    const tax = $$('#words li')[2];
    tax.dispatchEvent(new win.MouseEvent('mouseover', { bubbles: true }));
    const lit = cells().map((c, i) => c.classList.contains('on-path') ? i : -1).filter(i => i >= 0);
    check('pointing at a word lights its path on the board', lit.length === 3 && lit.includes(1) && lit.includes(2) && cells()[lit.find(i => i > 2)].value === 'X' &&
      $$('#board .trail line').length === 2, lit.join());
    check('starting from its first letter', cells()[2].classList.contains('path-start') && tax.classList.contains('is-lit'));
    $('#words').dispatchEvent(new win.MouseEvent('mouseleave'));
    check('and lets go after', !$$('#board .on-path').length && !$('#board .trail'));
    $$('#words li')[0].focus();
    // Headless frames skip focus events, so send one too.
    $$('#words li')[0].dispatchEvent(new win.FocusEvent('focusin', { bubbles: true }));
    check('the keyboard does the same', $$('#board .on-path').length === 4);
    $$('#words li')[0].blur();
    $$('#words li')[0].dispatchEvent(new win.FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
    check('focus moving away lets go', !$$('#board .on-path').length);
  });

  await section('Settings', async () => {
    await choose($('#min'), '4');
    check('shortest word 4 drops 3-letter words', words().join() === 'CATS');
    await load(board('xxxxxxxxxxxxxxxx'));
    check('a board with no words says so', $('#total').textContent === 'No words of 3 letters or more on this board.' && $('#words').hidden && $('#sort').hidden);
    await load(board('catsxxxxxxxxxxxx'));
    click($('[data-size="5"]'));
    await tick(20);
    check('5 × 5 keeps what fits', cells().length === 25 && values().startsWith('C A T S  ') && app().state.cells[5] === 'x');
    check('and starts at 4 letters', $('#min').value === '4' && /16 to go|9 to go/.test($('#waiting').textContent), $('#waiting').textContent);
    click($('#shake'));
    await tick(20);
    check('Random board fills it', app().state.cells.every(c => c) && !$('#found').hidden);
    click($('[data-size="6"]'));
    click($('#shake'));
    await tick(20);
    check('6 × 6 works', cells().length === 36 && app().results !== null);
    check('and fits a phone', doc.documentElement.scrollWidth <= win.innerWidth, doc.documentElement.scrollWidth);
    $('[data-size="6"]').focus();
    $('#sizes').dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await tick(20);
    check('arrow keys change the size', app().state.size === 4 && doc.activeElement === $('[data-size="4"]'));
    click($('#clear'));
    check('Clear empties the board', values().trim() === '' && !$('#waiting').hidden && doc.activeElement === cells()[0]);
  });

  await section('Saved boards', async () => {
    await load(board('catsxxxxxxxxxxxx', { size: 4, min: 4, sort: 'az' }));
    check('the board is still there after a reload', values().startsWith('C A T S') && $('#min').value === '4' && $('#sort').value === 'az');
    await load('{not json');
    check('a broken save starts fresh', app().state.size === 4 && values().trim() === '');
    await load({ size: 9, cells: 'abc', min: 'x' });
    check('a bad save is cleaned up', cells().length === 16 && $('#min').value === '3');
  });

  await section('A big screen', async () => {
    await load(board('serspatglinesers'));
    frame.style.width = '1440px';
    await tick(100);
    const b = $('#board').getBoundingClientRect(), w = $('#words').getBoundingClientRect();
    check('the words sit beside the board', w.left > b.right, `${w.left} ${b.right}`);
    $$('#words li')[0].dispatchEvent(new win.MouseEvent('mouseover', { bubbles: true }));
    const line = $('#board .trail line');
    const box = line && line.getBoundingClientRect();
    check('the path line sits on the board', box && box.left >= b.left && box.right <= b.right && box.top >= b.top && box.bottom <= b.bottom);
    frame.style.width = '';
  });

  localStorage.removeItem(KEY);
  summary.textContent = failed ? `${failed} failed, ${passed} passed` : `All ${passed} checks passed`;
  summary.className = failed ? 'fail' : 'pass';
  window.testResults = { passed, failed, failures };
})();
