import { sql } from "bun";

const seconds = Number(process.argv[2] ?? "3");
if (!Number.isFinite(seconds) || seconds <= 0)
  throw new Error("usage: bun demos/hold-row-lock.ts <seconds>");

await sql.begin(async (tx) => {
  await tx`SELECT 1 FROM books WHERE id = 1 FOR UPDATE`;
  await Bun.sleep(seconds * 1000);
});
await sql.close();
