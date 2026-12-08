"use strict";

/* End-to-end tests: drive the real page in an iframe. The saved puzzle is put back afterwards. */
(async () => {
  const frame = document.getElementById("app");
  const out = document.getElementById("results");
  const summary = document.getElementById("summary");
  const KEY = "cryptogramhelper";
  const backup = localStorage.getItem(KEY);
  await Promise.all(["../index.html", "../app.js", "../cryptogram.js", "../words.js", "../styles.css"]
    .map((u) => fetch(u, { cache: "reload" })));
  let win, doc, passed = 0, failed = 0;
  const failures = [];

  function check(name, cond, detail = "") {
    const li = document.createElement("li");
    li.className = cond ? "pass" : "fail";
    li.textContent = (cond ? "✓ " : "✗ ") + name + (cond || !detail ? "" : ` (${detail})`);
    out.appendChild(li);
    if (cond) passed++;
    else { failed++; failures.push(name + (detail ? ` (${detail})` : "")); }
  }
  const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  async function section(name, fn) {
    const h = document.createElement("li");
    h.style.listStyle = "none";
    h.style.marginTop = "8px";
    h.innerHTML = `<b>${name}</b>`;
    out.appendChild(h);
    try { await fn(); } catch (err) { check(`${name}: no errors`, false, err.message); console.error(err); }
  }
  const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

  /** Load the page with a saved puzzle (an object, raw text, or null for none) and wait for the words. */
  async function load(saved) {
    if (saved === null) localStorage.removeItem(KEY);
    else if (typeof saved === "string") localStorage.setItem(KEY, saved);
    else if (saved) localStorage.setItem(KEY, JSON.stringify(saved));
    await new Promise((res) => { frame.onload = res; frame.src = "../index.html?t=" + Date.now(); });
    win = frame.contentWindow;
    doc = win.document;
    for (let i = 0; i < 500 && !(win.CryptogramApp && win.CryptogramApp.dict); i++) await tick(20);
  }
  /** Wait for a search to finish. */
  async function settle() {
    await tick(10);
    for (let i = 0; i < 1500 && win.CryptogramApp.solving; i++) await tick(20);
  }

  const $ = (s) => doc.querySelector(s);
  const $$ = (s) => [...doc.querySelectorAll(s)];
  const app = () => win.CryptogramApp;
  const C = () => win.Cryptogram;
  const click = (node) => node.dispatchEvent(new win.MouseEvent("click", { bubbles: true, cancelable: true }));
  const status = () => $("#status").textContent;
  const tiles = (c) => $$(`#board input.plain[data-c="${c}"]`);
  const shown = () => $$("#board input.plain").map((i) => i.value || "_").join("");
  /** Type into a box the way a keyboard would. */
  function type(input, text) {
    input.focus();
    input.value = text;
    input.dispatchEvent(new win.Event("input", { bubbles: true }));
  }
  function key(input, k) {
    input.dispatchEvent(new win.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
  }
  function setText(text) {
    const t = $("#puzzle");
    t.value = text;
    t.dispatchEvent(new win.Event("input", { bubbles: true }));
  }
  /** An example puzzle from a known saying, with its key. */
  function example(text, seed = 1) {
    let s = seed;
    const key = C().randomKey(() => ((s = (s * 16807) % 2147483647) / 2147483647));
    app().setPuzzle(C().encrypt(text, key).toUpperCase(), key);
    return key;
  }
  const cipherOf = (key, p) => C().ALPHABET[key.indexOf(p)];

  await section("A fresh page", async () => {
    await load(null);
    check("the word lists load", !!app().dict);
    eq("asks for a puzzle", status(), "Type or paste a puzzle above, or tap New example.");
    check("Solve waits for a puzzle", $("#solve").disabled);
    check("Hint waits for a puzzle", $("#hint").disabled);
    check("Check is only for examples", $("#check").hidden);
    eq("no tiles", $$("#board .tile").length, 0);
    check("letters may not stand for themselves by default", !$("#allow-self").checked);
  });

  await section("Typing a puzzle", async () => {
    setText("Qeb, hrfz!");
    eq("a box over every letter", $$("#board input.plain").length, 7);
    eq("punctuation is shown as it is", $$("#board .tile.punct").map((t) => t.textContent), [",", "!"]);
    eq("cipher letters in capitals", $$("#board .tile .cipher").map((c) => c.textContent).join(""), "QEBHRFZ");
    eq("two words", $$("#board .word").length, 2);
    eq("counts", status(), "0 of 7 letters filled in.");
    check("Solve is ready", !$("#solve").disabled);
    const cells = $$("#key .key-cell");
    eq("the key lists A-Z", cells.length, 26);
    eq("letters in the puzzle can be typed in the key", $$("#key input.plain").length, 7);
    eq("with their counts", cells[16].querySelector(".count").textContent, "1");
  });

  await section("Filling in letters", async () => {
    setText("XLMW MW E XIWX");
    const box = tiles("X")[0];
    type(box, "t");
    eq("every X becomes T", tiles("X").map((i) => i.value), ["T", "T", "T"]);
    check("the key shows it too", $('#key input.plain[data-c="X"]').value === "T");
    check("moves on to the next empty box", doc.activeElement === tiles("L")[0]);
    type(doc.activeElement, "H");
    eq("capitals work too", app().state.guesses.L, "h");
    check("your letters are not the solver's colour", !tiles("X")[0].classList.contains("solver"));
    type($('#key input.plain[data-c="M"]'), "i");
    eq("typing in the key fills the board", tiles("M").map((i) => i.value), ["I", "I"]);
    type(tiles("M")[0], "IS");
    eq("typing over a letter keeps the newest", app().state.guesses.M, "s");
    type(tiles("M")[0], "");
    eq("deleting clears it everywhere", tiles("M").map((i) => i.value), ["", ""]);
    eq("count follows", status(), "2 of 6 letters filled in.");
    type(tiles("M")[0], "1");
    eq("only letters count", app().state.guesses.M, undefined);
    const boxes = $$("#board input.plain");
    boxes[2].focus();
    key(boxes[2], "ArrowRight");
    check("right arrow moves on", doc.activeElement === boxes[3]);
    key(boxes[3], "ArrowLeft");
    check("left arrow moves back", doc.activeElement === boxes[2]);
    key(boxes[2], "Backspace");
    check("backspace in an empty box moves back", doc.activeElement === boxes[1]);
  });

  await section("The rules", async () => {
    setText("XLMW MW E XIWX");
    type(tiles("X")[0], "e");
    type(tiles("E")[0], "e");
    check("two letters as E are marked", tiles("X")[0].classList.contains("clash") && tiles("E")[0].classList.contains("clash"));
    check("and explained", /can't stand for the same letter: E/.test(status()));
    check("in red", $("#status").classList.contains("warn"));
    click($("#solve"));
    eq("Solve asks to fix them first", status(), "Fix the letters marked in red first.");
    type(tiles("E")[0], "");
    type(tiles("W")[0], "w");
    check("a letter standing for itself is marked", tiles("W")[0].classList.contains("self"));
    check("and explained", /no letter stands for itself: W/.test(status()));
    click($("#allow-self"));
    check("unless that's allowed", !tiles("W")[0].classList.contains("self") && !/itself/.test(status()));
    click($("#allow-self"));
    check("and back", tiles("W")[0].classList.contains("self"));
    click($("#clear-letters"));
    eq("Clear letters empties every box", shown(), "___________");
  });

  await section("Solving", async () => {
    await load(null);
    const k = example("It was the best of times, it was the worst of times. — Charles Dickens");
    check("Check shows for an example", !$("#check").hidden);
    click($("#solve"));
    check("Solve becomes Stop while it thinks", $("#solve").textContent === "Stop" || !app().solving);
    await settle();
    eq("solved", C().decode(app().state.text, C().keyFrom(Object.fromEntries(
      Object.keys(app().state.solved).map((c) => [c, app().state.solved[c]])))), "it was the best of times, it was the worst of times. — charles dickens");
    eq("and says so", status(), "Solved!");
    check("solver letters are marked as the solver's", tiles(cipherOf(k, "t"))[0].classList.contains("solver"));
    check("Hint has nothing left to give", $("#hint").disabled);
    eq("button is Solve again", $("#solve").textContent, "Solve");
    check("every answer follows the rules", app().answers.every((a) => C().clashes(a.key).size === 0 && C().selfMapped(a.key).length === 0));
  });

  await section("A partly solved puzzle", async () => {
    await load(null);
    const k = example("Where there is a will, there is a way.", 5);
    type(tiles(cipherOf(k, "s"))[0], "s");
    type(tiles(cipherOf(k, "y"))[0], "y");
    click($("#solve"));
    await settle();
    eq("solves round the letters typed in", status(), "Solved!");
    check("typed letters stay yours", !tiles(cipherOf(k, "s"))[0].classList.contains("solver"));
    check("the rest are the solver's", tiles(cipherOf(k, "w"))[0].classList.contains("solver"));
    type(tiles(cipherOf(k, "w"))[0], "q");
    check("typing over a solver letter makes it yours", app().state.guesses[cipherOf(k, "w")] === "q" &&
      !tiles(cipherOf(k, "w"))[0].classList.contains("solver"));
    eq("and the answers are dropped", app().answers.length, 0);
  });

  await section("More than one answer", async () => {
    await load(null);
    example("Fortune favors the bold.", 3);
    click($("#solve"));
    await settle();
    const n = app().answers.length;
    check("a short saying has a few answers", n > 1, n);
    check("they can be stepped through", !$("#answers").hidden);
    check("labelled", /^Answer 1 of \d+ \(likeliest\)/.test($("#answer-label").textContent), $("#answer-label").textContent);
    const first = shown();
    click($("#next"));
    check("next shows another", shown() !== first && /^Answer 2 of/.test($("#answer-label").textContent));
    click($("#prev"));
    eq("and back", shown(), first);
    click($("#prev"));
    check("going back from the first wraps round", new RegExp("^Answer " + n + " of").test($("#answer-label").textContent));
  });

  await section("Hints and checking", async () => {
    await load(null);
    const k = example("The best way out is always through. — Robert Frost", 9);
    click($("#hint"));
    const counts = C().letterCounts(app().state.text);
    const top = C().ALPHABET[counts.indexOf(Math.max(...counts))];
    eq("a hint gives the most used letter", app().state.guesses[top], k[C().ALPHABET.indexOf(top)]);
    check("and says which", /^Hint: [A-Z] stands for [A-Z]\.$/.test(status()), status());
    const t = cipherOf(k, "h");
    const wrongLetter = "abcdefghijklmnopqrstuvwxyz".split("").find((p) => p !== "h" && p !== t.toLowerCase() &&
      !Object.values(app().state.guesses).includes(p));
    type(tiles(t)[0], wrongLetter);
    click($("#check"));
    check("Check marks a wrong letter", tiles(t)[0].classList.contains("wrong"));
    eq("and counts them", status(), "1 letter is wrong.");
    type(tiles(t)[0], "h");
    check("fixing it clears the mark", !tiles(t)[0].classList.contains("wrong"));
    click($("#check"));
    eq("no wrong letters", status(), "So far so good: no wrong letters.");
    type(tiles(t)[0], wrongLetter);
    click($("#hint"));
    eq("a hint fixes a wrong letter first if it's the most used", app().state.guesses[t] === "h" || app().state.guesses[top] === k[C().ALPHABET.indexOf(top)], true);
  });

  await section("Hints on your own puzzle", async () => {
    await load(null);
    setText(C().encrypt("Actions speak louder than words. A journey of a thousand miles begins with a single step.", C().randomKey()));
    check("no Check without a known answer", $("#check").hidden);
    click($("#hint"));
    await settle();
    eq("a hint fills in one letter, from the solver", Object.keys(app().state.guesses).length, 1);
    check("and says which", /^Hint: /.test(status()), status());
    eq("the rest stay empty", Object.keys(app().state.solved).length, 0);
  });

  await section("Changing the puzzle", async () => {
    await load(null);
    example("Look before you leap.");
    setText(app().state.text + " X");
    check("editing an example forgets its answer", $("#check").hidden && !app().state.answerKey);
    click($("#clear-puzzle"));
    eq("Clear empties the puzzle", [$("#puzzle").value, $$("#board .tile").length], ["", 0]);
  });

  await section("New examples", async () => {
    await load(null);
    $("#length").value = "short";
    click($("#example"));
    const a = app().state.text;
    check("a short example", a.replace(/[^A-Z]/g, "").length <= 40 && a.length > 0, a);
    check("with its answer known", /^[a-z]{26}$/.test(app().state.answerKey));
    check("no letter stands for itself", C().selfMapped(app().state.answerKey).length === 0);
    click($("#example"));
    check("another one", app().state.text !== a);
    $("#length").value = "long";
    click($("#example"));
    check("a long example", app().state.text.replace(/[^A-Z]/g, "").length >= 60, app().state.text);
    eq("examples start with no letters", Object.keys(app().state.guesses).length, 0);
  });

  await section("Stopping a search", async () => {
    await load(null);
    example("Genius is one percent inspiration and ninety-nine percent perspiration. — Thomas Edison", 4);
    click($("#solve"));
    click($("#solve"));
    await settle();
    check("Stop ends the search", !app().solving);
    eq("the button is Solve again", $("#solve").textContent, "Solve");
    app().limits.solveMs = 1;
    click($("#solve"));
    await settle();
    check("a search that runs out of time still answers", app().answers.length > 0 || /No answer/.test(status()));
    app().limits.solveMs = 12000;
  });

  await section("Saving", async () => {
    await load(null);
    setText("XLMW MW E XIWX");
    type(tiles("X")[0], "t");
    click($("#allow-self"));
    await load(undefined);
    eq("the puzzle is kept", $("#puzzle").value, "XLMW MW E XIWX");
    eq("and its letters", tiles("X")[0].value, "T");
    check("and the rules setting", $("#allow-self").checked);
    await load("not json");
    eq("an unreadable save starts fresh", $("#puzzle").value, "");
    await load({ text: 5, guesses: { X: "tt", y: "a", Q: "b" }, solved: [], answerKey: "short", allowSelf: "yes" });
    eq("a broken save keeps only what makes sense", [app().state.text, app().state.guesses, app().state.answerKey, app().state.allowSelf],
      ["", { Q: "b" }, "", false]);
  });

  await section("Phone layout", async () => {
    await load(null);
    example("It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife. — Jane Austen");
    $("#key-panel").open = true;
    frame.style.width = "375px";
    await tick(50);
    const over = $$(".container *").filter((el) => el.getBoundingClientRect().right > doc.documentElement.clientWidth + 0.5);
    eq("nothing spills past a 375px screen", over.map((el) => el.className || el.tagName), []);
    const sizes = $$("textarea, select, input.plain").map((el) => parseFloat(win.getComputedStyle(el).fontSize));
    check("text boxes use 16px or more, so phones don't zoom", sizes.every((s) => s >= 16), sizes.join(","));
    frame.style.width = "";
    click($("#clear-puzzle"));
  });

  if (backup === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, backup);
  summary.textContent = `${passed} passed, ${failed} failed`;
  summary.className = failed ? "fail" : "pass";
  window.testResults = { passed, failed, failures };
})();
