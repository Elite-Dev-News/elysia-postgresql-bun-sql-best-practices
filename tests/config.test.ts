import { describe, expect, it } from "bun:test";
import { ConfigError, loadConfig } from "../src/config.ts";

const URL = "postgres://app:secret@db.internal:5432/bookstore";

describe("loadConfig", () => {
  it("fills pool defaults and takes the database name from the URL", () => {
    expect(loadConfig({ DATABASE_URL: URL })).toEqual({
      port: 3000,
      hostname: "127.0.0.1",
      db: {
        url: URL,
        database: "bookstore",
        max: 10,
        idleTimeoutS: 30,
        maxLifetimeS: 1800,
        connectionTimeoutS: 5,
        statementTimeoutMs: 5000,
      },
    });
  });

  it("reads overrides at the edge of their range", () => {
    const config = loadConfig({
      DATABASE_URL: URL,
      DB_POOL_MAX: "100",
      DB_STATEMENT_TIMEOUT_MS: "0",
      PORT: "8080",
    });
    expect(config.db.max).toBe(100);
    expect(config.db.statementTimeoutMs).toBe(0);
    expect(config.port).toBe(8080);
  });

  it.each([
    ["missing DATABASE_URL", {}, "DATABASE_URL is required"],
    [
      "a mysql URL",
      { DATABASE_URL: "mysql://app@db/bookstore" },
      "DATABASE_URL must start with postgres://, got mysql://",
    ],
    [
      "a URL with no database",
      { DATABASE_URL: "postgres://app@db:5432/" },
      "DATABASE_URL must name a database",
    ],
    [
      "a pool max of zero",
      { DATABASE_URL: URL, DB_POOL_MAX: "0" },
      'DB_POOL_MAX must be an integer from 1 to 100, got "0"',
    ],
    [
      "a pool max above 100",
      { DATABASE_URL: URL, DB_POOL_MAX: "101" },
      'DB_POOL_MAX must be an integer from 1 to 100, got "101"',
    ],
    [
      "a fractional timeout",
      { DATABASE_URL: URL, DB_CONNECT_TIMEOUT_S: "1.5" },
      'DB_CONNECT_TIMEOUT_S must be an integer from 1 to 120, got "1.5"',
    ],
  ])("rejects %s", (_scenario, env, message) => {
    expect(() => loadConfig(env)).toThrow(new ConfigError(message));
  });
});
