// Take a light and a dark 444x550 thumbnail of each Hatchlings app, from its own site
// (https://bracketdash.github.io/<repo>/), with the app set up in a typical state first
// (see APPS below).
//   node tools/thumbnails.mjs images            every app
//   node tools/thumbnails.mjs images wordle     just one (by image name)
// Needs Node 22+ (for WebSocket) and Chrome. Saves <name>.png and <name>-dark.png.
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const OUT = process.argv[2];
const ONLY = process.argv.slice(3);
// The apps are read from their live sites; set HL_BASE to read them from elsewhere, such
// as file:///M:/Code for the clones next to this repo (each at <base>/<repo>/index.html).
const BASE = process.env.HL_BASE || "https://bracketdash.github.io";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9333;

// Each app: its repository, image name, and a setup script run in the page (may be async).
const APPS = [
  ["2048", "2048", `
    App2048.set([2, 8, 4, 0, 16, 64, 32, 2, 128, 256, 512, 1024, 0, 4, 2, 2048]);
    await wait(2500); localStorage.removeItem('2048');`],
  ["azul", "azul", `
    // Partway through the third round.
    const b = (w, l, n, x, s) => ({ w, l, n, x, s });
    AzulApp.minnie.pushState({ t: [0,0,0,0,0, 2,1,0,1,0, 0,0,0,0,0, 0,2,1,0,1, 1,0,2,0,1, 1,0,1,2,0], m: 2, r: 3, ph: 'draft', bag: [8, 8, 8, 8, 8],
      p: [b(0b00000001000011000110, [3, -1, 4, 0, 1], [1, 0, 2, 2, 4], '', 17), b(0b00010001100010000011, [-1, 2, 0, -1, 3], [0, 2, 1, 0, 3], 'm', 14)] }, 1);
    await wait(2500); localStorage.removeItem('azul');`],
  ["backgammon", "backgammon", `
    // Early on, with a roll of 3-1 to play.
    BackgammonApp.minnie.pushState({ b: [0, -2, 0, 0, 0, 0, 5, 0, 4, 0, 0, 0, -5, 4, 0, 0, 0, -2, -1, -5, 0, 0, 0, 0, 2, 0], d: [3, 1], n: 4, v: 1, o: 0, ask: false, won: null }, 1);
    await wait(2500); localStorage.removeItem('backgammon');`],
  ["box-off", "boxoff", `
    let s = 7; BoxOffApp.start(BoxOff.make(8, 8, 4, () => (s = (s * 16807) % 2147483647) / 2147483647).board); await wait(400);
    for (let i = 0; i < 12; i++) { while (!BoxOffApp.path) await wait(30); BoxOffApp.best(); await wait(60); } await wait(900); localStorage.removeItem('box-off');`],
  ["checkers", "checkers", `
    localStorage.clear(); await wait(300);
    for (const m of [[42,33],[19,26],[33,19],[10,28],[44,35],[28,37]]) { CheckersApp.play(CheckersApp.minnie, m); await wait(250); }
    await wait(2500); localStorage.clear();`],
  ["clue", "clue", `
    ClueApp.set({ names: ["", "Ann", "Ben", "Cara"], sizes: [5, 5, 4, 4], mine: [0, 5, 10, 14, 20], log: [
      { by: 0, cards: [3, 7, 16], shower: 2, shown: 7 }, { by: 1, cards: [2, 9, 12], shower: 3, shown: -1 } ] });
    document.getElementById('start').click();
    for (const [box, name] of [['cards', 'Plum'], ['cards', 'Revolver'], ['cards', 'Kitchen']]) [...document.querySelectorAll('#' + box + ' .ps-chip')].find((b) => b.textContent === name).click();
    await wait(400); document.activeElement.blur(); localStorage.removeItem('clue');`],
  ["code-breaker", "codebreaker", `
    localStorage.removeItem('codebreaker'); document.getElementById('new-game').click();
    document.getElementById('start').click(); await wait(500);
    const sel = (i, f, v) => { const s = document.querySelectorAll('.row')[i].querySelector('[data-f=' + f + ']'); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); };
    document.getElementById('use').click(); sel(0, 'bulls', '0'); sel(0, 'cows', '2'); await wait(800);
    document.getElementById('use').click(); sel(1, 'bulls', '1'); sel(1, 'cows', '1'); await wait(800);
    document.getElementById('use').click(); await wait(800); document.activeElement.blur();
    localStorage.removeItem('codebreaker');`],
  ["criss-cross", "crisscross", `
    let s = 7; const R = Math.random; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    localStorage.removeItem('crisscross'); document.getElementById('random').click(); await wait(500);
    for (let k = 0; k < 5; k++) { document.getElementById('step').click(); await wait(60); }
    await wait(600); Math.random = R; localStorage.removeItem('crisscross');`],
  ["falling-blocks", "falling-blocks", `
    let s = 7; const R = Math.random; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    FallingBlocks.makeMess(); await wait(900); for (let i = 0; i < 3; i++) { FallingBlocks.best(); await wait(900); }
    Math.random = R; localStorage.removeItem('falling-blocks');`],
  ["freecell", "freecell", `
    FreeCellApp.start(FreeCellApp.newGame(617)); await wait(1800);
    for (let i = 0; i < 24; i++) { FreeCellApp.best(); await wait(420); } localStorage.removeItem('freecell');`],
  ["futoshiki", "futoshiki", `
    let s = 7; const R = Math.random; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    localStorage.removeItem('futoshiki'); document.querySelector('#sizes [data-size="6"]').click(); document.getElementById('random').click(); await wait(500);
    for (let k = 0; k < 12; k++) { document.getElementById('step').click(); await wait(60); }
    await wait(600); Math.random = R; localStorage.removeItem('futoshiki');`],
  ["hashi", "hashi", `
    let s = 7; const R = Math.random; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    localStorage.removeItem('hashi'); document.querySelector('#sizes [data-size="7"]').click(); document.getElementById('random').click(); await wait(500);
    for (let k = 0; k < 9; k++) { document.getElementById('step').click(); await wait(60); }
    await wait(600); Math.random = R; localStorage.removeItem('hashi');`],
  ["hitori", "hitori", `
    let s = 7; const R = Math.random; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    localStorage.removeItem('hitori'); document.getElementById('random').click(); await wait(500);
    for (let k = 0; k < 22; k++) { document.getElementById('step').click(); await wait(60); }
    await wait(600); Math.random = R; localStorage.removeItem('hitori');`],
  ["kakuro", "kakuro", `
    let s = 7; const R = Math.random; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    localStorage.removeItem('kakuro'); document.querySelector('#sizes [data-size="8"]').click(); document.getElementById('random').click(); await wait(500);
    for (let k = 0; k < 14; k++) { document.getElementById('step').click(); await wait(60); }
    await wait(600); Math.random = R; localStorage.removeItem('kakuro');`],
  ["nonogram", "nonogram", `
    let s = 7; const R = Math.random; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    localStorage.removeItem('nonogram'); document.querySelector('#sizes [data-size="15"]').click(); document.getElementById('random').click(); await wait(500);
    for (let k = 0; k < 14; k++) { document.getElementById('step').click(); await wait(60); }
    await wait(600); Math.random = R; localStorage.removeItem('nonogram');`],
  ["lights-out", "lights-out", `
    localStorage.removeItem('lightsout');
    document.getElementById('random').click(); await wait(300);
    localStorage.removeItem('lightsout');`],
  ["kenken", "kenken", `
    localStorage.removeItem('kenken');
    document.getElementById('random').click();
    document.getElementById('solve').click(); await wait(600);
    localStorage.removeItem('kenken');`],
  ["katamino", "katamino", `
    localStorage.removeItem('katamino');
    for (const L of 'FILNPTUV') document.querySelector('[data-piece=' + L + ']').click();
    document.getElementById('solve').click(); await wait(1500);
    localStorage.removeItem('katamino');`],
  ["minesweeper", "minesweeper", `
    localStorage.removeItem('minesweeper');
    document.querySelector('[data-mode=copy]').click(); await wait(100);
    // A Beginner game from a fixed seed, a few squares opened, typed in through the pad.
    let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const mine = new Set(); while (mine.size < 10) mine.add(Math.floor(r() * 81));
    const near = Playset.grid.neighbors(9, 9).around, cells = new Array(81).fill(-1);
    const open = (i) => { const t = [i]; while (t.length) { const j = t.pop(); if (cells[j] !== -1 || mine.has(j)) continue; cells[j] = near[j].filter((k) => mine.has(k)).length; if (!cells[j]) t.push(...near[j]); } };
    for (let k = 0; k < 3; k++) { let i; do i = Math.floor(r() * 81); while (mine.has(i)); open(i); }
    const sq = document.querySelectorAll('.sq');
    cells.forEach((v, i) => { if (v >= 0) { sq[i].click(); document.querySelector('#pad [data-v="' + v + '"]').click(); } });
    sq[80].click(); await wait(300);
    localStorage.removeItem('minesweeper');`],
  ["onitama", "onitama", `
    OnitamaApp.minnie.pushState({ b: 'r.Rrr' + '.r...' + '..b..' + '.....' + 'bbB.b', c: [13, 15, 3, 7, 12], w: '' }, 1);
    await wait(2500); localStorage.removeItem('onitama');`],
  ["pathfinder", "pathfinder", `
    let s = 7; const R = Math.random; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    localStorage.removeItem('pathfinder'); document.getElementById('random').click(); await wait(500);
    for (let k = 0; k < 16; k++) { document.getElementById('step').click(); await wait(60); }
    await wait(600); Math.random = R; localStorage.removeItem('pathfinder');`],
  ["puzzle-calendar", "calendar", `await wait(800);`],
  ["skyscrapers", "skyscrapers", `
    let s = 7; const R = Math.random; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    localStorage.removeItem('skyscrapers'); document.getElementById('random').click(); await wait(500);
    for (let k = 0; k < 9; k++) { document.getElementById('step').click(); await wait(60); }
    await wait(600); Math.random = R; localStorage.removeItem('skyscrapers');`],
  ["slitherlink", "slitherlink", `
    let s = 7; const R = Math.random; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    localStorage.removeItem('slitherlink'); document.querySelector('#sizes [data-size="7"]').click(); document.getElementById('random').click(); await wait(500);
    for (let k = 0; k < 30; k++) { document.getElementById('step').click(); await wait(60); }
    await wait(600); Math.random = R; localStorage.removeItem('slitherlink');`],
  ["sudoku", "sudoku", `
    let s = 7; const R = Math.random; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    localStorage.removeItem('sudoku'); document.getElementById('example').click(); await wait(600);
    for (let k = 0; k < 14; k++) { document.getElementById('fill').click(); await wait(80); }
    await wait(500); Math.random = R; localStorage.removeItem('sudoku');`],
  ["boop", "boop", `
    await wait(1500);
    document.querySelector('.pieces > div:nth-child(1) .little').click(); document.querySelectorAll('.row')[2].children[2].click(); await wait(3000);
    document.querySelector('.pieces > div:nth-child(2) .little').click(); document.querySelectorAll('.row')[3].children[4].click(); await wait(3000);`],
  ["connect-four", "connectfour", `
    localStorage.clear(); await wait(300);
    for (const c of [3, 3, 2, 4, 4, 2, 1]) { ConnectFourApp.play(ConnectFourApp.minnie, c); await wait(200); }
    await wait(2500); localStorage.clear();`],
  ["cornered", "cornered", `
    // A few rounds of the computer against itself, then your turn with a tile picked beside the enemy.
    localStorage.removeItem('cornered');
    const g = CorneredApp.game; g.options.speed = 2; g.setup.map = 'classic';
    document.querySelector('.ps-seat:nth-child(1) [data-id="medium"]').click(); CorneredApp.newGame();
    for (let k = 0; k < 300 && g.state.round < 7; k++) await wait(50);
    document.querySelector('.ps-seat:nth-child(1) [data-id="manual"]').click();
    for (let k = 0; k < 300 && (g.busy || g.state.current !== 0); k++) await wait(50);
    if (g.state.phase === 'muster') document.getElementById('auto').click();
    await wait(200);
    const E = Cornered.Engine, s = g.state;
    const from = s.tiles.findIndex((t, i) => t.owner === 0 && t.troops >= 3 && E.targetsFrom(s, i).some((j) => s.tiles[j].owner === 1));
    if (from >= 0) CorneredApp.tap(from);
    await wait(300); localStorage.removeItem('cornered');`],
  ["muster", "muster", `
    // Three armies in the middle of a game, with a medium picked that can attack.
    const A = MusterApp, M = Muster; A.app.seats = Array(6).fill('manual');
    const pic = '.a..B..aba..C...b.Bcy..A...yz...y...'; // blue abc, red ABC, yellow xyz
    A.begin({ cols: 6, rows: 6, land: Array(36).fill(true), players: 3 });
    Object.assign(A.now(), { left: [0, 0, 0], turn: 0, first: 0, round: 9, lost: [2, 3, 1], board: [...pic].map((c) => '.abc-ABC-xyz'.indexOf(c)) });
    A.show('game'); A.tap(16);
    await wait(400); document.activeElement.blur(); localStorage.removeItem('muster');`],
  ["rack-and-ruin", "rackandruin", `
    // A few years in: making money, and deep under water.
    const A = RackApp, R = Rack; A.setSpeed(0);
    const s = A.app.s;
    Object.assign(s, R.found(2));
    for (let k = 1; k < 20 * 34; k++) {
      R.step(s, 0.05); s.event = null; if (k % 5) continue;
      if (s.todo.length < 2 && s.desk.length < 3) R.plan(s, 'pitch', ['chat', 'agents', 'training'][k % 3]);
      for (const o of s.desk.slice(0, k > 620 ? 0 : 4)) if (R.PART_IDS.every((p) => R.short(s, p) < 2)) R.sign(s, o.id);
      for (const p of R.PART_IDS) { const id = R.pick(s, p); R.order(s, id, Math.min(R.short(s, p), R.wise(s, id))); }
      for (const id of ['colo', 'gpuLease', 'cpuLease']) R.handBack(s, id, R.spareLease(s, id));
      for (const id in RackCatalog.UPGRADES) { const u = RackCatalog.UPGRADES[id]; if (!u.auto && u.cost < R.budget(s) * 0.3) R.upgrade(s, id); }
    }
    A.app.set.tips = false; A.app.told = s.rescues; A.render(); document.querySelectorAll('#tabs button')[2].click(); A.setSpeed(1);
    await wait(400); document.activeElement.blur(); scrollTo(0, 0); localStorage.removeItem('rack-and-ruin');`],
  ["rpg-battle-card-game", "rpgbattle", `
    // Thorne against Mystra, a few cards in, with a big swing picked and both sides busy.
    const { app } = RPGApp;
    app.mode = 'duel'; app.run = null; app.seats = ['manual', 'manual'];
    app.duel = { a: { hero: 'thorne', cards: ['shield', 'cleave', 'jab', 'trip'] }, b: { hero: 'mystra', cards: ['slash', 'parry', 'twin', 'potion'] }, first: 0, moves: [] };
    RPGApp.show('duel');
    for (const m of ['roar', 'ember', 'slash', 'cleave', 'fireball', 'shield', 'potion']) if (RBC.getMoves(RPGApp.state()).includes(m)) { RPGApp.act(m); RPGApp.settle(); }
    await wait(200); document.querySelector('#hand [data-id="greataxe"]')?.click();
    document.querySelector("#duel .actions").style.position = "static"; await wait(300); document.activeElement.blur(); localStorage.removeItem('rpg-battle-2');`],
  ["cribbage", "cribbage", `
    CribbageApp.set('5h 5c Jd Qs 2h 3h', { mode: 'throw', players: 2, mine: true });
    await wait(500); localStorage.removeItem('cribbage');`],
  ["quoridor", "quoridor", `
    // A few walls down, and the pawns close together.
    const names = [[35, 1], [20, 1], [37, 1], [18, 1], [33, 2], [52, 2]];
    const walls = names.reduce((w, [at, dir]) => Quoridor.withWall(w, at, dir), Quoridor.NONE);
    QuoridorApp.minnie.pushState({ p: [48, 40], walls, left: [6, 7], w: '' }, 1);
    await wait(2500); localStorage.removeItem('quoridor');`],
  ["santorini", "santorini", `
    SantoriniApp.minnie.pushState(Santorini.stateFor('01200' + '00321' + '40100' + '00200' + '00000', [6, 18, 1, 16], 1), 1);
    await wait(2500); localStorage.removeItem('santorini');`],
  ["scrabble", "scrabble", `
    let b = Scrabble.EMPTY;
    const put = (at, step, word) => { b = Scrabble.place(b, [...word].map((c, k) => [at + k * step, c])); };
    put(109, 1, 'planter'); put(112, 15, 'narrow'); put(172, 1, 'oWned');
    ScrabbleApp.set({ board: b, rack: 'aeinrst', added: [] }); await wait(500); localStorage.removeItem('scrabble');`],
  ["hardest-mastermind", "hardestmastermind", `
    // A game a few guesses in, the next code half picked.
    localStorage.removeItem('hardest-mastermind'); HardestMastermindApp.newGame();
    const press = (k) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    for (const g of ['1122', '3344', '5656']) { for (const c of g) press(c); press('Enter'); await wait(100); }
    press('1'); press('5');
    await wait(1500); localStorage.removeItem('hardest-mastermind');`],
  ["hardest-wordle", "hardestwordle", `
    // A game a few guesses in, the next word half typed.
    localStorage.removeItem('hardest-wordle'); HardestWordleApp.newGame();
    const press = (k) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    for (const w of ['crate', 'sloth', 'pinky', 'dumbo']) { for (const c of w) press(c); press('Enter'); await wait(100); }
    for (const c of 'fuz') press(c);
    await wait(1500); localStorage.removeItem('hardest-wordle');`],
  ["dots-and-boxes", "dotsandboxes", `
    localStorage.clear(); await wait(300);
    for (const l of [0, 12, 3, 13, 1, 16, 7, 20, 9, 22, 5]) { DotsBoxesApp.play(DotsBoxesApp.minnie, l); await wait(150); }
    await wait(3000); localStorage.clear();`],
  ["ghost", "ghost", `
    localStorage.clear(); await wait(300);
    for (const c of 'myst') { GhostApp.play(c); await wait(500); }
    await wait(900); localStorage.clear();`],
  ["gobblet", "gobblet", `
    localStorage.clear(); await wait(300);
    for (const m of [{from:-1,size:3,to:4},{from:-1,size:2,to:0},{from:-1,size:3,to:0},{from:-1,size:1,to:8}]) { GobbletApp.play(GobbletApp.minnie, m); await wait(300); }
    await wait(2500); localStorage.clear();`],
  ["hive", "hive", `
    // A middle game with every extra piece, played by picking near the best moves.
    let s = Hive.initialState('mlp'), p = 1;
    for (let k = 0; k < 17; k++) { const m = Hive.getMoves(s, p), y = Hive.getNextState(s, p, m[(k * 5) % Math.min(6, m.length)]); s = y.state; p = y.player; }
    HiveApp.minnie.pushState(s, p);
    await wait(2500); localStorage.removeItem('hive');`],
  ["hex", "hex", `
    localStorage.clear(); await wait(300);
    for (const m of [24, 17, 25, 30, 18, 11, 31]) { HexApp.play(HexApp.minnie, m); await wait(200); }
    await wait(2500); localStorage.clear();`],
  ["love-letter", "loveletter", `
    document.getElementById('example').click();
    LoveLetterApp.log({ draw: 1 }); await wait(900);
    document.activeElement.blur(); localStorage.removeItem('love-letter');`],
  ["mancala", "mancala", `await wait(1500); document.querySelectorAll('.row')[1].children[2].click(); await wait(3000);`],
  ["pentago", "pentago", `
    localStorage.clear(); await wait(300);
    for (const m of [{i:7,q:1,d:1},{i:10,q:0,d:1},{i:8,q:3,d:-1},{i:28,q:2,d:1},{i:13,q:3,d:1},{i:22,q:2,d:-1}]) { PentagoApp.play(PentagoApp.minnie, m); await wait(300); }
    await wait(2500); localStorage.clear();`],
  ["reversi", "reversi", `
    localStorage.clear(); await wait(300);
    for (let k = 0; k < 14; k++) { const { state, player } = ReversiApp.minnie.getState(); const moves = Reversi.getMoves(state, player); ReversiApp.play(ReversiApp.minnie, moves[(k * 7) % moves.length]); await wait(150); }
    await wait(2500); localStorage.clear();`],
  ["quarto", "quarto", `
    await wait(1500); document.querySelectorAll('.pool .row')[2].children[1].click(); await wait(2500);
    document.querySelector('.board .row').children[0].click(); await wait(3000);`],
  ["quixo", "quixo", `
    await wait(1500); document.querySelector('.cube.takeable').click(); await wait(300); document.querySelector('.slot.active').click(); await wait(3000);`],
  ["squadro", "squadro", `await wait(3000);`],
  ["tic-tac-toe", "tictactoe", `
    localStorage.clear(); await wait(300);
    for (const i of [4, 0, 2]) { TicTacToeApp.play(TicTacToeApp.minnie, i); await wait(400); }
    await wait(800);`],
  ["battleship", "battleship", `
    await wait(300); document.getElementById('new-game').click(); await wait(300);
    const fire = async (cell, result) => { document.querySelector('#sea [data-cell="' + cell + '"]').click(); await wait(50);
      document.querySelector('#results [data-result="' + result + '"]').click(); await wait(250); };
    for (const [cell, result] of [[44,'miss'],[22,'miss'],[66,'miss'],[27,'hit'],[37,'hit'],[47,'miss'],[81,'hit'],[82,'sunk'],[13,'miss']]) await fire(cell, result);
    if (!document.getElementById('show-odds').checked) document.getElementById('show-odds').click();
    await wait(800); localStorage.removeItem('battleship');`],
  ["one-deck-dungeon", "onedeckdungeon", `
    document.getElementById('example').click(); await wait(600); localStorage.removeItem('one-deck-dungeon');`],
  ["splendor", "splendor", `
    // A middle game, played by picking near the best moves with cards that are always the same.
    const T = Splendor; let n = 5; const rng = () => ((n = (n * 7919 + 17) % 10007) / 10007);
    let s = T.waiting(T.deal(T.initialState(), rng)), p = 1;
    for (let k = 0; k < 22; k++) { const y = T.getNextState(s, p, T.getMoves(s, p).filter((m) => m.k !== 'hold' || k % 7 === 3)[0]); s = T.waiting(T.deal(y.state, rng)); p = y.player; }
    SplendorApp.minnie.pushState(s, p);
    await wait(2500); localStorage.removeItem('splendor');`],
  ["tak", "tak", `
    // A middle game with a few stacks, played by picking near the best moves.
    let s = Tak.initialState(5), p = 1;
    for (let k = 0; k < 24 && !s.w; k++) { const m = Tak.getMoves(s, p), y = Tak.getNextState(s, p, m[(k < 2 ? k * 18 : (k * 3) % 4) % m.length]); if (y.state.w) break; s = y.state; p = y.player; }
    TakApp.minnie.pushState(s, p);
    await wait(2500); localStorage.removeItem('tak');`],
  ["lines-of-action", "lines-of-action", `
    // The middle of a game, played by the best few moves in turn.
    let s = LinesOfAction.initialState(), p = 1;
    for (let k = 0; k < 13; k++) { const m = LinesOfAction.getMoves(s, p), y = LinesOfAction.getNextState(s, p, m[(k * 5) % 7 % m.length]); if (y.state.w) break; s = y.state; p = y.player; }
    LoaApp.minnie.pushState(s, p);
    await wait(2500); localStorage.removeItem('lines-of-action');`],
  ["shadow-doors", "shadowdoors", `
    // Rowan in the old ring with shades round him: by day in the light one, by night in the dark one.
    while (!window.G || !G.menu || document.getElementById('loading')) await wait(300);
    G.settings.quality = 2; G.applyQuality(); G.story.save = () => {}; document.getElementById('title').style.display = 'none';
    G.story.fresh(); for (const d of G.DOORS) d.state = 'sealed'; G.mode = 'play'; G.world.refresh(); G.world.settle(); G.foes.roam = () => {};
    const P = G.player, c = G.RUINS[0], step = (n) => { for (let i = 0; i < n; i++) G.frame(1 / 60); };
    P.put(c.x, c.y + 0.3, c.z, 0); step(40);
    const near = [['shade', 0, -12], ['imp', 2, -12], ['caster', -2, -12]].map(([k, x, z]) => G.foes.spawn(k, G.v3(P.pos.x + x, P.pos.y, P.pos.z + z), { aware: true, wait: 99 }));
    // Partway into a swing that leaves his face clear. The shades start out of reach, so no flash of a hit covers them.
    step(20); { const swing = G.moves.light[1]; P.start('attack', swing, { fade: 0.02 }); step(Math.round(swing.dur * 0.3 * 60)); } G.mode = 'still'; G.hud.update(0); document.getElementById('card').style.display = 'none';
    // Seen from in front of him, with the shades closing in from behind.
    const q = P.pos, dx = -Math.sin(P.yaw), dz = -Math.cos(P.yaw), at = (ahead, right) => [q.x + dx * ahead - dz * right, q.z + dz * ahead + dx * right];
    [[-2.2, 0.95], [-1.5, -1.75], [-4.2, -0.35]].forEach(([a, r], i) => { const [x, z] = at(a, r), o = near[i].rig.root; o.position.set(x, q.y, z); o.rotation.y = Math.atan2(x - q.x, z - q.z); near[i].rig.flash(0, 0xffffff); });
    const look = () => { G.world.time = document.documentElement.dataset.psTheme === 'dark' ? 0.86 : 0.2; for (let i = 0; i < 60; i++) G.world.update(0.05, G.camera, q);
      const [x, z] = at(4.3, 1.5), [tx, tz] = at(-0.4, 0); G.camera.fov = 40; G.camera.position.set(x, q.y + 1.15, z); G.camera.lookAt(tx, q.y + 1.1, tz); G.camera.updateProjectionMatrix(); };
    look(); new MutationObserver(look).observe(document.documentElement, { attributes: true, attributeFilter: ['data-ps-theme'] }); await wait(1500);`],
  ["shobu", "shobu", `
    // The middle of a game, played by the best few moves in turn.
    let s = Shobu.initialState(), p = 1;
    for (let k = 0; k < 9; k++) { const m = Shobu.getMoves(s, p), y = Shobu.getNextState(s, p, m[(k * 5) % 7 % m.length]); if (y.state.w) break; s = y.state; p = y.player; }
    ShobuApp.minnie.pushState(s, p);
    await wait(2500); localStorage.removeItem('shobu');`],
  ["yinsh", "yinsh", `
    // The middle of a game, played by the best few moves in turn.
    let s = Yinsh.initialState(), p = 1;
    for (let k = 0; k < 26; k++) { const m = Yinsh.getMoves(s, p), y = Yinsh.getNextState(s, p, m[(k * 5) % 4 % m.length]); if (y.state.w || y.state.ph === 'row') break; s = y.state; p = y.player; }
    YinshApp.minnie.pushState(s, p);
    await wait(2500); localStorage.removeItem('yinsh');`],
  ["zertz", "zertz", `
    // The middle of a game, played by the best few moves in turn, with a marble to put down next.
    let s = Zertz.initialState(), p = 1;
    for (let k = 0; k < 40 && (k < 12 || Zertz.canJump(s.b)); k++) { const m = Zertz.getMoves(s, p), y = Zertz.getNextState(s, p, m[(k * 5) % 4 % m.length]); if (y.state.w) break; s = y.state; p = y.player; }
    ZertzApp.minnie.pushState(s, p);
    await wait(2500); localStorage.removeItem('zertz');`],
  ["blokus", "blokus", `
    // The middle of a game, played by the best few moves in turn.
    let s = Blokus.initialState(), p = 1;
    for (let k = 0; k < 15; k++) { const m = Blokus.getMoves(s, p), y = Blokus.getNextState(s, p, m[(k * 5) % 3 % m.length]); if (y.state.w) break; s = y.state; p = y.player; }
    BlokusApp.minnie.pushState(s, p);
    await wait(2500); localStorage.removeItem('blokus');`],
  ["spots", "spots", `
    const s = document.querySelector('.dog-name'); s.selectedIndex = 2; s.dispatchEvent(new Event('change', {bubbles:true})); await wait(300);
    document.querySelector('.space').click(); await wait(1500);`],
  ["terraforming-mars", "terraformingmars", `
    // Generation 4 of a game that's going well enough to have something to say.
    const put = (key, v) => { const el = document.querySelector('[data-key="' + key + '"]:is(input, select)'); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
    Object.entries({ gen: 4, temp: -24, oxygen: 2, oceans: 2, tr: 22, 'res.mc': 31, 'res.plants': 5, 'res.heat': 6,
      'prod.mc': 4, 'prod.steel': 1, 'prod.plants': 3, 'prod.energy': 1, 'prod.heat': 2 }).forEach(([k, v]) => put(k, v));
    await wait(500); localStorage.removeItem('terraforming-mars');`],
  ["tiwanaku", "tiwanaku", `document.getElementById('example-btn').click(); await wait(800);`],
  ["yhatzee", "yhatzee", `
    document.querySelectorAll('.used label')[1].click();
    const d = [...document.querySelectorAll('.dice input')];
    [3,3,4,5,6].forEach((v, i) => { d[i].focus(); d[i].dispatchEvent(new KeyboardEvent('keydown', {key: String(v), bubbles:true, cancelable:true})); d[i].value ||= String(v);
      d[i].dispatchEvent(new Event('input', {bubbles:true})); d[i].dispatchEvent(new KeyboardEvent('keyup', {key: String(v), bubbles:true})); });
    d[4].blur(); await wait(800);`],
  ["bananagrams", "bananagrams", `
    const t = document.getElementById('tiles'); t.value = 'THESEWORDSAREFUN'; t.dispatchEvent(new Event('input', {bubbles:true}));
    document.getElementById('solve').click();
    for (let i = 0; i < 60 && !document.querySelector('.message.is-done, .message.is-error'); i++) await wait(250);`],
  ["boggle", "boggle", `
    localStorage.removeItem('boggle');
    const c = document.querySelector('#board .cell'); c.focus(); const dt = new DataTransfer(); dt.setData('text', 'TRESPAINGLOSMEDH');
    c.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); await wait(200);
    document.activeElement.blur(); window.scrollTo(0, 0);
    document.querySelectorAll('#words li')[0].dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); await wait(200);
    localStorage.removeItem('boggle');`],
  ["cryptogram", "cryptogram", `
    let s = 7; const R = Math.random; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    localStorage.removeItem('cryptogram'); document.getElementById('random').click(); await wait(500);
    for (let k = 0; k < 9; k++) { document.getElementById('step').click(); await wait(60); }
    await wait(600); Math.random = R; localStorage.removeItem('cryptogram');`],
  ["gomoku", "gomoku", `
    localStorage.clear(); await wait(300);
    for (const m of [112, 113, 97, 127, 98, 82, 96]) { GomokuApp.play(GomokuApp.minnie, m); await wait(250); }
    await wait(2500); localStorage.clear();`],
  ["hangman", "hangman", `
    const ta = document.querySelector('textarea'); ta.value = "?IRDS OF ? FE?THER FLOC? TO?ETHER"; ta.dispatchEvent(new Event('input', {bubbles:true})); await wait(1500);`],
  ["twixt", "twixt", `
    // A middle game on the small board, so the links can be seen.
    const at = (list) => list.map(([r, c, p]) => (r * 12 + c) * 2 + p);
    TwixTApp.minnie.pushState(TwixT.stateFor(at([[5,5,0],[4,7,1],[7,6,0],[5,9,1],[3,4,0],[6,7,1],[8,8,0],[8,4,1],[1,5,0],[7,2,1]]), 12, true), 1);
    await wait(2500); localStorage.removeItem('twixt');`],
  ["water-sort", "water-sort", `
    let s = 11; const R = Math.random; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    document.querySelector('#colors [data-colors="8"]').click(); await wait(500); for (let i = 0; i < 9; i++) { WaterSort.best(); await wait(950); }
    Math.random = R; WaterSort.best(); await wait(400); localStorage.removeItem('water-sort');`],
  ["pips", "pips", `
    PipsApp.set(PipsPuzzles.medium[2]); await wait(300); PipsApp.solve(); await wait(1200); localStorage.removeItem('pips');`],
  ["klondike", "klondike", `
    KlondikeApp.start(KlondikeApp.newGame(481564, 1)); await wait(1800);
    for (let i = 0; i < 46; i++) { while (!KlondikeApp.plan) await wait(30); KlondikeApp.best(); await wait(60); } await wait(900); localStorage.removeItem('klondike');`],
  ["gin-rummy", "gin-rummy", `
    GinApp.set('5H 6H 7H 9C 9D 9S QH KC 2D 3C', { up: '8H' }); document.querySelector('[data-act="take"]').click(); await wait(500); localStorage.removeItem('gin-rummy');`],
  ["puzzle-cube", "puzzle-cube", `
    CubeApp.run("R U2 F' L D2 B U' R2"); await wait(1500); localStorage.removeItem('puzzle-cube');`],
  ["snake", "snake", `
    SnakeApp.fresh(8); document.getElementById('track').click();
    while (SnakeApp.state.body.length < 26) SnakeApp.step(SnakeApp.move.to, 1);
    await wait(400); localStorage.removeItem('snake');`],
  ["spelling-bee", "spellingbee", `
    localStorage.removeItem('spellingbee');
    const c = document.querySelector('#hive .cell'); c.focus(); const dt = new DataTransfer(); dt.setData('text', 'TAILNOR');
    c.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); await wait(300);
    document.activeElement.blur(); localStorage.removeItem('spellingbee');`],
  ["letter-boxed", "letterboxed", `
    localStorage.removeItem('letterboxed');
    const c = document.querySelector('#box .cell'); c.focus(); const dt = new DataTransfer(); dt.setData('text', 'RTLNASOKCEIU');
    c.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); await wait(500);
    document.activeElement.blur(); localStorage.removeItem('letterboxed');`],
  ["rummikub", "rummikub", `
    localStorage.removeItem('rummikub');
    const t = RummikubSolver.parse;
    RummikubApp.set({ rack: t('r6 b6 o9 k1 r12 b3 o11'), table: [t('k3 k4 k5 k6'), t('r9 b9 k9'), t('o1 o2 o3')], first: false }); await wait(500);
    document.getElementById("done").click(); document.activeElement.blur(); localStorage.removeItem('rummikub');`],
  ["under-pressure", "under-pressure", `
    // The star in layers, late in oxygen fusion, without the controls. It's dark in both themes.
    const only = document.createElement('style');
    only.textContent = 'body{display:block}.scene{height:100vh}.panel,.controls,.scene>:not(canvas){display:none!important}';
    document.head.appendChild(only); location.hash = 't=118'; await wait(1500);`],
  ["word-ladder", "wordladder", `
    localStorage.removeItem('wordladder');
    const set = (id, v) => { const i = document.getElementById(id); i.value = v; i.dispatchEvent(new Event('input', {bubbles:true})); };
    set('from', 'cold'); set('to', 'warm'); await wait(1200);
    for (let k = 0; k < 2; k++) { document.getElementById('step').click(); await wait(400); }
    document.activeElement.blur(); localStorage.removeItem('wordladder');`],
  ["wordle", "wordle", `
    // The first guess, colored in: A is in the right place, R and E are somewhere else.
    document.getElementById('btn-copy').click(); await wait(300);
    const l = document.querySelectorAll('.ps-container input');
    const tap = (k, n) => { for (let j = 0; j < n; j++) { l[k].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); l[k].click(); } };
    tap(1, 1); tap(2, 2); tap(4, 1); await wait(1500); localStorage.removeItem('wordle');`],
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), "hl-thumbs-"));
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`, "--no-first-run", "about:blank"], { stdio: "ignore" });

async function connect() {
  for (let i = 0; i < 50; i++) {
    try { const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); const page = list.find((t) => t.type === "page"); if (page) return page.webSocketDebuggerUrl; } catch {}
    await sleep(200);
  }
  throw new Error("chrome did not start");
}

const ws = new WebSocket(await connect());
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let id = 0; const pending = new Map(); const waiters = [];
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
  else if (m.method) waiters.filter((w) => w.method === m.method).forEach((w) => { waiters.splice(waiters.indexOf(w), 1); w.res(m.params); });
});
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const once = (method) => new Promise((res) => waiters.push({ method, res }));
const evaluate = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};

await send("Page.enable");
await send("Network.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });
await send("Emulation.setDeviceMetricsOverride", { width: 444, height: 550, deviceScaleFactor: 1, mobile: false });

for (const [repo, name, setup] of APPS) {
  if (ONLY.length && !ONLY.includes(name)) continue;
  const loaded = once("Page.loadEventFired");
  await send("Page.navigate", { url: `${BASE}/${repo}/index.html?t=${Date.now()}` });
  await loaded;
  await sleep(1000);
  try {
    await evaluate(`(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); document.documentElement.dataset.psTheme = 'light'; ${setup}
      // The tile shows the app's name, so the thumbnail leaves out the header.
      const st = document.createElement('style'); st.textContent = '.ps-header{display:none}'; document.head.appendChild(st); })()`);
  } catch (err) { console.log(`  ! ${name}: ${err.message}`); }
  for (const theme of ["light", "dark"]) {
    await evaluate(`document.documentElement.dataset.psTheme = '${theme}'; window.scrollTo(0, 0); document.activeElement && document.activeElement.blur && document.activeElement.blur(); 1`);
    await sleep(1200); // let color transitions finish
    const shot = await send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: 444, height: 550, scale: 1 } });
    writeFileSync(join(OUT, theme === "light" ? `${name}.png` : `${name}-dark.png`), Buffer.from(shot.data, "base64"));
  }
  console.log("shot", name);
}

ws.close();
chrome.kill();
await sleep(500);
try { rmSync(profile, { recursive: true, force: true }); } catch {}
