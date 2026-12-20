import { SQL, sql } from "bun";
import { Elysia, t } from "elysia";
import { rowsOf } from "../src/rows.ts";

const bigints = new SQL({ bigint: true });

const firstRow = (rows: unknown[]) => rows[0];
const fixedRows = rowsOf(t.Object({ lastId: t.String(), books: t.Integer() }));

const app = new Elysia()
  .get("/plain", async () =>
    firstRow(await sql`SELECT max(id) AS "lastId", count(*) AS books FROM books`),
  )
  .get(
    "/number-schema",
    async () => {
      // unsafe-cast: the deliberate bug on screen; Bun's type parameter is unchecked, int8 is a string
      const [row] = await sql<{ books: number }[]>`SELECT count(*) AS books FROM books`;
      return row ?? { books: 0 };
    },
    { response: t.Object({ books: t.Number() }) },
  )
  .get("/bigint-option", async () => firstRow(await bigints`SELECT count(*) AS books FROM books`))
  .get(
    "/fixed",
    async () => {
      const [row] = fixedRows(
        await sql`SELECT max(id) AS "lastId", count(*)::int AS books FROM books`,
      );
      return row ?? { lastId: "", books: 0 };
    },
    { response: t.Object({ lastId: t.String(), books: t.Integer() }) },
  );

function summary(text: string): string {
  if (!text.includes('"validation"')) return text;
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed !== "object" || parsed === null) return text;
  const pick = Object.fromEntries(
    Object.entries(parsed).filter(([key]) => ["on", "message", "found"].includes(key)),
  );
  return JSON.stringify(pick);
}

for (const path of ["/plain", "/number-schema", "/bigint-option", "/fixed"]) {
  const res = await app.handle(new Request(`http://localhost${path}`));
  console.log(`GET ${path.padEnd(15)} ${res.status} ${summary(await res.text())}`);
}
await Promise.all([sql.close(), bigints.close()]);
