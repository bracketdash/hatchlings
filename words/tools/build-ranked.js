/* Make words/data/ranked.js from a word-frequency list such as en_50k.txt from
 * https://github.com/hermitdave/FrequencyWords (content CC BY-SA 4.0):
 *
 *   node words/tools/build-ranked.js path/to/en_50k.txt
 *
 * Each line is "word count", most used first. The output keeps that order,
 * leaving out stray letters and pieces of split contractions.
 */
const fs = require("fs");
const path = require("path");

const source = process.argv[2];
if (!source) {
  console.error("Usage: node words/tools/build-ranked.js en_50k.txt");
  process.exit(1);
}
const SKIP = new Set(["s", "t", "m", "d", "ll", "re", "ve", "don", "didn", "doesn", "isn", "wasn", "aren", "weren",
  "couldn", "wouldn", "shouldn", "hasn", "haven", "hadn", "ain", "mustn", "needn"]);
const seen = new Set();
const words = [];
for (const line of fs.readFileSync(source, "utf-8").split(/\r?\n/)) {
  const w = line.split(" ")[0];
  if (!/^[a-z]+$/.test(w) || SKIP.has(w) || seen.has(w)) continue;
  if (w.length === 1 && !"aio".includes(w)) continue;
  seen.add(w);
  words.push(w);
}
const out = "/* Most used English words, most used first. From hermitdave/FrequencyWords (en_50k, CC BY-SA 4.0). */\n" +
  '(globalThis.HLWordData = globalThis.HLWordData || {}).ranked = "' + words.join(" ") + '";\n';
fs.writeFileSync(path.join(__dirname, "..", "data", "ranked.js"), out);
console.log(`ranked.js: ${words.length} words, ${Math.round(out.length / 1024)} KB`);
