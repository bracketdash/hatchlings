'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls. */
(async () => {
  const frame = document.getElementById('app');
  const out = document.getElementById('results');
  const summary = document.getElementById('summary');
  const KEY = 'sudokusolver';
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
  }

  const EASY = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
  const HARD = '8..........36......7..9.2...5...7.......457.....1...3...1....68..85...1..9....4..';

  const $ = s => doc.querySelector(s);
  const $$ = s => [...doc.querySelectorAll(s)];
  const app = () => win.SudokuApp;
  const S = () => win.Sudoku;
  const mode = () => app().analysis.mode;
  const click = node => node.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  const key = k => doc.dispatchEvent(new win.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  const cell = c => $(`.cell[data-cell="${c}"]`);
  const pad = d => $(`#pad [data-digit="${d}"]`);
  const answer = () => $('#answer').textContent;
  const why = () => $('#why').textContent;
  const grid = () => app().state.grid.join('');
  async function type(c, d) { click(cell(c)); click(pad(d)); await tick(); }
  async function paste(text) {
    const data = new win.DataTransfer();
    data.setData('text/plain', text);
    doc.dispatchEvent(new win.ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    await tick();
  }
  const state = (puzzle, extra = {}) => ({ state: { size: 9, grid: S().parse(puzzle, 9), ...extra } });

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('First visit', async () => {
    check('a 9 × 9 board', $$('.cell').length === 81);
    check('a number pad with an eraser', $$('#pad .hl-key').length === 10 && pad(0).getAttribute('aria-label') === 'Erase');
    check('it asks for the puzzle', answer() === 'Type in your puzzle', answer());
    check('Example stands out', $('#example').classList.contains('hl-btn--primary'));
    check('nothing to undo or clear yet', $('#undo').disabled && $('#clear').disabled);
    check('no buttons for a hint yet', $('#actions').hidden);
    check('9 × 9 picked, no extra rules', $('#sizes [data-size="9"]').getAttribute('aria-checked') === 'true' && !$('#diagonal').checked && !$('#windows').checked,
      [$('#sizes [data-size="9"]').getAttribute('aria-checked'), $('#diagonal').checked, $('#windows').checked].join());
    check('the first square is selected', cell(0).classList.contains('is-selected'));
    check('nothing spills past a phone screen', doc.documentElement.scrollWidth <= win.innerWidth, doc.documentElement.scrollWidth);
  });

  await section('Typing a puzzle in', async () => {
    await type(4, 7);
    check('tap a square, then a number', grid()[4] === '7' && cell(4).textContent === '7' && cell(4).classList.contains('is-given'));
    check('the pad counts what is left', pad(7).querySelector('small').textContent === '8 left', pad(7).querySelector('small').textContent);
    check('it says to keep going', answer() === 'Keep typing it in' && /^1 number so far/.test(why()), why());
    check('the same number elsewhere lights up', (await type(80, 7), cell(4).classList.contains('same')));
    key('ArrowLeft'); key('ArrowUp');
    check('arrow keys move the selection', app().selected === 70);
    key('3');
    check('typing a digit fills the square', grid()[70] === '3');
    key('Backspace');
    check('Backspace clears it', grid()[70] === '0');
    click(cell(80)); click(pad(0)); await tick();
    check('the eraser clears a square', grid()[80] === '0');
    key('ArrowUp'); for (let i = 0; i < 12; i++) key('ArrowUp');
    check('the selection stops at the edge', app().selected === 8, app().selected);
    click($('#undo')); await tick();
    check('Undo goes back a step', grid()[80] === '7' && grid()[70] === '0');
    click($('#clear')); await tick();
    check('Clear empties the board', !/[1-9]/.test(grid()) && mode() === 'empty');
    click($('#undo')); await tick();
    check('and Undo brings it back', grid()[4] === '7');
  });

  await section('Clashes', async () => {
    await load(null);
    await type(0, 5);
    await type(8, 5);
    check('two 5s in a row', answer() === 'Two 5s in row 1' && $('#advice').classList.contains('trouble'), answer());
    check('both squares are red', cell(0).classList.contains('is-error') && cell(8).classList.contains('is-error'));
    check('no hint while it clashes', $('#actions').hidden);
    await type(8, 0);
    check('fixing it clears the warning', !$('#advice').classList.contains('trouble') && !$$('.cell.is-error').length);
  });

  await section('Pasting a puzzle', async () => {
    await load(null);
    await paste(EASY);
    check('the puzzle is in', grid() === S().parse(EASY, 9).join(''));
    check('a hint', answer() === '8 goes in row 1, column 6', answer());
    check('and why', why() === "It's the only square in the top-middle box where an 8 can go.", why());
    check('the square is ringed, with the number pencilled in', cell(5).classList.contains('is-suggested') && cell(5).textContent === '8');
    check('the box it is about is shaded', [3, 4, 12, 13, 14, 21, 22, 23].every(c => cell(c).classList.contains('zone')) && !cell(5).classList.contains('zone'));
    check('the buttons say what they do', $('#fill').textContent === 'Fill in the 8' && !$('#actions').hidden);
    await paste('1.2.\n....\n....\n....');
    check('a 4 × 4 paste switches the size', app().state.size === 4 && $$('.cell').length === 16 && grid().startsWith('1020'));
    click($('#undo')); await tick();
    check('Undo goes back to the 9 × 9', app().state.size === 9 && $$('.cell').length === 81);
    await paste('hello');
    check('text that isn\'t a puzzle is ignored', app().state.size === 9 && grid() === S().parse(EASY, 9).join(''));
  });

  await section('Following the hints', async () => {
    click($('#fill')); await tick();
    check('Fill it in puts the number in', grid()[5] === '8' && cell(5).classList.contains('is-solved'));
    check('the next hint follows', mode() === 'hint' && app().analysis.hint.cell !== 5);
    click($('#undo')); await tick();
    check('Undo takes it back out', grid()[5] === '0' && answer() === '8 goes in row 1, column 6');
    let fills = 0;
    const answerKey = app().analysis.solution.join('');
    while (mode() === 'hint' && fills < 81) { click($('#fill')); await tick(); fills++; }
    check('hints finish the puzzle', mode() === 'solved' && fills === 51, fills);
    check('with the right answer', grid() === answerKey);
    check('it says so', answer() === 'Solved!' && why() === 'Every row, column and box is complete.', why());
    check('Example stands out again', $('#example').classList.contains('hl-btn--primary'));
  });

  await section('Solve it all', async () => {
    await load(state(EASY));
    click($('#solve-all')); await tick();
    check('every square filled', mode() === 'solved' && !grid().includes('0'));
    check('the helper\'s numbers look different', $$('.cell.is-solved').length === 51 && $$('.cell.is-given').length === 30);
    click($('#undo')); await tick();
    check('Undo takes them all back', grid() === S().parse(EASY, 9).join(''));
  });

  await section('Hints with reasons', async () => {
    const L = S().layout(9);
    const g = S().parse(HARD, 9);
    let h;
    for (let i = 0; i < 80; i++) { h = S().hint(L, g); if (h.steps.length >= 2) break; g[h.cell] = h.digit; }
    await load({ state: { size: 9, grid: g } });
    check('the reasons are listed', !$('#steps').hidden && $$('#steps li').length === h.steps.length, $$('#steps li').length);
    check('the squares they mention are marked', $$('.cell.marked').length > 0);
    check('the answer matches the solution', app().analysis.solution[app().analysis.hint.cell] === app().analysis.hint.digit);
    await load(state(HARD));
    check('when it has to, it says the hint comes from the solution', /comes straight from the solution/.test(why()), why());
  });

  await section('Mistakes', async () => {
    await load(state('532' + EASY.slice(3)));
    check('no answer', answer() === 'This puzzle has no answer' && $('#advice').classList.contains('trouble'), answer());
    check('the likely culprits are marked', cell(2).classList.contains('suspect'));
    check('and it says to check them', /marked squares? is probably wrong/.test(why()), why());
    await type(2, 0);
    check('fixing it brings the hints back', mode() === 'hint' && !$$('.cell.suspect').length);
  });

  await section('Showing what each square could be', async () => {
    await load(state(EASY));
    check('off to begin with', !$('.cands'));
    click($('#show-candidates')); await tick();
    check('pencil marks in the empty squares', $$('.cands').length === 50 && cell(2).querySelector('.cands').textContent === '124');
    check('not in the hinted square', !cell(5).querySelector('.cands'));
    await load();
    check('the setting is remembered', $('#show-candidates').checked && $$('.cands').length === 50);
    click($('#show-candidates')); await tick();
  });

  await section('Smaller boards', async () => {
    await load(state(EASY));
    click($('#sizes [data-size="6"]')); await tick();
    check('a 6 × 6 board', $$('.cell').length === 36 && $$('#pad .hl-key').length === 7);
    check('starts empty', mode() === 'empty');
    check('no shaded boxes on 6 × 6', $('#windows-row').hidden);
    check('the diagonal rule says 1 to 6', $('#diagonal').closest('label').textContent.includes('1 to 6'));
    key('7');
    check('7 can\'t go on a 6 × 6 board', !/[1-9]/.test(grid()));
    click($('#example')); await tick();
    check('an example to try', mode() === 'hint' && /[1-6]/.test(grid()));
    click($('#sizes [data-size="4"]')); await tick();
    check('a 4 × 4 board', $$('.cell').length === 16 && $$('#pad .hl-key').length === 5);
    click($('#undo')); click($('#undo')); click($('#undo')); await tick();
    check('Undo goes back to the 9 × 9 puzzle', app().state.size === 9 && grid() === S().parse(EASY, 9).join(''));
  });

  await section('Extra rules', async () => {
    await load(null);
    click($('#diagonal')); await tick();
    check('the diagonals are tinted', $$('.cell.on-diagonal').length === 17);
    click($('#windows')); await tick();
    check('so are the four shaded boxes', $$('.cell.in-window').length === 36);
    await type(0, 4);
    await type(80, 4);
    check('a clash on a diagonal', answer() === 'Two 4s in the diagonal from the top left', answer());
    click($('#diagonal')); await tick();
    check('only counts with that rule', mode() !== 'clash' && !$$('.cell.on-diagonal').length);
    check('turning a rule off keeps the numbers', grid()[0] === '4' && grid()[80] === '4');
    click($('#example')); await tick();
    const a = app().analysis;
    check('examples follow the rules in play', a.mode === 'hint' && a.layout.windows && !a.layout.diagonal);
  });

  await section('Saved puzzles', async () => {
    await load(state(EASY, { diagonal: false }));
    await type(2, 4);
    await load();
    check('the puzzle is still there after a reload', grid()[2] === '4' && !$('#undo').disabled);
    await load('{not json');
    check('a broken save starts fresh', mode() === 'empty');
    await load({ state: { size: 9, grid: [1, 99, 'x'] } });
    check('a bad save starts fresh', mode() === 'empty' && $$('.cell').length === 81);
  });

  await section('Dark mode and a big screen', async () => {
    await load(state(EASY));
    doc.documentElement.dataset.hlTheme = 'dark';
    await tick(50);
    const bg = win.getComputedStyle(cell(5)).backgroundColor;
    check('the hinted square still stands out', bg !== win.getComputedStyle(cell(6)).backgroundColor, bg);
    frame.style.width = '1440px';
    await tick(100);
    const board = $('#board').getBoundingClientRect(), advice = $('#advice').getBoundingClientRect();
    check('the advice sits beside the board', advice.left > board.right && Math.abs(advice.top - board.top) < 120, `${advice.left} ${board.right}`);
    frame.style.width = '';
  });

  summary.textContent = failed ? `${failed} failed, ${passed} passed` : `All ${passed} checks passed`;
  summary.className = failed ? 'fail' : 'pass';
  window.testResults = { passed, failed, failures };
})();
