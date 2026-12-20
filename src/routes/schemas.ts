import { t } from "elysia";

export const Id = t.String({ pattern: "^[1-9][0-9]{0,17}$" });

export const IdParams = t.Object({ id: Id });

export const ErrorBody = t.Object({ error: t.String(), message: t.String() });

export const Author = t.Object({
  id: t.String(),
  name: t.String(),
  createdAt: t.Date(),
});

export const NewAuthor = t.Object({ name: t.String({ minLength: 1, maxLength: 200 }) });

export const Book = t.Object({
  id: t.String(),
  isbn: t.String(),
  title: t.String(),
  authorId: t.String(),
  priceCents: t.Integer(),
  stock: t.Integer(),
  createdAt: t.Date(),
});

export const NewBook = t.Object({
  isbn: t.String({ pattern: "^[0-9]{13}$" }),
  title: t.String({ minLength: 1, maxLength: 300 }),
  authorId: Id,
  priceCents: t.Integer({ minimum: 0 }),
  stock: t.Integer({ minimum: 0, default: 0 }),
});

export const BookPage = t.Object({ items: t.Array(Book), next: t.Union([t.String(), t.Null()]) });

export const PageQuery = t.Object({
  after: t.Optional(Id),
  limit: t.Integer({ minimum: 1, maximum: 100, default: 20 }),
});

export const Stats = t.Object({ authors: t.Integer(), books: t.Integer(), orders: t.Integer() });

export const NewOrder = t.Object({
  items: t.Array(t.Object({ bookId: Id, quantity: t.Integer({ minimum: 1, maximum: 10 }) }), {
    minItems: 1,
    maxItems: 20,
  }),
});

export const OrderItem = t.Object({
  bookId: t.String(),
  quantity: t.Integer(),
  priceCents: t.Integer(),
});

export const Order = t.Object({
  id: t.String(),
  totalCents: t.Integer(),
  createdAt: t.Date(),
  items: t.Array(OrderItem),
});
