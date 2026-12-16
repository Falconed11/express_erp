const mysql = require("mysql2/promise");
const dbConfig = require("../src/config/db-config.cjs");
const pool = mysql.createPool({
  ...dbConfig.connection,
  ...dbConfig.mysqlPoolOptions,
});

module.exports = { pool };
