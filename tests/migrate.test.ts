import type { SQL } from "bun";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { t } from "elysia";
import { migrate } from "../src/migrate.ts";
import { rowsOf } from "../src/rows.ts";
import { CONTAINER_TIMEOUT_MS, startPostgres, type TestPostgres } from "./postgres.ts";

let pg: TestPostgres;
let db: SQL;

beforeAll(async () => {
  pg = await startPostgres();
  db = pg.connect();
}, CONTAINER_TIMEOUT_MS);

afterAll(async () => {
  await db.close({ timeout: 5 });
  await pg.container.stop();
}, CONTAINER_TIMEOUT_MS);

beforeEach(async () => {
  await db`DROP SCHEMA public CASCADE`;
  await db`CREATE SCHEMA public`;
});

const tableNames = rowsOf(t.Object({ tablename: t.String() }));
const tables = async () =>
  tableNames(
    await db`SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
  ).map((row) => row.tablename);

describe("migrate", () => {
  it("applies every file in order once, then nothing", async () => {
    const lines: string[] = [];
    expect(await migrate(db, "migrations", (line) => lines.push(line))).toEqual([
      "001_create_bookstore.sql",
      "002_create_orders.sql",
    ]);
    expect(await migrate(db, "migrations", (line) => lines.push(line))).toEqual([]);
    expect(lines).toEqual([
      "applied 001_create_bookstore.sql",
      "applied 002_create_orders.sql",
      "schema is up to date",
    ]);
    expect(await tables()).toEqual([
      "authors",
      "books",
      "order_items",
      "orders",
      "schema_migrations",
    ]);
  });

  it("lets two concurrent runners apply each file exactly once", async () => {
    const other = pg.connect();
    try {
      const results = await Promise.all([
        migrate(db, "migrations", () => {}),
        migrate(other, "migrations", () => {}),
      ]);
      expect(results.toSorted((a, b) => a.length - b.length)).toEqual([
        [],
        ["001_create_bookstore.sql", "002_create_orders.sql"],
      ]);
    } finally {
      await other.close({ timeout: 5 });
    }
  });

  it("rolls back every file in the run when one fails", async () => {
    await expect(migrate(db, "tests/fixtures/broken-migrations", () => {})).rejects.toThrow(
      'relation "missing_table" does not exist',
    );
    expect(await tables()).toEqual([]);
  });
});
