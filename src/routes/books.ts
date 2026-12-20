import { Elysia, t } from "elysia";
import type { DbPlugin } from "../plugins/db.ts";
import { rowsOf } from "../rows.ts";
import { Book, BookPage, ErrorBody, IdParams, NewBook, PageQuery } from "./schemas.ts";

const books = rowsOf(Book);
const ids = rowsOf(t.Object({ id: t.String() }));
const NOT_FOUND = { error: "not_found", message: "No book with that id" } as const;

export const bookRoutes = (database: DbPlugin) =>
  new Elysia({ prefix: "/books" })
    .use(database)
    .get(
      "/",
      async ({ db, query }) => {
        const rows = books(
          await db`
          SELECT id, isbn, title, author_id, price_cents, stock, created_at
          FROM books
          WHERE ${query.after === undefined ? db`TRUE` : db`id > ${query.after}`}
          ORDER BY id
          LIMIT ${query.limit + 1}`,
        );
        const items = rows.slice(0, query.limit);
        const next = rows.length > query.limit ? (items.at(-1)?.id ?? null) : null;
        return { items, next };
      },
      { query: PageQuery, response: BookPage },
    )
    .get(
      "/:id",
      async ({ db, params, status }) => {
        const [book] = books(
          await db`
          SELECT id, isbn, title, author_id, price_cents, stock, created_at
          FROM books WHERE id = ${params.id}`,
        );
        return book ?? status(404, NOT_FOUND);
      },
      { params: IdParams, response: { 200: Book, 404: ErrorBody } },
    )
    .post(
      "/",
      async ({ db, body, status }) => {
        const [book] = books(
          await db`
          INSERT INTO books ${db(body, "isbn", "title", "authorId", "priceCents", "stock")}
          RETURNING id, isbn, title, author_id, price_cents, stock, created_at`,
        );
        return book === undefined
          ? status(500, { error: "internal", message: "Something went wrong" })
          : status(201, book);
      },
      { body: NewBook, response: { 201: Book, 500: ErrorBody } },
    )
    .delete(
      "/:id",
      async ({ db, params, status }) => {
        const deleted = ids(await db`DELETE FROM books WHERE id = ${params.id} RETURNING id`);
        return deleted.length === 0 ? status(404, NOT_FOUND) : status(204, undefined);
      },
      { params: IdParams },
    );
