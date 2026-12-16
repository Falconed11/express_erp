require("dotenv").config();

const DEFAULT_DB_PORT = 3306;
const CONNECTION_LIMIT = 10;

const parsePositiveInteger = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const createDbConfig = (env = process.env) => {
  const connectionLimit = CONNECTION_LIMIT;
  const connection = {
    host: env.DB_HOST,
    port: parsePositiveInteger(env.DB_PORT, DEFAULT_DB_PORT),
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_DATABASE,
  };
  const mysqlPoolOptions = {
    waitForConnections: true,
    connectionLimit,
    queueLimit: 0,
    connectTimeout: 10000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
  };
  const knexPool = {
    min: 2,
    max: connectionLimit,
  };

  return { connection, mysqlPoolOptions, knexPool };
};

module.exports = {
  ...createDbConfig(),
  createDbConfig,
};
