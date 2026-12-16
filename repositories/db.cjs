const mysql = require("mysql2");
const dbConfig = require("../src/config/db-config.cjs");

// Use a pool so startup does not depend on establishing one eager socket.
// Existing repositories can keep using `query(...)` without code changes.
const connection = mysql.createPool({
  ...dbConfig.connection,
  ...dbConfig.mysqlPoolOptions,
});

connection.on("error", (error) => {
  console.error("MySQL pool error:", error.message);
});

module.exports = connection;
