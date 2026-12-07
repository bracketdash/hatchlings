# Hatchlings: Little Apps by Michael Hatch

Just a quick little home for my little apps.

See it live: https://bracketdash.github.io/hatchlings/

## Adding an app

1. Take a 444×550 thumbnail of the app and save it as `images/<name>.png`. [design/README.md](design/README.md) (section 7, "Thumbnails") says how.
2. In `index.html`, copy an existing `<a class="hl-app">` block into the right category, in alphabetical order:
   - the link;
   - the thumbnail;
   - the app's name;
   - a one-line description in the `<small>`;
   - a few extra search words in `data-keywords`, such as the game's other names or what the app works with.
3. That's all: the category counts and the "Search N apps" placeholder update themselves.

The categories are:

| Category | What goes there |
| --- | --- |
| Word puzzles | Games played with letters |
| Logic puzzles | Grids, codes and brain-teasers |
| Strategy games | Two-player games where an AI suggests the best move |
| Tabletop companions | Trackers, dice and planners to keep beside a board game |

To add a category, copy a whole `<section class="category">` and add a matching chip to the `.jump` list near the top.

Search reads everything in each tile, plus its keywords and category, so a new app is searchable without any further changes.

## Design

The page and every app share one look: [the design language](https://bracketdash.github.io/hatchlings/design/), defined in `design/hatchlings.css`. This page loads that file directly; each app keeps its own copy.
