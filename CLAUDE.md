# Hatchlings: notes for Claude

Michael Hatch's directory of little puzzle and game helper apps: one page of tiles with search and tag filters. Live at https://bracketdash.github.io/hatchlings/ (GitHub Pages, served straight from `main` of bracketdash/hatchlings), so a push to `main` publishes.

The apps themselves are not here. Each lives in its own repository and Pages site (`bracketdash/<name>`, https://bracketdash.github.io/<name>/, cloned at `M:\Code\<name>`), built on Playset, with MinnieMax for the two-player games and AnnaGram for the word apps, all loaded from jsDelivr. Work on an app happens in its own folder; read its README there. The tiles link to those sites. The page has three small plugs for Playset, MinnieMax and AnnaGram at the bottom; keep them small, so the apps stay the show. Every app links back with an egg in its header and has the same plugs in its footer; their look is in `plugs.css` here, which the apps load from the live site, so a push that changes it changes all of them.

`README.md` has the layout, how to add an app and the tag table.

## Ground rules

- Plain HTML, CSS and JS, no build step. The page loads Playset (`playset@1`) from jsDelivr and uses its `ps-` classes and tokens; `styles.css` holds only what's particular to this page (the tile grid, search bar, chips row, where the plugs go).
- Tiles: `<a class="tile">` in the one grid (`#apps`), in alphabetical order by name, linking to `https://bracketdash.github.io/<repo>/`, with tags in `data-tags` (ids from `TAGS` in `search.js`: what the app does or which library it uses, never what kind of game it is; that goes in the keywords. Helpers, Trainers and Other go by the last word of the name; Solvers is anything that solves a puzzle you put in, games included), a light and a dark thumbnail (`thumb-light`, `thumb-dark`), the name and `data-keywords`.
- Thumbnails come from `node tools/thumbnails.mjs images <imagename>`, which shoots the live site (or `HL_BASE=file:///M:/Code` for the clones on disk). Look at both before committing.
- Before finishing, run `npm test` (`tests/directory.test.js`) and look at the page in light and dark at 375px, 1440×820 and 1920×970.

This is Windows; the Bash tool is Git Bash (repo at `/m/Code/hatchlings`).

## Writing style

- Plain, friendly American English (color, center, gray). Short sentences. Docs say why, not only what.
- Commits: a sentence-case summary in the imperative, then a wrapped paragraph or two on what changed for the person using it, then the Co-Authored-By line.
- Ask before committing or pushing; a push to `main` goes live.
