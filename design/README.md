# Hatchlings design system

One look for the Hatchlings directory and every app it links to. This folder holds:

| File | What it is |
| --- | --- |
| `hatchlings.css` | The shared stylesheet. Every app loads this one file from `../../design/`. |
| `hatchlings.js` | The light / dark switch in each header, and the How to play button and window. Also loaded from here by every app. |
| `hatchlings-games.css`, `hatchlings-games.js` | The games plugin: the extra parts a whole game needs (players, scores, two-tap buttons, moving pieces). Only games load it; see section 9. |
| `index.html` | The specimen page: principles, sample screens, foundations and every component with its markup, in light and dark. |
| `README.md` | This guide: the principles, the tokens and components, what each app uses, thumbnails, a checklist and the games plugin. |

No build step, no npm. `hatchlings.css` is plain CSS with custom properties, and it works when you open a page straight from disk.

---

## 1. What the apps are like

Every app is one page of plain HTML, CSS and JS, and they share a few habits worth keeping:

1. **One job per screen.** Type in or tap out what's in front of you; the app tells you what to do next.
2. **Little chrome.** No menus, settings pages, accounts or onboarding. The board is the interface.
3. **Phone-first.** The column fits a phone held upright, so the app sits beside a real game on the table.
4. **Hidden depth.** Several apps run serious solvers (search trees, word-frequency models, game-tree AI), but none of that shows. You see one suggestion, a few odds, or a "Solved!".

## 2. Principles

1. **Familiar first.** Apps that do the same thing look and work the same way, so learning one teaches the rest.
2. **Neutral frame, colorful game.** The page is grays. Color goes on the pieces and on the one thing the app wants you to do.
3. **One accent, used sparingly.** A calm steel blue (`--hl-accent`), used only for:
   - the main action;
   - the current suggestion;
   - what's selected;
   - focus.

   Everything else is gray.
4. **Color means the same thing everywhere.**
   - Green: right, solved or done.
   - Amber: close or present elsewhere.
   - Red: wrong, clash or remove.
   - Accent: "the app suggests this".
5. **Quiet until needed.** Hints are small and gray. Extras (rules, keys, settings) live in a collapsed `details` box. Status messages sit in one line.
6. **Touchable and keyboardable.**
   - Controls are at least 34px tall, 28px for small ones; list rows and keys are 44px.
   - Every control is a real `<button>`, `<input>` or `<select>`, or has `role` and `tabindex`. A game square, piece or pit the app draws itself is a `<button type="button" class="hl-plain">` with an `aria-label` saying what's on it; one with nothing to pick (an empty place in a pile) is `disabled`, so Tab skips it. Each browser suite checks these with `t.buttons(...)`.
   - Every control shows the same focus ring.
7. **Fits a 375px phone.**
   - The column is 352px and never wider than the screen minus 24px.
   - Nothing may spill past the edge. Every app's browser tests (`tests/run.html`) check this.
8. **Grows on bigger screens.**
   - Phones keep exactly the 352px column. Nothing for bigger screens applies below 720px wide.
   - On a tablet or computer the column scales up to fill the room, and apps with a board and a panel set them side by side.

## 3. Using the stylesheet

Load `hatchlings.css` from this folder, before the app's own stylesheet. Apps live in `apps/<name>/`, so the path is `../../design/`:

```html
<link rel="stylesheet" href="../../design/hatchlings.css" />
<link rel="stylesheet" href="styles.css" />
<meta name="theme-color" content="#28343f" />
```

How it's built:

- **Tokens.** Every value is a `--hl-*` custom property on `:root`. An app can override one for itself, for example `--hl-tile: 48px`.
- **Weightless defaults.** Plain elements (`button`, `select`, `input`, `textarea`, `fieldset`, `h2`, `small`) are styled with `:where()`, which has no specificity. Any rule in the app's own stylesheet beats them, so adding the file never breaks an app's layout. It only fills in what the app didn't set.
- **Opt-in components.** Every component is a class starting `hl-`, so it can't clash with an app's own `.row`, `.tile`, `.board` or `.cell`.
- **Same frame names.** The page frame keeps `.app-container`, `.header` and `.container`, so the markup doesn't change.

**Theme switching.** Every Hatchlings app is served from the same place, so one saved choice can drive them all. Put this one line right after the stylesheets, before anything paints:

```html
<script>try { document.documentElement.dataset.hlTheme = localStorage.getItem("hl-theme") || "auto"; } catch (e) { document.documentElement.dataset.hlTheme = "auto"; }</script>
```

With nothing saved, the app follows the device. Then load `hatchlings.js` to put a light / dark switch at the right of the header:

```html
<script src="../../design/hatchlings.js" defer></script>
```

The switch saves `hl-theme`, so flipping it in one app flips every app.

**Dark mode** is opt-in. Add `data-hl-theme="auto"` to `<html>` to follow the device setting, or `"dark"` to force it. Without it the page is always light. Turn it on for an app only after checking its own board colors in dark mode: anything the app hard-codes, such as Tiwanaku's terrain, won't change by itself.

Every app loads these files from here, so a change to `hatchlings.css` reaches every app at once: check a few apps in light and dark after changing it. Put app-specific changes in the app's own stylesheet.

The home button in each header (`.hl-home`) links to `../../index.html`, so the directory and every app work when opened straight from disk.

## 4. Tokens

### Color

| Token | Value | Use |
| --- | --- | --- |
| `--hl-ink` | `#1d2733` | Headings, letters on tiles |
| `--hl-text` | `#2f3b48` | Body text |
| `--hl-muted` | `#5f6c7a` | Labels, hints, secondary numbers |
| `--hl-faint` | `#98a3af` | Placeholders, disabled, used-up |
| `--hl-line` | `#e2e6ea` | Hairlines, panel borders |
| `--hl-line-strong` | `#c6cdd5` | Control and tile borders |
| `--hl-surface` | `#ffffff` | Page, panels, buttons, empty tiles |
| `--hl-surface-2/3/4` | `#f4f6f8` / `#e9edf1` / `#dde2e8` | Hover and sunken trays / pressed and tracks / switch track |
| `--hl-accent` | `#36658c` | Main action, suggestion, selection, focus |
| `--hl-accent-hover` / `-press` | `#2e5878` / `#274b67` | |
| `--hl-accent-soft` / `-line` / `-ink` | `#e8f0f6` / `#a9c2d6` / `#284d6a` | Suggested or selected fill, its outline, its text |
| `--hl-ring` | 3px accent halo | Focus on text fields |
| `--hl-header-bg` | `#28343f` | Header bar (slate, replaces `#369`); `--hl-header-text` and `--hl-header-muted` for the text on it |
| `--hl-success` / `-soft` | `#2b7a50` / `#e3f1e8` | Right, solved, done |
| `--hl-warning` / `-soft` | `#a8780f` / `#fbf1d9` | Present elsewhere, caution |
| `--hl-danger` / `-soft` | `#b73b34` / `#fbe8e6` | Wrong, clash, remove |
| `--hl-on-color` | `#ffffff` | Text on solid green, amber or red |

Piece colors, for players, dice, pegs and markers: `--hl-piece-red`, `-orange`, `-yellow`, `-lime`, `-green`, `-teal`, `-blue`, `-purple`, `-pink`, `-dark` and `-light`. They are muted versions of the colors the apps use now, so they sit together on white without buzzing. `--hl-wood` and `--hl-wood-edge` color physical letter tiles and wooden boards, and `--hl-wood-ink` the letters and numbers on them (it stays dark in dark mode, since the wood stays light).

### Type

- **Font:** `--hl-font`, the system UI font (San Francisco, Segoe UI or Roboto), falling back to Helvetica and Arial. It is crisper on every device than forcing Helvetica, and looks much the same.
- **Mono:** `--hl-font-mono`, for typed puzzle text and cipher letters.
- **Sizes:** 12 / 13 / 14 / 16 / 18 / 22 / 28px (`--hl-text-xs`, `-sm`, `-md`, `-lg`, `-xl`, `-2xl`, `-3xl`). Line height is `--hl-leading`, 1.45.
  - Body and controls are 14px.
  - Anything you type into is 16px, which stops phones zooming in.
  - The app title is 22px; 28px is for big numbers such as the stepper value.
- **Weights:** 400 for text; 500 for controls and the app title; 600 for headings, labels, main buttons and answers; 700 only for letters on tiles.

### Space, shape, size

| Group | Values |
| --- | --- |
| Space | 4 / 8 / 12 / 16 / 24 / 32 / 48px (`--hl-space-1` … `-7`) |
| Corners | 5px tiles and cells (`--hl-radius-sm`); 8px controls and app thumbnails (`--hl-radius`); 12px panels and trays (`--hl-radius-lg`); round pills, dots and switches (`--hl-radius-round`) |
| Depth | `--hl-shadow-sm` on buttons and keys, `--hl-shadow` on raised things, `--hl-shadow-raised` on the rare thing that floats above the page. Hairlines only, never glossy. |
| Column | `--hl-width: 352px`, never wider than the screen minus 24px |
| Larger screens | `--hl-zoom` scales the column: 1.15 from 720×600, 1.25 from 1024×720, 1.4 from 1280×800, 1.5 from 1600×940, 1.75 from 2400×1300. `--hl-gutter: 48px` between panes. |
| Controls | 34px tall (`--hl-control-h`), 28px for small ones (`--hl-control-h-sm`); list rows and keys 44px |
| Motion | `--hl-ease`, 140ms, for hover, press and color changes |
| Tiles | `--hl-tile: 40px` for letter tiles, `--hl-cell: 36px` for grid cells. Apps can resize these to fit their board. |

## 5. Components

Each one is shown on the specimen page (`index.html`).

### Frame

```html
<main class="app-container">
  <div class="header">
    <a class="hl-home" href="../../index.html" aria-label="All Hatchlings"></a>
    <h1>Quixo Helper</h1>
  </div>
  <div class="container"> … </div>
</main>
```

- The **home link** is a quiet way back to the directory, in the header's left corner. Every app has one. Leave it empty; the chevron is drawn in CSS.
- The **directory's tagline** uses `<p class="hl-subtitle">` with `class="header hl-header--stacked"`.
- **How to play.** An app whose game has rules puts a `<dialog class="hl-help">` right after `</main>`. `hatchlings.js` adds a "?" button (`.hl-help-toggle`) just left of the light / dark switch, and the header widens its side padding to 84px so the title stays centered (a long title wraps onto two balanced lines on a phone). The window covers nearly the whole page: up to 640px wide and 820px tall, 12px from the edges on a phone. Its title sits in a bar with a close button (`.hl-help__bar`, `.hl-help__close`) and the rest scrolls (`.hl-help__body`). Esc, the × or a tap on the dimmed page closes it, and focus goes back to the "?". It opens with a short rise and fade, which "reduce motion" turns off.

  ```html
  <dialog class="hl-help">
    <h2>How to play Kakuro</h2>
    <p>Kakuro is a crossword made of numbers…</p>
    <h3>The rules</h3>
    <ul><li>Fill every white square with a digit from 1 to 9.</li></ul>
  </dialog>
  ```

  Write only `<h2>`, `<p>`, `<h3>`, `<ul>` / `<ol>` and `<b>` inside; the window styles them. It explains the game, not the app's buttons. A tool for many games, or a helper for a commercial board game, titles it "About …" instead, and the button's label becomes "About this app".
- **`.hl-header-end`** holds one small control at the header's right. That's where `hatchlings.js` puts the light / dark switch on every page, so no app uses it now; it's kept for a page that doesn't load `hatchlings.js`.
- **`.hl-lead`** is one centered gray line under the header saying what the app does. Apps use it rather than an `.intro` of their own: about twenty do, from Battleship to Word Ladder, and Quarto uses it for its step lines. Help that belongs to a board, such as "The ringed square is the best move", sits under the board as `.hl-hint`.
- **`.hl-footer`** is a small gray line for credits, as at the foot of the directory. For more than one line, put each in its own `<p>`.

### Larger screens

Every app is designed for a phone first. Bigger screens get two things on top, and neither applies below 720px wide, so phones never change.

**The column scales up.** `.app-container > .container` gets `zoom: var(--hl-zoom)`. Boards, tiles, text and tap targets all grow together and keep the proportions they were tuned to. Each step needs a minimum width *and* height, so a board never outgrows a short laptop window. The header grows a little too (56px, 24px title). The directory doesn't scale: it sets `zoom: 1` and spreads its thumbnails over more columns instead (4, 6, then 8).

**Two panes, side by side.** An app with a board and a panel (or a form and its results) can opt in:

```html
<div class="container hl-panes">
  <div class="hl-pane"> … the board … </div>
  <div class="hl-pane hl-pane--middle"> … pieces, the MinnieMax control bar, buttons … </div>
</div>
```

- Below 960px wide a pane is `display: contents`, so its children behave exactly as if the wrapper weren't there.
- From 960px the panes sit side by side, each one column wide, `--hl-gutter` apart, centered as a pair. The first child of each pane loses its top margin, so the two tops line up.
- **`--hl-pane-1` / `--hl-pane-2`** on the container let a pane grow when there's room, up to that width (Word Finder's results, 640px). A pane never shrinks below `--hl-width`.
- **`.hl-pane--middle`** centers a short pane on a tall board (the MinnieMax apps).
- **`.hl-pane--sticky`** keeps a pane in view while the other one scrolls (Word Finder's clues, Code Breaker's next guess, Boggle's board beside its long word list).
- **Watch structural selectors.** Wrapping changes which element is a `:first-child` or a sibling. A rule like `h2:first-child { margin-top: 0 }` would now catch the second pane's first heading on phones too. Spots, Yhatzee and Word Finder exclude it with `h2:first-child:not(.hl-pane + .hl-pane > *)`, and the shared `.hl-label:first-child` rule skips pane children.
- A divider that opens the second pane (a `border-top` above the suggestion) isn't needed once the panes sit apart: drop it inside `@media (min-width: 960px)`.

Apps that use panes: Bananagrams, Battleship, Boggle, Boop, Checkers, Code Breaker, Connect Four, Cornered, Cryptogram, Dots and Boxes, Futoshiki, Gobblet Gobblers, Gomoku, Hashi, Hex, Hitori, Kakuro, Katamino, KenKen, Lights Out, Minesweeper, Nonogram, Pentago, Quarto, Hardest Wordle, Quixo, Reversi, RPG Battle Card Game, Shardkeepers, Skyscrapers, Slitherlink, Spelling Bee, Spots, Squadro, Sudoku, Terraforming Mars, Tic-Tac-Toe, Tiwanaku, Word Finder, Word Ladder, Wordle and Yhatzee. The rest are one board and only scale.

### Layout

| Class | Use |
| --- | --- |
| `.hl-row` | A centered, wrapping row of controls. `--start`, `--end` and `--between` align it; `--nowrap` keeps it on one line; `--tight` closes the gaps. |
| `.hl-stack` | A column with even gaps |
| `.hl-grow` | Takes the spare room in a row |
| `.hl-divider` | A hairline between sections (on an `<hr>`) |
| `.hl-center`, `.hl-mono`, `.hl-muted`, `.hl-nums` | Centered text, monospace, gray, and numbers that line up |

### Text

| Class | Use | Replaces |
| --- | --- | --- |
| `.hl-label` | A small heading over a group: "Their fleet", "Best next guess", "Pieces left". Gray, 12px, semibold capitals. | The italic gray and bold blue labels |
| `.hl-hint` | One line of help under a control | The various `small`, `.note` and `.hint` styles |
| `.hl-kbd` | A key in a shortcut hint | |
| `.hl-sr-only` | Text for screen readers only. When a panel already shows the answer, the status line that announces it moves here, so nothing is said twice on screen (Spots' best move). | |
| `<h2>` | Section headings in longer apps (Terraforming Mars, Word Finder, Spots, Yhatzee) | |

### Buttons

| Markup | What it is |
| --- | --- |
| `<button>` | The default gray button. It needs no class. |
| `.hl-btn--primary` | The one main action on a screen: Solve, Suggest. At most one per screen. |
| `.hl-btn--quiet` | Low-key actions that don't need a box: Clear, Reset, Copy |
| `.hl-btn--danger` | Remove something, clear everything. No app uses it at the moment. |
| `.hl-btn--sm`, `.hl-btn--icon`, `.hl-btn--block` | Small, square for one symbol (◀ ▶ × − +), full width |
| `.is-suggested` | A button the app suggests pressing, in the accent, as Pentago rings the twist to make |
| `.hl-btn--link` | A button that reads as a link inside a sentence: "or fill with a random puzzle" |
| `.hl-btn` | The same look on a `<div>`, `<a>` or `<label>`. Better: change the `<div>` to a `<button>`. |
| `.hl-plain` | A `<button>` with none of the button look, so it starts out like a `<div>` and the app's own CSS draws it: Boop's and Quarto's squares and pieces, Mancala's pits, Squadro's and Puzzle Calendar's squares, Dice Sandbox's controls, Wordle's color pickers. Tab reaches it, Enter and Space press it, and it gets the focus ring. Turning a tappable `<div>` into one changes nothing you can see. |
| `.hl-btn-group` | Buttons joined into one bar: ◀ 2 of 5 ▶ |
| `aria-pressed="true"` | Shows a toggle button as on, such as Edit board |

Disabled buttons fade. Hover and press darken the face one step. Nothing jumps or changes size.

Symbols in small square buttons (− + ×) are drawn as a small SVG with a 2px stroke, not typed as characters. A typed "-" or "+" sits on the font's baseline, a pixel or two off the button's center; a drawn one is exact. Wordle's row buttons show the pattern.

### Choosing

| Class | Use |
| --- | --- |
| `.hl-segmented` | Pick one of a few: Tiwanaku Short/Long, board sizes, difficulty. Buttons inside take `role="radio"` and `aria-checked`. Labels wrapping radio buttons also work. |
| `.hl-chip` in `.hl-chips` | Pick any number, such as filters. Wrap a checkbox, or use `aria-pressed`. `.hl-chip--done` crosses a chip out once it's checked. The directory's tag filters use it. |
| `.hl-switch` | On/off settings, such as the Cryptogram's "allow self-mapping" or Sudoku's rules |
| `.hl-check` | A plain checkbox or radio button with its text |
| `.hl-options` | A short list of settings, one per 44px row, each with a switch or checkbox at the right |
| `<select>` | Already styled; use it for long lists such as dog breeds or word lengths |

### Numbers

| Class | Use |
| --- | --- |
| `.hl-stepper` | − value +, for counts: Code Breaker's code length, Minesweeper's mines, Katamino's pieces in a random set, the stones in a pit while editing Mancala. (Terraforming Mars draws its own, with production and negative values.) |
| `.hl-stepper--vertical` | ▲ value ▼, stacked, the more button on top; its chevrons are drawn like the − and +. No app uses it at the moment. |
| `.hl-plusminus` | The small green + and red − beside rows. No app uses it at the moment. |
| `<input type="number">` | Already styled |

### Fields

| Class | Use |
| --- | --- |
| `.hl-field` | Label, control and hint stacked. `.hl-field--inline` puts the label on the left. |
| `.hl-input-puzzle` | Monospace, upper case, letter-spaced: for puzzle text, letters in hand and Hangman boards |
| `.is-invalid` | Turns a field red |

### Feedback

| Class | Use |
| --- | --- |
| `.hl-status` | One line saying what's going on. States: `.is-busy` (spinner), `.is-done` (green), `.is-error` (red), `.is-quiet` (no box). Bananagrams, BoxOff, Spelling Bee and Word Ladder use it. |
| `.hl-status-bar` | A solver's thin 6px bar under the board, for when a line of text would be too much: gray while waiting, the accent pulsing while it works (`.is-busy`), green when solved (`.is-done`), red when it can't be solved (`.is-error`). The pulse stops for "reduce motion". The grid solvers use it, from Criss-Cross to Slitherlink. |
| `.hl-progress` | A thin bar that fills; it turns green with `.is-done`. No app uses it at the moment. |
| `.hl-meter` | A name, a value and a progress bar together. No app uses it at the moment (Terraforming Mars sets its parameters with `<select>`s). |
| `.hl-answer` | The big line inside the advice panel: "Guess E" |
| `.hl-badge` | A small count or tag; `--accent`, `--success`, `--warning`, `--danger` |
| `.hl-panel` | A grouped box. `.hl-panel--advice` is the soft accent box for the app's suggestion; `.hl-panel--sunken` is gray. |
| `.hl-notice` | A short note with a colored left edge: `--success`, `--warning` or `--danger` |
| `.hl-details` | Collapsible extras, such as Spelling Bee's rarer words, rules or advanced settings |


### Lists

| Class | Use |
| --- | --- |
| `.hl-results` | Ranked answers, one per row, with `.hl-results__meta` for scores. `.is-best` highlights the top row. `.hl-results--columns` lays short words out in 3 columns. |
| `.hl-table` | Tables such as Spelling Bee's hints grid. `.hl-num` right-aligns numbers; `tr.is-best` highlights a row and `tr.is-done` crosses one out. |

### Game pieces

The look that ties the puzzle apps together.

**`.hl-tile`** is a letter in a box, as on Boggle's board and Word Ladder's ladder. It works on `div`, `span` or `input`; `.hl-tiles` lines them up. States:

| State | Look |
| --- | --- |
| `.is-empty` | Light outline |
| `.is-filled` | Dark outline |
| `.is-correct` | Green |
| `.is-present` | Amber |
| `.is-absent` | Gray |
| `.is-suggested` | Accent |
| `.is-error` | Red |

`.hl-tile--wood` gives physical letter tiles a warm wooden look. No app uses it at the moment: Bananagrams draws its board with `--hl-wood` and `--hl-wood-edge` directly.

**`.hl-blank`** is a letter on a line, for fill-in puzzles. `.is-hint` marks letters the solver filled in; `.is-error` marks clashes. No app uses it at the moment (the Cryptogram draws its own tiles).

**`.hl-keys` and `.hl-key`** are a tappable alphabet, with odds in a `<small>`. States:

| State | Meaning |
| --- | --- |
| `.is-used` | Already on the board |
| `.is-crossed` | Tried and missed |
| `.is-suggested` | The app's pick |

Set the number of columns with `--hl-keys-cols`. The pads in Futoshiki, Hashi, Hitori, Minesweeper, Slitherlink and Sudoku use it; Hangman draws its own letter boxes, with the same three states.

**`.hl-grid` and `.hl-cell`** are puzzle grids. Set `--hl-cols` and optionally `--hl-cell`. Sudoku's board is `.hl-cell`s (on a grid of its own, for the gaps between boxes); the other grid puzzles (Skyscrapers, Pathfinder, Criss-Cross, Puzzle Calendar) draw their own cells with the tokens. States:

| State | Use |
| --- | --- |
| `.is-given` | Part of the puzzle |
| `.is-solved` | Filled in by the app, in accent type |
| `.is-selected` | Selected |
| `.is-suggested` | The app's pick |
| `.is-blocked` | Blocked square |
| `.is-error` | Wrong |
| `.is-clue` | Edge clues |

**`.hl-dot`** is a round piece or marker. Color it with `.hl-dot--red` and so on, or set `--hl-dot`. `.hl-dot--hollow` gives a ring. Size it with `--hl-dot-size`. For two-player boards:

| Class | Use |
| --- | --- |
| `.hl-dot--ghost` | A faint copy of a piece, where one would go |
| `.is-suggested` | An accent ring: the piece to move, or (with `--ghost`) the move the app suggests |
| `.is-won` | A green ring on the pieces that made the winning line |

The rings sit just outside the piece with a gap in the color behind it. On a board that isn't `--hl-surface`, set `--hl-ring-gap` to the board's color.

**`.hl-turn`** says whose turn it is above a two-player board, with a small piece first: `<p class="hl-turn"><span class="hl-dot hl-dot--red"></span>Red to move</p>`. Add `.is-over` when the game has ended, for "Red wins!" or "It's a draw." in green.

**`.hl-board`** is a soft gray tray behind a board, which sets it apart from the controls (Boggle).

**`.hl-orb`** is the thinking orb. It is gray at rest and pulses in the accent color with `.is-active`. It respects the "reduce motion" setting. MinnieMax draws its own copy inside its control bar, so no app uses this one on the page at the moment.

### Directory

`.hl-apps` is a two-column grid of `.hl-app` links, each holding the thumbnail `<img>` and a name `<span>`, with an optional one-line `<small>` under the name. The directory page is one such grid of every app (the games among them) and MinnieMax, in alphabetical order, under the search box and a row of filter chips (`button.hl-chip` with `aria-pressed`: All, then one per tag, each with a small count). Its tiles show only the thumbnail and the name.

The page sets fixed column counts so the rows line up: 2 on phones, 4 from 720px, 6 from 1140px and 8 from 1600px (the page up to 1560px wide there). Each step keeps the thumbnails at least as big as the old fit-as-many-as-you-can grid made them at 1440×820 and 1920×970. From 960px the search sits beside the chips, and that bar sticks to the top while the grid scrolls, with a hairline under it once it's stuck. On phones the chips are one row that scrolls sideways, and the bar scrolls away with the page.

- **Thumbnails** get a thin gray frame with 8px corners instead of the thick blue outline and 20px corners.
- **Pointing at a tile** darkens its frame and tints its name. Nothing moves.
- **Names** are dark, and turn accent on hover.

## 6. What each app uses

| App | Folder | Notes |
| --- | --- | --- |
| Bananagrams Solver | `bananagrams` | Letters and words → `.hl-field` + `.hl-input-puzzle`; the form in the first pane and the board in the second, its tiles in `--hl-wood` / `--hl-wood-edge` / `--hl-wood-ink`; Solve → `.hl-btn--primary.hl-btn--block`; the message → `.hl-status.is-quiet` |
| Battleship Helper | `battleship` | Sea → a 10 × 10 grid of `<button>`s (heat from `--hl-warning`, hits and sunk ships from `--hl-danger`, the suggestion `--hl-accent-soft`); advice → `.hl-panel--advice` + `.hl-answer`; fleets → `.hl-segmented`; rules → `.hl-switch` |
| Boggle Solver | `boggle` | Sizes → `.hl-segmented`; board → `input.hl-tile` in `.hl-board`, a word's path in accent with links drawn across the gaps; shortest word → `.hl-field--inline`; words → `.hl-results`, each with a small SVG board |
| Boop Helper | `boop` | MinnieMax (see below). Cat colors → piece tokens; Done is `.hl-btn--primary` while editing |
| BoxOff Automator | `box-off` | Color-cube pieces → piece tokens; actions → buttons |
| Checkers Helper | `checkers` | Built on the system from the start: `.hl-turn`; an 8 × 8 board of `.hl-plain` squares, buff and green from the piece tokens; pieces are `.hl-dot`s (the plain dark one and `--red`) with a crown drawn as SVG for a king; the suggestion an `.is-suggested` piece and a `.hl-dot--ghost.is-suggested` where it goes, with accent marks for a chain of jumps; Done is `.hl-btn--primary` while editing |
| Code Breaker | `code-breaker` | Setup and Solver tabs → `.hl-segmented` with `role="tab"`; length → `.hl-stepper`; repeats → `.hl-switch` in `.hl-options`; fields → `.hl-field`; guesses → `.hl-input-puzzle` with `<select>`s for the feedback; next guess → `.hl-panel--advice` in a sticky pane; a setup that can't work → `.hl-notice--danger` |
| Connect Four Helper | `connect-four` | Built on the system from the start: `.hl-turn` above a tray of round holes (`.hl-dot`s), the suggestion an `.hl-dot--ghost.is-suggested` in an accent-soft column, the winning four `.is-won`; Done is `.hl-btn--primary` while editing |
| Cornered | `cornered` | A whole game, with the games plugin (section 9): `.hl-turn` and `.hl-facts` over a tray of 9 × 9 `.hl-plain` tiles; the armies in `--hl-piece-blue` and `--hl-piece-orange` (a shade deeper for a white number), terrain tinted from the piece tokens; where a tile can go ringed in the accent, attacks in `--hl-danger` with the odds in a `--hl-success` or `--hl-danger` badge; the result of each order in `.hl-hint`; the actions a `.hl-row` with `.hl-stepper` for the troops to send and End turn as `.hl-btn--primary`; in the second pane `.hl-seats` (P1 and P2, Manual or the AI at Low, Mid or High), `.hl-scores` (Glory), the results as `.hl-table`, and New game and Options (`.hl-segmented` speed, `.hl-switch`es in `.hl-options`) in `.hl-details` |
| Criss-Cross Solver | `criss-cross` | Its own grid of cells (blanks, operators, gray squares) drawn with the tokens; `.hl-status-bar`; the random puzzle → `.hl-btn--link` |
| Cryptogram Solver | `cryptogram` | Two panes: the puzzle → `.hl-input-puzzle`, the board its own letter tiles; allow-self → `.hl-switch`; Solve → `.hl-btn--primary`, the other answers → `.hl-btn--icon.hl-btn--sm` arrows, copy → `.hl-btn--quiet`; clashes in `--hl-danger` / `-soft` |
| Dice Sandbox | `dice-sandbox` | Dice colors (yellow, blue, pink, black) → piece tokens; the roll buttons and each die's up, down and remove controls → `.hl-plain`, drawn by the app, with their + − × as SVG |
| Dots and Boxes Helper | `dots-and-boxes` | Built on the system from the start: `.hl-turn` and a score line above a tray of dots; lines and boxes are `.hl-plain` buttons in one 7 × 7 grid, the suggestion an accent `.is-suggested` line, a taken box tinted with `--hl-piece-red` or `--hl-piece-blue` and an `.hl-dot`; Done is `.hl-btn--primary` while editing |
| Futoshiki Solver | `futoshiki` | Built on the system from the start: a tray of `.hl-plain` squares with `.hl-plain` gaps between them for the signs, drawn as SVG chevrons (a faint dot while empty); numbers the solver finds in the accent, numbers that clash on sight in `--hl-danger`; number pad → `.hl-keys` (only 1 to n shown); sizes → `.hl-segmented`; random puzzle → `.hl-btn--link`; more than one answer → `.hl-hint` |
| Gobblet Gobblers Helper | `gobblet` | Built on the system from the start: `.hl-turn`; three sizes of `.hl-dot` on a board of squares like Tic-Tac-Toe's; each hand a row of `<button>`s with an outline where a piece has gone; the piece to play `.is-suggested` and where it goes `.hl-dot--ghost.is-suggested`; hidden pieces as small dots in a corner badge |
| Gomoku Helper | `gomoku` | Built on the system from the start: `.hl-turn`; a wooden 15 × 15 board drawn with tokens, its points `.hl-plain` buttons with the lines as backgrounds; stones are `.hl-dot`s (the plain dark one and `--light`); the suggestion a `.hl-dot--ghost.is-suggested`, the winning five `.is-won`; the overline rule → `.hl-switch` in `.hl-options`; Done is `.hl-btn--primary` while editing |
| Hangman Helper | `hangman-helper` | The board → `.hl-field` + `.hl-input-puzzle`; its own `.letterbox`es with `.hl-label` over them (on the board, crossed off, and the suggestion in the accent); the random puzzle → `.hl-btn--link` |
| Hardest Mastermind | `hardest-mastermind` | Rebuilt from Code Maker as the classic 4 pegs in 6 colors: round pegs in `--hl-piece-*` colors, a palette of `.hl-plain` swatch buttons, red/white key pins (`--hl-piece-red`, `--hl-piece-light`) in a 2 × 2 well, `.hl-turn` and `.hl-facts` (the codes that fit), Give up a two-tap `HLGames.confirm`, Play again `.hl-btn--primary`; nothing to set up |
| Hardest Wordle | `hardest-wordle` | A whole game, with the games plugin (section 9): `.hl-turn` and `.hl-facts` (the words that fit) over the board, rows of `.hl-tile`s (`.is-correct`, `.is-present`, `.is-absent`, the row being typed `.is-filled` and `.is-empty`) that turn over one by one as the colors come in, and shake for a word that isn't allowed; the problem in `.hl-hint` (in `--hl-danger`); its own QWERTY keyboard of buttons in the same colors, a letter that's out faded to an outline, beside the board from 960px; the result as `.hl-answer`; Give up a two-tap `HLGames.confirm`, Play again `.hl-btn--primary`; nothing to set up |
| Hashi Solver | `hashi` | Built on the system from the start: a tray of `.hl-plain` squares, islands as numbered circles, an island that can never be satisfied in `--hl-danger`; the bridges an SVG under them in the accent; island numbers → `.hl-keys` (× drawn as SVG); `.hl-status-bar`; sizes → `.hl-segmented`; the random puzzle → `.hl-btn--link` |
| Hex Helper | `hex` | Built on the system from the start: `.hl-turn` above a diamond of hexes, each an `.hl-plain` button clipped to a hexagon with an `.hl-dot` stone; the sides' edges an SVG underneath in `--hl-piece-red` and `--hl-piece-blue`; the suggestion an `.hl-dot--ghost.is-suggested` on an accent-soft hex, or the Swap button as `.hl-btn--primary`; the winning chain `.is-won`; sizes → `.hl-segmented`; the swap rule → `.hl-switch` in `.hl-options`; Done is `.hl-btn--primary` while editing |
| Hitori Solver | `hitori` | Built on the system from the start: `.hl-plain` squares with the number sized to the square, the picked square ringed in the accent, squares to shade filled with the accent (numbers in `--hl-accent-text`); numbers → `.hl-keys` pad of 1 to n and an eraser (× drawn as SVG); sizes → `.hl-segmented`; random puzzle → `.hl-btn--link`; more than one answer → `.hl-hint` |
| Kakuro Solver | `kakuro` | Built on the system from the start: a tray of `.hl-plain` squares, black ones in the header slate (`--hl-header-bg`, dark in both themes) split corner to corner with their sums in `--hl-header-text`, digits found in the accent, a sum that can't work in `--hl-danger`; what a tap does and the sizes → `.hl-segmented`; sums → `.hl-field--inline` number inputs (`.is-invalid` when out of range); random puzzle → `.hl-btn--link`; more than one answer → `.hl-hint` |
| Katamino Solver | `katamino` | Built on the system from the start: the twelve pieces are `<button>`s with `aria-pressed`, each a small SVG of its piece, in a piece token once picked; the board a tray of squares in those tokens, with gaps only between pieces; `.hl-status-bar`; other answers → `.hl-btn-group` (◀ 1 of 25 ▶, arrows drawn as SVG); the random set → `.hl-btn--link` |
| KenKen Solver | `kenken` | Built on the system from the start: `.hl-plain` squares with thick `--hl-ink` edges where cages meet, each cage's clue in its first square, digits found in the accent, the cage being drawn or edited in `--hl-accent-soft`, a clue that can't work in `--hl-danger`; what a tap does, the operations (+ − × ÷ drawn as SVG) and the sizes → `.hl-segmented`; target → `.hl-field--inline` number input; random puzzle → `.hl-btn--link`; more than one answer → `.hl-hint` |
| Lights Out Solver | `lights-out` | Built on the system from the start: `.hl-plain` lights on a `--hl-header-bg` tray, off in `--hl-piece-dark`, on in `--hl-piece-yellow` with a glow; a light to press gets an accent ring and dot; set up or play → `.hl-segmented`; show the presses → `.hl-options` + `.hl-switch`; sizes → `.hl-segmented`; random puzzle → `.hl-btn--link`; the presses to make, all off, or can't be cleared → `.hl-status-bar` + `.hl-hint` |
| Mancala Helper | `mancala-helper` | MinnieMax; `.hl-turn`; pits and stores → `.hl-plain` buttons on a `--hl-wood` board, the suggested pit in the accent; while editing, the picked pit ringed in the accent and its stones set with an `.hl-stepper`; Done is `.hl-btn--primary` while editing |
| Minesweeper Helper | `minesweeper` | Built on the system from the start: levels → `.hl-segmented`; squares are `.hl-plain` buttons, raised in `--hl-surface-4` while covered, numbers in the piece tokens, safe squares `--hl-success`, certain mines `--hl-danger`, the best guess in the accent; what a square shows → `.hl-keys` (flag and covered drawn, not typed); advice → `.hl-panel--advice` + `.hl-answer`; mines → `.hl-stepper` (− and + as SVG); the odds → `.hl-switch` in `.hl-options`; random board → `.hl-btn--link`. The 30 × 16 board scrolls in its tray on phones. On big screens the pad moves beside the board, its pane widens (`--hl-pane-1`), and the tray is capped by the window's height so no board is taller than the screen |
| Nonogram Solver | `nonogram` | Built on the system from the start: column clues over the picture and row clues beside it as `.hl-plain` buttons, sized to the longest clue so squares stay square; the line being edited marked in `--hl-accent-soft` with an accent edge, a clue too long in `--hl-danger`; the picture found in the accent, every fifth line in `--hl-ink`; clue → `.hl-field` with previous and next steps (arrows drawn as SVG); sizes → `.hl-segmented`; random puzzle → `.hl-btn--link`; more than one answer → `.hl-hint` |
| Pathfinder Solver | `pathfinder` | Its own grid drawn with the tokens; `.hl-status-bar`; Solve → `.hl-btn--primary.hl-btn--block`; the random puzzle → `.hl-btn--link` |
| Pentago Helper | `pentago` | Built on the system from the start: `.hl-turn`; four blocks of `.hl-dot` marbles on `--hl-wood`; the suggested square an `.hl-dot--ghost.is-suggested` and its twist an `.hl-btn--icon.is-suggested` under the board, with the block to twist ringed in the accent; the winning five `.is-won` |
| Puzzle Calendar Solver | `puzzle-calendar` | Styles in `ui/styles.css`; the board's squares → `.hl-plain` on `--hl-wood`; piece colors → piece tokens; the other solutions → `.hl-btn--icon` arrows |
| Quarto Helper | `quarto` | MinnieMax; `.hl-turn` for whose step it is (give or place) and who won; the winning four ringed in `--hl-success` (`.is-won` on the squares); lime and orange pieces → `--hl-piece-lime` / `--hl-piece-orange`; suggested square → `--hl-accent-soft`; Done is `.hl-btn--primary` while editing |
| Quixo Helper | `quixo` | MinnieMax; cubes on `--hl-wood` (a picture of the game); `.hl-turn`; Done is `.hl-btn--primary` while editing; `.suggested` → accent soft |
| Reversi Helper | `reversi` | Built on the system from the start: `.hl-turn`; `.hl-dot` discs on a felt of `--hl-piece-green`; the suggestion an `.hl-dot--ghost.is-suggested`, the other moves small ghosts; Pass is a `<button class="is-suggested">`, shown only when it's the move |
| RPG Battle Card Game | `rpg-battle-card-game` | A whole game, with the games plugin (section 9): `.hl-turn` and `.hl-facts` over the two parties of three champion cards, each a `.hl-plain` button edged in its own `--hl-piece-*` color with an HP bar in `--hl-success` (`--hl-danger` when low); the acting champion lifted and ringed in the accent, where a card can go ringed in the accent, the attacked one in `--hl-danger`; damage and healing rising off a champion in `--hl-danger` and `--hl-success`; the draft as a grid of champion cards; the result of each move in `.hl-hint`; the hand a 3-column grid of `.hl-plain` cards edged by kind; the actions a `.hl-row` with one `.hl-btn--primary` at most; in the second pane `.hl-seats` (P1 and P2, Manual or the AI at Low, Mid or High), the results as `.hl-table`, and New game and Options (`.hl-segmented`) in `.hl-details` |
| Shardkeepers | `shardkeepers` | A whole game, with the games plugin (section 9): `.hl-turn` and `.hl-facts` (hidden beside the scores from 960px) over four realm tiles with an accent progress bar, then the market, three tiers of three `.hl-plain` hero cards edged in their color's `--hl-piece-*` token, shards as small dots in the piece colors (the wild Prism a diamond of all five), the picked hero ringed in the accent and the ones you can't pay for faded; the turn's shards as a row of counts; the result of each move in `.hl-hint`; the actions a `.hl-row` with To deck, To Hall and End turn as `.hl-btn--primary`; in the second pane `.hl-seats`, `.hl-scores` (renown), the results as `.hl-table`, and Halls and decks, New game and Options (`.hl-segmented`) in `.hl-details` |
| Skyscrapers Solver | `skyscrapers` | Its own board of clue inputs around the city, drawn with the tokens; `.hl-status-bar`, with an `.hl-hint` note for no answer or more than one; Clear in the second pane; the random puzzle → `.hl-btn--link` |
| Slitherlink Solver | `slitherlink` | Built on the system from the start, like Hashi: a tray of `.hl-plain` squares with their clues, the dots and the loop an SVG over them, the loop in the accent; clues → `.hl-keys`; `.hl-status-bar`; sizes → `.hl-segmented`; the random puzzle → `.hl-btn--link` |
| Spelling Bee Solver | `spelling-bee` | Built on the system from the start: the hive is seven `input`s cut to hexagons (the center one `--hl-piece-yellow`, focus as an accent fill since the shape cuts off outlines); Answers and Hints → `.hl-segmented`; answers → `.hl-results` with pangrams `.is-best` and an `.hl-badge--accent`; rarer words → `.hl-details` + `.hl-results--columns`; hints grid → `.hl-table` with `tr.is-done` |
| Spots Helper | `spots` | Two panes with `<h2>`s; `<select>`s; dog colors → piece tokens; completed dogs → `--hl-success`; the best move's announcement → `.hl-sr-only` |
| Squadro Helper | `squadro` | MinnieMax; `.hl-turn`; player colors → piece tokens; while editing, the picked piece tinted with the accent and accent dots on its lane's free squares; Done is `.hl-btn--primary` while editing |
| Sudoku Solver | `sudoku` | Board → `.hl-cell`s on a grid with spacer tracks between boxes (`.is-given`, `.is-solved`, `.is-selected`, `.is-suggested`, `.is-error`); number pad → `.hl-keys` with counts in `<small>`; advice → `.hl-panel--advice`; sizes → `.hl-segmented`; rules → `.hl-switch`. Diagonals take a `--hl-piece-purple` tint, shaded boxes `--hl-warning`. |
| Terraforming Mars Tracker | `terraforming-mars` | Two panes of `<h2>` sections; parameters and card effects → `<select>`s; resources → its own steppers sized with `--hl-control-h`; resource colors → piece tokens |
| Tic-Tac-Toe Helper | `tic-tac-toe` | Built on the system from the start: board tray, accent suggestion ring, `.hl-segmented` sizes, `.hl-options` switch, MinnieMax in the second pane |
| Tiwanaku Solver | `tiwanaku` | `.sizes` → `.hl-segmented`; the board keeps its own earthy palette (it's a picture of the game) |
| Word Finder | `word-finder` | Two panes (the clues `--sticky`, the results wider with `--hl-pane-2`) with `<h2>`s; results in its own columns |
| Word Ladder Solver | `word-ladder` | Built on the system from the start: the two words → `.hl-field` + `.hl-input-puzzle` with an `.hl-btn--icon` swap; the ladder → rows of `.hl-tile`s (the ends `.is-filled`, each changed letter `.is-suggested`); other ladders → `.hl-btn-group` (◀ 1 of 6 ▶); messages → `.hl-status` |
| Wordle Helper | `wordle` | Two panes; green, yellow and gray pickers → `.hl-plain` in `--hl-success` / `--hl-warning`; the row buttons' − and + drawn as SVG; its own suggestion box in accent soft |
| Yhatzee Companion | `yhatzee` | Two panes of `<h2>` sections: the roll, the combos already used, and the suggestion, each drawn with the tokens |
| Hatchlings directory | `hatchlings` | Loads `design/hatchlings.css` directly; one `.hl-apps` grid with search and `.hl-chip` tag filters |

### Tests

Every app with game or puzzle logic checks it against the game's rules, or against a plain brute-force search, with Node tests in its `tests/` folder (no npm needed); only Dice Sandbox has none, as its rolling is the shared `HLDice.roll`. Every app also has browser tests at `tests/run.html`, which drive the real page at phone width: tapping, typing, saving and reloading, undo, and the big-screen layout. The MinnieMax games each keep their rules in a separate file that both the page and the tests load, so the tests check the same rules the page plays by. Both kinds of test use the shared kits in the top-level `tests/` folder (see its README).

### MinnieMax apps (Boop, Checkers, Connect Four, Dots and Boxes, Gobblet Gobblers, Gomoku, Hex, Mancala, Pentago, Quarto, Quixo, Reversi, Squadro, Tic-Tac-Toe)

`minnie-max.js` draws a row for each player, P1 and P2, each with Manual (you play that side) apart from Low, Mid and High under an "AI" label (MinnieMax plays it, thinking that hard) and its own thinking orb at the end; under the rows a *Highlight best move* checkbox (in the accent, grayed out while MinnieMax plays both sides); and the New Game and Undo buttons, all inside a **shadow root**. Manual is drawn as an outlined button on its own, so it reads as a different kind of choice without looking like the lesser one. Page CSS can't reach inside a shadow root, but custom properties can, so its styles use the tokens with neutral fallbacks:

```css
background: var(--hl-surface, #fff);
border: 1px solid var(--hl-line-strong, #c5ccd3);
background: var(--hl-accent, #36658c);  /* a row's orb, while MinnieMax thinks for that player */
background: var(--hl-surface-3, #eceff3); /* the Low, Mid and High choices, drawn like .hl-segmented */
color: var(--hl-muted, #66717d);          /* the "AI" label over them */
```

Apps that load `hatchlings.css` match automatically, in light and dark, and other users of the library still get a tidy look. All of them load the one copy in `logic/minnie-max.js` ([MinnieMax 6](https://github.com/bracketdash/minnie-max)), so a change there reaches them all at once.

The app shows the best move only while *Highlight best move* is ticked and the player to move is on Manual. On MinnieMax's turn the board is disabled and the hint (`.hl-hint`) says it's choosing. Each also says whose turn it is above the board, and who won once it's over: most with `.hl-turn` (the player's `.hl-dot`, then `.is-over`), Tic-Tac-Toe and Quixo with the player's X or O in a line of their own.

### Tiwanaku and other "picture of the game" boards

Some boards copy the real game's look, such as Tiwanaku's terrain colors or Quixo's cubes. Keep those colors; they're part of what makes the app easy to match against the table. Use the shared tokens for everything around the board.

## 7. Thumbnails

Each app has two directory thumbnails, light and dark. `node tools/thumbnails.mjs images` takes them from the files in this repository (set `HL_BASE` to take them from a server instead). It also takes MinnieMax's from its page (its `PAGES` list).

For each app it:

1. Loads each app in headless Chrome at 444×550 and runs a few lines that put it in a typical state.
2. Hides the header (the tile already shows the app's name).
3. Saves `images/<name>.png` in light mode and `images/<name>-dark.png` in dark mode.

The `.hl-app` tile shows them at the same 444:550 ratio.

### Centering

Most screens are a centered column, so a few pixels off shows. The rules the apps follow:

- **Center the group, not the first item.** A row like MinnieMax's "P1 [Manual] [Low Mid High] ●" is centered as a whole.
- **Fill wells from the middle.** A well that holds a varying number of things, such as a row of key pins, centers what it holds: one pin sits in the middle, three sit two over one.
- **Hold space only while it's needed.** Bananagrams keeps room for the growing board only while it searches, so "Solved!" sits right under the finished board.
- **Check it.** A quick script in the browser that compares each control's content box with its text or icon catches anything 1.5px or more off; every app passes.

## 8. Checklist for an app

- [ ] `hatchlings.css` loaded from `../../design/`, before the app's own stylesheet; home link in the header
- [ ] No hard-coded colors the tokens cover, except deliberate piece colors in a picture of the game
- [ ] One primary button at most; every control a real button or input, or given a role and `tabindex`
- [ ] Success, danger and warning use the shared tokens
- [ ] Nothing spills past a 375px screen
- [ ] Checked on a laptop (1440×820) and a big desktop (1920×970); if the app has a board and a panel, they use `.hl-panes`
- [ ] The board checked in dark mode too
- [ ] One `.hl-lead` line under the header if the app needs an introduction; board help as `.hl-hint` under the board
- [ ] Symbols in small buttons drawn, not typed; nothing 1.5px or more off center
- [ ] App tests pass, including the rules tests in `tests/` (run with `node tests/<name>.test.js`)
- [ ] Both thumbnails retaken, light and dark

## 9. The games plugin

The apps are helpers that sit beside a game played at the table. A whole game played on the page needs a few parts the helpers don't: who plays each side, a running score, and facts such as the round. Those live in a plugin, so the helpers don't load them: `hatchlings-games.css`, loaded after `hatchlings.css`, and `hatchlings-games.js`, loaded before the app's own scripts. Cornered is the first game built on it.

```html
<link rel="stylesheet" href="../../design/hatchlings.css" />
<link rel="stylesheet" href="../../design/hatchlings-games.css" />
<link rel="stylesheet" href="styles.css" />
…
<script src="../../design/hatchlings-games.js"></script>
<script src="app.js"></script>
```

It follows every rule above: the tokens only, `hl-` names, light and dark, phone first. A player's color is a piece token set as `--hl-dot` on the part, so the dot, the bar and anything else in it take the color at once.

| Part | Markup or call | Use |
| --- | --- | --- |
| Players | `HLGames.seats(el, { sides, value, onPick })` → `.hl-seats` | The MinnieMax control bar's rows, with its words and sizes, so a game here reads like the MinnieMax apps: **P1** (who moves first) and **P2**, each **Manual** as an outline or the AI at **Low**, **Mid** or **High** in an `.hl-segmented` under an "AI" label, and an `.hl-orb` that turns while that side thinks (`thinking(side)`). The values are `"manual"`, `"low"`, `"medium"` and `"high"`, as in MinnieMax. Either side can change at any time, which covers playing the AI, two people on one screen, and watching the AI play itself, with no setup screen. |
| Scores | `.hl-scores` > `.hl-score` | The name and score on a line, a bar in the player's color, an optional striped `.is-next` piece for what they'll score next turn, and a `<small>` line of facts. `.is-turn` marks the side to move. |
| Facts | `<dl class="hl-facts">` | A centered line of small labeled numbers under the `.hl-turn` line: round, orders left. `.is-used` crosses one out. |
| Choices | `HLGames.choice(el, { label, options, value, onPick })` | A row of `.hl-segmented` radio buttons with arrow keys: speed, length. |
| Two-tap buttons | `HLGames.confirm(button, { again, when, onConfirm })` | Asks for a second tap before something that throws work away (ending a turn with orders left, starting over mid-game): the button reads `again` in the danger color (`.hl-confirming`) for 4 seconds. `when()` says whether there's anything to lose; if not, one tap does it. No pop-up window. |
| Speed | `HLGames.SPEEDS` | Every game offers the same three speeds, Normal, Fast and Instant, for how long the computer takes and how fast pieces move. Show them as an `.hl-segmented` in the game's options. |
| Moving pieces | `HLGames.fly(layer, from, to, { text, dot, ms })` | A dot in the player's color (`.hl-flyer`) moves from one square to another over the board and resolves when it lands. It skips itself at Instant (`ms` 0) and for "reduce motion", which `HLGames.calm()` reports. |

What a game leaves out, compared with a game site of its own: a title screen (it opens on the board, carrying on a saved game), setup and results windows (setup is a "New game" `.hl-details`; the results a `.hl-table` beside the scores), toasts (messages go in the `.hl-hint` under the board), turn banners and confetti. A game's own look stays on its board, drawn with the tokens; everything around the board is the system's.

