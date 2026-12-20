import { Elysia } from "elysia";
import type { DbPlugin } from "../plugins/db.ts";
import { RowShapeError, rowsOf } from "../rows.ts";
import { Stats } from "./schemas.ts";

const stats = rowsOf(Stats);

export const statsRoutes = (database: DbPlugin) =>
  new Elysia().use(database).get(
    "/stats",
    async ({ db }) => {
      const [row] = stats(
        await db`
        SELECT (SELECT count(*)::int FROM authors) AS authors,
               (SELECT count(*)::int FROM books) AS books,
               (SELECT count(*)::int FROM orders) AS orders`,
      );
      if (row === undefined) throw new RowShapeError("stats query returned no row");
      return row;
    },
    { response: Stats },
  );
