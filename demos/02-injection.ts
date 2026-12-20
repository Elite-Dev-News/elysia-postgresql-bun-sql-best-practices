import { sql } from "bun";

const title = "x' OR '1'='1";

const safe: unknown[] = await sql`SELECT title FROM books WHERE title = ${title}`;
console.log("tagged template   :", safe.length, "rows");

const unsafe: unknown[] = await sql.unsafe(`SELECT title FROM books WHERE title = '${title}'`);
console.log("sql.unsafe + ${}  :", unsafe.length, "rows");

const ids = ["1", "5"];
const picked: unknown[][] =
  await sql`SELECT title FROM books WHERE id IN ${sql(ids)} ORDER BY id`.values();
console.log("IN ${sql(ids)}    :", picked.flat());

const fromClient = { name: "Ursula K. Le Guin", is_admin: true };
try {
  await sql`INSERT INTO authors ${sql(fromClient)}`;
} catch (err: unknown) {
  console.log("sql(body)         :", err instanceof Error ? err.message : err);
}
const [added]: unknown[][] =
  await sql`INSERT INTO authors ${sql(fromClient, "name")} RETURNING id, name`.values();
console.log('sql(body, "name") :', added);
await sql`DELETE FROM authors WHERE name = ${fromClient.name}`;
await sql.close();
