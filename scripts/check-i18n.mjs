import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const langFile = path.join(root, "src", "context", "LanguageContext.jsx");
const source = fs.readFileSync(langFile, "utf8");

// Slice out the `translations` object literal and evaluate it.
const startMarker = "const translations = {";
const start = source.indexOf(startMarker);
if (start === -1) throw new Error("translations object not found");

let i = source.indexOf("{", start);
let depth = 0;
let end = -1;
for (; i < source.length; i += 1) {
  const ch = source[i];
  if (ch === "{") depth += 1;
  else if (ch === "}") {
    depth -= 1;
    if (depth === 0) {
      end = i;
      break;
    }
  }
}
const translations = eval(`(${source.slice(start + "const translations = ".length, end + 1)})`);

function hasKey(key) {
  return ["ar", "en", "fr"].every((lang) => {
    const value = key
      .split(".")
      .reduce((acc, part) => (acc == null ? acc : acc[part]), translations[lang]);
    return typeof value === "string" && value.length > 0;
  });
}

// Gather every `venues.*` literal referenced anywhere in src/.
const used = new Set();
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
      continue;
    }
    if (!/\.(jsx?|tsx?)$/.test(entry.name)) continue;
    const text = fs.readFileSync(full, "utf8");
    for (const match of text.matchAll(/["'`]((?:venues|common)\.[A-Za-z0-9_.]+)["'`]/g)) {
      used.add(match[1]);
    }
  }
}
walk(path.join(root, "src"));

// Expand the dynamic template keys used by the venues pages.
const dynamic = [];
for (const type of ["cafes", "restaurants", "sportswear"]) {
  dynamic.push(`venues.types.${type}`, `venues.typeDesc.${type}`);
}
for (const day of ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"]) {
  dynamic.push(`venues.days.${day}`);
}
for (const value of ["auto", "open", "closed"]) {
  dynamic.push(`venues.admin.override.${value}`);
}
dynamic.forEach((key) => used.add(key));

const missing = [...used].filter((key) => !hasKey(key)).sort();
const venueKeys = [...used].filter((key) => key.startsWith("venues.")).sort();

console.log(`checked ${used.size} keys (${venueKeys.length} venues.*)`);
if (missing.length) {
  console.log("MISSING:");
  missing.forEach((k) => console.log("  -", k));
  process.exit(1);
}
console.log("all keys present in ar / en / fr ✓");
