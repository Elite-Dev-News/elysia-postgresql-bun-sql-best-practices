import type { SQL } from "bun";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { loadConfig } from "../src/config.ts";
import { createDb } from "../src/db.ts";

export interface TestPostgres {
  readonly container: StartedPostgreSqlContainer;
  readonly url: string;
  readonly connect: (env?: Readonly<Record<string, string>>) => SQL;
}

export async function startPostgres(): Promise<TestPostgres> {
  const container = await new PostgreSqlContainer("postgres:18-alpine").start();
  const url = container.getConnectionUri();
  return {
    container,
    url,
    connect: (env = {}) => createDb(loadConfig({ DATABASE_URL: url, ...env }).db),
  };
}

export const CONTAINER_TIMEOUT_MS = 120_000;
