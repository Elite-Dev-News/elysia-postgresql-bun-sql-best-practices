import { Elysia, t } from "elysia";
import type { DbPlugin } from "../plugins/db.ts";
import { rowsOf } from "../rows.ts";
import { Author, ErrorBody, IdParams, NewAuthor } from "./schemas.ts";

const authors = rowsOf(Author);
const ids = rowsOf(t.Object({ id: t.String() }));
const NOT_FOUND = { error: "not_found", message: "No author with that id" } as const;

export const authorRoutes = (database: DbPlugin) =>
  new Elysia({ prefix: "/authors" })
    .use(database)
    .post(
      "/",
      async ({ db, body, status }) => {
        const [author] = authors(
          await db`INSERT INTO authors ${db(body, "name")} RETURNING id, name, created_at`,
        );
        return author === undefined
          ? status(500, { error: "internal", message: "Something went wrong" })
          : status(201, author);
      },
      { body: NewAuthor, response: { 201: Author, 500: ErrorBody } },
    )
    .get(
      "/:id",
      async ({ db, params, status }) => {
        const [author] = authors(
          await db`SELECT id, name, created_at FROM authors WHERE id = ${params.id}`,
        );
        return author ?? status(404, NOT_FOUND);
      },
      { params: IdParams, response: { 200: Author, 404: ErrorBody } },
    )
    .delete(
      "/:id",
      async ({ db, params, status }) => {
        const deleted = ids(await db`DELETE FROM authors WHERE id = ${params.id} RETURNING id`);
        return deleted.length === 0 ? status(404, NOT_FOUND) : status(204, undefined);
      },
      { params: IdParams },
    );
