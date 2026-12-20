'use strict';

/* End-to-end feature tests: drive the game in an iframe through its real controls.
   The saved game is put back afterwards. The games here run at Instant speed, so the
   AI's turns take no time. */
const KEY = 'shardkeepers';
HLSmoke.run({ key: KEY, note: 'The rules and the AI have their own suites: node tests/engine.test.js and node tests/ai.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win;

  const OPTIONS = { speed: 2 };
  /** A save: who plays, the new-game choice and the options, with or without a game. */
  const saved = (state, more = {}) => Object.assign({ v: 1, seats: ['manual', 'medium'], setup: { target: 20 }, options: OPTIONS, state }, more);
  const keyOf = (name) => Object.keys(win.SK.engine.CARDS).find((k) => win.SK.engine.CARDS[k].name === name);

  /** A game with P1 to move: the market set to these heroes, P1 holding `pool` shards. */
  function position({ market = ['Harbor Lookout', 'Coal Runner', 'Oathsworn Bryn', 'The Iron Saint'], pool = {}, renown = [0, 0], realms, current = 0, seed = 5 } = {}) {
    const E = win.SK.engine;
    const s = E.createGame({ seed });
    for (const tier of [1, 2, 3]) { s.decks[tier].push(...s.market[tier]); s.market[tier] = []; }
    for (const name of market) {
      const k = keyOf(name);
      const tier = E.CARDS[k].tier;
      s.decks[tier].splice(s.decks[tier].indexOf(k), 1);
      s.market[tier].push(k);
    }
    s.players[current].pool = Object.assign(E.emptyPool(), pool);
    s.players[0].renown = renown[0];
    s.players[1].renown = renown[1];
    if (realms) s.realms = realms;
    s.current = current;
    return JSON.parse(JSON.stringify(s));
  }
  const rich = { tide: 5, ember: 5, shadow: 5, heart: 5, light: 5 };

  async function load(save) {
    await t.load(save);
    win = t.win;
    await until(() => win.SKApp);
    await settle();
  }
  const app = () => win.SKApp.game;
  const state = () => app().state;
  const settle = () => until(() => !app().busy || state().phase === 'over', { max: 20000 });

  const status = () => $('#status').textContent;
  const hint = () => $('#hint').textContent;
  const shown = (id) => !$('#' + id).hidden;
  const hero = (name) => $(`#market .hero[data-key="${keyOf(name)}"]`);
  const me = () => state().players[0];
  const press = async (id) => { await t.click($('#' + id)); await settle(); };
  const seat = async (side, id) => { await t.click($(`.hl-seat:nth-child(${side + 1}) [data-id="${id}"]`)); await settle(); };
  const key = async (k, opts = {}) => {
    win.document.dispatchEvent(new win.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true }, opts)));
    await tick(10);
    await settle();
  };

  /* ------------------------------------------------------------------ */

  await section('A first visit', async () => {
    await load(null);
    check('a game starts at once, on your turn', state().phase === 'play' && /Your turn/.test(status()), status());
    eq('nine heroes in the market, three a tier', $$('#market .hero[data-key]').length, 9);
    eq('four realms', $$('#realms .realm').length, 4);
    check('your hand has played: five shards to spend', /You played 5 cards/.test(hint()) && $$('#purse .purse__shard b').reduce((a, b) => a + +b.textContent, 0) === 5, hint());
    eq('P1 is Manual and P2 the AI at Mid', [$('.hl-seat:nth-child(1) [aria-checked="true"]').textContent, $('.hl-seat:nth-child(2) [aria-checked="true"]').textContent], ['Manual', 'Mid']);
    eq('the rows read like the MinnieMax control bar', [$$('.hl-seat__who').map((e) => e.textContent).join(), $('.hl-seat__label').textContent], ['P1,P2', 'AI']);
    t.buttons('the heroes are buttons', $$('#market .hero[data-key]'));
    check('a hero says what it does', /In your deck: .*In your Hall:/.test($('#market .hero[data-key]').getAttribute('aria-label')));
    t.fitsPhone();
  });

  await section('Recruiting', async () => {
    await load(saved(position({ pool: { ember: 1, shadow: 1, heart: 1, light: 1 } })));
    check('a hero you can\'t afford is dimmed', hero('The Iron Saint').classList.contains('is-dim'));
    check('one you can is not', !hero('Harbor Lookout').classList.contains('is-dim'));
    await t.click(hero('Harbor Lookout'));
    check('tapping a hero picks it and says what it does', hero('Harbor Lookout').classList.contains('is-selected') && /Harbor Lookout, Tide, tier I/.test(hint()), hint());
    check('To deck and To Hall appear', shown('to-deck') && shown('to-hall') && /To Hall \(\+1\)/.test($('#to-hall').textContent));
    check('To Hall needs one shard more', !$('#to-deck').disabled && !$('#to-hall').disabled);
    await press('to-deck');
    check('To deck puts it on top of your deck', me().deck[me().deck.length - 1] === keyOf('Harbor Lookout'));
    eq('and pays for it', [me().pool.ember, me().pool.light, me().recruits], [0, 1, 1]);
    check('its place in the market is filled', $$('#market .market__row')[2].querySelectorAll('.hero[data-key]').length === 3);
    await press('undo');
    check('Undo takes it back', me().recruits === 2 && !!hero('Harbor Lookout'));
  });

  await section('The Hall', async () => {
    await load(saved(position({ pool: rich })));
    await t.click(hero('Oathsworn Bryn'));
    await press('to-hall');
    eq('a hero in the Hall scores its renown', me().renown, 3);
    check('and appears in the Halls list', /Oathsworn Bryn/.test($('#halls-body').textContent));
    check('the score bar moves', /3 \/ 20 renown/.test($('#scores').textContent));
  });

  await section('Bad taps', async () => {
    await load(saved(position({ pool: {} })));
    await t.click(hero('The Iron Saint'));
    check('a hero you can\'t afford says how short you are', /short/.test(hint()) && $('#to-deck').disabled, hint());
    await key('d');
    check('and D does nothing', me().deck.indexOf(keyOf('The Iron Saint')) < 0);
    await load(saved(position({ pool: rich })));
    await t.click(hero('Harbor Lookout'));
    await press('to-deck');
    await t.click(hero('Coal Runner'));
    await press('to-deck');
    await t.click(hero('Oathsworn Bryn'));
    check('after two recruits, no more', $('#to-deck').disabled && $('#to-hall').disabled && me().recruits === 0);
  });

  await section('Ending a turn', async () => {
    await load(saved(position({ pool: rich })));
    await t.click($('#end'));
    check('with recruits left, End turn asks again', /Tap again/.test($('#end').textContent) && state().current === 0);
    await t.click($('#end'));
    await settle();
    check('the second tap ends it, the AI plays, and it is your turn again', state().current === 0 && state().turn === 3 && /Your turn/.test(status()), status());
    check('your new hand has played', /You played/.test(hint()), hint());
    check('two of your unspent shards waited in the vault', me().pool.tide + me().pool.ember + me().pool.shadow + me().pool.heart + me().pool.light + me().pool.prism >= 7);
  });

  await section('Realms', async () => {
    const s = position({ pool: rich, realms: [{ key: 'library', owner: null }] });
    s.players[0].hall = ['Harbor Lookout', 'Coal Runner', 'Lockpick', 'Field Medic'].map(keyOf);
    s.market[1] = [keyOf('Lamp Lighter')];
    s.decks[1] = s.decks[1].filter((k) => k !== keyOf('Lamp Lighter') && !s.players[0].hall.includes(k));
    s.market[1].push(s.decks[1].pop(), s.decks[1].pop());
    await load(saved(s));
    check('a realm shows how close you are', /80%/.test($('#realms .realm').getAttribute('aria-label')));
    await t.click(hero('Lamp Lighter'));
    await press('to-hall');
    check('meeting its need wins it over', state().realms[0].owner === 0 && me().renown === 3 && /won over The Sunken Library/.test(hint()), hint());
    check('and marks it as yours', $('#realms .realm').classList.contains('is-won'));
  });

  await section('Winning', async () => {
    await load(saved(position({ pool: rich, renown: [19, 5] })));
    await t.click(hero('Oathsworn Bryn'));
    await press('to-hall');
    await t.click($('#end'));
    await t.click($('#end'));
    await settle();
    check('reaching 20, then P2\'s last turn, ends the game', state().phase === 'over', state().phase);
    check('the winner is named', (state().winner === 0 && /You win!/.test(status())) || /wins!/.test(status()), status());
    check('the results table appears', shown('results') && /Hall/.test($('#results').textContent));
    check('Play again replaces End turn', shown('again') && !shown('end'));
    await press('again');
    check('Play again starts a new game', state().phase === 'play' && state().turn === 1);
  });

  await section('Who plays each side', async () => {
    await load(saved(position({ pool: rich })));
    await seat(0, 'high');
    await until(() => state().turn > 3 || state().phase === 'over', { max: 20000 });
    check('the AI can take over your side and play on', state().turn > 3);
    await seat(0, 'manual');
    await until(() => (state().current === 0 && !app().busy) || state().phase === 'over', { max: 20000 });
    check('and hands it back when you take it', /Your turn/.test(status()) || state().phase === 'over', status());
    await load(saved(position(), { seats: ['manual', 'manual'] }));
    await t.click($('#end'));
    await settle();
    check('two people can share the screen', state().current === 1 && /P2 to move/.test(status()), status());
  });

  await section('A new game', async () => {
    await load(saved(Object.assign(position(), { turn: 9 })));
    $('#setup').open = true;
    await t.click($$('#target [role="radio"]')[0]);
    check('the race length says what it means', /quick/.test($('#target-hint').textContent));
    await t.click($('#new'));
    check('mid-game, Start a new game asks again', /Tap again/.test($('#new').textContent) && state().turn === 9);
    await t.click($('#new'));
    await settle();
    check('a second tap starts it, racing to 15', state().turn === 1 && state().target === 15);
  });

  await section('Options', async () => {
    await load(saved(position()));
    await t.click($$('#speed [role="radio"]')[1]);
    await load(undefined);
    eq('the speed is kept after a reload', $('#speed [aria-checked="true"]').textContent, 'Fast');
  });

  await section('Keys', async () => {
    await load(saved(position({ pool: rich })));
    await key('1');
    check('a number picks that hero', app().selected === $$('#market .hero[data-key]')[0].dataset.key);
    await key('Escape');
    check('Esc lets it go', app().selected === null);
    await key('4');
    const picked = app().selected;
    await key('h');
    check('H sends it to the Hall', me().hall.includes(picked));
    await key('z');
    check('Z undoes', !me().hall.includes(picked));
  });

  await section('Quick repeated taps', async () => {
    await load(saved(position({ pool: rich }), { options: { speed: 0 } }));
    await t.click(hero('Coal Runner'));
    $('#to-deck').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    $('#to-deck').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await tick(50);
    eq('a double tap recruits once', me().recruits, 1);
  });

  await section('Saved games', async () => {
    await load(saved(position({ pool: rich })));
    await t.click(hero('Oathsworn Bryn'));
    await press('to-hall');
    await load(undefined);
    check('the game is still there after a reload', me().hall.includes(keyOf('Oathsworn Bryn')));
    await load('{not json');
    check('a broken save starts a fresh game', state().phase === 'play' && state().turn === 1 && $$('#market .hero[data-key]').length === 9);
    await load({ seats: ['robot', 7], setup: { target: 99 }, options: { speed: 9 }, state: { v: 1, phase: 'play', players: [1, 2] } });
    check('a nonsense save is cleaned up', state().turn === 1 && app().seats.join() === 'manual,medium' && app().setup.target === 20 && app().options.speed === 0, JSON.stringify([app().seats, app().setup, app().options]));
  });

  await section('A big screen', async () => {
    await load(saved(position()));
    await t.wide(1440, async () => {
      const m = $('#market').getBoundingClientRect();
      const s = $('#seats').getBoundingClientRect();
      check('the players sit beside the market, not under it', s.left > m.right && s.top < m.bottom);
    });
  });
});
