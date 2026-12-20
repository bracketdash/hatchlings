/* Hatchlings games: the plugin's script, beside hatchlings-games.css.

   The parts a whole game needs on top of the design system, drawn the same way in
   every game:
     HLGames.seats(el, opts)      who plays each side: Manual, or the AI at Low, Mid or High
     HLGames.choice(el, opts)     a row of .hl-segmented radio buttons (speed, length)
     HLGames.confirm(btn, opts)   a second tap before something that throws a game away
     HLGames.fly(layer, a, b, o)  a piece moving from one square to another
     HLGames.SPEEDS               the three speeds every game offers: Normal, Fast, Instant
     HLGames.calm()               true when the device asks for reduced motion

   Load it at the end of <body>, before the app's own scripts:
     <script src="../../design/hatchlings-games.js"></script>
   The guide is section 9 of design/README.md. */
(function (root) {
  "use strict";

  const SPEEDS = ["Normal", "Fast", "Instant"];

  /** True when the device asks for less motion: skip flights and flashes, keep the pauses short. */
  const calm = () => !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches);

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  /** Arrow keys move along a radio group, as they do in any radio group. */
  function arrows(group, pick) {
    group.addEventListener("keydown", (e) => {
      const dir = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
      if (!dir) return;
      const all = [...group.querySelectorAll('[role="radio"]:not(:disabled)')];
      const at = all.indexOf(document.activeElement);
      if (at < 0) return;
      e.preventDefault();
      const next = all[(at + dir + all.length) % all.length];
      next.focus();
      pick(next);
    });
  }

  /**
   * A row of choices, one picked, as an .hl-segmented radio group.
   *   HLGames.choice(el, { label: "Speed", options: [{ id: 0, name: "Normal" }, …], value: 0, onPick(id) {} })
   * Returns { set(id) } to show a new value without calling onPick.
   */
  function choice(el, { label, options, value, onPick }) {
    el.classList.add("hl-segmented");
    el.setAttribute("role", "radiogroup");
    if (label) el.setAttribute("aria-label", label);
    el.innerHTML = options.map((o, i) => `<button type="button" role="radio" data-i="${i}">${esc(o.name)}</button>`).join("");
    const buttons = [...el.children];
    const set = (id) => buttons.forEach((b, i) => {
      const on = String(options[i].id) === String(id);
      b.setAttribute("aria-checked", on);
      b.tabIndex = on ? 0 : -1;
    });
    const pick = (b) => {
      const o = options[+b.dataset.i];
      set(o.id);
      if (onPick) onPick(o.id);
    };
    el.addEventListener("click", (e) => {
      const b = e.target.closest('[role="radio"]');
      if (b && !b.disabled) pick(b);
    });
    arrows(el, pick);
    set(value);
    return { set };
  }

  /**
   * Who plays each side, with the same rows, words and look as the MinnieMax control bar,
   * so a game played here reads like the MinnieMax apps: "P1", Manual (a person plays that
   * side), then Low, Mid and High under an "AI" label, and an orb that turns while it thinks.
   *   HLGames.seats(el, {
   *     sides: [{ name: "P1" }, { name: "P2" }],          // P1 moves first
   *     levels: [{ id: "low", name: "Low" }, …],          // optional: these three are the default
   *     value: ["manual", "medium"],                      // "manual" or a level id, per side
   *     onPick(side, id) {}
   *   })
   * Returns { set(values), thinking(side) }: thinking(-1) stops every orb.
   */
  const EFFORTS = [{ id: "low", name: "Low" }, { id: "medium", name: "Mid" }, { id: "high", name: "High" }];
  function seats(el, { sides, levels = EFFORTS, manual = "Manual", label = "AI", value, onPick }) {
    el.classList.add("hl-seats");
    el.innerHTML = sides.map((s, i) => `
      <div class="hl-seat" role="radiogroup" aria-label="${esc(s.name)}, player ${i + 1}${i === 0 ? ", who moves first" : ""}">
        <span class="hl-seat__who" aria-hidden="true">${esc(s.name)}</span>
        <div class="hl-segmented hl-seat__manual"><button type="button" role="radio" data-side="${i}" data-id="manual">${esc(manual)}</button></div>
        <div class="hl-seat__levels"><span class="hl-seat__label" aria-hidden="true">${esc(label)}</span>
          <div class="hl-segmented">${levels.map((l) => `<button type="button" role="radio" data-side="${i}" data-id="${esc(l.id)}" aria-label="${esc(label)}, ${esc(l.name)}">${esc(l.name)}</button>`).join("")}</div>
        </div>
        <span class="hl-orb" aria-hidden="true"></span>
      </div>`).join("");
    const rows = [...el.querySelectorAll(".hl-seat")];
    const set = (values) => rows.forEach((row, i) => row.querySelectorAll('[role="radio"]').forEach((b) => {
      const on = b.dataset.id === String(values[i]);
      b.setAttribute("aria-checked", on);
      b.tabIndex = on ? 0 : -1;
    }));
    const pick = (b) => {
      const side = +b.dataset.side;
      const row = rows[side];
      row.querySelectorAll('[role="radio"]').forEach((x) => {
        x.setAttribute("aria-checked", x === b);
        x.tabIndex = x === b ? 0 : -1;
      });
      if (onPick) onPick(side, b.dataset.id);
    };
    el.addEventListener("click", (e) => {
      const b = e.target.closest('[role="radio"]');
      if (b && !b.disabled) pick(b);
    });
    rows.forEach((row) => arrows(row, pick));
    set(value);
    const thinking = (side) => rows.forEach((row, i) => row.querySelector(".hl-orb").classList.toggle("is-active", i === side));
    return { set, thinking };
  }

  /**
   * Ask for a second tap before `onConfirm`, but only while `when()` says there's
   * something to lose (a game under way). The button reads `again` in the danger
   * color until it's tapped again, or for `ms`, then goes back to how it was.
   * `again` may be a function, for words that depend on the moment ("2 orders unused").
   *   HLGames.confirm(button, { again: "Tap again to start over", when: () => moved, onConfirm() {} })
   * Returns { reset() } to put the button back at once.
   */
  function confirm(button, { again = "Tap again to be sure", ms = 4000, when = () => true, onConfirm }) {
    let timer = null;
    let label = null;
    const reset = () => {
      if (timer === null) return;
      clearTimeout(timer);
      timer = null;
      button.classList.remove("hl-confirming");
      button.innerHTML = label;
    };
    button.addEventListener("click", () => {
      if (timer !== null) {
        reset();
        onConfirm();
        return;
      }
      if (!when()) {
        onConfirm();
        return;
      }
      label = button.innerHTML;
      button.classList.add("hl-confirming");
      button.textContent = typeof again === "function" ? again() : again;
      timer = setTimeout(reset, ms);
    });
    button.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== button) reset(); }, 0));
    return { reset };
  }

  /**
   * Fly a dot from square `from` to square `to` over `layer` (a positioned box
   * that holds the board), with `text` on it, in the color `dot` (a CSS color
   * or var()). Resolves when it lands, at once for ms = 0 or reduced motion.
   */
  function fly(layer, from, to, { text = "", dot = "", ms = 300 } = {}) {
    if (!ms || calm() || !layer || !from || !to || !from.isConnected) return Promise.resolve();
    const box = layer.getBoundingClientRect();
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    const size = Math.round(Math.min(a.width, a.height) * 0.62);
    // The layer may sit inside a zoomed column: positions are measured on screen, so scale them back.
    const zoom = box.width / (layer.offsetWidth || box.width) || 1;
    const el = document.createElement("div");
    el.className = "hl-flyer";
    el.textContent = text;
    if (dot) el.style.setProperty("--hl-dot", dot);
    const at = (r) => [(r.left - box.left + r.width / 2) / zoom - size / 2, (r.top - box.top + r.height / 2) / zoom - size / 2];
    const [x0, y0] = at(a);
    const [x1, y1] = at(b);
    Object.assign(el.style, { left: x0 + "px", top: y0 + "px", width: size + "px", height: size + "px" });
    layer.appendChild(el);
    return new Promise((resolve) => {
      let landed = false;
      const done = () => {
        if (landed) return;
        landed = true;
        el.remove();
        resolve();
      };
      // A page in the background may hold animations back: land on time anyway.
      setTimeout(done, ms + 80);
      if (!el.animate) { done(); return; }
      const dx = x1 - x0;
      const dy = y1 - y0;
      const anim = el.animate([
        { transform: "translate(0, 0) scale(0.8)" },
        { transform: `translate(${dx / 2}px, ${dy / 2 - size / 3}px) scale(1.1)`, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) scale(1)` },
      ], { duration: ms, easing: "cubic-bezier(0.4, 0, 0.3, 1)" });
      anim.onfinish = done;
      anim.oncancel = done;
    });
  }

  root.HLGames = { SPEEDS, calm, choice, seats, confirm, fly };
})(typeof globalThis !== "undefined" ? globalThis : this);
