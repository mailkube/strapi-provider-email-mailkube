// CommonJS entry of the smoke check.
//
//   node smoke/require.cjs
//
// Strapi loads a provider with `require()`, so this is the entry a Strapi project runs. It resolves
// through the `require` condition of the exports map and must yield the same public surface as the
// ESM entry. The shared checks are ESM, so they arrive through a dynamic `import()`.

const pkg = require("strapi-provider-email-mailkube");
const manifest = require("strapi-provider-email-mailkube/package.json");

import("./checks.mjs")
  .then(({ runChecks }) => runChecks(pkg, manifest.version))
  .then((summary) => {
    console.log(`require(): ${summary}`);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
