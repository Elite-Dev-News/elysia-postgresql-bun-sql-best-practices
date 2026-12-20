import { SQL } from "bun";
import type { DbConfig } from "./config.ts";

export function createDb(config: DbConfig): SQL {
  return new SQL({
    url: config.url,
    database: config.database,
    max: config.max,
    idleTimeout: config.idleTimeoutS,
    maxLifetime: config.maxLifetimeS,
    connectionTimeout: config.connectionTimeoutS,
    transform: SQL.camel,
    connection: {
      application_name: "bookstore-api",
      statement_timeout: config.statementTimeoutMs,
    },
  });
}
