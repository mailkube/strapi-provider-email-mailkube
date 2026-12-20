// Its own file, so its own process under `node --test`: a boot that fails in `init` keeps the
// process alive until the failed instance is destroyed, which `load()` does here before it throws.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { startMock } from "./mock-mailkube.mjs";
import { load } from "./strapi-harness.mjs";

let mock;

before(async () => {
  mock = await startMock();
});

after(async () => {
  await mock.close();
});

test("boot without a key: load() rejects naming MAILKUBE_API_KEY and nothing is sent", async () => {
  await assert.rejects(load(mock, ""), /MAILKUBE_API_KEY/);
  assert.equal(mock.requests.length, 0);
});
