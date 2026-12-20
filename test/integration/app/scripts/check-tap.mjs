// Read a TAP report from stdin and fail unless it ran at least <min> cases and none failed.
//
//   node --test --test-reporter=tap "test/*.test.mjs" | node scripts/check-tap.mjs 14
//
// The gate reads the summary, never the exit code alone: a bare `node --test` that finds no file
// reports `# tests 0` and exits 0, so a missing or renamed test file would otherwise pass.
import { readFileSync } from "node:fs";

const min = Number(process.argv[2]);
if (!Number.isInteger(min) || min < 1) {
  console.error("usage: node scripts/check-tap.mjs <minimum number of passing cases>");
  process.exit(2);
}

const tap = readFileSync(0, "utf8");
const count = (name) => Number(new RegExp(`^# ${name} (\\d+)$`, "m").exec(tap)?.[1] ?? NaN);
const pass = count("pass");
const fail = count("fail");

if (fail !== 0 || !(pass >= min)) {
  console.error(
    `tap: ${pass} passed, ${fail} failed, at least ${min} passing and none failing required`,
  );
  process.exit(1);
}
console.log(`tap: ${pass} passed, 0 failed (minimum ${min})`);
