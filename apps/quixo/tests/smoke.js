"use strict";

/* End-to-end tests: drive the real page in an iframe. The saved game is put back afterwards. */
const KEY = "quixohelper";
HLSmoke.run({ key: [KEY, KEY + "-ai", KEY + "-speed"], fresh: ["../index.html", "../app.js", "../quixo.js", "../../../logic/minnie-max.js", "../../../design/hatchlings.css", "../styles.css"], note: "The rules engine has its own suite: node tests/quixo.test.js." }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  const frame = t.frame;
  let win, doc;

  /** Load the page, optionally with a saved history ([state, player] pairs or raw text). */
  async function load(history) {
    await t.load(history);
    ({ win, doc } = t);
    await settle();
  }
  /** Wait until the suggestion for the current position is in. */
  async function settle() {
    for (let i = 0; i < 1500; i++) {
      await tick(20);
      if (!win.QuixoApp) continue;
      const { state } = win.QuixoApp.minnie.getState();
      if (state.w || win.QuixoApp.suggestion || win.QuixoApp.note || yourTurn()) return;
    }
  }

  /** Playing against MinnieMax (which suggests nothing), and it's done with its move? */
  const yourTurn = () => win.QuixoApp.minnie.aiPlayer !== 0 && !win.QuixoApp.minnie.isAiTurn() && !t.thinking();
  const Q = () => win.Quixo;
  const cube = (r, c) => $(`.cube[data-i="${r * 5 + c}"]`);
  const click = (node) => node.dispatchEvent(new win.MouseEvent("click", { bubbles: true, cancelable: true }));
  const active = () => $$(".slot.active").map((s) => s.className.replace("slot ", "").replace(" active", "").replace(" suggested", ""));
  /** The arrow that pushes a cube in at board cell (r, c) in direction dir. */
  const slot = (dir, k) => {
    const s = $$(".slot." + dir);
    return s[k];
  };
  const state = () => win.QuixoApp.minnie.getState();
  const status = () => $("#status").textContent;
  const shadow = (sel) => $(".minniemax").shadowRoot.querySelector(sel);
  const S = (b, w = "") => ({ b, w });
  const B = (...rows) => rows.join("");

  await section("A new game", async () => {
    await load(null);
    eq("X to move", status(), "X to move");
    eq("16 edge cubes can be taken", $$(".cube.takeable").length, 16);
    eq("no arrows lit before picking a cube", active().length, 0);
    check("a move is suggested", !!win.QuixoApp.suggestion && $$(".cube.suggested").length === 1 && $$(".slot.suggested").length === 1);
    check("suggestion is legal", Q().isLegal(state().state, 1, win.QuixoApp.suggestion));
    eq("turn button offers O", $("#switch-turn").textContent, "O's turn instead");
    check("clear button hidden outside editing", $("#clear").hidden);
    eq("inner cubes can't be taken", cube(2, 2).classList.contains("takeable"), false);
    eq("takeable cubes are in the tab order", $$(".cube[tabindex]").length, 16);
  });

  await section("Picking up a cube", async () => {
    click(cube(0, 2));
    check("cube is picked up", cube(0, 2).classList.contains("selected"));
    eq("three ways back in", active().sort(), ["left", "right", "up"]);
    check("hint explains", /Tap an arrow/.test($("#hint").textContent));
    click(cube(0, 2));
    check("tap again to put it down", !$(".cube.selected") && active().length === 0);
    click(cube(0, 0));
    eq("a corner has two ways back in", active().sort(), ["left", "up"]);
    click(cube(2, 2));
    check("tapping an inner cube drops the selection", !$(".cube.selected"));
    click(cube(4, 4));
    click($("#status"));
    check("tapping elsewhere does nothing", !!$(".cube.selected"));
    click($("#board"));
    check("tapping the board's gap puts it down", !$(".cube.selected"));
  });

  await section("Playing moves", async () => {
    click(cube(0, 1));
    click(slot("up", 1)); // the arrow under column 1: push in at the bottom
    await settle();
    eq("the cube went in at the bottom as an X", state().state.b, B(".....", ".....", ".....", ".....", ".x..."));
    eq("O to move", status(), "O to move");
    eq("turn button offers X", $("#switch-turn").textContent, "X's turn instead");
    check("O can't take the X", !cube(4, 1).classList.contains("takeable"));
    click(cube(4, 1));
    check("so it can't be picked up", !$(".cube.selected"));
    click(cube(4, 4));
    click(slot("right", 4)); // left arrow beside row 4: push in at the left end
    await settle();
    eq("row 4 pushed right", state().state.b.slice(20), "o.x..");
    eq("history has two moves", win.QuixoApp.minnie.history.length, 3);
    click(shadow(".undo"));
    await settle();
    eq("undo takes back one move", state().state.b.slice(20), ".x...");
    eq("and it's O's turn again", status(), "O to move");
    click(cube(2, 0));
    const before = state().state.b;
    click(slot("down", 2)); // wrong line for this cube
    eq("an arrow on the wrong line does nothing", state().state.b, before);
    click(cube(2, 0));
  });

  await section("Keyboard", async () => {
    const c = cube(1, 4);
    c.focus();
    c.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    check("Enter picks up a cube", c.classList.contains("selected"));
    eq("lit arrows are focusable", $$(".slot[tabindex]").length, 3);
    const s = $$(".slot.active")[0];
    s.dispatchEvent(new win.KeyboardEvent("keydown", { key: " ", bubbles: true }));
    await settle();
    eq("Space on an arrow plays the move", win.QuixoApp.minnie.history.length, 3);
    click(shadow(".undo"));
    await settle();
  });

  await section("Switching turns", async () => {
    await load(null);
    click($("#switch-turn"));
    await settle();
    eq("O starts", status(), "O to move");
    eq("no move added", win.QuixoApp.minnie.history.length, 1);
    check("suggestion is for O", Q().isLegal(state().state, 2, win.QuixoApp.suggestion));
    await load(undefined);
    eq("kept after reload", status(), "O to move");
    click(cube(0, 0));
    click(slot("left", 0));
    await settle();
    const board = state().state.b;
    click($("#switch-turn"));
    await settle();
    eq("mid-game: O to move again", status(), "O to move");
    eq("board untouched", state().state.b, board);
    eq("history length untouched", win.QuixoApp.minnie.history.length, 2);
    click(cube(0, 4));
    check("O took the move, so O can pick up its own cube", cube(0, 4).classList.contains("selected"));
    click(cube(0, 4));
    click($("#switch-turn"));
    await settle();
    eq("and back to X", status(), "X to move");
    click(shadow(".reset"));
    await settle();
    eq("New Game starts with X", status(), "X to move");
  });

  await section("Editing the board", async () => {
    await load(null);
    click($("#edit"));
    check("edit mode on", win.QuixoApp.editing && $("#board").classList.contains("editing"));
    eq("button says Done", $("#edit").textContent, "Done");
    check("clear button shown", !$("#clear").hidden);
    check("no suggestion while editing", !$(".cube.suggested") && !$(".slot.suggested"));
    check("hint explains", /Tap a cube to change it/.test($("#hint").textContent));
    eq("every cube can be edited", $$(".cube[tabindex]").length, 25);
    click(cube(2, 2));
    eq("blank becomes X", cube(2, 2).classList.contains("x"), true);
    click(cube(2, 2));
    eq("X becomes O", cube(2, 2).classList.contains("o"), true);
    click(cube(2, 2));
    eq("O becomes blank", cube(2, 2).classList.contains("x") || cube(2, 2).classList.contains("o"), false);
    click(cube(1, 1)); click(cube(3, 3)); click(cube(3, 3));
    eq("the game isn't changed until Done", state().state.b, Q().EMPTY);
    click(shadow(".up"));
    await tick(50);
    check("changing think-ahead keeps the edit", win.QuixoApp.editing && cube(1, 1).classList.contains("x"));
    click(shadow(".down"));
    click($("#switch-turn"));
    eq("turn can be switched while editing", status(), "O to move");
    click($("#edit"));
    await settle();
    eq("Done keeps the board", state().state.b, B(".....", ".x...", ".....", "...o.", "....."));
    eq("with O to move", [status(), state().player], ["O to move", 2]);
    eq("as one new step", win.QuixoApp.minnie.history.length, 2);
    check("and suggests a move", Q().isLegal(state().state, 2, win.QuixoApp.suggestion));
    click(shadow(".undo"));
    await settle();
    eq("Undo brings back the old board", [state().state.b, status()], [Q().EMPTY, "X to move"]);
    click($("#edit"));
    click(cube(0, 0));
    click(shadow(".undo"));
    check("Undo with nothing to undo keeps the edit", win.QuixoApp.editing);
    click($("#edit"));
    await settle();
    click($("#edit"));
    click(cube(4, 4));
    click(shadow(".undo"));
    await settle();
    check("Undo while editing drops the edit", !win.QuixoApp.editing && state().state.b === Q().EMPTY);
    click($("#edit"));
    click($("#switch-turn"));
    click($("#edit"));
    await settle();
    eq("Done with only the turn changed: no new step", [win.QuixoApp.minnie.history.length, status()], [1, "O to move"]);
    click($("#switch-turn"));
    await settle();
    click($("#edit"));
    for (const i of [0, 1, 2, 3, 4]) click(cube(0, i));
    click($("#clear"));
    eq("Clear empties the board", $$(".cube.x, .cube.o").length, 0);
    click($("#edit"));
    await settle();
    eq("an unchanged board adds nothing", win.QuixoApp.minnie.history.length, 1);
  });

  await section("Edited boards that are already won", async () => {
    await load(null);
    click($("#edit"));
    for (const c of [0, 1, 2, 3, 4]) { click(cube(1, c)); click(cube(1, c)); } // O row
    eq("shows the win while editing", status(), "O wins with five in a row!");
    click($("#edit"));
    await settle();
    eq("O's line with X to move: O won", status(), "O wins with five in a row!");
    check("no suggestion", !win.QuixoApp.suggestion && !$(".cube.suggested"));
    click($("#edit"));
    for (const c of [0, 1, 2, 3, 4]) click(cube(3, c)); // X row too
    click($("#edit"));
    await settle();
    eq("both lines, X to move: O made X's line, so X wins", status(), "O made a line of X, so X wins.");
    click($("#switch-turn"));
    await settle();
    eq("switch the turn: now O wins", status(), "X made a line of O, so O wins.");
  });

  await section("Saved boards that are already won", async () => {
    await load([{ state: S(B("ooooo", "oxxxo", "oxxxo", "oxxxo", "ooooo")), player: 1 }]);
    eq("an edge of only O cubes holds O lines: O has won", status(), "O wins with five in a row!");
    check("no suggestion", !win.QuixoApp.suggestion);
    await load([{ state: S(B("xxxxx", ".....", ".....", ".....", "....."), "o"), player: 2 }]);
    eq("a saved winner that doesn't match the board is corrected", status(), "X wins with five in a row!");
  });

  await section("A search that takes too long", async () => {
    await load([{ state: S(B("x.o..", ".x...", "..o..", "o..x.", ".....")), player: 1 }]);
    const { minnie } = win.QuixoApp;
    eq("a time limit is set", minnie.timeLimit, 3000);
    minnie.timeLimit = 30;
    click(shadow(".up")); click(shadow(".up")); click(shadow(".up")); // 7 moves ahead: far more than 30 ms
    await settle();
    check("says how far it looked instead", /wasn't time to look 7 moves ahead/.test($("#hint").textContent), $("#hint").textContent);
    check("which is legal", Q().isLegal(state().state, 1, win.QuixoApp.suggestion));
    check("thinking orb stops", !shadow(".thinking-orb").classList.contains("active"));
    minnie.timeLimit = 3000;
    click(shadow(".down")); click(shadow(".down")); click(shadow(".down"));
    await settle();
    check("back to normal at 4 moves", !win.QuixoApp.note && !!win.QuixoApp.suggestion);
  });

  await section("A search that fails", async () => {
    await load(null);
    const { minnie } = win.QuixoApp;
    const real = minnie.getScoredMoves;
    minnie.getScoredMoves = () => Promise.reject(new Error("broken"));
    click($("#switch-turn"));
    await settle();
    check("still suggests a move", Q().isLegal(state().state, 2, win.QuixoApp.suggestion));
    check("and says it was a quicker one", /quicker suggestion/.test($("#hint").textContent));
    minnie.getScoredMoves = real;
    click(shadow(".reset"));
    await settle();
  });

  await section("Winning", async () => {
    await load([{ state: S(B(".....", "xxxx.", "oo...", "o....", ".....")), player: 1 }]);
    const sug = win.QuixoApp.suggestion;
    eq("the suggestion wins", Q().getNextState(state().state, 1, sug).state.w, "x");
    click(cube(Q().rc(sug.from)[0], Q().rc(sug.from)[1]));
    click($(".slot.suggested"));
    await settle();
    eq("X wins", status(), "X wins with five in a row!");
    eq("winning line marked", $$(".cube.won").length, 5);
    eq("nothing can be taken", $$(".cube.takeable").length, 0);
    check("no suggestion after the game", !$(".cube.suggested") && !$(".slot.suggested"));
    click(cube(0, 0));
    check("cubes can't be picked up", !$(".cube.selected"));
    click(shadow(".undo"));
    await settle();
    eq("undo reopens the game", status(), "X to move");
  });

  await section("Losing by making the other line", async () => {
    await load([{ state: S(B("xo...", "o....", "o....", "o....", "o....")), player: 1 }]);
    click(cube(0, 0));
    click(slot("left", 0)); // push in at the right end of row 0
    await settle();
    eq("O wins", status(), "X made a line of O, so O wins.");
    eq("O's line marked", $$(".cube.won").length, 5);
    await load([{ state: S(B("xo...", "o....", "o....", "o....", "o....")), player: 1 }]);
    const sug = win.QuixoApp.suggestion;
    check("the helper never suggests that", Q().getNextState(state().state, 1, sug).state.w !== "o");
  });

  await section("Thinking ahead", async () => {
    await load(null);
    const val = () => shadow(".value").textContent;
    eq("starts at 4", val(), "4");
    click(shadow(".up"));
    await settle();
    eq("up", val(), "5");
    check("still suggests a legal move", Q().isLegal(state().state, 1, win.QuixoApp.suggestion));
    click(shadow(".down"));
    click(shadow(".down"));
    click(shadow(".down"));
    click(shadow(".down"));
    await settle();
    eq("never below 1", val(), "1");
    click(shadow(".up")); click(shadow(".up"));
    await settle();
  });

  await section("A move made while thinking", async () => {
    await load(null);
    win.QuixoApp.play(win.QuixoApp.minnie, { from: 0, to: 4 });
    win.QuixoApp.play(win.QuixoApp.minnie, { from: 24, to: 20 });
    await settle();
    await tick(200);
    check("the suggestion is for the current board", Q().isLegal(state().state, state().player, win.QuixoApp.suggestion));
  });

  await section("Playing against MinnieMax", async () => {
    await load(null);
    eq("the control bar asks who you play", [...shadow(".play-as").querySelectorAll("button")].map((b) => b.textContent), ["Both", "X", "O", 'Neither']);
    await t.playAs("X");
    await settle();
    eq("playing it, nothing is suggested, and the hint says how to move", [$$(".suggested").length, $("#hint").textContent], [0, "Your move: take a cube from the edge, then push it back in."]);
    click(cube(0, 1));
    click(slot("up", 1));
    await tick(20);
    eq("after your move, MinnieMax says it's choosing", $("#hint").textContent, "MinnieMax is choosing O's move…");
    check("its cubes can't be taken for it, and Edit board waits", !$$(".cube.takeable").length && $("#edit").disabled);
    click(cube(0, 0));
    check("tapping one does nothing", !$(".cube.selected"));
    check("MinnieMax plays O by itself", await until(() => (state().state.b.match(/o/g) || []).length === 1 && yourTurn(), { max: 15000 }), state().state.b);
    eq("then it's your move again", [status(), $$(".suggested").length], ["X to move", 0]);
    click(shadow(".undo"));
    await settle();
    eq("Undo takes back your move and its reply", state().state.b, Q().EMPTY);
    await t.playAs("O");
    check("switching sides mid-game: MinnieMax plays X now, and moves", await until(() => (state().state.b.match(/x/g) || []).length === 1 && yourTurn(), { max: 15000 }), state().state.b);
    await load(undefined);
    eq("the choice is still there after a reload", [...shadow(".play-as").querySelectorAll("button")].map((b) => b.getAttribute("aria-pressed")), ["false", "false", "true", 'false']);
    await t.playAs("Both");
    await settle();
    check("Both brings the suggestion back", !!win.QuixoApp.suggestion && $$(".suggested").length > 0);
  });

  await section('Watching MinnieMax play itself', async () => {
    await load(null);
    const bar = (sel) => $('.minniemax').shadowRoot.querySelector(sel);
    /** The saved game: every step so far. */
    const steps = () => JSON.parse(win.localStorage.getItem(KEY) || '[]');
    check('the Speed row waits until MinnieMax plays', bar('.speed').hidden);
    await t.playAs('Neither');
    eq('Neither: MinnieMax plays both sides, and the Speed row shows, at Normal', [bar('.speed').hidden, await t.speed()], [false, 'Normal']);
    await t.speed('Fast');
    check('Undo Move waits: it would only play the same move again', bar('.undo').disabled);
    check('and the board waits for it', await until(() => $('#edit').disabled && !$$('.cube.takeable').length, { max: 5000 }));
    const moved = () => steps().length - 1;
    check('MinnieMax makes the first move by itself', await until(() => moved() >= 1, { max: 15000 }), moved());
    const first = performance.now();
    check('and keeps playing, for both sides', await until(() => moved() >= 2 && new Set(steps().slice(0, -1).map((s) => s.player)).size === 2, { max: 20000 }), steps().map((s) => s.player));
    check('taking at least about half a second over a move at Fast', performance.now() - first >= 400, Math.round(performance.now() - first));
    await load(undefined);
    eq('Neither and Fast are still chosen after a reload', [bar('.play-as [aria-pressed="true"]').textContent, await t.speed()], ['Neither', 'Fast']);
    await t.playAs('Both');
    check('Both: MinnieMax stops playing, and the Speed row goes', bar('.speed').hidden && !bar('.undo').disabled === steps().length > 1);
    await t.speed('Normal').catch(() => {}); // hidden, but still there: put the speed back
  });

  await section("Saved games", async () => {
    await load("not json");
    eq("unreadable save: new game", state().state.b, Q().EMPTY);
    await load('"hello"');
    eq("wrong shape: new game", [state().state.b, win.QuixoApp.minnie.history.length], [Q().EMPTY, 1]);
    await load([{ state: { b: "zzz" }, player: 7 }]);
    eq("bad board: new game, X to move", [state().state.b, status()], [Q().EMPTY, "X to move"]);
    click(cube(0, 0));
    click(slot("left", 0));
    await settle();
    eq("and it can still be played", win.QuixoApp.minnie.history.length, 2);
  });

  await section("Phone layout", async () => {
    frame.style.width = "375px";
    await tick(50);
    const over = $$(".container *").filter((el) => el.getBoundingClientRect().right > doc.documentElement.clientWidth + 0.5);
    eq("nothing spills past a 375px screen", over.map((el) => el.className || el.tagName), []);
    frame.style.width = "";
  });

});
