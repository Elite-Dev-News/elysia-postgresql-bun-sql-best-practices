import { createApp } from "./app.ts";
import { ConfigError, loadConfig } from "./config.ts";
import { createDb } from "./db.ts";
import { log } from "./log.ts";

function configOrExit() {
  try {
    return loadConfig(process.env);
  } catch (err: unknown) {
    if (!(err instanceof ConfigError)) throw err;
    log("error", "invalid config", { err: err.message });
    process.exit(1);
  }
}

const config = configOrExit();
const db = createDb(config.db);

try {
  await db`SELECT 1`;
} catch (err: unknown) {
  log("error", "cannot reach postgres at startup", {
    err: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
}

const app = createApp(db).listen({ hostname: config.hostname, port: config.port });
log("info", "listening", {
  url: `http://${config.hostname}:${config.port}`,
  poolMax: config.db.max,
});

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  log("info", "shutting down", { signal });
  await app.stop();
  await db.close({ timeout: 5 });
  log("info", "pool closed");
  process.exit(0);
}

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    shutdown(signal).catch((err: unknown) => {
      log("error", "shutdown failed", { err: err instanceof Error ? err.message : String(err) });
      process.exit(1);
    });
  });
}
