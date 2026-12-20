import { SQL, sql } from "bun";

const message = (err: unknown) =>
  err instanceof SQL.PostgresError ? `${err.code}: ${err.message}` : String(err);
const ghosts = async () => {
  const [row]: unknown[][] =
    await sql`SELECT count(*)::int FROM authors WHERE name = 'Half Written'`.values();
  return row?.[0];
};

try {
  await sql`BEGIN`;
} catch (err: unknown) {
  console.log("BEGIN on the pool  ->", message(err));
}

try {
  await sql.begin(async (tx) => {
    await tx`INSERT INTO authors (name) VALUES ('Half Written')`;
    throw new Error("payment failed");
  });
} catch (err: unknown) {
  console.log("sql.begin rejected ->", err instanceof Error ? err.message : err);
}
console.log("rows left behind   ->", await ghosts());

const saved: { tx?: SQL } = {};
await sql.begin(async (tx) => {
  saved.tx = tx;
});
try {
  if (saved.tx) await saved.tx`SELECT 1`;
} catch (err: unknown) {
  console.log("tx after commit    ->", message(err).replace(": ", ":\n                     "));
}
await sql.close();
