'use strict';

/* End-to-end feature tests: drive the game in an iframe through its real controls.
   The saved game is put back afterwards. The games here run at Instant speed, so the
   AI's moves take no time. */
const KEY = 'rpg-battle';
HLSmoke.run({ key: KEY, note: 'The rules and the AI have their own suites: node tests/engine.test.js and node tests/ai.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win;

  const OPTIONS = { speed: 2 };
  /** A save: who plays, the new-game choice and the options, with or without a game. */
  const saved = (state, more = {}) => Object.assign({ v: 1, seats: ['manual', 'medium'], setup: { teams: 'draft' }, options: OPTIONS, state }, more);
  const TEAMS = [['vex', 'kalen', 'anya'], ['thorne', 'gideon', 'mystra']];

  /**
   * A battle under way: the teams drafted, each hand exactly the cards named, `current`
   * to move with its first standing champion acting, and any HP set as { 'p-c': hp }.
   */
  function battle({ teams = TEAMS, hands = [[], []], current = 0, hp = {} } = {}) {
    const E = win.RBC.engine;
    let s = E.createGame({ seed: 7, players: [{ name: 'P1' }, { name: 'P2' }] });
    for (let r = 0; r < 3; r++) for (let p = 0; p < 2; p++) s = E.dispatch(s, { type: 'pick', key: teams[p][r] });
    s = E.clone(s);
    s.players.forEach((pl, i) => {
      s.discard.push(...pl.hand.splice(0));
      for (const key of hands[i]) {
        const from = s.discard.some((c) => c.key === key) ? s.discard : s.deck;
        pl.hand.push(from.splice(from.findIndex((c) => c.key === key), 1)[0]);
      }
    });
    for (const [k, v] of Object.entries(hp)) {
      const [p, c] = k.split('-').map(Number);
      Object.assign(s.players[p].chars[c], { hp: v, isKO: v === 0 });
    }
    s.current = current;
    s.actorPtr = 0;
    s.actor = s.players[current].chars.findIndex((c) => !c.isKO);
    s.pending = null;
    s.turn = 3;
    s.log = [];
    s.events = [];
    return JSON.parse(JSON.stringify(s));
  }

  async function load(save) {
    await t.load(save);
    win = t.win;
    await until(() => win.RPGApp);
    await settle();
  }
  const app = () => win.RPGApp.game;
  const state = () => app().state;
  const settle = () => until(() => !app().busy || state().phase === 'over', { max: 20000 });

  const status = () => $('#status').textContent;
  const hint = () => $('#hint').textContent;
  const shown = (id) => !$('#' + id).hidden;
  const champ = (p, c) => $(`#party-${p} .champ:nth-child(${c + 1})`);
  const hp = (p, c) => state().players[p].chars[c].hp;
  const hand = (p = 0) => state().players[p].hand;
  const card = (key) => $$('#hand .card').find((el) => el.querySelector('.card__name').textContent === key);
  const tap = async (el) => { await t.click(el); await settle(); };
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
    check('it opens on the draft', state().phase === 'draft' && /Draft your champions/.test(status()), status());
    eq('every champion is there to pick', $$('#pool .champ').length, 8);
    eq('P1 is Manual and P2 the AI at Mid', [$('.hl-seat:nth-child(1) [aria-checked="true"]').textContent, $('.hl-seat:nth-child(2) [aria-checked="true"]').textContent], ['Manual', 'Mid']);
    eq('the rows read like the MinnieMax control bar', [$$('.hl-seat__who').map((e) => e.textContent).join(), $('.hl-seat__label').textContent], ['P1,P2', 'AI']);
    check('a champion card says what they can do', /Riposte/.test($('#pool [data-key="vex"]').getAttribute('aria-label')));
    t.buttons('the champions are buttons', $$('#pool .champ'));
    t.fitsPhone();
  });

  await section('The draft', async () => {
    await load(saved(null, { options: { speed: 2 } }));
    await tap($('#pool [data-key="sera"]'));
    check('a pick joins your party', state().players[0].chars[0].key === 'sera');
    check('and the AI picks in turn', state().players[1].chars.length === 1 && state().picksMade === 2);
    check('a picked champion leaves the pool', !$('#pool [data-key="sera"]'));
    await tap($$('#pool .champ')[0]);
    await tap($$('#pool .champ')[0]);
    check('after three picks each the battle begins', state().phase === 'play' && state().players.every((p) => p.chars.length === 3));
    // P2's first turn may attack where you could answer; take each hit to get to your turn.
    for (let i = 0; i < 12 && shown('take'); i++) await press('take');
    check('P2 picked last, so it went first, and now it is your turn', state().current === 0 && /Your turn/.test(status()), status());
    check('your hand is on show', hand().length > 0 && $$('#hand .card').length === hand().length, hand().length);
    t.buttons('the cards are buttons', $$('#hand .card'));
    t.buttons('the champions in play are buttons', $$('.party .champ'));
    t.fitsPhone('the battle fits a phone');
  });

  await section('Playing a card', async () => {
    await load(saved(battle({ hands: [['attack2', 'heal1', 'attackAll1', 'dodge', 'draw1'], ['attack1']] })));
    eq('the first champion acts', [state().actor, champ(0, 0).classList.contains('is-acting')], [0, true]);
    check('a card shows what it would do for the acting champion', card('Attack II').querySelector('.card__num').textContent === '8');
    check('Dodge is only for when you are attacked', card('Dodge').classList.contains('is-dim'));
    await tap(card('Attack II'));
    eq('picking an attack rings the enemies it can hit', $$('#party-1 .champ.is-target').length, 3);
    await tap(champ(1, 1));
    eq('tapping one hits it for STR × 2', hp(1, 1), 18 - 8);
    eq('and the next champion acts', state().actor, 1);
    check('the hint says what happened', /hits Gideon for 8/.test(hint()), hint());
    await press('undo');
    eq('Undo takes it back', [hp(1, 1), state().actor, hand().length], [18, 0, 5]);
  });

  await section('Cards with no target', async () => {
    await load(saved(battle({ hands: [['attackAll1', 'draw1', 'heal1'], ['attack1']] })));
    await tap(card('Attack All'));
    check('a card with no target shows a Play button', shown('play') && /Play Attack All/.test($('#play').textContent));
    await press('play');
    eq('Attack All hits every enemy', [hp(1, 0), hp(1, 1), hp(1, 2)], [25 - 4, 18 - 4, 18 - 4]);
    await tap(card('Draw'));
    await tap(card('Draw'));
    check('a second tap plays it too', hand().length === 2 && state().actor === 2, hand().length);
    check('Heal has nothing to do with nobody hurt', card('Heal').classList.contains('is-dim'));
    await tap(card('Heal'));
    check('and says so', /nothing to do/.test(hint()) && $('#hint').classList.contains('is-error'), hint());
  });

  await section('Trading and skipping', async () => {
    await load(saved(battle({ hands: [['dodge', 'counter', 'steal'], ['attack1']] })));
    await press('trade');
    check('Trade asks for two cards', /Pick 2 cards/.test(hint()) && shown('cancel'), hint());
    await tap(card('Dodge'));
    await tap(card('Counter'));
    await press('trade');
    eq('two cards go for one', hand().length, 2);
    eq('and the champion still acts', state().actor, 0);
    await press('skip');
    eq('Skip passes to the next champion', state().actor, 1);
  });

  await section('Under attack', async () => {
    await load(saved(battle({ hands: [['dodge', 'counter'], ['attack3']], current: 1 }), { seats: ['manual', 'manual'] }));
    check('with two people playing, the hand on show is the one deciding', $$('#hand .card').length === 1 && /P2/.test($('#hand').getAttribute('aria-label')));
    await tap(card('Attack III'));
    await tap(champ(0, 0));
    check('an attack on a champion holding Dodge asks what to do', shown('dodge') && shown('counter') && shown('take') && /Dodge, Counter, or take the hit/.test(hint()), hint());
    check('the attacked champion is marked', champ(0, 0).classList.contains('is-attacked'));
    check('and the defender\'s hand is on show', /P1/.test($('#hand').getAttribute('aria-label')));
    await press('dodge');
    eq('Dodge takes no damage, and the attacker takes 2 from Vex\'s Riposte', [hp(0, 0), hp(1, 0)], [14, 25 - 2]);
    eq('the Dodge is spent', hand(0).map((c) => c.key), ['counter']);
  });

  await section('Winning', async () => {
    await load(saved(battle({ hands: [['attack1'], ['attack1']], hp: { '1-0': 0, '1-1': 0, '1-2': 3 } })));
    await tap(card('Attack'));
    check('knocking out the last enemy wins', state().phase === 'over' && /You win!/.test(status()), status());
    check('the hint names the champion of the battle', /Champion of the battle/.test(hint()), hint());
    check('the results table appears', shown('results') && /Damage/.test($('#results').textContent));
    check('Play again replaces the turn buttons', shown('again') && !shown('skip') && !shown('trade'));
    await press('again');
    check('Play again starts a new game', state().phase === 'draft');
  });

  await section('Who plays each side', async () => {
    await load(saved(battle({ hands: [['attack1', 'attack1'], ['attack1']] })));
    const turn = state().turn;
    await seat(0, 'high');
    await until(() => state().turn > turn + 1 || state().phase === 'over', { max: 20000 });
    check('the AI can take over your side mid-turn and play both', state().turn > turn + 1 || state().phase === 'over');
    await seat(0, 'manual');
    await until(() => (state().current === 0 && !app().busy) || state().phase === 'over', { max: 20000 });
    check('and hands it back when you take it', (/Your turn/.test(status()) && !app().busy) || state().phase === 'over', status());
  });

  await section('A new game', async () => {
    await load(saved(battle({ hands: [['attack1'], ['attack1']] })));
    $('#setup').open = true;
    await t.click($$('#teams [role="radio"]')[1]);
    check('the choice says what it means', /at random/.test($('#teams-hint').textContent));
    await t.click($('#new'));
    check('mid-battle, Start a new game asks again', /Tap again/.test($('#new').textContent) && state().phase === 'play');
    await t.click($('#new'));
    await settle();
    check('a second tap starts it, with random teams', state().phase === 'play' && state().players.every((p) => p.chars.length === 3) && state().turn >= 1);
  });

  await section('Options', async () => {
    await load(saved(battle()));
    await t.click($$('#speed [role="radio"]')[1]);
    await load(undefined);
    eq('the speed is kept after a reload', $('#speed [aria-checked="true"]').textContent, 'Fast');
  });

  await section('Keys', async () => {
    await load(saved(battle({ hands: [['attack1', 'heal1'], ['attack1']] })));
    await key('1');
    check('a number picks that card', app().selected === hand()[0].id);
    await key('Escape');
    check('Esc lets it go', app().selected === null);
    await key('s');
    eq('S skips', state().actor, 1);
    await key('z');
    eq('Z undoes', state().actor, 0);
  });

  await section('Quick repeated taps', async () => {
    await load(saved(battle({ hands: [['attack1', 'attack1'], ['attack1']] }), { options: { speed: 0 } }));
    await tap(card('Attack'));
    const target = champ(1, 0);
    target.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    target.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await tick(50);
    eq('a double tap plays the card once', [hp(1, 0), hand().length], [25 - 4, 1]);
  });

  await section('Saved games', async () => {
    await load(saved(battle({ hands: [['attack2'], ['attack1']] })));
    await tap(card('Attack II'));
    await tap(champ(1, 2));
    await load(undefined);
    eq('the battle is still there after a reload', hp(1, 2), 18 - 8);
    await load('{not json');
    check('a broken save starts a fresh game', state().phase === 'draft' && $$('#pool .champ').length === 8);
    await load({ seats: ['robot', 7], setup: { teams: 'forever' }, options: { speed: 9 }, state: { players: [1, 2] } });
    check('a nonsense save is cleaned up', state().phase === 'draft' && app().seats.join() === 'manual,medium' && app().setup.teams === 'draft' && app().options.speed === 0, JSON.stringify([app().seats, app().setup, app().options]));
  });

  await section('A big screen', async () => {
    await load(saved(battle()));
    await t.wide(1440, async () => {
      const f = $('#field').getBoundingClientRect();
      const s = $('#seats').getBoundingClientRect();
      check('the players sit beside the battle, not under it', s.left > f.right && s.top < f.bottom);
    });
  });
});
