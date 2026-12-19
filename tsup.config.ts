import { defineConfig } from "tsup";

/**
 * Dual ESM + CommonJS build.
 *
 * Strapi loads a provider with `require()` (`createProvider` in `@strapi/email`), so the CommonJS
 * entry is the one a Strapi project runs. The ESM entry stays for TypeScript projects and tools
 * that import the package, and `package.json`'s `exports` map routes each caller to the match.
 *
 * `dts` emits **both** `index.d.ts` and `index.d.cts`. One shared declaration file would fail the
 * `attw` gate as "masquerading as ESM": under `"type": "module"`, a `.d.ts` describes an ESM
 * module, so pairing it with the `require` entry tells TypeScript the wrong thing about `index.cjs`.
 */
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm", "cjs"],
  target: "es2022",
  dts: true,
  sourcemap: true,
  clean: true,
  // `dependencies` and `peerDependencies` stay external (tsup's default), so the SDK resolves from
  // the application's own install; nothing of it is bundled in.
  splitting: false,
  treeshake: true,
});
