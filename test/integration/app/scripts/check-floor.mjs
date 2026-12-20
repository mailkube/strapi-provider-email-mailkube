// Fail unless the installed tree is the floor the job claims to test.
//
//   node scripts/check-floor.mjs 5.61.0 1.3.1
//
// Every @strapi package at major 5 anywhere in node_modules must read the Strapi floor, exactly one
// @strapi/utils may exist (two copies are the mixed tree that turns provider 400s into 500s), and
// @mailkube/mailkube-node must read the SDK floor.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const [strapiFloor, sdkFloor] = process.argv.slice(2);
if (!strapiFloor || !sdkFloor) {
  console.error("usage: node scripts/check-floor.mjs <strapi floor> <sdk floor>");
  process.exit(2);
}

/**
 * Every installed @strapi package, at any depth: the directory of each.
 * @param {string} nodeModules - A node_modules directory.
 * @param {string[]} found - The packages found so far.
 * @returns {string[]} The package directories.
 */
function strapiPackages(nodeModules, found = []) {
  for (const entry of readdirSync(nodeModules)) {
    const dirs = entry.startsWith("@")
      ? readdirSync(join(nodeModules, entry)).map((name) => join(nodeModules, entry, name))
      : [join(nodeModules, entry)];
    for (const dir of dirs) {
      if (entry === "@strapi") found.push(dir);
      if (existsSync(join(dir, "node_modules"))) strapiPackages(join(dir, "node_modules"), found);
    }
  }
  return found;
}

const problems = [];
const utils = [];
for (const dir of strapiPackages("node_modules")) {
  const manifestPath = join(dir, "package.json");
  if (!existsSync(manifestPath)) continue;
  const { version } = JSON.parse(readFileSync(manifestPath, "utf8"));
  if (!version.startsWith("5.")) continue;
  if (version !== strapiFloor) problems.push(`${manifestPath} reads ${version}`);
  if (dir.endsWith("/@strapi/utils")) utils.push(manifestPath);
}
if (utils.length !== 1)
  problems.push(`${utils.length} copies of @strapi/utils: ${utils.join(", ")}`);

const sdk = JSON.parse(readFileSync("node_modules/@mailkube/mailkube-node/package.json", "utf8"));
if (sdk.version !== sdkFloor) problems.push(`@mailkube/mailkube-node reads ${sdk.version}`);

if (problems.length > 0) {
  console.error(`floor check failed:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(
  `floor ok: every @strapi/* at major 5 is ${strapiFloor}, one @strapi/utils, SDK ${sdkFloor}`,
);
