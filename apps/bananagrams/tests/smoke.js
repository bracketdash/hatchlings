'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls. */
HLSmoke.run({ key: 'bananagrams', note: "The solver has its own suite: node tests/solver.test.js." }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  /** Reload the page: with nothing saved, or with `saved` (undefined keeps what's there). */
  async function load(...saved) {
    await t.load(saved.length ? saved[0] : null);
    ({ win, doc } = t);
  }

  const message = () => $('#message').textContent;
  const state = () => ['is-busy', 'is-done', 'is-error', 'is-quiet'].find((s) => $('#message').classList.contains(s));
  const settled = () => until(() => state() !== 'is-busy', { max: 20000 });
  /** The board as rows of letters, " " for an empty square. */
  const board = () => $$('#board .row').map((r) => [...r.querySelectorAll('.cell')].map((c) => c.textContent || ' ').join(''));
  /** What's wrong with the board, or "": every tile once, every run a word, all joined up. */
  function problems(tiles) {
    const words = new Set(win.HLWords.list('bananagrams'));
    const rows = board(), cols = rows[0] ? rows[0].length : 0;
    const on = rows.join('').replaceAll(' ', '').split('').sort().join('');
    if (on !== [...tiles].sort().join('')) return `board letters ${on}`;
    const runs = [...rows, ...Array.from({ length: cols }, (_, c) => rows.map((r) => r[c]).join(''))].flatMap((l) => l.split(' '));
    const bad = runs.filter((w) => w.length > 1 && !words.has(w));
    return bad.length ? `not words: ${bad.join(', ')}` : '';
  }
  async function solveWith(tiles, blacklist = '', how = 'button') {
    await t.type($('#tiles'), tiles);
    await t.type($('#blacklist'), blacklist);
    if (how === 'button') await t.click($('#solve'));
    else await t.key($(how), 'Enter');
  }

  /* ------------------------------------------------------------------ */

  await load();

  await section('First visit', async () => {
    check('a box for the tiles and one for words to leave out', $('#tiles') && $('#blacklist'));
    check('one Solve button', $('#solve').textContent === 'Solve' && $$('.hl-btn--primary').length === 1);
    check('no board and no message yet', board().length === 0 && message() === '');
    t.fitsPhone();
  });

  await section('No tiles', async () => {
    await solveWith('');
    eq('Solve with no tiles asks for them, not "no solution"', [message(), state()], ['Type your tiles first.', 'is-quiet']);
    await solveWith('cat');
    await settled();
    await solveWith(' 12 ');
    eq('and clears the last board', [board().length, $('#tray').textContent, message()], [0, '', 'Type your tiles first.']);
  });

  await section('Solving', async () => {
    await solveWith('Hatchlings are fun!');
    eq('the tiles are cleaned up: letters only, small', $('#tiles').value, 'hatchlingsarefun');
    check('it shows it\'s working', state() === 'is-busy' || state() === 'is-done');
    await settled();
    eq('then says it\'s solved', [message(), state()], ['Solved!', 'is-done']);
    eq('every tile on the board, every line a word', problems('hatchlingsarefun'), '');
    eq('none left in the tray', $('#tray').textContent, '');
    t.fitsPhone('a 16-tile board fits a phone');
    await solveWith('cat', '', '#tiles');
    await settled();
    eq('Enter in the tiles box solves too', [message(), board().join('|')], ['Solved!', 'cat']);
    await solveWith('dog', '', '#blacklist');
    await settled();
    eq('and Enter in the blacklist', [message(), problems('dog')], ['Solved!', '']);
  });

  await section('No solution', async () => {
    await solveWith('qqqq');
    await settled();
    eq('it says when the tiles can\'t all be played', [message(), state()], ['No grid uses every tile. Wait for the next peel, or dump a hard letter.', 'is-error']);
    eq('the unplayed tiles stay in the tray', $('#tray').textContent, 'qqqq');
    await solveWith('cat', 'Cat, ACT!');
    eq('the blacklist is cleaned up too', $('#blacklist').value, 'cat,act');
    await settled();
    await solveWith('cat', 'cat act');
    eq('spaces split words as commas do', $('#blacklist').value, 'cat,act');
    await settled();
    check('blacklisted words aren\'t used', state() === 'is-error' || !board().some((r) => /cat|act/.test(r)), board().join('|'));
    await solveWith('cat', 'cat,act,ta,at');
    await settled();
    eq('with every way out blacklisted, no solution', state(), 'is-error');
  });

  await section('Stopping a long search', async () => {
    // A hand with a Q that takes millions of steps.
    await solveWith('rtoqwoxreaednnaea');
    await tick(300);
    check('it searches for a while', state() === 'is-busy' && message() === 'Solving…');
    check('showing its current attempt', board().length > 0);
    doc.defaultView.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await tick(50);
    eq('Escape stops it', [state(), message()], ['is-quiet', 'Stopped.']);
    const before = board().join('|');
    await tick(300);
    eq('and it stays stopped', [board().join('|'), message()], [before, 'Stopped.']);
    await solveWith('rtoqwoxreaednnaea');
    await tick(100);
    const help = doc.querySelector('dialog.hl-help');
    help.showModal();
    doc.defaultView.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    help.close();
    await tick(50);
    eq('Escape that closes How to play leaves the search running', state(), 'is-busy');
    doc.defaultView.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await tick(50);
    await solveWith('bananagrams');
    await settled();
    eq('a new solve starts fresh', [message(), problems('bananagrams')], ['Solved!', '']);
  });

  await section('Saving', async () => {
    await load();
    await solveWith('hatchlingsarefun', 'hat, fun');
    await settled();
    const solved = board().join('|');
    await load(undefined);
    eq('the boxes come back after a reload', [$('#tiles').value, $('#blacklist').value], ['hatchlingsarefun', 'hat,fun']);
    await settled();
    eq('and a solved board comes back too, the same one', [message(), board().join('|')], ['Solved!', solved]);
    await t.type($('#tiles'), 'catdog');
    await load(undefined);
    check('tiles changed since the solve: they come back, but no board until Solve', $('#tiles').value === 'catdog' && $('#output').hidden && board().length === 0);
    await solveWith('rtoqwoxreaednnaea');
    await tick(100);
    await load(undefined);
    await tick(100);
    check('a search still running isn\'t started again', $('#tiles').value === 'rtoqwoxreaednnaea' && $('#output').hidden);
    await solveWith('qqqq');
    await settled();
    await load(undefined);
    check('nor is one that found no grid', $('#tiles').value === 'qqqq' && $('#output').hidden);
    await load('{ broken');
    check('a broken save starts fresh', $('#tiles').value === '' && $('#blacklist').value === '' && $('#output').hidden);
    await load({ tiles: 42, blacklist: ['cat'], solved: 'yes' });
    check('a bad save is cleaned up', $('#tiles').value === '' && $('#blacklist').value === '' && $('#output').hidden);
    await load({ tiles: 'dog', blacklist: '', solved: true });
    await settled();
    eq('a save marked solved is solved on loading', [message(), problems('dog')], ['Solved!', '']);
  });

  await section('A big screen', async () => {
    await solveWith('hatchlingsarefun');
    await settled();
    await t.wide(1440, async () => {
      const b = $('#board').getBoundingClientRect(), s = $('#solve').getBoundingClientRect();
      check('the board sits beside the boxes', b.left > s.right && b.top < s.bottom, `${s.right} ${b.left}`);
      const panes = $$('.hl-pane').map((p) => p.getBoundingClientRect());
      check('the pair is centered', Math.abs((panes[0].left + panes[1].right) / 2 - 720) < 40, `${panes[0].left} ${panes[1].right}`);
    });
  });
});
