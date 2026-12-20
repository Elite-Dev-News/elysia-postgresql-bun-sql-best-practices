import { SQL } from "bun";

const url = process.env.PGBOUNCER_URL ?? "postgres://bookstore:bookstore@127.0.0.1:6440/bookstore";

for (const prepare of [true, false]) {
  const db = new SQL({ url, prepare, max: 10 });
  const errors = new Map<string, number>();
  let ok = 0;
  await Promise.all(
    Array.from({ length: 200 }, (_, i) =>
      db`SELECT title FROM books WHERE id = ${(i % 6) + 1}`.then(
        () => {
          ok += 1;
        },
        (err: unknown) => {
          const key =
            err instanceof SQL.PostgresError ? `${err.errno} ${err.message}` : String(err);
          errors.set(key, (errors.get(key) ?? 0) + 1);
        },
      ),
    ),
  );
  console.log(`prepare: ${prepare}  ok: ${ok}/200`);
  for (const [error, count] of errors) console.log(`  ${count} x ${error}`);
  await db.close({ timeout: 2 });
}
