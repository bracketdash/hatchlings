# Tests

Everything for testing that more than one app shares: the runner, the two test kits, and the tests for the shared `words/` and `logic/` code. Each app's own tests stay in its folder (`apps/<name>/tests/`), next to the code they check.

| Path | What it is |
| --- | --- |
| `run.js` | Runs every Node test file: `shared.test.js` and `directory.test.js`, `tests/words`, `tests/logic`, then each `apps/*/tests`. `npm test` calls it. |
| `shared.test.js` | Keeps the shared code current and in use; see below. |
| `directory.test.js` | Keeps the directory page in step with the apps: one tile per app folder and every other tile tagged games or libraries, all in alphabetical order, each with known tags and its thumbnails, and every tag with at least one tile. |
| `check.js` | `HLCheck`, the test helpers every Node test file uses: `check`, `eq`, `same`, `section`, and `done` for the "N passed, M failed" line. |
| `smoke.js` | `HLSmoke`, the browser test kit: draws the test page, loads the app in a 375px frame like a phone, and drives it through its real controls. Needs `check.js` loaded first. |
| `words/` | Tests for `words/words.js` and the packed lists |
| `logic/` | Tests for `logic/`: codes and random, MinnieMax, and grid, dice, combos, store (plus `check.js` itself, and how `run.js` picks files) |

## Running them

```
npm test                  every Node test file
npm test -- wordle quixo  only files whose path in the repo contains these words
```

No packages to install. Each file also runs on its own from its folder, such as `node tests/solver.test.js` in an app's folder. `run.js` runs each file from the folder above its `tests/`, prints the file's last line, and fails if any file fails.

Every app has a browser suite at `apps/<name>/tests/run.html`. Serve the repo over http, since browsers block the frame on `file://` pages:

```
python -m http.server
```

then open, say, http://localhost:8000/apps/boggle/tests/run.html. The page shows every check and a summary ("All 47 checks passed"), and puts it in `window.testResults` too, for a script to read.

To run them all at once, `node tools/suites.mjs` serves the repo, opens each suite in headless Chrome and prints one line per app (`node tools/suites.mjs boggle quarto` for just some). It needs Python and Chrome, like the thumbnail tool, and takes about a minute.

## The shared-code check

`shared.test.js` reads the repo rather than running an app. It fails when:

- a file in `logic/` or a list in `words/data/` has no row in its README table, or a row's "Used by" doesn't name exactly the apps whose `index.html` loads it (apps are matched by the name in their `<h1>`);
- a shared function isn't used anywhere in `tests/logic/` or `tests/words/`;
- a page links to a `design/`, `logic/` or `words/` file that isn't there;
- an app does by hand what a helper does: `localStorage` (use `HLStore`), `Math.random() *` (use `HLRandom.another`, `HLRandom.shuffle` or `HLDice.roll`), or its own `shuffle`, `permutations`, `neighbors`, dice outcomes, word tries or letter frequencies. A line that really must can end in `// shared-ok: why`;
- an app has no browser suite, no Node tests (unless it's listed with a reason, as Dice Sandbox is), or a README that doesn't name each of its tests;
- an app has no How to play window (`<dialog class="hl-help">` right after `</main>`, starting with `<h2>How to play …</h2>`, or `<h2>About …</h2>` for the apps listed in `ABOUT`);
- `logic/minnie-max.js` differs from `../minnie-max/minnie-max.js`, when that repo is checked out next door.

When something moves into `logic/` or `words/` because apps were each writing it, add a rule to its list so the copies can't come back.

## A Node test file

```js
const assert = require("assert");
const { check, eq, section, done } = require("../../../tests/check.js").suite();
const B = require("../solver.js");

eq("a corner has 3 neighbors", B.neighbors(4)[0].length, 3);
check("throws on nonsense", () => assert.throws(() => B.parse("?")));
section("Solving", () => {
  check("finds CAT", B.solve(board).some((w) => w.word === "cat"));
});
done(); // "12 passed, 0 failed", and the run fails if anything did
```

`check(name, ok)` passes when `ok` is true, or when `ok` is a function that runs without throwing and doesn't return `false`. `eq` and `same` compare values deeply. A failure inside `section("Solving", ...)` prints as "Solving: finds CAT". `done(extra)` adds a note to the summary line, such as how many puzzles were checked.

## A browser suite

`tests/run.html` is a title and three scripts:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Boggle Solver feature tests</title>
</head>
<body>
  <script src="../../../tests/check.js"></script>
  <script src="../../../tests/smoke.js"></script>
  <script src="smoke.js"></script>
</body>
</html>
```

and `tests/smoke.js` is one call:

```js
HLSmoke.run({ key: "boggle", note: "The solver has its own suite: node tests/solver.test.js." }, async (t) => {
  const { check, section, $ } = t;
  await t.load(null); // a fresh start, with nothing saved
  await section("Typing a board", async () => {
    await t.type($("#board .cell"), "c");
    check("the letter is in", $("#board .cell").value === "c");
    t.fitsPhone();
  });
});
```

- `key` is the app's save (or a list of them). Each is put back afterwards, so running the tests doesn't lose your game.
- `t.load(saved)` reloads the app: `null` with nothing saved, an object or string to start from that save, nothing to keep what's there.
- `t.$` and `t.$$` find things in the app; `t.click`, `t.type`, `t.key`, `t.choose` and `t.paste` use them; `t.until(test)` waits for something to happen.
- `t.players("Manual", "Mid")` chooses who plays each side in a MinnieMax game's P1 and P2 rows ("Manual" for a person, or "Low", "Mid" or "High" for MinnieMax; leave one out to keep it, or give neither to read both), and `t.thinking(1)` says whether MinnieMax is thinking for player 1 (`t.thinking()` for either side). `t.highlight(false)` unticks the bar's *Highlight best move* checkbox (`true` ticks it); with nothing given it says `{ on, grayed }`.
- `t.fitsPhone()` checks nothing spills past a 375px screen; `t.wide(1440, fn)` runs checks on a big screen.
- `t.buttons(name, elements)` checks each is a real `<button>` with a name a screen reader can say, so the keyboard can reach and press it.
- `t.win` and `t.doc` are the app's window and document, for anything else.
