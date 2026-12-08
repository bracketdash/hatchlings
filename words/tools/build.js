/* Rebuild words/data/<name>.js from words/lists/<name>.txt (one word per line).

     node words/tools/build.js            every list
     node words/tools/build.js wordle     one list

   Each list is packed in the format words.js expects for it, unpacked again
   to check nothing was lost, and only then written. The ranked list has no
   .txt here; build it with build-ranked.js. */
const fs = require("fs");
const path = require("path");
const W = require("../words.js");

const LISTS = path.join(__dirname, "..", "lists");
const DATA = path.join(__dirname, "..", "data");

const names = process.argv.slice(2);
const todo = names.length ? names : fs.readdirSync(LISTS).filter((f) => f.endsWith(".txt")).map((f) => f.slice(0, -4));

let failed = false;
for (const name of todo) {
  const format = W.FORMATS[name];
  if (format !== "trie" && format !== "columns") {
    console.error(`${name}: not a list this tool builds (known: ${Object.keys(W.FORMATS).join(", ")})`);
    failed = true;
    continue;
  }
  const words = fs.readFileSync(path.join(LISTS, name + ".txt"), "utf-8").split(/\r?\n/).filter(Boolean);
  const packed = format === "trie" ? W.encodeTrie(words) : W.encodeColumns(words);
  const back = format === "trie" ? W.trieWords(packed) : W.decodeColumns(packed);
  if ([...back].sort().join(",") !== [...words].sort().join(",")) {
    console.error(`${name}: unpacking did not give the same words back; nothing written`);
    failed = true;
    continue;
  }
  const out = `/* Made by words/tools/build.js from words/lists/${name}.txt: ${words.length} words. */\n` +
    `(globalThis.HLWordData = globalThis.HLWordData || {}).${name} = "${packed}";\n`;
  fs.writeFileSync(path.join(DATA, name + ".js"), out);
  console.log(`${name}.js: ${words.length} words, ${Math.round(out.length / 1024)} KB`);
}
process.exitCode = failed ? 1 : 0;
