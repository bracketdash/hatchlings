'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls. */
(async () => {
  const frame = document.getElementById('app');
  const out = document.getElementById('results');
  const summary = document.getElementById('summary');
  const KEY = 'battleshiphelper';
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

  /** Wait until the odds for the current board are in. */
  async function settle() {
    for (let i = 0; i < 400 && !(win.BattleshipApp && win.BattleshipApp.analysis); i++) await tick(10);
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
  const app = () => win.BattleshipApp;
  const B = () => win.Battleship;
  const click = node => node.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  const cell = name => $(`.cell[data-cell="${B().COLS.indexOf(name[0]) + (Number(name.slice(1)) - 1) * 10}"]`);
  const nameOf = c => B().coord(c);
  const answer = () => $('#answer').textContent;
  const why = () => $('#why').textContent;
  const best = () => app().analysis.best;
  async function report(result) { click($(`[data-result="${result}"]`)); await settle(); }
  async function tap(name) { click(cell(name)); await tick(); }
  const shots = () => app().game.shots.map(s => nameOf(s.cell) + (s.sunk !== null ? ':' + s.sunk : s.hit ? ':hit' : ':miss'));

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('First visit', async () => {
    check('a 10 × 10 grid', $$('.cell').length === 100 && $$('.coord').length === 20);
    check('it suggests a square', /^Fire at [A-J]\d+$/.test(answer()), answer());
    check('the suggestion is ringed and aimed at', $$('.cell.suggested').length === 1 && $('.cell.suggested').classList.contains('aimed'));
    check('it says why', /% chance of a hit/.test(why()), why());
    check('the classic fleet, all afloat', $$('#fleet li').length === 5 && !$$('#fleet li.sunk').length);
    check('classic is picked, and ships may touch', $('[data-fleet="classic"]').getAttribute('aria-checked') === 'true' && $('#touch').checked);
    check('nothing to undo yet', $('#undo').disabled);
    check('no odds on the squares until asked', $$('.cell .odds').every(o => o.textContent === ''));
    check('sunk needs hits first', $('[data-result="sunk"]').disabled);
    check('nothing spills past a phone screen', doc.documentElement.scrollWidth <= win.innerWidth, doc.documentElement.scrollWidth);
  });

  await section('Firing where it says', async () => {
    const first = best();
    await report('miss');
    check('a miss is marked on the suggested square', shots().join() === nameOf(first) + ':miss', shots().join());
    check('and shows as a peg', $(`.cell[data-cell="${first}"]`).classList.contains('miss'));
    check('a new suggestion, somewhere else', best() !== first && best() !== null);
    check('undo is available', !$('#undo').disabled);
    const second = best();
    await report('hit');
    check('a hit is marked', $(`.cell[data-cell="${second}"]`).classList.contains('hit'));
    const next = best();
    const r = Math.floor(second / 10), c = second % 10, nr = Math.floor(next / 10), nc = next % 10;
    check('after a hit it fires right beside it', Math.abs(r - nr) + Math.abs(c - nc) === 1, nameOf(next));
    check('and says to finish the ship off', /finish it off/.test(why()), why());
    check('sunk is now possible', !$('[data-result="sunk"]').disabled);
  });

  await section('Undo', async () => {
    const before = shots().join();
    click($('#undo'));
    await settle();
    check('takes back the last mark', shots().length === 1 && before.startsWith(shots()[0]), shots().join());
    click($('#undo'));
    await settle();
    check('all the way back', shots().length === 0 && $('#undo').disabled);
  });

  await section('Aiming somewhere else', async () => {
    await tap('A1');
    check('the tapped square is aimed at', cell('A1').classList.contains('aimed') && !cell('A1').classList.contains('suggested'));
    check('the panel says so, with its odds and the best', /^Aiming at A1$/.test(answer()) && /chance of a hit\. The best is/.test(why()), answer() + ' / ' + why());
    await report('hit');
    check('the result goes on the tapped square', shots().join() === 'A1:hit');
    check('then it goes back to suggesting', /^Fire at/.test(answer()) && app().selected === null);
    const s = best();
    await tap(nameOf(s));
    check('tapping the suggestion just aims at it', app().selected === null && /^Fire at/.test(answer()));
  });

  await section('Sinking', async () => {
    // A1 is a hit. Mark A2 sunk: only the destroyer fits a two-square ship there.
    await tap('A2');
    await report('sunk');
    check('one ship fits, so it is marked straight away', shots().join() === 'A1:hit,A2:4', shots().join());
    check('the fleet shows it sunk', $$('#fleet li.sunk').length === 1 && /Destroyer/.test($('#fleet li.sunk').textContent));
    check('both squares turn into a sunk ship', cell('A1').classList.contains('sunk') && cell('A2').classList.contains('sunk'));
    check('no loose hits left, so it hunts again', !/finish/.test(why()), why());
    // Hits at E5, E6, E7: sinking at E7 could be a cruiser or the submarine.
    await tap('E5'); await report('hit');
    await tap('E6'); await report('hit');
    await tap('E7'); await report('sunk');
    check('several ships fit: it asks which', !$('#which').hidden && $$('#ships-to-pick button').length === 2,
      $$('#ships-to-pick button').map(b => b.textContent).join());
    check('and offers only ships that fit', $$('#ships-to-pick button').every(b => /Cruiser|Submarine/.test(b.textContent)));
    click($$('#ships-to-pick button').find(b => /Submarine/.test(b.textContent)));
    await settle();
    check('the chosen ship is sunk', shots().slice(-1)[0] === 'E7:3' && $$('#fleet li.sunk').length === 2);
    check('the chooser closes', $('#which').hidden);
  });

  await section('Fixing a square', async () => {
    await tap('E6');
    check('a marked square says what it was', /^E6: hit$/.test(answer()) && /What happened at E6/.test($('#ask').textContent), answer());
    check('its result is pressed, and it can be cleared', $('[data-result="hit"]').getAttribute('aria-pressed') === 'true' && !$('[data-result="clear"]').hidden);
    await report('clear');
    check('clear takes the shot away', !shots().some(s => s.startsWith('E6')), shots().join());
    check('the board no longer fits a sunk submarine: it says so', $('#advice').classList.contains('trouble') && /don't fit/.test(answer()), answer());
    click($('#undo'));
    await settle();
    check('undo puts it back', shots().some(s => s === 'E6:hit') && !$('#advice').classList.contains('trouble'));
  });

  await section('Odds on every square', async () => {
    click($('#show-odds'));
    await tick();
    const shown = $$('.cell:not(.hit):not(.miss) .odds').filter(o => o.textContent !== '');
    check('unshot squares show their odds', shown.length > 50, shown.length);
    check('shot squares don\'t', $$('.cell.hit .odds, .cell.miss .odds').every(o => o.textContent === ''));
    check('likelier squares are shaded deeper', $$('.cell.heat').length > 50);
    await load(undefined);
    check('the choice is remembered', $('#show-odds').checked && $$('.cell .odds').some(o => o.textContent !== ''));
    check('and so is the game', shots().length === 5, shots().join());
    click($('#show-odds'));
    await tick();
  });

  await section('Rules', async () => {
    const was = shots().join();
    click($('#touch'));
    await settle();
    check('ships may not touch now', !app().game.touch && shots().join() === was);
    check('so the squares around a sunk ship are ruled out', app().analysis.odds[B().COLS.indexOf('B') + 0] === 0);
    click($('#undo'));
    await settle();
    check('undo brings the rule back', app().game.touch);
    click($('[data-fleet="seabattle"]'));
    await settle();
    check('sea battle: ten ships, none sunk, a new game', $$('#fleet li').length === 10 && shots().length === 0, shots().join());
    check('ships may not touch in sea battle', !$('#touch').checked && $('[data-fleet="seabattle"]').getAttribute('aria-checked') === 'true');
    await tap('J10');
    await report('sunk');
    check('a lone shot can sink a one-square ship: it asks which', !$('#which').hidden && $$('#ships-to-pick button').length === 4);
    click($('#ships-to-pick button'));
    await settle();
    check('and marks it', shots().join() === 'J10:6' && $$('#fleet li.sunk').length === 1, shots().join());
    click($('#undo'));
    await settle();
    click($('#undo'));
    await settle();
    check('undo goes back to the classic game', app().game.fleet === 'classic' && shots().length === 5, app().game.fleet + ' ' + shots().join());
  });

  await section('Keyboard', async () => {
    cell('C3').focus();
    cell('C3').dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    check('arrows move between squares', doc.activeElement === cell('D3'));
    doc.activeElement.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'm', bubbles: true }));
    await settle();
    check('M marks a miss', shots().slice(-1)[0] === 'D3:miss', shots().join());
    cell('A10').focus();
    cell('A10').dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    check('and stop at the edge', doc.activeElement === cell('A10'));
  });

  await section('New game', async () => {
    click($('#new-game'));
    await settle();
    check('clears the board, same fleet', shots().length === 0 && app().game.fleet === 'classic' && !$$('#fleet li.sunk').length);
    click($('#undo'));
    await settle();
    check('undo brings the old game back', shots().length === 6);
    click($('#new-game'));
    await settle();
  });

  await section('Saved games', async () => {
    await load('{not json');
    check('a broken save starts fresh', shots().length === 0 && /^Fire at/.test(answer()));
    await load({ game: { fleet: 'classic', shots: [{ cell: 0, hit: true }, { cell: 0, hit: false }, { cell: 500 }] } });
    check('bad shots in a save are dropped', shots().join() === 'A1:hit', shots().join());
  });

  await section('A whole game', async () => {
    await load(null);
    // Lay out a fleet, then fire wherever the helper says and answer truthfully.
    const rng = win.HLRandom.seeded(31);
    const layout = B().randomLayout('classic', true, rng);
    const shipAt = new Map();
    layout.forEach((cells, i) => cells.forEach(c => shipAt.set(c, i)));
    const left = layout.map(c => c.length);
    let guard = 0;
    while (!app().analysis.done && guard++ < 100) {
      const c = best();
      if (c === null) break;
      if (!shipAt.has(c)) { await report('miss'); continue; }
      const i = shipAt.get(c);
      if (--left[i] > 0) { await report('hit'); continue; }
      click($('[data-result="sunk"]'));
      await settle();
      if (!$('#which').hidden) {
        click($(`#ships-to-pick [data-ship="${i}"]`));
        await settle();
      }
    }
    check('every ship gets sunk', app().analysis.done && $$('#fleet li.sunk').length === 5, shots().length + ' shots');
    check('in a sensible number of shots', shots().length < 80, shots().length);
    check('it says so', /Every ship is sunk/.test(answer()) && new RegExp(`It took ${shots().length} shots`).test(why()), why());
    check('nothing left to fire at', !$('.cell.suggested') && $('#report').hidden);
  });

  summary.textContent = failed ? `${failed} failed, ${passed} passed` : `All ${passed} checks passed`;
  summary.className = failed ? 'fail' : 'pass';
  window.testResults = { passed, failed, failures };
})();
