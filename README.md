# ElysiaJS PostgreSQL Best Practices with Bun SQL

The full code from the Elite Dev News video **ElysiaJS PostgreSQL Best Practices with Bun SQL**.

Video: https://youtu.be/XkECRiFU98Q

Part of the **Best Practices & Integrations** series. A small bookstore REST API (authors, books,
orders) on [Elysia](https://elysiajs.com/) and Bun's built-in PostgreSQL client
(`import { SQL } from "bun"`), wired the way you'd run it in production: one pool with every limit
set explicitly, Postgres errors mapped to clean HTTP replies by `instanceof` + SQLSTATE, string ids
for `bigint` columns, keyset pagination, an order endpoint that runs in `sql.begin`, a tiny SQL-file
migration runner guarded by a transaction-scoped advisory lock, graceful shutdown that closes the
pool itself, and tests against a real Postgres with [Testcontainers](https://node.testcontainers.org/).

Tested with **Bun 1.5.0**, **PostgreSQL 18.7**, elysia 1.4.34 (pinned exactly; Elysia 2 is still a
release candidate), @sinclair/typebox 0.34.52, @testcontainers/postgresql 12.2.3, TypeScript 7.1.2
(`tsc --noEmit` only type-checks; Bun runs the `.ts` files directly).

## Run it

```bash
git clone https://github.com/Elite-Dev-News/elysia-postgresql-bun-sql-best-practices
cd elysia-postgresql-bun-sql-best-practices
docker compose up -d --wait        # Postgres 18 on 127.0.0.1:5440 (set PG_PORT to change it)
cp .env.example .env               # Bun loads .env automatically
bun install --frozen-lockfile
bun run migrate                    # never at app boot; a second runner waits for the lock
bun run seed
bun start                          # http://127.0.0.1:3000/books
```

```bash
bun test             # starts its own Postgres container, so Docker must be running
bun run typecheck
```

## Endpoints

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/books?limit=&after=` | keyset pagination by id, `next` cursor |
| GET | `/books/:id` | 404 JSON when missing, 422 for a non-numeric id |
| POST | `/books` | 201; duplicate ISBN or unknown author → 409 |
| DELETE | `/books/:id`, `/authors/:id` | 204; author with books → 409 |
| POST | `/authors` | 201 |
| POST | `/orders` | one transaction: takes stock, writes the order; out of stock → 409, nothing saved |
| GET | `/stats` | counts cast to `int` in SQL |
| GET | `/health` | `SELECT 1` |

## Chapters

Video: https://youtu.be/XkECRiFU98Q

| Chapter | Code | Run |
| --- | --- | --- |
| The pool and its settings | [src/db.ts](src/db.ts), [src/config.ts](src/config.ts) | |
| `PGDATABASE` beats your URL | [demos/01-pgdatabase.ts](demos/01-pgdatabase.ts) | `PGDATABASE=postgres bun demos/01-pgdatabase.ts` |
| Tagged templates vs `sql.unsafe`, helpers | [demos/02-injection.ts](demos/02-injection.ts) | `bun demos/02-injection.ts` |
| A query you don't await never runs | [demos/03-forgot-await.ts](demos/03-forgot-await.ts) | `bun demos/03-forgot-await.ts` |
| A leaked `reserve()` starves the pool | [demos/04-leaked-reserve.ts](demos/04-leaked-reserve.ts), [demos/04b-reserve-gc.ts](demos/04b-reserve-gc.ts) | `DB_POOL_MAX=2 bun demos/04-leaked-reserve.ts leak-kept` (or `fixed`), POST `/demo/restock` 3 times |
| `BEGIN` on the pool vs `sql.begin` | [demos/05-transactions.ts](demos/05-transactions.ts), [src/routes/orders.ts](src/routes/orders.ts) | `bun demos/05-transactions.ts` |
| PgBouncer transaction mode | [demos/06-pgbouncer.ts](demos/06-pgbouncer.ts) | `docker compose --profile pgbouncer up -d --wait`, then `bun demos/06-pgbouncer.ts` |
| `bigint` comes back as a string | [demos/07-int8.ts](demos/07-int8.ts), [src/routes/schemas.ts](src/routes/schemas.ts) | `bun demos/07-int8.ts` |
| Errors mapped to HTTP | [demos/08-duplicate-isbn.ts](demos/08-duplicate-isbn.ts), [src/errors.ts](src/errors.ts), [src/plugins/errors.ts](src/plugins/errors.ts) | `NODE_ENV=production bun demos/08-duplicate-isbn.ts unhandled` (or `registered`, `fixed`) |
| `statement_timeout` → 503 | [demos/hold-row-lock.ts](demos/hold-row-lock.ts) | `DB_STATEMENT_TIMEOUT_MS=1000 bun start`, `bun demos/hold-row-lock.ts 3 &`, POST `/orders` |
| Graceful shutdown | [src/server.ts](src/server.ts), [demos/09-onstop.ts](demos/09-onstop.ts) | |
| Migrations | [src/migrate.ts](src/migrate.ts), [migrations/](migrations/), [demos/slow-migrations/](demos/slow-migrations/) | `bun run migrate` |
| Tests | [tests/](tests/) | `bun test` |

Files in `demos/` are deliberately wrong code that shows a bug; `src/` is the fixed version.

## Notes

- Bun reads `PGDATABASE` before the database in your URL, so `createDb` passes the database name
  from `DATABASE_URL` as an explicit option.
- A full pool doesn't fail: callers wait with no time limit (`connectionTimeout` only covers opening
  a new connection). Release every `reserve()` in `finally`, and set `statement_timeout`.
- `prepare: true` (the default) breaks behind PgBouncer in transaction mode when
  `max_prepared_statements` is 0; use `prepare: false` there.
- Migrations run in one transaction, so `CREATE INDEX CONCURRENTLY` can't go in a migration file
  here.

Not affiliated with the Elysia project, Oven (Bun), or the PostgreSQL Global Development Group.

## License

MIT
