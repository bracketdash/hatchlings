'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls. */
(async () => {
  const frame = document.getElementById('app');
  const out = document.getElementById('results');
  const summary = document.getElementById('summary');
  const KEY = 'spots-helper/v2', OLD_KEY = 'spots-helper/v1';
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

  async function load(clear) {
    if (clear) { localStorage.removeItem(KEY); localStorage.removeItem(OLD_KEY); }
    await new Promise(res => {
      frame.onload = res;
      frame.src = '../index.html?t=' + Date.now();
    });
    win = frame.contentWindow;
    doc = win.document;
    await tick(20);
  }

  const $ = s => doc.querySelector(s);
  const $$ = s => [...doc.querySelectorAll(s)];
  const st = () => win.SpotsApp.state;
  const msg = () => $('#message').textContent;
  const red = () => $('#message').classList.contains('invalid');
  const bestShown = () => !$('#best').hidden;
  const bestName = () => (bestShown() ? $('#best .trick').textContent : null);
  const tips = () => $$('#best li').map(li => li.textContent);
  const click = node => node.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  function choose(sel, value) {
    const node = typeof sel === 'string' ? $(sel) : sel;
    node.value = value;
    node.dispatchEvent(new win.Event('change', { bubbles: true }));
  }
  const dogName = i => `.dog-name[data-dog="${i}"]`;
  const space = (i, j) => $(`.space[data-dog="${i}"][data-space="${j}"]`);
  const flip = i => click($(`.flip[data-trick="${i}"]`));
  const trick = i => `#tricks select[data-trick="${i}"]`;
  /** Leave only the given tricks in play, the rest of the slots empty. */
  function onlyTricks(...ids) { for (let i = 0; i < 6; i++) choose(trick(i), ids[i] || ''); }

  /* ------------------------------------------------------------------ */

  await load(true);

  await section('First visit', async () => {
    check('two empty dog rows', $$('.dog').length === 2 && $$('.dog-name').every(s => s.value === ''));
    check('asks you to choose your dogs', msg() === 'Choose your dogs to get advice.' && !red());
    check('no best move yet', !bestShown());
    check('no status bar', !$('#status-bar') && !$('.status-bar'));
    check('no list of other moves', !$('#others'));
    check('the first-game tricks are in play', st().tricks.join() === 'howl,walk,run,rollover,fetch,beg');
    check('every trick starts face up', $$('.flip').length === 6 && $$('.flip').every(b => b.textContent === 'Up' && b.getAttribute('aria-pressed') === 'false'));
    check('1 treat to start (the rulebook setup)', $('#treats').value === '1');
    check('top of the deck is "Not sure"', $('#top').value === '' && $('#top').options[0].textContent === 'Not sure');
    check('no paw prints yet', $('#paw-count').textContent === 'Your dogs have no paw prints.');
  });

  await section('The dog dropdown', async () => {
    const opts = [...$(dogName(0)).options].map(o => o.textContent);
    check('all 32 dogs plus "Choose" and "Custom"', opts.length === 34 && opts[0] === 'Choose a dog…' && opts[33] === 'Custom dog…');
    const names = opts.slice(1, 33);
    check('names only, nothing else', names.every(n => !/\d|·|paw|🐾/.test(n)), names.find(n => /\d|·|paw/.test(n)));
    check('in A to Z order', names.join('|') === [...names].sort((a, b) => a.localeCompare(b)).join('|'));
    check('includes the long names', names.includes('Leif, Mudge, & Bucky') && names.includes("Missy & Ma'am"));
  });

  await section('Choosing dogs', async () => {
    choose(dogName(0), 'Raya');
    check('Raya shows her three spaces: 2, 5, 3', $$('.dog')[0].querySelectorAll('.space').length === 3
      && [0, 1, 2].map(j => space(0, j).textContent).join('') === '⚁⚄⚂');
    check('her spaces start open', [0, 1, 2].every(j => space(0, j).getAttribute('aria-pressed') === 'false'));
    check('Raya counts 1 paw print', $('#paw-count').textContent === 'Your dogs have 1 paw print.');
    check('advice appears', bestShown() && /^Best move: .+\.$/.test(msg()) && !red(), msg());
    check('Raya can\'t be chosen twice', $(`${dogName(1)} option[value="Raya"]`).disabled);
    check('...or as the top of the deck', $('#top option[value="Raya"]').disabled);
    choose(dogName(1), 'Doog');
    check('Doog has four spaces: 6, 5, 2, 3', [0, 1, 2, 3].map(j => space(1, j).textContent).join('') === '⚅⚄⚁⚂');
    check('Raya and Doog: 3 paw prints', $('#paw-count').textContent === 'Your dogs have 3 paw prints.');
    choose(dogName(1), 'Burt');
    check('switching to Burt gives his one space', $$('.dog')[1].querySelectorAll('.space').length === 1 && st().dogs[1].spaces.join() === 'o1');
    check('Burt has no paw prints', $('#paw-count').textContent === 'Your dogs have 1 paw print.');
  });

  await section('Marking dice on spaces', async () => {
    space(0, 1).focus();
    click(space(0, 1));
    check('tapping a space puts a die on it', st().dogs[0].spaces.join() === 'o2,f5,o3' && space(0, 1).getAttribute('aria-pressed') === 'true');
    check('it shows as filled', space(0, 1).classList.contains('filled'));
    check('it says so to screen readers', space(0, 1).getAttribute('aria-label') === 'Space 5, has a die');
    check('focus stays on that space', doc.activeElement === space(0, 1));
    click(space(0, 0)); click(space(0, 2));
    check('a full dog is marked complete', $$('.dog')[0].classList.contains('complete'));
    check('a complete dog can be scored', st().dogs[0].spaces.every(v => v[0] === 'f'));
    click(space(0, 2));
    check('tapping again takes the die off', st().dogs[0].spaces[2] === 'o3' && !$$('.dog')[0].classList.contains('complete'));
  });

  await section('Scoring', async () => {
    onlyTricks('beg');
    choose('#scored', '4');
    click(space(0, 2));
    click(space(1, 0));
    check('two complete dogs with 4 scored: scoring wins, so it\'s the best move', bestName() === 'Score your dogs', bestName());
    check('the score card says it banks your dogs', /banks your completed dogs/.test($('#best .stats').textContent));
    check('its tip explains scoring', /Score every completed dog/.test(tips()[0]));
    choose('#scored', '0');
    click(space(0, 2));
    click(space(1, 0));
  });

  await section('Custom dogs', async () => {
    choose(dogName(1), 'custom');
    check('a custom dog has 4 space dropdowns and a paw print setting', $$('.dog')[1].querySelectorAll('.custom select[data-space]').length === 4 && !!$('[data-paws][data-dog="1"]'));
    check('the paw setting is in words', [...$('[data-paws][data-dog="1"]').options].map(o => o.textContent).join() === '0 paws,1 paw,2 paws');
    choose('select[data-dog="1"][data-space="0"]', 'o4');
    choose('select[data-dog="1"][data-space="1"]', 'f6');
    check('custom spaces are saved', st().dogs[1].spaces.slice(0, 2).join() === 'o4,f6');
    check('a space with a die is shaded', $('select[data-dog="1"][data-space="1"]').classList.contains('filled'));
    choose('[data-paws][data-dog="1"]', '2');
    check('custom paw prints count', $('#paw-count').textContent === 'Your dogs have 3 paw prints.');
    check('focus stays on the paw setting', doc.activeElement === $('[data-paws][data-dog="1"]'));
  });

  await section('Adding and removing dogs', async () => {
    const before = $$('.dog').length;
    click($('#add-dog'));
    check('Add a dog adds a row', $$('.dog').length === before + 1);
    check('focus moves to the new row', doc.activeElement === $(dogName(before)));
    click($(`[data-action="remove-dog"][data-dog="${before}"]`));
    check('× removes it', $$('.dog').length === before);
    while ($$('.dog').length < 6) click($('#add-dog'));
    check('at most 6 dogs', $('#add-dog').disabled);
    choose('#scored', '2');
    check('scored dogs count toward the 6', $('#add-dog').disabled && /only have 6 dog cards/.test(msg()) && red(), msg());
    while ($$('.dog').length > 2) click($(`[data-action="remove-dog"][data-dog="${$$('.dog').length - 1}"]`));
    choose('#scored', '0');
    check('back to two dogs', $$('.dog').length === 2 && !$('#add-dog').disabled);
  });

  await section('Tricks', async () => {
    onlyTricks('howl', 'walk', 'run', 'rollover', 'fetch', 'stay');
    check('each trick has its colour', $(trick(0)).classList.contains('red') && $(trick(5)).classList.contains('green'));
    check('hovering a trick shows its text', $(trick(5)).title === win.Spots.TRICK.stay.text);
    flip(1);
    check('the button flips a trick face down', st().down[1] === true && $(`.flip[data-trick="1"]`).textContent === 'Down');
    check('a face-down trick is greyed out', $$('.slot')[1].classList.contains('down'));
    check('focus stays on the button', doc.activeElement === $('.flip[data-trick="1"]'));
    check('the button says what it shows', $('.flip[data-trick="1"]').getAttribute('aria-label') === 'Walk is face down');
    flip(1);
    check('and back face up', st().down[1] === false && $(`.flip[data-trick="1"]`).textContent === 'Up');
    flip(2); choose(trick(2), 'chase');
    check('choosing another trick puts it face up', st().down[2] === false);
    choose(trick(2), '');
    check('an empty slot has no button to press', $('.flip[data-trick="2"]').disabled);
    for (const i of [0, 1, 3, 4]) flip(i);
    check('with one trick left face up, the advice resets the tricks first',
      bestShown() && /Only Stay is face up, so first flip every trick face up and put a treat on Stay\./.test(tips()[0]), tips()[0]);
    flip(5);
    check('with none face up it asks you to flip one', msg() === 'Flip at least one trick face up.' && red() && !bestShown());
    for (const i of [0, 1, 3, 4, 5]) flip(i);
    check('all face up again', st().down.every(d => !d));
    onlyTricks();
    check('no tricks at all: asks for them', msg() === 'Choose the tricks in play.' && !bestShown());
    onlyTricks('howl', 'walk', 'run', 'rollover', 'fetch', 'beg');
  });

  await section('Your yard and treats', async () => {
    choose('#buried', '2'); choose('#yard', '1');
    check('2 buried dice can\'t show only 1 spot', red() && msg() === '2 buried dice show at least 2 spots.' && !bestShown(), msg());
    choose('#yard', '7'); choose('#buried', '1');
    check('1 buried die can\'t show 7', red() && /1 buried die can't show 7 spots\./.test(msg()), msg());
    choose('#buried', '0');
    check('spots need buried dice', red() && /set how many buried dice/.test(msg()));
    check('long messages go on two lines, with a space between', $$('#message span').length === 2 && msg() === 'Spots are buried, so set how many buried dice there are.', msg());
    choose('#buried', '2'); choose('#yard', '5');
    check('a valid yard brings the advice back', bestShown() && !red());
    check('one short message is one line', $$('#message span').length === 1);
    choose('#treats', '3');
    check('treats are saved', st().treats === 3);
    check('focus stays on the dropdown', doc.activeElement === $('#treats'));
  });

  await section('Best move card', async () => {
    check('says Best move', $('#best .label').textContent === 'Best move');
    check('has the trick colour', /\b(red|green|blue|yellow|purple|score)\b/.test($('#best .chip').className));
    check('shows the odds in words', /fills|treats|bust|scores|banks|no change/.test($('#best .stats').textContent), $('#best .stats').textContent);
    check('gives at least one tip', tips().length >= 1);
    check('message names the same move', msg() === `Best move: ${bestName()}.`);
  });

  await section('Top of the dog deck', async () => {
    choose(dogName(1), 'Bitsy');
    onlyTricks('retrieve');
    choose('#top', 'Handsome');
    check('with only Retrieve, it is the move', bestName() === 'Retrieve');
    check('Retrieve uses the top dog you chose (Handsome: 3, 6)', /Set a die to 3 or 6 from the top dog/.test(tips()[0]), tips()[0]);
    choose('#top', 'Ursula');
    check('a top dog with nothing you need says so', /no number you need/.test(tips()[0]), tips()[0]);
    choose('#top', '');
    check('not sure: counts the cards it could be', /of the 30 cards it could be/.test(tips()[0]), tips()[0]);
    choose('#top', 'Gretchen');
    choose(dogName(1), 'Gretchen');
    check('taking the top dog into your pack clears it', st().top === '' && $('#top').value === '');
    onlyTricks('howl', 'walk', 'run', 'rollover', 'fetch', 'beg');
  });

  await section('Saved between visits', async () => {
    choose('#top', 'Mayor');
    flip(4);
    click(space(0, 2));
    const saved = JSON.stringify(st());
    await load(false);
    check('everything comes back after a reload', JSON.stringify(st()) === saved);
    check('the page shows it too', $(dogName(0)).value === 'Raya' && space(0, 2).classList.contains('filled') && $('#top').value === 'Mayor' && $$('.slot')[4].classList.contains('down'));
  });

  await section('Start over', async () => {
    click($('[data-action="reset"]'));
    check('back to a fresh start', $$('.dog').length === 2 && st().dogs.every(d => !d.id) && $('#treats').value === '1' && st().down.every(d => !d) && st().top === '');
    check('and asks for your dogs again', msg() === 'Choose your dogs to get advice.');
  });

  await section('Damaged or odd saves', async () => {
    localStorage.setItem(KEY, '{not json');
    await load(false);
    check('a broken save starts fresh', $$('.dog').length === 2 && msg() === 'Choose your dogs to get advice.');
    localStorage.setItem(KEY, JSON.stringify({
      dogs: [{ id: 'Raya', spaces: ['f2', 'x', 'f3'] }, { id: 'Raya' }, { id: 'Nobody' }, { id: 'custom', spaces: ['o9', 'f1'], paws: 7 }],
      tricks: ['howl', 'nonsense', 'walk'], down: [true, true, 'yes'],
      buried: 99, yard: -1, treats: 2.5, scored: 3, top: 'Raya',
    }));
    await load(false);
    const s = st();
    check('a known dog keeps only real dice', s.dogs[0].spaces.join() === 'f2,o5,f3', s.dogs[0].spaces.join());
    check('a dog listed twice is dropped to blank', s.dogs[1].id === '');
    check('an unknown dog name becomes blank', s.dogs[2].id === '');
    check('a custom dog keeps valid spaces only', s.dogs[3].spaces.join() === ',f1,,' && s.dogs[3].paws === 0, s.dogs[3].spaces.join() + ' ' + s.dogs[3].paws);
    check('unknown tricks are dropped', s.tricks.join() === 'howl,,walk,,,');
    check('face-down flags only stick to real tricks, and only when truly set', s.down.join() === 'true,false,false,false,false,false', s.down.join());
    check('out-of-range numbers fall back', s.buried === 0 && s.yard === 0 && s.treats === 1 && s.scored === 3);
    check('the top dog can\'t be one of your own', s.top === '');
  });

  await section('Save from the first draft', async () => {
    localStorage.removeItem(KEY);
    localStorage.setItem(OLD_KEY, JSON.stringify({ dogs: [['o3', 'f5', 'o6', '']], tricks: ['run'], buried: 1, yard: 4, treats: 2, paws: 3, scored: 1 }));
    await load(false);
    check('old dogs come over as custom dogs', st().dogs.length === 1 && st().dogs[0].id === 'custom' && st().dogs[0].spaces.join() === 'o3,f5,o6,');
    check('the rest carries over', st().tricks[0] === 'run' && st().yard === 4 && st().treats === 2 && st().scored === 1);
    check('and it gives advice straight away', bestShown(), msg());
    await load(true);
  });

  summary.textContent = failed ? `${failed} failed, ${passed} passed` : `All ${passed} checks passed`;
  summary.className = failed ? 'fail' : 'pass';
  window.testResult = { passed, failed, failures };
})();
