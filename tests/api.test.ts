import type { SQL } from "bun";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { t } from "elysia";
import { createApp } from "../src/app.ts";
import type { Log } from "../src/log.ts";
import { migrate } from "../src/migrate.ts";
import { rowsOf } from "../src/rows.ts";
import { CONTAINER_TIMEOUT_MS, startPostgres, type TestPostgres } from "./postgres.ts";

let pg: TestPostgres;
let db: SQL;
let app: ReturnType<typeof createApp>;
const logged: string[] = [];
const captureLog: Log = (level, msg) => {
  logged.push(`${level} ${msg}`);
};

beforeAll(async () => {
  pg = await startPostgres();
  db = pg.connect();
  await migrate(db, "migrations", () => {});
  app = createApp(db, captureLog);
}, CONTAINER_TIMEOUT_MS);

afterAll(async () => {
  await db.close({ timeout: 5 });
  await pg.container.stop();
}, CONTAINER_TIMEOUT_MS);

beforeEach(async () => {
  logged.length = 0;
  await db.begin(async (tx) => {
    await tx`TRUNCATE order_items, orders, books, authors RESTART IDENTITY`;
    await tx`INSERT INTO authors (name) VALUES ('George Orwell'), ('Jane Austen')`;
    await tx`
      INSERT INTO books (isbn, title, author_id, price_cents, stock) VALUES
        ('9780451524935', '1984', 1, 1299, 5),
        ('9780452284234', 'Animal Farm', 1, 999, 1),
        ('9780141439518', 'Pride and Prejudice', 2, 899, 4)`;
  });
});

const call = (method: string, path: string, body?: unknown) =>
  app.handle(
    new Request(`http://localhost${path}`, {
      method,
      headers: { "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  );

async function json(res: Response): Promise<unknown> {
  const body: unknown = await res.json();
  return body;
}

const stocks = rowsOf(t.Object({ stock: t.Integer() }));
const stock = async (id: number) =>
  stocks(await db`SELECT stock FROM books WHERE id = ${id}`).map((row) => row.stock);

const newBook = { isbn: "9780441172719", title: "Dune", authorId: "2", priceCents: 1499, stock: 3 };

describe("GET /books", () => {
  it("pages by id with a next cursor until the last page", async () => {
    const first = await call("GET", "/books?limit=2");
    expect(first.status).toBe(200);
    expect(await json(first)).toMatchObject({ items: [{ id: "1" }, { id: "2" }], next: "2" });

    const last = await call("GET", "/books?limit=2&after=2");
    expect(await json(last)).toMatchObject({
      items: [{ id: "3", title: "Pride and Prejudice" }],
      next: null,
    });
  });

  it("rejects a limit above 100 with a 422", async () => {
    expect((await call("GET", "/books?limit=101")).status).toBe(422);
  });
});

describe("GET /books/:id", () => {
  it("returns ids as strings and timestamps as ISO strings", async () => {
    const res = await call("GET", "/books/1");
    const body = await json(res);
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ id: "1", authorId: "1", priceCents: 1299, stock: 5 });
    expect(body).toHaveProperty("createdAt", expect.stringMatching(/^\d{4}-\d\d-\d\dT.*Z$/));
  });

  it("returns 404 for an id that does not exist", async () => {
    const res = await call("GET", "/books/999");
    expect(res.status).toBe(404);
    expect(await json(res)).toEqual({ error: "not_found", message: "No book with that id" });
  });

  it("rejects a non-numeric id with a 422 before touching the database", async () => {
    const res = await call("GET", "/books/abc");
    expect(res.status).toBe(422);
    expect(await json(res)).toEqual({
      error: "invalid_input",
      message: "params/id: Expected string to match '^[1-9][0-9]{0,17}$'",
    });
  });
});

describe("POST /books", () => {
  it("creates a book and returns 201", async () => {
    const res = await call("POST", "/books", newBook);
    expect(res.status).toBe(201);
    expect(await json(res)).toMatchObject({ id: "4", ...newBook });
  });

  it("returns 409 without the constraint name for a duplicate ISBN", async () => {
    const res = await call("POST", "/books", { ...newBook, isbn: "9780451524935" });
    expect(res.status).toBe(409);
    expect(await json(res)).toEqual({ error: "conflict", message: "That value already exists" });
  });

  it("returns 409 for an author that does not exist", async () => {
    const res = await call("POST", "/books", { ...newBook, authorId: "42" });
    expect(res.status).toBe(409);
    expect(await json(res)).toEqual({
      error: "conflict",
      message: "A linked row is missing or still in use",
    });
  });
});

describe("DELETE /books/:id", () => {
  it("returns 204 once and 404 after the book is gone", async () => {
    expect((await call("DELETE", "/books/3")).status).toBe(204);
    expect((await call("DELETE", "/books/3")).status).toBe(404);
  });
});

describe("DELETE /authors/:id", () => {
  it("returns 409 while the author still has books", async () => {
    expect((await call("DELETE", "/authors/1")).status).toBe(409);
  });
});

describe("POST /orders", () => {
  it("takes stock and totals the order in one transaction", async () => {
    const res = await call("POST", "/orders", {
      items: [
        { bookId: "1", quantity: 2 },
        { bookId: "3", quantity: 1 },
        { bookId: "1", quantity: 1 },
      ],
    });
    expect(res.status).toBe(201);
    expect(await json(res)).toMatchObject({
      id: "1",
      totalCents: 3 * 1299 + 899,
      items: [
        { bookId: "1", quantity: 3, priceCents: 1299 },
        { bookId: "3", quantity: 1, priceCents: 899 },
      ],
    });
    expect([...(await stock(1)), ...(await stock(3))]).toEqual([2, 3]);
  });

  it("rolls back every item when one book is out of stock", async () => {
    const res = await call("POST", "/orders", {
      items: [
        { bookId: "1", quantity: 1 },
        { bookId: "2", quantity: 2 },
      ],
    });
    expect(res.status).toBe(409);
    expect(await json(res)).toEqual({
      error: "out_of_stock",
      message: "book 2 is out of stock or does not exist",
    });
    expect(await stock(1)).toEqual([5]);
    const orders: unknown = await db`SELECT id FROM orders`.values();
    expect(orders).toEqual([]);
  });

  it("returns 503 when a query hits statement_timeout", async () => {
    const quick = pg.connect({ DB_STATEMENT_TIMEOUT_MS: "200" });
    const lock = await db.reserve();
    try {
      await lock`BEGIN`;
      await lock`SELECT 1 FROM books WHERE id = 1 FOR UPDATE`;
      const res = await createApp(quick, captureLog).handle(
        new Request("http://localhost/orders", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ items: [{ bookId: "1", quantity: 1 }] }),
        }),
      );
      expect(res.status).toBe(503);
      expect(await json(res)).toEqual({
        error: "db_unavailable",
        message: "The database is busy, try again",
      });
      expect(logged).toEqual(["error request failed"]);
    } finally {
      await lock`ROLLBACK`;
      lock.release();
      await quick.close({ timeout: 5 });
    }
  });
});

describe("GET /stats", () => {
  it("returns counts as numbers, not bigint strings", async () => {
    expect(await json(await call("GET", "/stats"))).toEqual({ authors: 2, books: 3, orders: 0 });
  });
});

describe("createDb", () => {
  it("connects to the URL's database even when PGDATABASE names another one", async () => {
    const previous = process.env.PGDATABASE;
    process.env.PGDATABASE = "postgres";
    const other = pg.connect();
    try {
      const database: unknown = await other`SELECT current_database()`.values();
      expect(database).toEqual([["test"]]);
    } finally {
      await other.close({ timeout: 5 });
      if (previous === undefined) delete process.env.PGDATABASE;
      else process.env.PGDATABASE = previous;
    }
  });
});
