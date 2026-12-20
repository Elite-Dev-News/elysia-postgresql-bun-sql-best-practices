import { SQL, sql } from "bun";
import { Elysia, t } from "elysia";
import { createApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import { createDb } from "../src/db.ts";

const NewBook = t.Object({
  isbn: t.String(),
  title: t.String(),
  authorId: t.String(),
  priceCents: t.Integer(),
});
const insert = async (body: typeof NewBook.static): Promise<string> => {
  await sql`INSERT INTO books (isbn, title, author_id, price_cents)
       VALUES (${body.isbn}, ${body.title}, ${body.authorId}, ${body.priceCents})`;
  return "created";
};

const unhandled = new Elysia().post("/books", async ({ body }) => insert(body), { body: NewBook });

const registered = new Elysia()
  .error({ PG: SQL.PostgresError })
  .onError(({ code, status }) => {
    console.log(`  onError saw code = "${code}"`);
    if (code === "PG") return status(409, { error: "conflict" });
  })
  .post("/books", async ({ body }) => insert(body), { body: NewBook });

const db = createDb(loadConfig(process.env).db);
const apps = { unhandled, registered, fixed: createApp(db) };
const mode = process.argv[2];
if (mode !== "unhandled" && mode !== "registered" && mode !== "fixed")
  throw new Error("mode: unhandled | registered | fixed");

const res = await apps[mode].handle(
  new Request("http://localhost/books", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      isbn: "9780451524935",
      title: "1984 again",
      authorId: "1",
      priceCents: 1299,
    }),
  }),
);
console.log(
  `NODE_ENV=${process.env.NODE_ENV ?? "(unset)"} ${mode}: ${res.status} ${await res.text()}`,
);
await Promise.all([sql.close(), db.close()]);
