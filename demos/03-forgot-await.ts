import { sql } from "bun";

const count = async (name: string) => {
  const [row]: unknown[][] =
    await sql`SELECT count(*)::int FROM authors WHERE name = ${name}`.values();
  return row?.[0];
};

sql`INSERT INTO authors (name) VALUES ('Ghost Writer')`;
await Bun.sleep(500);
console.log("rows saved, no await          :", await count("Ghost Writer"));

await sql.begin(async (tx) => {
  tx`INSERT INTO authors (name) VALUES ('Ghost in a transaction')`;
});
console.log("rows saved, no await in begin :", await count("Ghost in a transaction"));

await sql`INSERT INTO authors (name) VALUES ('Real Writer')`;
console.log("rows saved, with await        :", await count("Real Writer"));

await sql`DELETE FROM authors WHERE name IN ('Ghost Writer', 'Ghost in a transaction', 'Real Writer')`;
await sql.close();
