# Hatchlings: Little Apps by Michael Hatch

Just a quick little home for my little apps.

See it live: https://bracketdash.github.io/hatchlings/

Everything is plain HTML, CSS and JavaScript with no build step. Open `index.html` straight from disk and every app, and the way back, works.

## What's where

| Folder | What it holds |
| --- | --- |
| `index.html`, `styles.css`, `search.js` | The directory page: tiles by category, with search |
| `apps/<name>/` | One folder per app, each with its own `index.html`, scripts and `README.md`, and `tests/` for any with game or puzzle logic |
| [`design/`](design/README.md) | The shared look: `hatchlings.css`, the light / dark switch in `hatchlings.js`, and the specimen page |
| [`words/`](words/README.md) | The shared word lists, and the code that packs and unpacks them |
| [`logic/`](logic/README.md) | Code shared by the puzzle and strategy apps: the MinnieMax engine, code-breaking scores, shuffling, boards, dice, saving and undo |
| `images/` | Tile thumbnails, light and dark |
| [`tests/`](tests/README.md) | The test runner, the test kits every app's tests use, and the tests for `words/` and `logic/` |
| `tools/` | `thumbnails.mjs` makes the thumbnails |

Apps reach the shared folders with relative paths, such as `../../design/hatchlings.css` and `../../words/data/all.js`. Each folder's README lists who uses what.

## Tests

```
npm test                  every test file
npm test -- wordle quixo  just some
```

No packages to install. Each app's tests also run on their own from its folder, such as `node tests/solver.test.js`. Every app also has `tests/run.html`, a check that drives the real page in the browser; serve the repo over http for those, or run them all with `node tools/suites.mjs`. `npm test` also runs `tests/shared.test.js`, which checks that the shared code in `logic/` and `words/` is documented, tested and used, and that no app has written its own copy. The [tests README](tests/README.md) covers both kinds, and how to write one.

## Adding an app

1. Make `apps/<name>/` with an `index.html` that loads the shared design, before the app's own stylesheet:
   ```html
   <link rel="stylesheet" href="../../design/hatchlings.css" />
   <script src="../../design/hatchlings.js" defer></script>
   ```
   and a home button in the header: `<a class="hl-home" href="../../index.html" aria-label="All Hatchlings"></a>`. The [design guide](design/README.md) covers the rest.
2. Use what's in `words/` and `logic/` rather than copying it. If the new app needs something another app already has, move it into one of those folders.
3. Add the app to the list in `tools/thumbnails.mjs` (with a few lines that put it in a good state), then run `node tools/thumbnails.mjs images <name>`. That saves a light `images/<name>.png` and a dark `images/<name>-dark.png`.
4. In `index.html`, copy an existing `<a class="hl-app">` block into the right category, in alphabetical order:
   - the link, `apps/<name>/index.html`;
   - the two thumbnails (`thumb-light` and `thumb-dark`); the page shows the one that matches the theme;
   - the app's name;
   - a few extra search words in `data-keywords`, such as the game's other names or what the app works with.
5. That's all: the category counts and the "Search N apps" placeholder update themselves.

The categories are:

| Category | What goes there |
| --- | --- |
| Logic Puzzle Solvers | Grids, codes and brain-teasers |
| MinnieMax Trainers | Two-player games where [MinnieMax](https://github.com/bracketdash/minnie-max) suggests the best move, or plays against you |
| Tabletop Companions | Trackers, dice and planners to keep beside a board game |
| Word Puzzle Solvers | Games played with letters |
| Originalish Games | Games of my own (or nearly), each in its own repository; no chip at the top |

To add a category, copy a whole `<section class="category">`, change its `id` (and the `-title` and `-body` ids and `aria-controls` that follow from it), and add a matching chip to the `.jump` list near the top. Each title opens and closes its section; the page remembers closed ones, and a search opens every section with a match.

Search reads everything in each tile, plus its keywords and category, so a new app is searchable without any further changes.

## Design

The page and every app share one look: [the design system](https://bracketdash.github.io/hatchlings/design/), defined in `design/hatchlings.css`. Every page loads that one file, so a change there reaches every app.
