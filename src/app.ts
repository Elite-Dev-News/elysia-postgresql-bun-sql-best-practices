import type { SQL } from "bun";
import { Elysia } from "elysia";
import { type Log, log } from "./log.ts";
import { dbPlugin } from "./plugins/db.ts";
import { errorPlugin } from "./plugins/errors.ts";
import { authorRoutes } from "./routes/authors.ts";
import { bookRoutes } from "./routes/books.ts";
import { orderRoutes } from "./routes/orders.ts";
import { statsRoutes } from "./routes/stats.ts";

export function createApp(db: SQL, logger: Log = log) {
  const database = dbPlugin(db);
  return new Elysia()
    .use(errorPlugin(logger))
    .use(database)
    .get("/health", async ({ db }) => {
      await db`SELECT 1`;
      return { status: "ok" };
    })
    .use(authorRoutes(database))
    .use(bookRoutes(database))
    .use(orderRoutes(database))
    .use(statsRoutes(database));
}
