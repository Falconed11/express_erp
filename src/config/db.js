import mysql from "mysql2/promise";
import dbConfig from "./db-config.cjs";

const pool = mysql.createPool({
  ...dbConfig.connection,
  ...dbConfig.mysqlPoolOptions,
});

export default pool;
