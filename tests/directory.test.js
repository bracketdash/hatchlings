// Keeps the directory page (index.html) in step with the apps. Run with: npm test (or node tests/directory.test.js).
//
// Every app lives in its own repository and GitHub Pages site; this page is one grid of
// tiles linking to them. Checks, without a browser:
//   - every tile links to an app's own site, https://bracketdash.github.io/<repo>/, and
//     no two tiles link to the same one;
//   - every tile has at least one tag, and every tag is in TAGS in search.js (so it has a chip);
//   - every tag in TAGS has at least one app and a label, and tiles name theirs in that order;
//   - every MinnieMax game is tagged watchable, since MinnieMax can play both sides;
//   - the Trainers are the games whose best move always shows, by name and by tag;
//   - Helpers and Trainers go by the last word of the name, and so do Solvers, except
//     that a game to play can be one too;
//   - the page has the And / Or switch;
//   - the tiles are in alphabetical order by name;
//   - every tile has a light and a dark thumbnail, and both exist;
//   - the Built with plugs link to Playset, MinnieMax and AnnaGram, their logos exist, and
//     plugs.css, which the apps load too, is there;
//   - nothing links into the old shared folders (apps/, design/, logic/, words/).
// Set HL_INDEX to check another copy of the page.
const fs = require("fs");
const path = require("path");
const { check, eq, section, done } = require("./check.js").suite();

const ROOT = path.join(__dirname, "..");
const html = fs.readFileSync(process.env.HL_INDEX || path.join(ROOT, "index.html"), "utf8");
const { TAGS } = require("../search.js");
const exists = (p) => fs.existsSync(path.join(ROOT, p));

// The grid: from <div class="apps" id="apps"> to its closing tag (tiles hold no divs).
const OPEN = '<div class="apps" id="apps">';
const start = html.indexOf(OPEN);
const end = html.indexOf("</div>", start);
check("the page has one grid with id apps", start > -1 && html.indexOf('id="apps"', start + OPEN.length) === -1);

const attr = (tag, name) => (tag.match(new RegExp(`\\s${name}="([^"]*)"`)) || [])[1];
const tilesIn = (part) => [...part.matchAll(/(<a class="tile"[^>]*>)([\s\S]*?)<\/a>/g)].map(([, open, body]) => ({
  href: attr(open, "href") || "",
  tags: attr(open, "data-tags"),
  keywords: attr(open, "data-keywords"),
  name: ((body.match(/<span>([^<]*)<\/span>/) || [])[1] || "").trim(),
  light: (body.match(/<img class="thumb-light" src="([^"]+)"/) || [])[1],
  dark: (body.match(/<img class="thumb-dark" src="([^"]+)"/) || [])[1],
  images: [...body.matchAll(/<img[^>]* src="([^"]+)"/g)].map((m) => m[1]),
}));
const tiles = tilesIn(html.slice(start, end));

section("Links", () => {
  for (const t of tiles) {
    check(`${t.name} links to its own site`, /^https:\/\/bracketdash\.github\.io\/[a-z0-9-]+\/$/.test(t.href), t.href);
  }
  const hrefs = tiles.map((t) => t.href);
  eq("no two tiles link to the same app", hrefs.length, new Set(hrefs).size);
  check("no MinnieMax tile", !hrefs.some((h) => h.includes("/minnie-max/")));
  check("nothing links into the old shared folders", !/(href|src)="(\.\.\/)*(apps|design|logic|words)\//.test(html));
});

section("Built with", () => {
  const plugs = [...html.matchAll(/<a class="plug" href="([^"]+)">\s*<img src="([^"]+)"/g)];
  eq("there are three plugs", plugs.length, 3);
  check("the page loads plugs.css, as the apps do", exists("plugs.css") && html.includes('<link rel="stylesheet" href="plugs.css" />'));
  check("one plug links to Playset", plugs.some(([, href]) => href === "https://bracketdash.github.io/playset/"));
  check("one plug links to MinnieMax", plugs.some(([, href]) => href === "https://bracketdash.github.io/minnie-max/"));
  check("one plug links to AnnaGram", plugs.some(([, href]) => href === "https://bracketdash.github.io/anna-gram/"));
  for (const [, href, src] of plugs) check(`the logo for ${href} exists`, exists(src), src);
});

section("Tags", () => {
  const ids = TAGS.map((t) => t.id);
  eq("tag ids are all different", ids.length, new Set(ids).size);
  for (const t of TAGS) {
    check(`tag ${t.id} is lowercase letters and dashes`, /^[a-z]+(-[a-z]+)*$/.test(t.id));
    check(`tag ${t.id} has a label`, !!t.label);
  }
  for (const t of tiles) {
    const tags = (t.tags || "").split(" ").filter(Boolean);
    check(`${t.name} has at least one tag`, tags.length > 0);
    check(`${t.name}'s tags are all in TAGS (search.js)`, tags.every((id) => ids.includes(id)), t.tags);
    eq(`${t.name} names its tags in the order of TAGS`, tags, ids.filter((id) => tags.includes(id)));
    check(`${t.name} is watchable if MinnieMax plays it`, !tags.includes("minniemax") || tags.includes("watchable"), t.tags);
    check(`${t.name} names each tag once`, tags.length === new Set(tags).size, t.tags);
  }
  for (const id of ids) {
    const n = tiles.filter((t) => (t.tags || "").split(" ").includes(id)).length;
    check(`tag ${id} has at least one app`, n > 0);
  }
});

// Library tags can be checked against the apps, when their folders are here beside this one.
section("Library tags", () => {
  for (const [id, needle] of [["minniemax", "npm/minnie-max"], ["annagram", "npm/anna-gram"]]) {
    for (const t of tiles) {
      const page = path.join(ROOT, "..", t.href.split("/").at(-2), "index.html");
      if (!fs.existsSync(page)) continue;
      eq(`${t.name} is tagged ${id} only if it loads it`, t.tags.split(" ").includes(id), fs.readFileSync(page, "utf8").includes(needle));
    }
  }
});

// A Trainer always shows the best move, so it's never tagged as a game to play without help.
section("Trainers", () => {
  for (const t of tiles) {
    const tags = t.tags.split(" "), trainer = tags.includes("trainers");
    eq(`${t.name} is named Trainer only if it's tagged so`, / Trainer$/.test(t.name), trainer);
    if (trainer) check(`${t.name} isn't tagged as a full game or a Helper too`, !tags.includes("full") && !tags.includes("helpers"), t.tags);
    const app = path.join(ROOT, "..", t.href.split("/").at(-2), "app.js");
    if (fs.existsSync(app)) eq(`${t.name} is a Trainer only if its best move always shows`, trainer, fs.readFileSync(app, "utf8").includes("forceHighlight:"));
  }
});

// The last word of a name and these tags always go together.
// A plain game name can have Solvers too: Sudoku is a game to play, and solves one you put in.
const KINDS = { Solver: "solvers", Helper: "helpers", Trainer: "trainers" };
// These have a plain name but aren't games, so they can't be full games.
const NOT_GAMES = ["Under Pressure"];
section("Names and tags", () => {
  for (const t of tiles) {
    const kind = KINDS[t.name.split(" ").at(-1)];
    eq(`${t.name}'s tags go with its name`, t.tags.split(" ").filter((id) => Object.values(KINDS).includes(id)), kind ? [kind] : t.tags.includes("solvers") ? ["solvers"] : []);
    const tags = t.tags.split(" "), full = tags.includes("full");
    eq(`${t.name} has just the game's name only if it's a full game`, !kind && !NOT_GAMES.includes(t.name), full);
    check(`${t.name} is playable if it's a full game or a Trainer`, !(full || kind === "trainers") || tags.includes("playable"), t.tags);
  }
});

section("And / Or", () => {
  eq("the switch has both", [...html.matchAll(/role="radio" data-match="(\w+)"/g)].map((m) => m[1]), ["and", "or"]);
});

section("Order", () => {
  const names = tiles.map((t) => t.name);
  const order = [...names].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
  const wrong = names.findIndex((n, i) => n !== order[i]);
  check("tiles are in alphabetical order", wrong === -1, wrong === -1 ? "" : `${names[wrong]} should come after ${order[wrong]}`);
});

section("Tile contents", () => {
  for (const t of tiles) {
    check(`${t.href} has a name`, !!t.name);
    check(`${t.name} has search words in data-keywords`, !!t.keywords);
    check(`${t.name} has a light and a dark thumbnail, and nothing else`, t.images.length === 2, t.images);
    check(`${t.name} has a light thumbnail that exists`, !!t.light && exists(t.light), t.light);
    check(`${t.name} has a dark thumbnail that exists`, !!t.dark && exists(t.dark), t.dark);
    check(`${t.name}'s dark thumbnail is its light one plus -dark`, !!t.light && t.dark === t.light.replace(/\.png$/, "-dark.png"), t.dark);
  }
  eq("every tile is in the one grid", tilesIn(html).length, tiles.length);
});

done(`${tiles.length} tiles, ${TAGS.length} tags`);
