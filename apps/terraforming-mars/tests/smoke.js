'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
 * The saved game in this browser is put back when the run ends. */
(async () => {
  const frame = document.getElementById('app');
  const out = document.getElementById('results');
  const summary = document.getElementById('summary');
  const KEY = 'tm-tracker/v1';
  const backup = localStorage.getItem(KEY);
  // Test the files as they are on disk, not an older copy the browser cached.
  await Promise.all(['../index.html', '../app.js', '../tracker.js', '../../../design/hatchlings.css', '../style.css'].map(u => fetch(u, { cache: 'reload' })));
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
  const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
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
    if (clear) localStorage.removeItem(KEY);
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
  const st = () => win.MarsApp.state;
  const msg = () => $('#message').textContent;
  const click = node => node.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  const act = a => click($(`[data-act="${a}"]`));
  const raise = p => click($(`[data-raise="${p}"]`));
  const project = id => click($(`[data-act="project"][data-id="${id}"]`));
  function choose(sel, value) {
    const node = $(sel);
    node.value = value;
    node.dispatchEvent(new win.Event('change', { bubbles: true }));
  }
  const input = key => $(`input[data-key="${key}"]`);
  const type = (key, value) => { const i = input(key); i.value = value; i.dispatchEvent(new win.Event('change', { bubbles: true })); };
  const stepBtn = (key, dir) => $(`.stepper[data-key="${key}"] [data-step="${dir}"]`);
  function press(key, dir) {
    const b = stepBtn(key, dir);
    b.dispatchEvent(new win.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
    b.dispatchEvent(new win.PointerEvent('pointerup', { bubbles: true }));
    click(b);
  }
  const disabled = sel => $(sel).disabled;

  await section('A new game', async () => {
    await load(true);
    eq('solo start', [st().gen, st().temp, st().oxygen, st().oceans, st().tr], [1, -30, 0, 0, 14]);
    eq('generation list 1..14', $$('#gen option').length, 14);
    eq('temperature list in steps of 2', $$('#temp option').length, 20);
    eq('oxygen list 0..14', $$('#oxygen option').length, 15);
    eq('ocean list 0..9', $$('#oceans option').length, 10);
    eq('steel worth 2 or 3', $$('#steelValue option').map(o => o.value), ['2', '3']);
    eq('titanium worth 3 to 5', $$('#titaniumValue option').map(o => o.value), ['3', '4', '5']);
    eq('greenery costs 8 or 7', $$('#greeneryCost option').map(o => o.value), ['8', '7']);
    eq('steps to terraform', $('#left').textContent, '42 steps to terraform');
    check('TR can not go below 14', disabled('.stepper[data-key="tr"] [data-step="-1"]'));
    check('nothing to spend yet', ['greenery', 'heat', 'card'].every(a => disabled(`[data-act="${a}"]`)) &&
      $$('[data-act="project"]').every(b => b.disabled));
    check('undo has nothing to undo', disabled('#undo'));
    eq('production preview', $('#income').textContent, '+14 MC, then generation 2');
    check('six resources', $$('#resources .name').length === 6);
  });

  await section('Steppers and typing', async () => {
    press('res.mc', 1); press('res.mc', 1);
    eq('+ adds one', st().res.mc, 2);
    press('res.mc', -1);
    eq('− takes one', st().res.mc, 1);
    type('res.mc', '40');
    eq('typed value', st().res.mc, 40);
    type('res.mc', '-3');
    eq('stock never negative', st().res.mc, 0);
    eq('input shows the kept value', input('res.mc').value, '0');
    type('res.mc', '');
    eq('blank input is ignored', st().res.mc, 0);
    for (let i = 0; i < 7; i++) press('prod.mc', -1);
    eq('MC production stops at −5', st().prod.mc, -5);
    check('− disabled at −5', stepBtn('prod.mc', -1).disabled);
    check('negative shown in red', $('.stepper[data-key="prod.mc"]').classList.contains('negative'));
    press('prod.plants', -1);
    eq('plant production stops at 0', st().prod.plants, 0);
    type('prod.mc', '0');
    type('res.heat', '5000');
    eq('stock capped at 999', st().res.heat, 999);
    type('res.heat', '0');
    const kb = stepBtn('res.steel', 1);
    kb.dispatchEvent(new win.MouseEvent('click', { bubbles: true, detail: 0 }));
    eq('keyboard press on + works', st().res.steel, 1);
    type('res.steel', '0');
    const box = input('res.titanium');
    box.focus(); box.value = '4';
    box.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    eq('Enter keeps a typed value', [st().res.titanium, doc.activeElement === box], [4, false]);
    const undos = win.MarsApp.history.length;
    type('res.titanium', '4');
    eq('an unchanged value adds no undo step', win.MarsApp.history.length, undos);
    check('Terraform rating label points at its box', $('label[for="tr"]').control === input('tr'));
  });

  await section('Holding a button repeats, and undo takes it back in one go', async () => {
    const before = st().res.mc, undos = win.MarsApp.history.length;
    const b = stepBtn('res.mc', 1);
    b.dispatchEvent(new win.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
    await tick(700);
    b.dispatchEvent(new win.PointerEvent('pointerup', { bubbles: true }));
    const after = st().res.mc;
    check('held + repeats', after - before > 3, after - before);
    await tick(100);
    eq('stops on release', st().res.mc, after);
    eq('one undo step for the hold', win.MarsApp.history.length, undos + 1);
    act('undo');
    eq('undo restores', st().res.mc, before);
  });

  await section('Raising the parameters', async () => {
    await load(true);
    raise('temp');
    eq('temperature +2 and TR', [st().temp, st().tr], [-28, 15]);
    check('message says what happened', /Temperature −28 °C \(\+1 TR\)/.test(msg()), msg());
    raise('temp'); raise('temp');
    eq('-24 °C bonus heat production', st().prod.heat, 1);
    raise('temp'); raise('temp');
    eq('-20 °C bonus heat production', st().prod.heat, 2);
    check('bonus in the message', /heat production/.test(msg()), msg());
    choose('#temp', '-2');
    raise('temp');
    eq('0 °C places an ocean', [st().temp, st().oceans], [0, 1]);
    choose('#oxygen', '7');
    const tr = st().tr;
    raise('oxygen');
    eq('8% oxygen raises temperature', [st().oxygen, st().temp, st().tr], [8, 2, tr + 2]);
    raise('oceans');
    eq('ocean +1', st().oceans, 2);
    choose('#temp', '8');
    check('raise off at the max', disabled('[data-raise="temp"]'));
    eq('list correction lifts TR to match the board', st().tr, win.Mars.trFloor(st()));
    check('the message explains the TR change', /TR raised to/.test(msg()), msg());
    type('tr', '10');
    eq('TR can not drop below the board', st().tr, win.Mars.trFloor(st()));
    press('tr', 1);
    eq('TR + for cards', st().tr, win.Mars.trFloor(st()) + 1);
  });

  await section('Conversions and standard projects', async () => {
    await load(true);
    type('res.plants', '9');
    check('greenery ready', !disabled('[data-act="greenery"]'));
    act('greenery');
    eq('greenery', [st().res.plants, st().oxygen, st().tr], [1, 1, 15]);
    choose('#greeneryCost', '7');
    eq('greenery cost shown', $('#greenery-cost').textContent, '7 plants');
    type('res.plants', '7');
    act('greenery');
    eq('Ecoline greenery', [st().res.plants, st().oxygen], [0, 2]);
    type('res.heat', '16');
    act('heat'); act('heat');
    eq('heat to temperature twice', [st().res.heat, st().temp], [0, -26]);
    type('res.mc', '100');
    project('powerPlant');
    eq('power plant', [st().res.mc, st().prod.energy], [89, 1]);
    project('asteroid');
    eq('asteroid', [st().res.mc, st().temp], [75, -24]);
    project('aquifer');
    eq('aquifer', [st().res.mc, st().oceans], [57, 1]);
    project('greenery');
    eq('greenery project', [st().res.mc, st().oxygen], [34, 3]);
    project('city');
    eq('city', [st().res.mc, st().prod.mc], [9, 1]);
    click($('[data-act="card"]'));
    eq('buy a card', st().res.mc, 6);
    check('city off when short of money', disabled('[data-act="project"][data-id="city"]'));
    choose('#steelValue', '3'); choose('#titaniumValue', '5');
    check('steel value shown', /3 MC each/.test($('#name-steel').textContent));
    check('titanium value shown', /5 MC each/.test($('#name-titanium').textContent));
  });

  await section('Production and the end of the game', async () => {
    await load(true);
    type('prod.mc', '3'); type('prod.energy', '2'); type('prod.heat', '1'); type('prod.plants', '2');
    type('res.energy', '4'); type('res.mc', '1');
    eq('income preview', $('#income').textContent, '+17 MC, then generation 2');
    act('production');
    eq('energy becomes heat, then production', [st().res.mc, st().res.energy, st().res.heat, st().res.plants], [18, 2, 5, 2]);
    eq('next generation', [st().gen, $('#gen').value], [2, '2']);
    choose('#gen', '14');
    check('last generation preview', /the game ends/.test($('#income').textContent));
    type('res.plants', '8');
    act('production');
    check('game over', st().ended && disabled('[data-act="production"]'));
    check('loss shown', $('#message').classList.contains('lost') && /lost/.test(msg()), msg());
    eq('greenery button marks the final conversion', $('#greenery-cost').textContent, '8 plants, final');
    check('only the final greenery is left', !disabled('[data-act="greenery"]') && disabled('[data-raise="oxygen"]') && disabled('[data-act="heat"]'));
    act('greenery');
    eq('final greenery leaves oxygen alone (solo rule)', [st().oxygen, st().res.plants], [0, 2]);
    check('the message says why', /raise the oxygen/.test(msg()), msg());
    act('undo'); act('undo');
    check('undo reopens the game', !st().ended);
    choose('#temp', '8'); choose('#oxygen', '14'); choose('#oceans', '9');
    eq('terraformed label', $('#left').textContent, 'Mars is terraformed');
    choose('#gen', '10');
    act('production');
    check('terraforming ends the game early, with a win', st().ended && st().gen === 10 &&
      $('#message').classList.contains('won') && /You win/.test(msg()), msg());
    choose('#gen', '11');
    check('changing the generation reopens it', !st().ended && !disabled('[data-act="production"]'));
  });

  await section('Saving, start over and undo', async () => {
    await load(true);
    type('res.mc', '33'); raise('oceans');
    await load(false);
    eq('kept after reload', [st().res.mc, st().oceans, st().tr], [33, 1, 15]);
    check('undo kept after reload', !disabled('#undo'));
    act('reset');
    eq('start over', [st().res.mc, st().oceans], [0, 0]);
    act('undo');
    eq('undo brings the old game back', [st().res.mc, st().oceans], [33, 1]);
    localStorage.setItem(KEY, '{broken');
    await load(false);
    eq('broken save starts fresh', st().tr, 14);
    localStorage.setItem(KEY, JSON.stringify({ state: { temp: 99, tr: 1, greeneryCost: 3 }, history: 'x' }));
    await load(false);
    eq('bad save kept inside the rules', [st().temp, st().tr, st().greeneryCost], [8, 33, 7]);
    check('bad history ignored', disabled('#undo'));
    for (let i = 0; i < 230; i++) click($('[data-raise="temp"]').disabled ? $('[data-act="reset"]') : $('[data-raise="temp"]'));
    eq('undo history is capped at 200', win.MarsApp.history.length, 200);
  });

  await section('Phone layout', async () => {
    frame.style.width = '375px';
    await tick(50);
    const over = $$('.container *').filter(el => el.getBoundingClientRect().right > doc.documentElement.clientWidth + 0.5);
    eq('nothing spills past a 375px screen', over.map(el => el.className || el.tagName), []);
    frame.style.width = '';
  });

  if (backup === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, backup);
  summary.textContent = `${passed} passed, ${failed} failed`;
  summary.className = failed ? 'fail' : 'pass';
  window.testResults = { passed, failed, failures };
})();
