export class ConfigError extends Error {
  override name = "ConfigError";
}

export interface DbConfig {
  readonly url: string;
  readonly database: string;
  readonly max: number;
  readonly idleTimeoutS: number;
  readonly maxLifetimeS: number;
  readonly connectionTimeoutS: number;
  readonly statementTimeoutMs: number;
}

export interface Config {
  readonly port: number;
  readonly hostname: string;
  readonly db: DbConfig;
}

type Env = Readonly<Record<string, string | undefined>>;

function intFrom(env: Env, key: string, fallback: number, min: number, max: number): number {
  const raw = env[key];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new ConfigError(`${key} must be an integer from ${min} to ${max}, got "${raw}"`);
  }
  return value;
}

function databaseFrom(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch (err: unknown) {
    throw new ConfigError("DATABASE_URL is not a valid URL", { cause: err });
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new ConfigError(`DATABASE_URL must start with postgres://, got ${parsed.protocol}//`);
  }
  const database = decodeURIComponent(parsed.pathname.slice(1));
  if (database === "") throw new ConfigError("DATABASE_URL must name a database");
  return database;
}

export function loadConfig(env: Env): Config {
  const url = env.DATABASE_URL;
  if (url === undefined || url === "") throw new ConfigError("DATABASE_URL is required");
  return {
    port: intFrom(env, "PORT", 3000, 1, 65_535),
    hostname: env.HOST ?? "127.0.0.1",
    db: {
      url,
      database: databaseFrom(url),
      max: intFrom(env, "DB_POOL_MAX", 10, 1, 100),
      idleTimeoutS: intFrom(env, "DB_IDLE_TIMEOUT_S", 30, 0, 86_400),
      maxLifetimeS: intFrom(env, "DB_MAX_LIFETIME_S", 1800, 0, 86_400),
      connectionTimeoutS: intFrom(env, "DB_CONNECT_TIMEOUT_S", 5, 1, 120),
      statementTimeoutMs: intFrom(env, "DB_STATEMENT_TIMEOUT_MS", 5000, 0, 600_000),
    },
  };
}
