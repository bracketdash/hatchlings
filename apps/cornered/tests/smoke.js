'use strict';

/* End-to-end feature tests: drive the game in an iframe through its real controls.
   The saved game is put back afterwards. Most games here run at Instant speed, so the
   computer's turns take no time. */
const KEY = 'cornered';
HLSmoke.run({ key: KEY, note: 'The rules and the computer have their own suites: node tests/engine.test.js and node tests/ai.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win;

  const OPTIONS = { speed: 2, odds: true, ask: true, patterns: false, names: false };
  /** A save: who plays, the new-game choices and the options, with or without a game. */
  const saved = (state, more = {}) => Object.assign({ v: 1, seats: ['manual', 'medium'], setup: { map: 'classic', length: 'standard' }, options: OPTIONS, state }, more);
  const OPEN = ['.........', '.A.......', '.........', '.........', '.........', '.........', '.........', '.......B.', '.........'];
  /** A game on an open board, in P1's Orders, with tiles set as { index: [owner, troops] }. */
  function position(tiles, { phase = 'orders', glory } = {}) {
    const E = win.Cornered.Engine;
    const s = E.createGame({ rows: OPEN, firstPlayer: 0 });
    if (phase === 'orders') E.endMuster(s);
    for (const [i, [owner, troops]] of Object.entries(tiles)) Object.assign(s.tiles[i], { owner, troops });
    if (glory) s.glory = glory;
    return JSON.parse(JSON.stringify(s));
  }

  async function load(save) {
    await t.load(save);
    win = t.win;
    await until(() => win.CorneredApp);
    await settle();
  }
  const app = () => win.CorneredApp.game;
  const settle = () => until(() => !app().busy || app().state.phase === 'over', { max: 20000 });

  const tiles = () => $$('#board .tile');
  const tile = (i) => tiles()[i];
  const troops = (i) => app().state.tiles[i].troops;
  const owner = (i) => app().state.tiles[i].owner;
  const status = () => $('#status').textContent;
  const hint = () => $('#hint').textContent;
  const shown = (id) => !$('#' + id).hidden;
  const tap = async (i, opts) => {
    tile(i).dispatchEvent(new win.MouseEvent('click', Object.assign({ bubbles: true, cancelable: true }, opts)));
    await tick(10);
    await settle();
  };
  const press = async (id) => { await t.click($('#' + id)); await settle(); };
  const seat = async (side, id) => { await t.click($(`.hl-seat:nth-child(${side + 1}) [data-id="${id}"]`)); await settle(); };
  const key = async (k, opts = {}) => {
    win.document.dispatchEvent(new win.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true }, opts)));
    await tick(10);
    await settle();
  };
  const KEEP = 10; // P1's Keep on the Classic and open boards (B2)

  /* ------------------------------------------------------------------ */

  await section('A first visit', async () => {
    await load(null);
    eq('a 9 × 9 battlefield', tiles().length, 81);
    check('the game is under way at once', /Your turn|P2 is playing/.test(status()), status());
    eq('P1 is Manual and P2 the AI at Mid', [$('.hl-seat:nth-child(1) [aria-checked="true"]').textContent, $('.hl-seat:nth-child(2) [aria-checked="true"]').textContent], ['Manual', 'Mid']);
    eq('the rows read like the MinnieMax control bar', [$$('.hl-seat__who').map((e) => e.textContent).join(), $('.hl-seat__label').textContent, $$('.hl-seat:nth-child(1) .hl-seat__levels button').map((b) => b.textContent).join()], ['P1,P2', 'AI', 'Low,Mid,High']);
    check('there is no first-move choice, sound switch or battle log', !$('#first') && !$('#opt-sound') && !$('#log'));
    check('both armies have a Glory meter', $$('.hl-score').length === 2 && /0 \/ 20 Glory/.test($('.hl-score').textContent));
    t.buttons('every tile is a button with a name', tiles());
    check('a tile says what it is', /^B2, Keep, P1 \d troops?/.test(tile(KEEP).getAttribute('aria-label')), tile(KEEP).getAttribute('aria-label'));
    t.fitsPhone();
  });

  await section('Muster', async () => {
    await load(saved(null));
    eq('you move first, placing troops', [status(), app().state.phase, app().state.reinforcements], ['Your turn', 'muster', 2]);
    check('your Keep is ringed as a place for them', tile(KEEP).classList.contains('is-placeable'));
    check('the facts say how many', /To place\s*2/.test($('#facts').textContent), $('#facts').textContent);
    await tap(KEEP);
    eq('a tap adds a troop', [troops(KEEP), app().state.reinforcements], [4, 1]);
    await tap(40);
    check('a tap somewhere else says where they go', /your own ringed tiles/.test(hint()) && $('#hint').classList.contains('is-error'), hint());
    await press('undo');
    eq('Undo takes the troop back', [troops(KEEP), app().state.reinforcements], [3, 2]);
    await tap(KEEP, { shiftKey: true });
    eq('Shift-click places them all at once, and Orders begin', [troops(KEEP), app().state.phase], [5, 'orders']);
    await load(saved(null));
    await press('auto');
    eq('Auto-place places them for you', [app().state.reinforcements, app().state.phase], [0, 'orders']);
    check('and Undo still works', !$('#undo').disabled);
  });

  await section('Orders', async () => {
    await load(saved(position({ [KEEP]: [0, 5] })));
    check('Fortify waits for a tile, and there is no stepper yet', $('#fortify').disabled && !shown('send'));
    await tap(KEEP);
    check('a tap picks your tile and rings where it can go', tile(KEEP).classList.contains('is-picked') && $$('#board .is-target').length === 4);
    eq('it sends all but one, and you can change that', [shown('send'), $('#send-n').textContent], [true, '4']);
    await t.click($('#send-less'));
    eq('− sends one fewer', $('#send-n').textContent, '3');
    await tap(11);
    eq('a tap on a ringed tile claims it', [owner(11), troops(11), troops(KEEP), app().state.ordersLeft], [0, 3, 2, 1]);
    check('the army stays picked to march on', tile(11).classList.contains('is-picked'));
    await press('undo');
    eq('Undo takes the order back', [owner(11), troops(KEEP), app().state.ordersLeft], [-1, 5, 2]);
    await tap(KEEP);
    await tap(KEEP);
    check('tapping the picked tile again lets it go', !$$('#board .is-picked').length);
    await tap(KEEP);
    await press('fortify');
    check('Fortify puts up a shield, for an order', tile(KEEP).classList.contains('is-fort') && app().state.ordersLeft === 1);
  });

  await section('A battle', async () => {
    // P1's 5 at E5 beside P2's 2 at F5, with P1's 2 at F4 in support.
    await load(saved(position({ [KEEP]: [0, 3], 40: [0, 5], 41: [1, 2], 32: [0, 2] })));
    await tap(40);
    check('an enemy tile next to it is ringed in red, with the odds', tile(41).classList.contains('is-attack') && tile(41).querySelector('.odds').textContent === '5–2', tile(41).querySelector('.odds').textContent);
    tile(41).dispatchEvent(new win.PointerEvent('pointerover', { bubbles: true }));
    await tick(10);
    check('pointing at it spells out the battle', /^Attack F5: 5 against 2\. You take it/.test(hint()), hint());
    check('and marks the tile that would help', tile(32).classList.contains('is-support'));
    await tap(41);
    eq('the attack takes the tile', [owner(41), app().state.glory[0]], [0, 1]);
    check('the hint says what happened, and Momentum gives the order back', /^Captured F5, 5 against 2\. Momentum/.test(hint()) && app().state.ordersLeft === 2, hint());
    await t.click($('#opt-odds'));
    check('turning the odds off hides them', win.document.body.classList.contains('no-odds'));
    await t.click($('#opt-odds'));
  });

  await section('Ending a turn', async () => {
    await load(saved(position({ [KEEP]: [0, 3] })));
    await t.click($('#end'));
    check('with orders left, End turn asks again', /End turn\? 2 orders unused/.test($('#end').textContent) && $('#end').classList.contains('hl-confirming'), $('#end').textContent);
    await t.click($('#end'));
    await settle();
    check('a second tap ends it, and the computer plays its turn', status() === 'Your turn' && app().state.round === 2, status());
    await t.click($('#opt-ask'));
    await press('done');
    await t.click($('#end'));
    await settle();
    check('with asking turned off, one tap ends the turn', app().state.round === 3, app().state.round);
  });

  await section('Who plays each side', async () => {
    await load(saved(position({ [KEEP]: [0, 3] })));
    await seat(1, 'manual');
    await press('end');
    await press('end');
    eq('with two people playing, the turn passes to P2', [status(), app().state.current], ['P2 to move', 1]);
    check('and the scores drop "You"', !/You/.test($('#scores').textContent));
    await seat(1, 'low');
    check('making P2 the AI mid-turn lets it play at once', status() === 'P1 to move' || status() === 'Your turn', status());
    const round = app().state.round;
    await seat(0, 'high');
    await until(() => app().state.round > round || app().state.phase === 'over', { max: 20000 });
    check('the computer can play both sides', app().state.round > round || app().state.phase === 'over');
    await seat(0, 'manual');
    await until(() => status() === 'Your turn' || app().state.phase === 'over', { max: 20000 });
    check('and hands a side back when you take it, even mid-turn', (status() === 'Your turn' && !app().busy) || app().state.phase === 'over', status());
  });

  await section('Winning', async () => {
    await load(saved(position({ [KEEP]: [0, 3], 61: [0, 5], 69: [0, 5], 70: [1, 1] })));
    await tap(61);
    await tap(70);
    eq('storming the enemy Keep wins', [status(), app().state.phase], ['You win!', 'over']);
    check('the hint says how', /stormed the enemy Keep in round 1/.test(hint()), hint());
    check('the results table appears', shown('results') && /Tiles captured/.test($('#results').textContent));
    check('Play again replaces End turn', shown('again') && !shown('end') && !shown('undo'));
    await press('again');
    check('Play again starts a new game', app().state.phase !== 'over' && app().state.round === 1);
  });

  await section('A new game', async () => {
    await load(saved(position({ [KEEP]: [0, 3] })));
    $('#setup').open = true;
    await t.click($$('#length [role="radio"]')[0]);
    check('the length shows what it means', /First to 15 Glory, or the most after 20 rounds/.test($('#length-hint').textContent));
    await t.choose($('#map'), 'random');
    await tap(KEEP);
    await tap(11);
    await t.click($('#new'));
    check('mid-game, Start a new game asks again', /Tap again/.test($('#new').textContent) && app().state.tiles[11].owner === 0);
    await t.click($('#new'));
    await settle();
    check('a second tap starts it, with the new choices', app().state.gloryTarget === 15 && app().state.maxRounds === 20 && app().state.map.id === 'random');
    check('and a new board', tiles().length === 81 && app().state.round === 1);
  });

  await section('Options', async () => {
    await load(saved(position({ [KEEP]: [0, 3] })));
    await t.click($('#opt-patterns'));
    await t.click($('#opt-names'));
    await t.click($$('#speed [role="radio"]')[1]);
    await load(undefined);
    eq('options are kept after a reload', [$('#opt-patterns').checked, $('#opt-names').checked, $('#speed [aria-checked="true"]').textContent], [true, true, 'Fast']);
    check('and take effect', win.document.body.classList.contains('patterns') && win.document.body.classList.contains('tile-names'));
  });

  await section('Keys', async () => {
    await load(saved(position({ [KEEP]: [0, 5] })));
    await tap(KEEP);
    await key('[');
    eq('[ sends one fewer', $('#send-n').textContent, '3');
    await key(']');
    eq('] sends one more', $('#send-n').textContent, '4');
    await key('Escape');
    check('Esc lets the tile go', !$$('#board .is-picked').length);
    await tap(KEEP);
    await key('f');
    check('F fortifies the picked tile', app().state.tiles[KEEP].fort);
    await key('z');
    check('Z undoes', !app().state.tiles[KEEP].fort);
    await key('e');
    check('E asks before ending the turn early', $('#end').classList.contains('hl-confirming'));
    tile(KEEP).focus();
    await key('ArrowRight', { target: tile(KEEP) });
    tile(KEEP).dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await tick(10);
    check('arrow keys move along the board', win.document.activeElement === tile(KEEP + 1));
  });

  await section('Quick repeated taps', async () => {
    await load(saved(null));
    for (let k = 0; k < 6; k++) {
      tile(KEEP).dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
      await tick(5);
    }
    await settle();
    check('placing stops at the troops you have', troops(KEEP) === 5 && app().state.reinforcements === 0 && app().state.phase === 'orders', [troops(KEEP), app().state.reinforcements]);
    await load(saved(position({ [KEEP]: [0, 5] }), { options: Object.assign({}, OPTIONS, { speed: 0 }) }));
    await tap(KEEP);
    tile(11).dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    tile(11).dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    tile(12).dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await tick(600);
    await settle();
    eq('taps while troops march are ignored', [owner(11), troops(11), owner(12), app().state.ordersLeft], [0, 4, -1, 1]);
  });

  await section('Saved games', async () => {
    await load(saved(position({ [KEEP]: [0, 5] })));
    await tap(KEEP);
    await tap(11);
    await load(undefined);
    eq('the game is still there after a reload', [owner(11), troops(11)], [0, 4]);
    await load('{not json');
    check('a broken save starts a fresh game', tiles().length === 81 && app().state.round === 1);
    await load(saved(position({ [KEEP]: [0, 5] }), { seats: ['you', 'hard'] }));
    eq('a save from before keeps who plays each side', app().seats, ['manual', 'high']);
    await load({ seats: ['robot', 7], setup: { map: 'moon', length: 'forever' }, options: { speed: 9, odds: 'yes' }, state: { size: 9, tiles: [1, 2, 3] } });
    check('a nonsense save is cleaned up', tiles().length === 81 && app().seats.join() === 'manual,medium' && app().setup.map === 'classic' && app().options.speed === 0 && app().options.odds === true, JSON.stringify([app().seats, app().setup, app().options]));
  });

  await section('A big screen', async () => {
    await load(saved(null));
    await t.wide(1440, async () => {
      const b = $('#board').getBoundingClientRect();
      const s = $('#seats').getBoundingClientRect();
      check('the board is square', Math.abs(b.width - b.height) < 2);
      check('the players sit beside it, not under it', s.left > b.right && s.top < b.bottom);
    });
  });
});
