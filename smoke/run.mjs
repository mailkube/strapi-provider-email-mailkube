// ESM entry of the smoke check.
//
//   node smoke/run.mjs
//
// Run it from a scratch project that has the packed tarball installed, so
// "strapi-provider-email-mailkube" is a BARE SPECIFIER resolved through the exports map.

import { runChecks } from "./checks.mjs";

import * as pkg from "strapi-provider-email-mailkube";
import manifest from "strapi-provider-email-mailkube/package.json" with { type: "json" };

console.log(await runChecks(pkg, manifest.version));
