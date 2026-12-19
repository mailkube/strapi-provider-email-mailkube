// One SQLite file per test process, under os.tmpdir(), removed at teardown (test/strapi-harness.mjs).
// `:memory:` is honoured only by @strapi/database 5.67; 5.61 would create a file named `:memory:`
// that the next run reuses.
module.exports = ({ env }) => ({
  connection: {
    client: "sqlite",
    connection: { filename: env("DATABASE_FILENAME") },
    useNullAsDefault: true,
  },
});
