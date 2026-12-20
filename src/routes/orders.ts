import { Elysia, t } from "elysia";
import type { Static } from "elysia";
import { OutOfStockError } from "../errors.ts";
import type { DbPlugin } from "../plugins/db.ts";
import { RowShapeError, rowsOf } from "../rows.ts";
import { NewOrder, Order, OrderItem } from "./schemas.ts";

const prices = rowsOf(t.Object({ priceCents: t.Integer() }));
const orders = rowsOf(t.Omit(Order, ["items"]));

function byId(a: string, b: string): number {
  return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
}

function merge(items: Static<typeof NewOrder>["items"]): [string, number][] {
  const quantities = new Map<string, number>();
  for (const { bookId, quantity } of items)
    quantities.set(bookId, (quantities.get(bookId) ?? 0) + quantity);
  return [...quantities].toSorted(([a], [b]) => byId(a, b));
}

export const orderRoutes = (database: DbPlugin) =>
  new Elysia({ prefix: "/orders" }).use(database).post(
    "/",
    async ({ db, body, status }) => {
      const order = await db.begin(async (tx) => {
        const items: Static<typeof OrderItem>[] = [];
        for (const [bookId, quantity] of merge(body.items)) {
          const [book] = prices(
            await tx`
            UPDATE books SET stock = stock - ${quantity}
            WHERE id = ${bookId} AND stock >= ${quantity}
            RETURNING price_cents`,
          );
          if (book === undefined) throw new OutOfStockError(bookId);
          items.push({ bookId, quantity, priceCents: book.priceCents });
        }
        const totalCents = items.reduce((sum, item) => sum + item.priceCents * item.quantity, 0);
        const [created] = orders(
          await tx`
          INSERT INTO orders ${tx({ totalCents })} RETURNING id, total_cents, created_at`,
        );
        if (created === undefined) throw new RowShapeError("INSERT INTO orders returned no row");
        await tx`INSERT INTO order_items ${tx(items.map((item) => ({ orderId: created.id, ...item })))}`;
        return { ...created, items };
      });
      return status(201, order);
    },
    { body: NewOrder, response: { 201: Order } },
  );
