# Hatchlings design language

One look for the Hatchlings directory and every app it links to. This folder holds:

| File | What it is |
| --- | --- |
| `hatchlings.css` | The shared stylesheet. Copy it into each app as-is. |
| `index.html` | A specimen page that shows every piece. Open it to see the look. |
| `README.md` | This guide: what the apps do today, the rules, and how to move each app over. |

No build step, no npm. `hatchlings.css` is plain CSS with custom properties, and it works when you open a page straight from disk.

---

## 1. Where things stand

All 22 apps listed in the directory have their own folder in `M:\Code`. Every one is a single page of plain HTML, CSS and JS built from the same starting point:

- A **blue header bar** (`#369`), with the app's name centred in 24px white type.
- A **narrow centred column**, 352px wide. Some use 347, 350, 354 or 360. Some shrink on phones, others don't.
- The **Helvetica / Arial** font stack, usually at 14px, 16px, 18px, 20px or 24px.
- **Grey buttons** (`#e5e5e5` with a `#bbb` border, 3–6px corners), sometimes with a blue main button.
- **Boards and tiles** that make up most of each screen: letter boxes, number grids, pegs, dice and pieces.

What the apps are going for is clear and worth keeping:

1. **One job per screen.** Type in or tap out what's in front of you; the app tells you what to do next.
2. **Little chrome.** No menus, settings pages, accounts or onboarding. The board is the interface.
3. **Phone-first.** The column fits a phone held upright, so the app sits beside a real game on the table.
4. **Hidden depth.** Several apps run serious solvers (search trees, word-frequency models, game-tree AI), but none of that shows. You see one suggestion, a few odds, or a "Solved!".

What's drifted:

- **Blue everywhere.** The header, main buttons, link text, selection, suggestions, focus rings, thinking orbs and thumbnail borders are all the same `#369` family. Nothing stands out because everything does.
- **Buttons don't match.** Heights run from 24 to 40px, corners from 3 to 6px, and some buttons are `<div>`s with no keyboard support.
- **Three greens for "good"** (`#0b0`, `#080`, Wordle's `#538d4e`) and several reds (`#911`, `#c33`, `#e74c3c`).
- **Piece colours straight from a flat-UI palette** (`#e74c3c`, `#3498db`, `#2ecc71`, `#f1c40f` ...), which fight each other on white.
- **Labels are styled differently in each app:** italic grey in some, bold blue in others, plain `<h2>` in the rest.
- **Some layouts break on phones,** because only some containers have `max-width: calc(100% - 16px)`.

## 2. Principles

1. **Familiar first.** Keep each app's layout, controls and wording. This is a fresh coat of paint, so nobody has to learn an app again.
2. **Neutral frame, colourful game.** The page is greys. Colour goes on the pieces and on the one thing the app wants you to do.
3. **One accent, used sparingly.** A calm steel blue (`--hl-accent`), used only for:
   - the main action;
   - the current suggestion;
   - what's selected;
   - focus.

   Everything else is grey.
4. **Colour means the same thing everywhere.**
   - Green: right, solved or done.
   - Amber: close or present elsewhere.
   - Red: wrong, clash or remove.
   - Accent: "the app suggests this".
5. **Quiet until needed.** Hints are small and grey. Extras (rules, keys, settings) live in a collapsed `details` box. Status messages sit in one line.
6. **Touchable and keyboardable.**
   - Controls are at least 32px tall, 26px for small ones.
   - Every control is a real `<button>`, `<input>` or `<select>`, or has `role` and `tabindex`.
   - Every control shows the same focus ring.
7. **Fits a 375px phone.**
   - The column is 352px and never wider than the screen minus 16px.
   - Nothing may spill past the edge. Each app's tests already check this.

## 3. Using the stylesheet

Copy `hatchlings.css` into the app's folder, next to its own stylesheet, and load it first:

```html
<link rel="stylesheet" href="hatchlings.css" />
<link rel="stylesheet" href="styles.css" />
<meta name="theme-color" content="#2f3b47" />
```

How it's built:

- **Tokens.** Every value is a `--hl-*` custom property on `:root`. An app can override one for itself, for example `--hl-tile: 48px`.
- **Weightless defaults.** Plain elements (`button`, `select`, `input`, `textarea`, `fieldset`, `h2`, `small`) are styled with `:where()`, which has no specificity. Any rule in the app's own stylesheet beats them, so adding the file never breaks an app's layout. It only fills in what the app didn't set.
- **Opt-in components.** Every component is a class starting `hl-`, so it can't clash with an app's own `.row`, `.tile`, `.board` or `.cell`.
- **Same frame names.** The page frame keeps `.app-container`, `.header` and `.container`, so the markup doesn't change.

When the shared file changes, copy it again into each app. The copy in `hatchlings/design/` is the master; never edit an app's copy. Put app-specific changes in the app's own stylesheet.

## 4. Tokens

### Colour

| Token | Value | Use |
| --- | --- | --- |
| `--hl-ink` | `#23282d` | Headings, letters on tiles |
| `--hl-text` | `#33393f` | Body text |
| `--hl-muted` | `#677079` | Labels, hints, secondary numbers |
| `--hl-faint` | `#9aa1a8` | Placeholders, disabled, used-up |
| `--hl-line` | `#d6dadf` | Hairlines, panel borders |
| `--hl-line-strong` | `#b5bcc3` | Control and tile borders |
| `--hl-surface` | `#ffffff` | Page, panels, empty tiles |
| `--hl-surface-2/3/4` | `#f3f4f6` / `#e7eaed` / `#dce0e4` | Button face / hover / pressed; sunken trays |
| `--hl-accent` | `#3d6a8c` | Main action, suggestion, selection |
| `--hl-accent-hover` / `-press` | `#4a7a9e` / `#315a78` | |
| `--hl-accent-soft` | `#e7eff5` | Suggested or selected fill |
| `--hl-focus` | `#5d8fb5` | Focus ring |
| `--hl-header-bg` | `#2f3b47` | Header bar (slate, replaces `#369`) |
| `--hl-success` / `-soft` | `#2f8556` / `#e4f2ea` | Right, solved, done |
| `--hl-warning` / `-soft` | `#b98a1e` / `#faf1dc` | Present elsewhere, caution |
| `--hl-danger` / `-soft` | `#c0443c` / `#fbe9e8` | Wrong, clash, remove |

Piece colours, for players, dice, pegs and markers: `--hl-piece-red`, `-orange`, `-yellow`, `-lime`, `-green`, `-teal`, `-blue`, `-purple`, `-pink`, `-dark` and `-light`. They are muted versions of the colours the apps use now, so they sit together on white without buzzing.

### Type

- **Font:** `--hl-font`, the system UI font (San Francisco, Segoe UI or Roboto), falling back to Helvetica and Arial. It is crisper on every device than forcing Helvetica, and looks much the same.
- **Mono:** `--hl-font-mono`, for typed puzzle text and cipher letters.
- **Sizes:** 12 / 13 / 14 / 16 / 18 / 20 / 24px (`--hl-text-xs` … `--hl-text-3xl`).
  - Body and controls are 14px.
  - Anything you type into is 16px, which stops phones zooming in.
  - The app title is 24px.
- **Weights:** 400 for most text; 600 for headings, labels, main buttons and the best answer; 700 for letters on tiles.

### Space, shape, size

| Group | Values |
| --- | --- |
| Space | 4 / 8 / 12 / 16 / 24 / 32px (`--hl-space-1` … `-6`) |
| Corners | 4px tiles and cells; 6px controls; 10px panels; 18px app thumbnails; round pills |
| Column | `--hl-width: 352px`, never wider than the screen minus 16px |
| Controls | 32px tall, 26px for small ones |
| Tiles | `--hl-tile: 40px` for letter tiles, `--hl-cell: 36px` for grid cells. Apps can resize these to fit their board. |

## 5. Components

Each one is shown on the specimen page (`index.html`).

### Frame

```html
<main class="app-container">
  <div class="header">
    <a class="hl-home" href="https://bracketdash.github.io/hatchlings/" aria-label="All Hatchlings">‹</a>
    <h1>Quixo Helper</h1>
  </div>
  <div class="container"> … </div>
</main>
```

- The **`‹` home link** is new and optional: a quiet way back to the directory, in the header's left corner.
- The **directory's tagline** uses `<p class="hl-subtitle">` with `class="header hl-header--stacked"`.
- **`.hl-footer`** is a small grey line for credits and word-list attributions. Cryptogram and Hangman already have them in their READMEs.

### Text

| Class | Use | Replaces |
| --- | --- | --- |
| `.hl-label` | A small heading over a group: "Your dogs", "Mars", "Suggestion". Grey, 13px, semibold. | The italic grey and bold blue labels |
| `.hl-hint` | One line of help under a control | The various `small`, `.note` and `.hint` styles |
| `<h2>` | Section headings in longer apps (Terraforming Mars, Word Finder) | |

### Buttons

| Markup | What it is |
| --- | --- |
| `<button>` | The default grey button. It needs no class. |
| `.hl-btn--primary` | The one main action on a screen: Solve, Suggest. At most one per screen. |
| `.hl-btn--quiet` | Low-key actions that don't need a box: Clear, Reset, Copy |
| `.hl-btn--danger` | Remove a die or a row, clear everything |
| `.hl-btn--sm`, `.hl-btn--icon`, `.hl-btn--block` | Small, square for one symbol (◀ ▶ × − +), full width |
| `.hl-btn` | The same look on a `<div>`, `<a>` or `<label>`. Better: change the `<div>` to a `<button>`. |

Disabled buttons fade. Hover and press darken the face one step. Nothing jumps or changes size.

### Choosing

| Class | Use |
| --- | --- |
| `.hl-segmented` | Pick one of a few: Tiwanaku Short/Long, board sizes, difficulty. Buttons inside take `role="radio"` and `aria-checked`. Labels wrapping radio buttons also work. |
| `.hl-chip` in `.hl-chips` | Pick any number: Yhatzee's used combos, filters. Wrap a checkbox, or use `aria-pressed`. `.hl-chip--done` crosses a chip out once it's checked. |
| `.hl-switch` | On/off settings, such as "allow self-mapping" |
| `.hl-check` | A plain checkbox or radio button with its text |
| `<select>` | Already styled; use it for long lists such as dog breeds or word lengths |

### Numbers

| Class | Use |
| --- | --- |
| `.hl-stepper` | − value +, for counts. |
| `.hl-stepper--vertical` | ▲ value ▼, the "Think N moves ahead" control |
| `.hl-plusminus` | The small green + and red − beside rows (Wordle, Mastermind) |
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
| `.hl-status` | One line saying what's going on. States: `.is-busy` (spinner), `.is-done` (green), `.is-error` (red), `.is-quiet` (no box). Pathfinder's status bar, Quixo's turn line and the Spots and Wordle "Solved!" all become this. |
| `.hl-progress` | A thin bar that fills; it turns green with `.is-done`. Replaces the `#0b0` bars. |
| `.hl-panel` | A grouped box. `.hl-panel--advice` is the soft accent box for the app's suggestion; `.hl-panel--sunken` is grey. |
| `.hl-notice` | A short note with a coloured left edge: `--success`, `--warning` or `--danger` |
| `.hl-details` | Collapsible extras, such as rules, the cipher key or advanced settings |

### Lists

| Class | Use |
| --- | --- |
| `.hl-results` | Ranked answers, one per row, with `.hl-results__meta` for scores. `.is-best` highlights the top row. `.hl-results--columns` lays short words out in 3 columns. |
| `.hl-table` | Tables such as Yhatzee's combos. `.hl-num` right-aligns numbers; `tr.is-best` highlights a row. |

### Game pieces

The look that ties the puzzle apps together.

**`.hl-tile`** is a letter in a box. It works on `div`, `span` or `input`. States:

| State | Look |
| --- | --- |
| `.is-empty` | Light outline |
| `.is-filled` | Dark outline |
| `.is-correct` | Green |
| `.is-present` | Amber |
| `.is-absent` | Grey |
| `.is-suggested` | Accent |
| `.is-error` | Red |

`.hl-tile--wood` gives physical letter tiles (Bananagrams) a warm wooden look.

**`.hl-blank`** is a letter on a line, for fill-in puzzles such as the Cryptogram board. `.is-hint` marks letters the solver filled in, in place of `#69b`. `.is-error` marks clashes.

**`.hl-keys` and `.hl-key`** are a tappable alphabet, with odds in a `<small>`. States:

| State | Meaning |
| --- | --- |
| `.is-used` | Already on the board |
| `.is-crossed` | Tried and missed |
| `.is-suggested` | The app's pick |

Set the number of columns with `--hl-keys-cols`. This covers Hangman's letters and the Cryptogram key.

**`.hl-grid` and `.hl-cell`** are puzzle grids. Set `--hl-cols` and optionally `--hl-cell`. States:

| State | Use |
| --- | --- |
| `.is-given` | Part of the puzzle |
| `.is-solved` | Filled in by the app, in accent type |
| `.is-selected` | Selected |
| `.is-suggested` | The app's pick |
| `.is-blocked` | Blocked square |
| `.is-error` | Wrong |
| `.is-clue` | Edge clues, as in Skyscrapers |

**`.hl-dot`** is a round piece or marker. Colour it with `.hl-dot--red` and so on, or set `--hl-dot`. `.hl-dot--hollow` gives a ring. Size it with `--hl-dot-size`.

**`.hl-board`** is a soft grey tray behind a board, which sets it apart from the controls.

**`.hl-orb`** is the thinking orb. It is grey at rest and pulses in the accent colour with `.is-active`. It respects the "reduce motion" setting.

### Directory

`.hl-apps` is a two-column grid of `.hl-app` links, each holding the thumbnail `<img>` and a name `<span>`, with an optional one-line `<small>` description.

- **Thumbnails** get a soft border and shadow instead of the thick blue outline.
- **Pointing at a tile** lifts it 2px.
- **Names** are dark, and turn accent on hover.

## 6. Notes for each app

**Every app:**

1. Add `hatchlings.css` and load it first.
2. Set the `theme-color` meta to `#2f3b47`.
3. Delete the frame rules the shared file now covers from the app's stylesheet: `html, body`, `.app-container`, `.header`, `.header > h1`, `.container` and `[hidden]`.
4. Add the `‹` home link.
5. Re-run the app's tests, and its 375px phone check if it has one.
6. Retake its directory thumbnail afterwards (see section 7).

**Shared changes:**

- Replace `#369`, `#47a` and `#258` with the accent tokens wherever they mean "main action" or "suggested". Where they're just decoration, use a neutral.
- Replace `#0b0`, `#080` and `#538d4e` with `--hl-success`; `#911`, `#c33` and `#e74c3c` with `--hl-danger`.
- Replace hand-made grey buttons with plain `<button>`s, or add `.hl-btn` to `<div>` buttons.
- Use `.hl-label` for italic grey or blue section labels.

| App | Folder | Notes |
| --- | --- | --- |
| Bananagrams Solver | `bananagrams` | Board cells → `.hl-tile.hl-tile--wood`; `#solve` → `.hl-btn--primary`; `#message` → `.hl-status` |
| Boop Helper | `boop` | Minnie Max (see below). Cat colours → piece tokens. |
| BoxOff Automator | `box-off` | Colour-cube pieces → piece tokens; actions → buttons |
| Criss-Cross Solver | `criss-cross` | Grid → `.hl-grid`/`.hl-cell` with `.is-blocked` |
| Cryptogram Solver | `cryptogram` | `input.plain` → `.hl-blank` (`.solver` → `.is-hint`, clash → `.is-error`); key → `.hl-details` + `.hl-keys` (13 columns); allow-self → `.hl-switch`; `.label` → `.hl-label`; Solve stays primary |
| Dice Sandbox | `dice-sandbox` | Dice colours (yellow, blue, pink, black) → piece tokens; the add and remove controls → `.hl-btn--icon` / `.hl-btn--danger` |
| Hangman Helper | `hangman-helper` | `.letterbox` → `.hl-key` (`.on-board` → `.is-used`, `.crossed-off` → `.is-crossed`, `.suggested` → `.is-suggested`), 7 columns; textarea → `.hl-input-puzzle` |
| Mancala Helper | `mancala-helper` | Minnie Max; pits → `.hl-cell` or `.hl-dot`-style pits on a `.hl-board` tray |
| Mastermind Helper | `mastermind-helper` | Peg colours → piece tokens; ± → `.hl-plusminus` |
| Mastermind Plus | `mastermind-plus` | Peg colours `.a`–`.g` → piece tokens; red/white key pegs → `--hl-danger` and `--hl-piece-light`; `.actions > div` → `<button>` |
| Pathfinder | `pathfinder` | `.status-bar` states → `.hl-status.is-busy/.is-done/.is-error`; `.button` → `<button>` |
| Puzzle Calendar | `puzzle-calendar` | Move the inline styles into a `styles.css`; grid → `.hl-grid`; piece colours → piece tokens |
| Quarto Helper | `quarto` | Minnie Max; lime and orange pieces → `--hl-piece-lime` / `--hl-piece-orange`; suggested square `#acf` → `--hl-accent-soft` |
| Quixo Helper | `quixo` | Minnie Max; `.status` → `.hl-status`; `.tools` buttons are already close; `.suggested` → accent soft |
| Skyscrapers Solver | `skyscrapers` | Grid → `.hl-grid` with `.is-clue` edges |
| Spots Helper | `spots` | `.note` → `.hl-hint`; selects already match; completed dogs → `--hl-success` |
| Squadro Helper | `squadro` | Minnie Max; player colours → piece tokens |
| Terraforming Mars | `terraforming-mars` | Many sections: `h2` + `.hl-label`; numbers → `.hl-stepper`; parameter bars → `.hl-progress` |
| Tiwanaku Helper | `tiwanaku` | `.sizes` → `.hl-segmented`; the board keeps its own earthy palette (it's a picture of the game) |
| Word Finder | `word-finder` | `fieldset` already matches; results → `.hl-results--columns`; `small` hints → `.hl-hint` |
| Wordle Helper | `wordle` | Inputs → `input.hl-tile` (green → `.is-correct`, yellow → `.is-present`); ± → `.hl-plusminus`; `.ai-suggestion` → `.hl-panel--advice`; copy → `.hl-btn--quiet` |
| Yhatzee Helper | `yhatzee` | Dice inputs → `input.hl-tile`; used combos → `.hl-chip.hl-chip--done`; combos table → `.hl-table` with `tr.is-best` |
| Hatchlings directory | `hatchlings` | Tiles → `.hl-apps` / `.hl-app`; header → `.hl-header--stacked` with `.hl-subtitle` |

### Minnie Max apps (Boop, Mancala, Quarto, Quixo, Squadro)

`minnie-max.js` draws its "Think N moves ahead" control, the thinking orb, and the New Game and Undo buttons inside a **shadow root**, with its own hard-coded styles. Page CSS can't reach inside a shadow root, but custom properties can. The clean fix belongs in the MinnieMax repo itself:

- Change its colours to tokens with today's values as fallbacks, for example:

  ```css
  background: var(--hl-surface-2, #e5e5e5);
  border-color: var(--hl-line-strong, #bbb);
  background: var(--hl-accent, #369);  /* orb */
  ```

- Apps that load `hatchlings.css` then match automatically, and other users of the library see no change.
- Optionally, add `part="..."` attributes so apps can tweak more with `::part()`.
- Then copy the updated `minnie-max.js` into each of the five apps.

### Tiwanaku and other "picture of the game" boards

Some boards copy the real game's look, such as Tiwanaku's terrain colours or Quixo's cubes. Keep those colours; they're part of what makes the app easy to match against the table. Use the shared tokens for everything around the board.

## 7. Thumbnails

Retake each directory thumbnail after its app is restyled, the same way as before:

1. Load the app in headless Chrome at 500×550, with `.header{display:none}` and sample state seeded into localStorage.
2. Crop to x = 28, 444×550.
3. Save to `hatchlings/images/<name>.png`.

The new `.hl-app` frame shows them at the same 444:550 ratio.

## 8. Checklist for a restyled app

- [ ] `hatchlings.css` copied from `hatchlings/design/` and loaded before the app's own stylesheet
- [ ] Frame rules removed from the app's stylesheet; header is slate; `‹` home link added
- [ ] No `#369` family left except where it's deliberately a piece colour
- [ ] One primary button at most; every control a real button or input, or given a role and `tabindex`
- [ ] Success, danger and warning use the shared tokens
- [ ] Nothing spills past a 375px screen
- [ ] App tests pass
- [ ] Thumbnail retaken
