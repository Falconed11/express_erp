import connection from "./connection.js";
import dbConfig from "./src/config/db-config.cjs";

export const development = {
  client: "mysql2",
  connection: {
    ...connection,
    multipleStatements: true,
  },
  pool: dbConfig.knexPool,
  migrations: {
    directory: "./migrations",
    stub: "./migration.stub",
  },
};

export default {
  development,
};
