// Mancala Helper rule checks (Kalah). Run with: node tests/rules.test.js
// mancala.js holds the rules the page plays by.
const HLRandom = require("../../../logic/random.js");
const game = require("../mancala.js");

const { check, same, done } = require("../../../tests/check.js").suite();
// Row 0 is player two's (top), row 1 is player one's (bottom). Stores: [left = player two, right = player one].
const state = (top, bottom, stores = [0, 0]) => ({ bigPockets: stores, smolPockets: [top, bottom] });
const play = (s, player, move) => game.getNextState(s, player, move);
const total = (s) => s.bigPockets[0] + s.bigPockets[1] + s.smolPockets.flat().reduce((a, b) => a + b, 0);

{
  const s0 = game.initialState();
  check("starts with four stones in each of twelve pockets", total(s0) === 48 && s0.smolPockets.flat().every((n) => n === 4));
  check("player one moves from the bottom row", same(game.getMoves(s0, 1).map((m) => m[0]), [1, 1, 1, 1, 1, 1]));
  check("player two moves from the top row", same(game.getMoves(s0, 2).map((m) => m[0]), [0, 0, 0, 0, 0, 0]));
}
{
  // Player one sows left to right along the bottom, into their store on the right.
  const { state: s, player } = play(game.initialState(), 1, [1, 2]);
  check("sows one stone into each pocket ahead", same(s.smolPockets[1], [4, 4, 0, 5, 5, 5]) && s.bigPockets[1] === 1);
  check("last stone in your store: go again", player === 1);
  check("stones are never lost", total(s) === 48);
}
{
  // Player two sows right to left along the top, into their store on the left.
  const { state: s, player } = play(game.initialState(), 2, [0, 3]);
  check("player two sows towards the left store", same(s.smolPockets[0], [5, 5, 5, 0, 4, 4]) && s.bigPockets[0] === 1 && player === 2);
}
{
  // Sowing passes the opponent's store without dropping a stone in it.
  const s0 = state([1, 1, 1, 1, 1, 1], [0, 0, 0, 0, 0, 10]);
  const { state: s, player } = play(s0, 1, [1, 5]);
  check("skips the opponent's store", s.bigPockets[0] === 0, s);
  // Ten stones: your store, six top pockets, past their store, then three of yours.
  // The last lands in your empty third pocket and captures the 2 opposite.
  check("ten stones go round and capture", same(s.smolPockets[0], [2, 2, 0, 2, 2, 2]) && same(s.smolPockets[1], [1, 1, 0, 0, 0, 0]) && s.bigPockets[1] === 4 && player === 2, s);
}
{
  // Last stone in an empty pocket of your own captures it and the stones opposite.
  const s0 = state([1, 1, 1, 7, 1, 1], [0, 0, 1, 0, 0, 1]);
  const { state: s, player } = play(s0, 1, [1, 2]);
  check("capture takes both pockets", s.smolPockets[0][3] === 0 && s.smolPockets[1][3] === 0 && s.bigPockets[1] === 8, s);
  check("a capture doesn't earn another turn", player === 2);
}
{
  // An empty pocket opposite means no capture.
  const s0 = state([1, 1, 1, 0, 1, 1], [0, 0, 1, 0, 0, 1]);
  const { state: s } = play(s0, 1, [1, 2]);
  check("nothing to capture: the stone stays", s.smolPockets[1][3] === 1 && s.bigPockets[1] === 0);
}
{
  // Landing in an empty pocket on the opponent's side captures nothing.
  const s0 = state([0, 0, 0, 0, 0, 1], [1, 0, 0, 0, 0, 2]);
  const { state: s } = play(s0, 1, [1, 5]);
  check("no capture on the other side", s.smolPockets[0][5] === 2 && same(s.bigPockets, [0, 1]), s);
}
{
  // When a side runs dry the game ends and the rest go to their owner's store.
  const s0 = state([2, 0, 3, 0, 0, 0], [0, 0, 0, 0, 0, 1], [10, 20]);
  const { state: s } = play(s0, 1, [1, 5]);
  check("bottom side empty: top stones go to the top player's store", same(s.bigPockets, [15, 21]) && s.smolPockets.flat().every((n) => n === 0), s);
  check("and the game is over", game.isOver(s));
  check("stones are never lost at the end", total(s) === total(s0));
}
{
  const s0 = state([0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0]);
  check("no game over while a side still has stones and the mover can play", !game.isOver(state([1, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0])));
  check("score is your store minus theirs", game.getStateScore(state([0], [0], [3, 9]), 1) === 6 && game.getStateScore(state([0], [0], [3, 9]), 2) === -6);
  void s0;
}
{
  // A long random game never loses or makes stones.
  let s = game.initialState();
  let player = 1;
  const rand = HLRandom.seeded(7);
  let ok = true;
  for (let turn = 0; turn < 300 && !game.isOver(s); turn++) {
    const moves = game.getMoves(s, player);
    if (!moves.length) {
      ok = false;
      break;
    }
    ({ state: s, player } = play(s, player, moves[Math.floor(rand() * moves.length)]));
    if (total(s) !== 48) ok = false;
  }
  check("random games keep 48 stones and always end", ok && game.isOver(s));
}

// Saved steps.
{
  check("a new game is a valid step", game.isValid(game.initialState()));
  check("a broken one is not", !game.isValid({ bigPockets: "x" }) && !game.isValid(null) && !game.isValid(state([1, 2, 3], [4, 4, 4, 4, 4, 4])) && !game.isValid(state([0, 0, 0, 0, 0, -1], [4, 4, 4, 4, 4, 4])));
}

// A board set by hand.
{
  const s0 = state([3, 0, 0, 2, 0, 0], [1, 1, 0, 0, 0, 0], [7, 9]);
  check("with stones on both sides it plays on as set", same(game.stateFor(s0), s0) && !game.isOver(game.stateFor(s0)));
  const s1 = state([3, 0, 0, 2, 0, 0], [0, 0, 0, 0, 0, 0], [7, 9]);
  const done = game.stateFor(s1);
  check("with one side empty it's a finished game: the rest go to their own store", game.isOver(done) && same(done.bigPockets, [12, 9]) && game.total(done) === game.total(s1), done);
  check("the board given is left as it was", s1.smolPockets[0][0] === 3);
  check("a board can hold up to 72 stones: a pit goes up to what's left", game.most(game.initialState(), [1, 0]) === 28 && game.most(game.initialState(), ["big", 1]) === 24);
  check("and no further once it's full", game.most(state([12, 12, 12, 12, 12, 12], [0, 0, 0, 0, 0, 0]), [1, 3]) === 0);
}

done();
