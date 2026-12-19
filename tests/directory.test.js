// Keeps the directory page (index.html) in step with the apps. Run with: node tests/directory.test.js (or npm test).
//
// Everything is a tile in one grid: every Hatchlings app, the games in their own
// repositories, and the libraries (MinnieMax and the design systems). Checks, without a browser:
//   - every folder in apps/ has exactly one tile; every other tile is tagged games or
//     libraries and links to its site (or, for this repo's design system, its page);
//   - every tile has at least one tag, and every tag is in TAGS in search.js (so it has a chip);
//   - every tag in TAGS has at least one app, a label and a hint;
//   - the tiles are in alphabetical order by name;
//   - every thumbnail exists: a light and a dark one, or one image for a tile that
//     only has one look (the dark-only games and Hatch Games design system);
//   - the old category sections, MinnieMax card and Originalish Games section are gone.
// Set HL_INDEX to check another copy of the page (this is how the test was checked
// against broken pages).
const fs = require("fs");
const path = require("path");
const { check, eq, section, done } = require("./check.js").suite();

const ROOT = path.join(__dirname, "..");
const html = fs.readFileSync(process.env.HL_INDEX || path.join(ROOT, "index.html"), "utf8");
const { TAGS } = require("../search.js");
const exists = (p) => fs.existsSync(path.join(ROOT, p));

// The grid: from <div class="hl-apps" id="apps"> to its closing tag (tiles hold no divs).
const OPEN = '<div class="hl-apps" id="apps">';
const start = html.indexOf(OPEN);
const end = html.indexOf("</div>", start);
check("the page has one grid with id apps", start > -1 && html.indexOf('id="apps"', start + OPEN.length) === -1);

const attr = (tag, name) => (tag.match(new RegExp(`\\s${name}="([^"]*)"`)) || [])[1];
const tilesIn = (part) => [...part.matchAll(/(<a class="hl-app"[^>]*>)([\s\S]*?)<\/a>/g)].map(([, open, body]) => ({
  href: attr(open, "href") || "",
  tags: attr(open, "data-tags"),
  keywords: attr(open, "data-keywords"),
  name: ((body.match(/<span>([^<]*)<\/span>/) || [])[1] || "").trim(),
  light: (body.match(/<img class="thumb-light" src="([^"]+)"/) || [])[1],
  dark: (body.match(/<img class="thumb-dark" src="([^"]+)"/) || [])[1],
  images: [...body.matchAll(/<img[^>]* src="([^"]+)"/g)].map((m) => m[1]),
}));
const tiles = tilesIn(html.slice(start, end));
const folderOf = (t) => (t.href.match(/^apps\/([^/]+)\/index\.html$/) || [])[1];

section("Tiles and folders", () => {
  const folders = fs.readdirSync(path.join(ROOT, "apps")).filter((d) => exists(`apps/${d}/index.html`)).sort();
  for (const dir of folders) {
    const n = tiles.filter((t) => folderOf(t) === dir).length;
    check(`apps/${dir} has exactly one tile`, n === 1, `${n} tiles`);
  }
  for (const t of tiles.filter((t) => t.href.startsWith("apps/"))) {
    check(`${t.name} links to a folder in apps/`, !!folderOf(t) && folders.includes(folderOf(t)), t.href);
  }
  for (const t of tiles.filter((t) => !t.href.startsWith("apps/"))) {
    check(`${t.name}, not a Hatchlings app, is tagged games or libraries`, (t.tags || "").split(" ").some((id) => id === "games" || id === "libraries"), t.tags);
    check(`${t.name} links to its site or a page here`, /^https:\/\/[^"\s]+$/.test(t.href) || exists(t.href), t.href);
  }
});

section("Tags", () => {
  const ids = TAGS.map((t) => t.id);
  eq("tag ids are all different", ids.length, new Set(ids).size);
  for (const t of TAGS) {
    check(`tag ${t.id} is lowercase letters and dashes`, /^[a-z]+(-[a-z]+)*$/.test(t.id));
    check(`tag ${t.id} has a label and a hint`, !!t.label && !!t.hint);
  }
  for (const t of tiles) {
    const tags = (t.tags || "").split(" ").filter(Boolean);
    check(`${t.name} has at least one tag`, tags.length > 0);
    check(`${t.name}'s tags are all in TAGS (search.js)`, tags.every((id) => ids.includes(id)), t.tags);
    check(`${t.name} names each tag once`, tags.length === new Set(tags).size, t.tags);
  }
  for (const id of ids) {
    const n = tiles.filter((t) => (t.tags || "").split(" ").includes(id)).length;
    check(`tag ${id} has at least one app`, n > 0);
  }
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
    if (t.images.length === 1 && !t.light && !t.dark) {
      // One look: a single plain <img>, shown in both themes.
      check(`${t.name}'s thumbnail exists`, exists(t.images[0]), t.images[0]);
      continue;
    }
    check(`${t.name} has a light and a dark thumbnail, and nothing else`, t.images.length === 2, t.images);
    check(`${t.name} has a light thumbnail that exists`, !!t.light && exists(t.light), t.light);
    check(`${t.name} has a dark thumbnail that exists`, !!t.dark && exists(t.dark), t.dark);
    check(`${t.name}'s dark thumbnail is its light one plus -dark`, !!t.light && t.dark === t.light.replace(/\.png$/, "-dark.png"), t.dark);
  }
});

section("Everything is a tile", () => {
  check("no category sections or their toggles", !/class="category|category-toggle/.test(html));
  check("no MinnieMax card", !html.includes("minniemax-ad"));
  check("no Originalish Games section", !html.includes('id="elsewhere"'));
  eq("every tile is in the one grid", tilesIn(html).length, tiles.length);
});

done(`${tiles.length} tiles, ${TAGS.length} tags`);
