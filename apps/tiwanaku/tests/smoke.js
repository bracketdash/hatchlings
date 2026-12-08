'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real UI. */
(async () => {
  const frame = document.getElementById('app');
  const out = document.getElementById('results');
  const summary = document.getElementById('summary');
  const KEY = 'tiwanaku-solver/v2', OLD_KEY = 'tiwanaku-solver/v1';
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

  const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));

  async function load(clear) {
    if (clear) { localStorage.removeItem(KEY); localStorage.removeItem(OLD_KEY); }
    await new Promise(res => {
      frame.onload = res;
      frame.src = '../index.html?t=' + Date.now();
    });
    win = frame.contentWindow;
    doc = win.document;
    await tick(30);
  }

  const $ = s => doc.querySelector(s);
  const $$ = s => [...doc.querySelectorAll(s)];
  const st = () => win.TiwanakuApp.state();
  const P = () => win.eval('Puzzle');
  const cell = i => $(`.cell[data-i="${i}"]`);
  const board = () => st().board;
  const msg = () => $('#message').textContent;
  const bar = () => $('#status-bar').className;

  function fire(target, type, opts = {}) {
    const Ctor = type.startsWith('key') ? win.KeyboardEvent : type.startsWith('pointer') ? win.PointerEvent : win.MouseEvent;
    target.dispatchEvent(new Ctor(type, { bubbles: true, cancelable: true, ...opts }));
  }
  const click = target => fire(target, 'click');
  const act = name => click($(`[data-action="${name}"]`));
  const key = (k, opts = {}) => fire(doc.body, 'keydown', { key: k, ...opts });
  const center = node => {
    const r = node.getBoundingClientRect();
    return { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
  };
  /** Press on the first tile, drag over the rest, let go: one paint stroke. */
  function paint(...tiles) {
    fire(cell(tiles[0]), 'pointerdown', { ...center(cell(tiles[0])), button: 0, pointerId: 1 });
    for (const i of tiles.slice(1)) fire(doc, 'pointermove', { ...center(cell(i)), buttons: 1, pointerId: 1 });
    fire(doc, 'pointerup', { pointerId: 1 });
  }
  const brush = (kind, value) => $(`.brush[data-kind="${kind}"][data-value="${value ?? ''}"]`);
  const pick = (kind, value) => click(brush(kind, value));
  const size = k => $(`.sizes [data-size="${k}"]`);

  async function section(name, fn) {
    const h = document.createElement('li');
    h.style.listStyle = 'none';
    h.style.marginTop = '8px';
    h.innerHTML = `<b>${name}</b>`;
    out.appendChild(h);
    try { await fn(); } catch (err) { check(`${name}: no errors`, false, err.message); console.error(err); }
  }

  /* ------------------------------------------------------------------ */

  await load(true);

  await section('First visit', () => {
    check('Hatchlings header says Tiwanaku Solver', $('.header h1').textContent === 'Tiwanaku Solver' && doc.title === 'Tiwanaku Solver');
    check('theme colour matches the header', $('meta[name="theme-color"]').content === win.getComputedStyle(doc.documentElement).getPropertyValue('--hl-header-bg').trim());
    {
      // The header colour comes from the shared stylesheet, light or dark.
      const probe = doc.createElement('i');
      probe.style.color = win.getComputedStyle(doc.documentElement).getPropertyValue('--hl-header-bg');
      doc.body.appendChild(probe);
      const want = win.getComputedStyle(probe).color;
      probe.remove();
      check('header uses the Hatchlings header colour', !!want && win.getComputedStyle($('.header')).backgroundColor === want);
    }
    check('long board, every tile hidden', $$('.cell').length === 45 && $$('.cell.hidden').length === 45);
    check('Long is the chosen size', size('classic').getAttribute('aria-checked') === 'true' && size('short').getAttribute('aria-checked') === 'false');
    check('Grass brush picked to start', brush('terrain', 0).getAttribute('aria-checked') === 'true');
    check('Solve Puzzle is off', $('#solve-btn').disabled && !$('#solve-btn').classList.contains('ready'));
    check('undo, redo and clear are off', $('#undo-btn').disabled && $('#redo-btn').disabled && $('#clear-btn').disabled);
    check('message says how to start', /tap the tiles/.test(msg()));
    check('Possible Terrains and Possible Crops start off', $('#terrains-btn').getAttribute('aria-pressed') === 'false'
      && $('#cands-btn').getAttribute('aria-pressed') === 'false' && !$('.tmarks') && !$('.pencil'));
    check('no How it works section any more', !$('details') && !$('#crop-legend'));
    check('no Play/Build modes or Hint left', !$('[data-action="hint"]') && !$('.mode-tab') && !$('[data-action="mode-build"]'));
  });

  await section('Official names and pictures', () => {
    const names = $$('#terrain-brushes .brush').map(b => b.textContent.trim());
    check('terrain brushes: Hidden, Grass, Rock, Dirt, Sand', names.join() === 'Hidden,Grass,Rock,Dirt,Sand', names.join());
    const crops = $$('#crop-brushes .brush').map(b => b.textContent.replace(/\d/g, '').replace('✕', '').trim());
    check('crop brushes: No crop and the five plants in level order',
      crops.join() === 'No crop,Sweet Potato,Coca Leaf,Chili,Corn,Quinoa', crops.join());
    const tok = brush('crop', 3).querySelector('.token');
    check('a crop token shows its plant picture and level badge', !!tok.querySelector('use[href="#i-chili"]') && tok.querySelector('b').textContent === '3');
    check('crop tokens are round, not stretched', Math.abs(tok.offsetWidth - tok.offsetHeight) <= 1, `${tok.offsetWidth}×${tok.offsetHeight}`);
    const ids = ['i-grass', 'i-rock', 'i-dirt', 'i-sand', 'i-hidden', 'i-potato', 'i-coca', 'i-chili', 'i-corn', 'i-quinoa'];
    check('every terrain and crop icon exists', ids.every(id => doc.getElementById(id)));
  });

  await section('Brushes', () => {
    pick('terrain', 2);
    check('clicking a brush picks it', brush('terrain', 2).getAttribute('aria-checked') === 'true' && brush('terrain', 0).getAttribute('aria-checked') === 'false');
    key('s');
    check('S picks Sand', st().brush.kind === 'terrain' && st().brush.value === 3);
    key('h');
    check('H picks Hidden', st().brush.kind === 'terrain' && st().brush.value === null);
    key('4');
    check('4 picks Corn', st().brush.kind === 'crop' && st().brush.value === 4 && brush('crop', 4).getAttribute('aria-checked') === 'true');
    key('0');
    check('0 picks No crop', st().brush.kind === 'crop' && st().brush.value === null);
    key('g');
    check('G picks Grass', st().brush.kind === 'terrain' && st().brush.value === 0);
  });

  await section('Painting tiles', () => {
    paint(0);
    check('a tap paints the tile', board().terrain[0] === 0 && cell(0).classList.contains('t0'));
    check('one undo step', st().history.length === 1 && !$('#undo-btn').disabled);
    paint(0);
    check('tapping again takes it back off', board().terrain[0] === null);
    act('undo');
    check('undo puts it back', board().terrain[0] === 0);
    paint(1, 2, 3);
    check('dragging paints every tile passed over', [1, 2, 3].every(i => board().terrain[i] === 0));
    check('a drag is one undo step', st().history.length === 2);
    paint(9, 27);
    check('a fast drag fills the tiles in between', board().terrain[18] === 0);
    act('undo');
    pick('crop', 2);
    paint(40);
    check('a crop on a hidden tile is refused', board().crop[40] === null && /terrain first/.test(msg()));
    paint(0);
    check('a crop goes on uncovered land', board().crop[0] === 2 && !!cell(0).querySelector('.token'));
    pick('terrain', 1);
    paint(0);
    check('changing the terrain keeps the crop', board().terrain[0] === 1 && board().crop[0] === 2);
    pick('crop', 2);
    paint(0);
    check('tapping a crop again removes it', board().crop[0] === null);
    act('undo');
    pick('terrain', null);
    paint(0);
    check('the Hidden brush clears terrain and crop', board().terrain[0] === null && board().crop[0] === null);
    const steps = st().history.length;
    pick('crop', null);
    paint(1);
    check('No crop on a tile without one changes nothing', board().crop[1] === null && st().history.length === steps);
  });

  await section('Rule checks', () => {
    act('clear');
    check('Clear empties the board', $$('.cell.hidden').length === 45);
    pick('terrain', 0);
    paint(0, 1);
    pick('crop', 1);
    paint(0);
    paint(1);
    check('repeated crop circled', cell(0).classList.contains('conflict') && cell(1).classList.contains('conflict'));
    check('status bar turns red with the reason', /invalid/.test(bar()) && /Sweet Potato/.test(msg()));
    check('Solve Puzzle stays off', $('#solve-btn').disabled);
    pick('crop', 2);
    paint(1);
    check('fixing it clears the warning', !$('.cell.conflict') && !/invalid/.test(bar()));

    // Same-terrain areas may not touch at a corner (long board: 9 columns).
    act('clear');
    pick('terrain', 0);
    paint(0); paint(10);
    pick('terrain', 2);
    paint(1); paint(9);
    check('corner-touching areas circled', [0, 1, 9, 10].every(i => cell(i).classList.contains('conflict')) && /corner/.test(msg()));
    pick('terrain', null);
    paint(1);
    check('no warning while a tile between is hidden', !$('.cell.conflict'));

    // Row 0: Grass Grass Hidden Rock Rock Rock Sand Sand Sand
    // Row 1: Dirt x5, Grass x4  -> the first Grass area can reach 3 tiles at most.
    act('clear');
    pick('terrain', 0); paint(0, 1); paint(14, 15, 16, 17);
    pick('terrain', 1); paint(3, 4, 5);
    pick('terrain', 3); paint(6, 7, 8);
    pick('terrain', 2); paint(9, 10, 11, 12, 13);
    check('the test board itself breaks no rule', !$('.cell.conflict'), msg());
    pick('crop', 4); paint(0);
    check('a crop too big for what its area can reach is flagged', cell(0).classList.contains('conflict') && /at most/.test(msg()));
    pick('crop', null); paint(0);
    act('toggle-cands');
    const marks = [...cell(0).querySelectorAll('.pencil span')].map(s => s.textContent).join('');
    check('possible crops respect the limit', marks.length > 0 && [...marks].every(v => Number(v) <= 3), marks);
    act('toggle-cands');
  });

  await section('Solve Puzzle', () => {
    act('example');
    const b = board();
    check('Example fills the land and some crops', b.terrain.every(t => t !== null) && b.crop.some(c => c !== null) && b.crop.some(c => c === null));
    const open = b.crop.filter(c => c === null).length;
    const btn = $('#solve-btn');
    check('Solve Puzzle lights up', !btn.disabled && btn.classList.contains('ready'));
    check('status bar turns green', /complete/.test(bar()) && /Enough clues/.test(msg()));
    const answer = P().analyze(b).solution;
    act('solve');
    check('the solution fills every open tile', $$('.cell.solved').length === open && $$('.cell .token').length === 45);
    check('solved crops are the one answer', $$('.cell.solved').every(c => {
      const i = Number(c.dataset.i);
      return c.querySelector('.token b').textContent === String(answer[i]);
    }));
    check('the board itself is unchanged', board().crop.filter(c => c === null).length === open);
    check('button now says Hide Solution', btn.textContent === 'Hide Solution' && btn.classList.contains('showing'));
    act('solve');
    check('Hide Solution hides it again', !$('.cell.solved') && btn.textContent === 'Solve Puzzle');
    key('Enter');
    check('Enter solves too', $$('.cell.solved').length === open);
    pick('crop', null);
    const clue = b.crop.findIndex(c => c !== null);
    paint(clue);
    check('editing the board hides the solution', !$('.cell.solved'));
  });

  await section('Mid-game: not enough clues yet', () => {
    act('clear');
    act('example');
    const b = board();
    // Hide much of the land, like a game that has only just begun.
    const keep = new Set(b.crop.map((c, i) => (c !== null ? i : -1)).filter(i => i >= 0));
    pick('terrain', null);
    for (let i = 0; i < 45; i++) if (!keep.has(i) && i % 3) paint(i);
    const a = P().analyze(board());
    check('Solve Puzzle waits while more than one answer fits', a.unique || $('#solve-btn').disabled);
    check('the message says to add clues', a.unique || /clue|Uncover/.test(msg()), msg());
    act('toggle-cands');
    const open = board().terrain.filter((t, i) => t !== null && board().crop[i] === null).length;
    check('Possible Crops pencils in the open tiles', $$('.cell .pencil').length === open, `${$$('.cell .pencil').length} of ${open}`);
    check('Possible Crops button shows it is on', $('#cands-btn').getAttribute('aria-pressed') === 'true');
    key('c');
    check('C turns it off', !$('.cell .pencil') && $('#cands-btn').getAttribute('aria-pressed') === 'false');
  });

  await section('More keyboard shortcuts', () => {
    key('r');
    check('R picks Rock', st().brush.kind === 'terrain' && st().brush.value === 1);
    key('d');
    check('D picks Dirt', st().brush.kind === 'terrain' && st().brush.value === 2);
    key('3');
    key('Delete');
    check('Delete picks No crop', st().brush.kind === 'crop' && st().brush.value === null);
    key('3');
    key('Backspace');
    check('Backspace picks No crop', st().brush.kind === 'crop' && st().brush.value === null);
    act('clear');
    key('g');
    paint(0);
    const h = st().history.length;
    key('z', { ctrlKey: true });
    check('Ctrl+Z undoes', board().terrain[0] === null && st().history.length === h - 1);
    key('y', { ctrlKey: true });
    check('Ctrl+Y redoes', board().terrain[0] === 0);
    key('z', { ctrlKey: true });
    key('z', { ctrlKey: true, shiftKey: true });
    check('Ctrl+Shift+Z redoes too', board().terrain[0] === 0);
    act('undo');
    paint(1);
    check('a new change clears redo', $('#redo-btn').disabled && !st().future.length);
  });

  await section('Areas that meet at a corner must join', () => {
    act('clear');
    pick('terrain', 0);
    paint(0, 1);
    paint(11, 12);
    pick('crop', 1);
    paint(0);
    paint(12);
    check('the same crop in both parts is circled', cell(0).classList.contains('conflict') && cell(12).classList.contains('conflict'));
    check('the message explains why', /meet at a corner/.test(msg()) && /invalid/.test(bar()), msg());
    pick('crop', 2);
    paint(12);
    check('a different crop is fine', !$('.cell.conflict') && !/invalid/.test(bar()));
    act('clear');
    pick('terrain', 0);
    paint(0, 1, 2);
    paint(12, 13);
    check('parts too big to join are flagged', /more than 5 tiles/.test(msg()) && [0, 1, 2, 12, 13].every(i => cell(i).classList.contains('conflict')), msg());
  });

  await section('When nothing is left to solve', () => {
    act('clear');
    pick('terrain', 0);
    paint(0);
    pick('crop', 1);
    paint(0);
    check('every uncovered tile has its crop: says to uncover more', /Uncover more land/.test(msg()) && $('#solve-btn').disabled);
    key('Enter');
    check('Enter does nothing while Solve is off', !st().showSolution);
    act('example');
    const answer = P().analyze(board()).solution;
    for (let i = 0; i < 45; i++) {
      if (board().crop[i] !== null) continue;
      pick('crop', answer[i]);
      paint(i);
    }
    check('a fully copied board says it is complete', /Board complete/.test(msg()) && /complete/.test(bar()), msg());
    check('Solve stays off: nothing left to work out', $('#solve-btn').disabled);
  });

  await section('Solve details', () => {
    act('example');
    key('Enter');
    check('solution showing', st().showSolution && !!$('.cell.solved'));
    key('Escape');
    check('Escape hides it', !st().showSolution && !$('.cell.solved'));
    act('solve');
    act('toggle-cands');
    check('possible crops are not drawn over solved tiles', !$('.cell.solved .pencil'));
    act('toggle-cands');
    act('undo');
    check('undo hides the solution too', !st().showSolution);
    // Hide an uncovered tile without a crop: if the rest still decides every crop,
    // solving leaves that tile hidden.
    act('example');
    const i = board().crop.findIndex(c => c === null);
    pick('terrain', null);
    paint(i);
    if (!$('#solve-btn').disabled) {
      act('solve');
      check('solving mid-game leaves hidden tiles hidden', cell(i).classList.contains('hidden') && !cell(i).querySelector('.token'));
      act('solve');
    } else {
      check('with land hidden, Solve waits for more clues', /clue|certain/.test(msg()), msg());
    }
    const h = st().history.length;
    click(size('classic'));
    check('picking the size already in use changes nothing', st().history.length === h && $$('.cell').length === 45);
  });

  await section('Possible Terrains', () => {
    act('clear');
    act('toggle-terrains');
    check('the button shows it is on', $('#terrains-btn').getAttribute('aria-pressed') === 'true');
    check('a blank board: every terrain possible on every tile',
      $$('.cell .tmarks').length === 45 && $$('.cell .tmarks span.on').length === 45 * 4);
    check('the tile says so for screen readers', /could be Grass or Rock or Dirt or Sand/.test(cell(0).getAttribute('aria-label')));
    pick('terrain', 0);
    paint(0, 1, 2, 3, 4);
    const marks = i => [...cell(i).querySelectorAll('.tmarks span')].map(x => x.classList.contains('on') ? 1 : 0).join('');
    check('uncovered tiles lose their marks', !cell(0).querySelector('.tmarks'));
    check('Grass ruled out where it would make an area of 6', marks(5) === '0111' && marks(13) === '0111', `${marks(5)} ${marks(13)}`);
    key('t');
    check('T turns it off', !$('.tmarks') && $('#terrains-btn').getAttribute('aria-pressed') === 'false');
    // Grass holds a Chili (3) in 2 tiles and can only grow into tile 2.
    act('clear');
    pick('terrain', 0); paint(0, 1);
    pick('terrain', 1); paint(9, 10, 11);
    pick('terrain', 2); paint(3); paint(12);
    pick('crop', 3); paint(0);
    key('t');
    check('a tile with one terrain left shows it as a ghost tile', cell(2).classList.contains('tsure')
      && !!cell(2).querySelector('use[href="#i-grass"]') && /could be Grass$/.test(cell(2).getAttribute('aria-label')),
      cell(2).getAttribute('aria-label'));
    act('toggle-cands');
    check('both toggles can be on together', !!$('.tmarks') && !!$('.pencil'));
    act('toggle-cands');
    pick('crop', 1); paint(0); paint(1);
    check('no terrain marks while the board breaks a rule', !$('.tmarks'));
    act('undo');
    act('undo');
    key('t');
  });

  await section('Messages fit in two short lines', () => {
    act('clear');
    const lines = () => $$('#message span').map(x => x.textContent);
    check('a long message is split in two', lines().length === 2, lines().join(' | '));
    check('each line is short', lines().every(l => l.split(' ').length <= 9), lines().join(' | '));
    check('nothing is lost in the split, and it still reads as a sentence', lines().join(' ') === 'Pick a terrain or crop, then tap the tiles to copy your game board.'
      && msg() === lines().join(' '), msg());
    pick('terrain', 0); paint(0, 1);
    pick('crop', 1); paint(0); paint(1);
    const twoSentences = lines();
    check('splits fall between sentences when they can', twoSentences.length === 2
      && twoSentences[0] === 'Sweet Potato (1) appears twice in one area.', twoSentences.join(' | '));
    act('example');
    check('an 8-word message stays on one line', lines().length === 1 && /Enough clues/.test(msg()), lines().join(' | '));
    const answer = P().analyze(board()).solution;
    for (let i = 0; i < 45; i++) if (board().crop[i] === null) { pick('crop', answer[i]); paint(i); }
    check('a short message stays on one line', lines().length === 1 && /Board complete/.test(msg()), lines().join(' | '));
  });

  await section('Board size', () => {
    const before = JSON.stringify(st().board);
    click(size('short'));
    check('Short gives a blank 5 × 5 board', $$('.cell').length === 25 && $$('.cell.hidden').length === 25);
    check('Short is now the chosen size', size('short').getAttribute('aria-checked') === 'true');
    check('says undo brings the last board back', /Undo/.test(msg()));
    act('undo');
    check('undo brings back the long board', $$('.cell').length === 45 && JSON.stringify(board()) === before);
    act('redo');
    check('redo goes back to short', $$('.cell').length === 25);
    act('example');
    check('Example works on the short board', board().terrain.every(t => t !== null) && !$('#solve-btn').disabled);
  });

  await section('Saved between visits', async () => {
    act('toggle-terrains');
    const before = JSON.stringify({ b: st().board, h: st().history.length, br: st().brush, t: st().showTerrains });
    await load(false);
    const after = JSON.stringify({ b: st().board, h: st().history.length, br: st().brush, t: st().showTerrains });
    check('board, brush, undo history and toggles restored', before === after && $('#terrains-btn').getAttribute('aria-pressed') === 'true');
    act('toggle-terrains');
  });

  await section('Undo back to the very start', () => {
    let guard = 0;
    while (!$('#undo-btn').disabled && guard++ < 500) act('undo');
    check('history fully unwound', st().history.length === 0);
    check('back to the blank first board', $$('.cell').length === 45 && $$('.cell.hidden').length === 45);
    act('redo');
    check('redo still works from the start', board().terrain[0] === 0);
  });

  await section('Generated examples follow the rules', () => {
    let bad = 0, notUnique = 0;
    for (let k = 0; k < 20; k++) {
      const { solution: s, start } = P().generatePuzzle(5, 9);
      const { id } = P().findRegions(s), { around } = P().neighbors(5, 9);
      for (let i = 0; i < 45; i++) for (const j of around[i]) if (s.terrain[i] === s.terrain[j] && id[i] !== id[j]) bad++;
      const b = { rows: 5, cols: 9, terrain: s.terrain.slice(), crop: start.crop.slice() };
      if (P().countSolutions(b, 2).count !== 1) notUnique++;
    }
    check('20 examples, no same-terrain areas touching', bad === 0, `${bad} touches`);
    check('every example has exactly one answer', notUnique === 0, `${notUnique} not unique`);
  });

  await section('Damaged or odd saves', async () => {
    localStorage.setItem(KEY, '{not json');
    await load(false);
    check('an unreadable save starts fresh', $$('.cell').length === 45 && $$('.cell.hidden').length === 45);
    const odd = {
      board: { rows: 5, cols: 5, terrain: new Array(25).fill(1), crop: new Array(25).fill(null) },
      brush: { kind: 'paint', value: 9 }, showCandidates: true, history: [{ nope: 1 }], future: 'x',
    };
    localStorage.setItem(KEY, JSON.stringify(odd));
    await load(false);
    check('a valid board loads even with odd extras', $$('.cell').length === 25 && board().terrain.every(t => t === 1));
    check('a bad brush falls back to Grass', st().brush.kind === 'terrain' && st().brush.value === 0);
    check('bad history entries are dropped', st().history.length === 0 && st().future.length === 0);
    check('Possible Crops setting is remembered', $('#cands-btn').getAttribute('aria-pressed') === 'true');
    const big = { ...odd, board: { rows: 7, cols: 10, terrain: new Array(70).fill(null), crop: new Array(70).fill(null) } };
    localStorage.setItem(KEY, JSON.stringify(big));
    await load(false);
    check('a board of an unofficial size is not loaded', $$('.cell').length === 45);
  });

  await section('Board from the earlier version', async () => {
    const old = { board: { rows: 5, cols: 5, terrain: new Array(25).fill(2), crop: new Array(25).fill(null) }, mode: 'build' };
    localStorage.removeItem(KEY);
    localStorage.setItem(OLD_KEY, JSON.stringify(old));
    await load(false);
    check('an old saved board carries over', $$('.cell').length === 25 && board().terrain.every(t => t === 2));
    await load(true);
    check('a fresh start is blank again', $$('.cell.hidden').length === 45);
  });

  summary.textContent = failed ? `${failed} failed, ${passed} passed` : `All ${passed} checks passed`;
  summary.className = failed ? 'fail' : 'pass';
  window.testResult = { passed, failed, failures };
})();
