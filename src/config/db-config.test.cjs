const assert = require("node:assert/strict");
const test = require("node:test");
const { createDbConfig } = require("./db-config.cjs");

test("builds connection and pool options from one configuration", () => {
  const config = createDbConfig({
    DB_HOST: "db.example",
    DB_PORT: "3307",
    DB_USER: "erp_user",
    DB_PASSWORD: "test-password",
    DB_DATABASE: "erp_test",
  });

  assert.deepEqual(config.connection, {
    host: "db.example",
    port: 3307,
    user: "erp_user",
    password: "test-password",
    database: "erp_test",
  });
  assert.equal(config.mysqlPoolOptions.connectionLimit, config.knexPool.max);
  assert.equal(config.mysqlPoolOptions.waitForConnections, true);
});

test("uses the default port when DB_PORT is invalid", () => {
  const config = createDbConfig({ DB_PORT: "invalid" });

  assert.equal(config.connection.port, 3306);
});
