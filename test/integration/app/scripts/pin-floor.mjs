// Pin the whole @strapi family at the peer floor, so `integration-floor` tests Strapi at that
// version and not a mix.
//
//   node scripts/pin-floor.mjs 5.61.0
//
// Pinning only @strapi/strapi leaves npm to hoist @strapi/admin and @strapi/utils at the newest
// version and nest the floor's copies: Strapi's error middleware then compares ApplicationError
// against the wrong class, and every provider 400 becomes a 500. So this writes an `overrides`
// entry at the floor for every @strapi package at major 5 that the committed lockfile holds
// (design-system, icons and ui-primitives are versioned apart, at 2.x, and stay out), sets the two
// direct dependencies to the floor, and removes the lockfile so npm resolves fresh.
import { readFileSync, rmSync, writeFileSync } from "node:fs";

const floor = process.argv[2];
if (!/^5\.\d+\.\d+$/.test(floor ?? "")) {
  console.error("usage: node scripts/pin-floor.mjs <5.x.y>");
  process.exit(2);
}

const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
const names = new Set();
for (const [path, entry] of Object.entries(lock.packages)) {
  const match = /(?:^|\/)node_modules\/(@strapi\/[^/]+)$/.exec(path);
  if (match && String(entry.version).startsWith("5.")) {
    names.add(match[1]);
  }
}

const manifest = JSON.parse(readFileSync("package.json", "utf8"));
manifest.dependencies["@strapi/strapi"] = floor;
manifest.dependencies["@strapi/plugin-users-permissions"] = floor;
manifest.overrides = Object.fromEntries([...names].sort().map((name) => [name, floor]));
// An override of a direct dependency must equal its spec.
for (const direct of ["@strapi/strapi", "@strapi/plugin-users-permissions"]) {
  manifest.overrides[direct] = floor;
}
writeFileSync("package.json", `${JSON.stringify(manifest, null, 2)}\n`);
rmSync("package-lock.json");
console.log(`pinned ${Object.keys(manifest.overrides).length} @strapi packages at ${floor}`);
