import knex from "knex";
import connection from "../../connection.js";
import dbConfig from "./db-config.cjs";

const db = knex({
  client: "mysql2",
  connection,
  pool: dbConfig.knexPool,
});

export default db;
