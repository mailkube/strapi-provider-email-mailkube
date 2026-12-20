// Boot and teardown of the Strapi project in this directory, as Strapi's testing guide does
// (https://docs.strapi.io/cms/testing): `createStrapi({ appDir, distDir }).load()`, then `start()`.
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { createServer } from "node:net";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const appDir = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(`${appDir}package.json`);

/** The API key every harness boot uses. Never a real one. */
export const API_KEY = "mk_test_integration";

// Fixed dummy secrets: Strapi refuses to boot without them, and they guard nothing.
const SECRETS = {
  APP_KEYS: "harness-app-key-one,harness-app-key-two",
  API_TOKEN_SALT: "harness-api-token-salt",
  ADMIN_JWT_SECRET: "harness-admin-jwt-secret",
  TRANSFER_TOKEN_SALT: "harness-transfer-token-salt",
  ENCRYPTION_KEY: "harness-encryption-key",
  JWT_SECRET: "harness-jwt-secret",
};

/**
 * A free port on 127.0.0.1.
 * @returns {Promise<number>} The port.
 */
function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

/**
 * Point the process environment at one boot: a fresh SQLite file, the mock API, the secrets.
 * @param {{ baseUrl: string }} mock - The mock API.
 * @param {string} apiKey - The value of MAILKUBE_API_KEY.
 * @returns {Promise<string>} The database file, to remove at teardown.
 */
async function configure(mock, apiKey) {
  const database = join(tmpdir(), `strapi-harness-${process.pid}-${randomUUID()}.db`);
  Object.assign(process.env, SECRETS, {
    DATABASE_FILENAME: database,
    MAILKUBE_API_KEY: apiKey,
    MAILKUBE_BASE_URL: mock.baseUrl,
    PORT: String(await freePort()),
    STRAPI_TELEMETRY_DISABLED: "true",
    STRAPI_DISABLE_CRON: "true",
  });
  return database;
}

/**
 * Load Strapi, without starting its server.
 * @param {{ baseUrl: string }} mock - The mock API.
 * @param {string} [apiKey] - MAILKUBE_API_KEY for this boot.
 * @returns {Promise<{ strapi: object, database: string }>} The loaded instance.
 */
export async function load(mock, apiKey = API_KEY) {
  const database = await configure(mock, apiKey);
  const { createStrapi } = require("@strapi/strapi");
  const strapi = createStrapi({ appDir, distDir: appDir });
  try {
    await strapi.load();
  } catch (error) {
    // A boot that fails in `init` leaves the process alive until the instance is destroyed.
    await strapi.destroy();
    rmSync(database, { force: true });
    throw error;
  }
  return { strapi, database };
}

/**
 * Boot Strapi: load it, start its server, and return handles for a test file.
 * @param {{ baseUrl: string }} mock - The mock API.
 * @returns {Promise<{ strapi: object, url: string, close: Function }>} The running instance.
 */
export async function boot(mock) {
  const { strapi, database } = await load(mock);
  await strapi.start();
  return {
    strapi,
    url: `http://127.0.0.1:${process.env.PORT}`,
    async close() {
      await strapi.destroy();
      rmSync(database, { force: true });
    },
  };
}

/**
 * The version of an installed package.
 * @param {string} name - The package name.
 * @returns {string} Its version.
 */
export function installedVersion(name) {
  return require(`${name}/package.json`).version;
}
