import type { SQL } from "bun";
import { t } from "elysia";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { loadConfig } from "./config.ts";
import { createDb } from "./db.ts";
import { rowsOf } from "./rows.ts";

const locks = rowsOf(t.Object({ got: t.Boolean() }));
const names = rowsOf(t.Object({ name: t.String() }));

export async function migrate(
  db: SQL,
  dir: string,
  print: (line: string) => void,
): Promise<readonly string[]> {
  const files = (await readdir(dir)).filter((name) => name.endsWith(".sql")).toSorted();
  return await db.begin(async (tx) => {
    const [lock] = locks(
      await tx`SELECT pg_try_advisory_xact_lock(hashtext('bookstore:migrations')) AS got`,
    );
    if (lock?.got !== true) {
      print("another migration is running, waiting for the lock");
      await tx`SELECT pg_advisory_xact_lock(hashtext('bookstore:migrations'))`;
    }
    await tx`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`;
    const done = new Set(
      names(await tx`SELECT name FROM schema_migrations`).map((row) => row.name),
    );
    const applied: string[] = [];
    for (const name of files) {
      if (done.has(name)) continue;
      await tx.file(join(dir, name));
      await tx`INSERT INTO schema_migrations (name) VALUES (${name})`;
      print(`applied ${name}`);
      applied.push(name);
    }
    if (applied.length === 0) print("schema is up to date");
    return applied;
  });
}

if (import.meta.main) {
  const db = createDb({ ...loadConfig(process.env).db, statementTimeoutMs: 0 });
  try {
    await migrate(db, process.env.MIGRATIONS_DIR ?? "migrations", (line) => console.log(line));
  } finally {
    await db.close({ timeout: 5 });
  }
}
