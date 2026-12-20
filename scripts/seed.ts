import { loadConfig } from "../src/config.ts";
import { createDb } from "../src/db.ts";

const AUTHORS = [{ name: "George Orwell" }, { name: "Jane Austen" }, { name: "Frank Herbert" }];

const db = createDb(loadConfig(process.env).db);
try {
  await db.begin(async (tx) => {
    await tx`TRUNCATE order_items, orders, books, authors RESTART IDENTITY`;
    await tx`INSERT INTO authors ${tx(AUTHORS)}`;
    await tx`INSERT INTO books ${tx([
      { isbn: "9780451524935", title: "1984", authorId: "1", priceCents: 1299, stock: 5 },
      { isbn: "9780452284234", title: "Animal Farm", authorId: "1", priceCents: 999, stock: 3 },
      {
        isbn: "9780141439518",
        title: "Pride and Prejudice",
        authorId: "2",
        priceCents: 899,
        stock: 4,
      },
      {
        isbn: "9780141439662",
        title: "Sense and Sensibility",
        authorId: "2",
        priceCents: 950,
        stock: 2,
      },
      { isbn: "9780441172719", title: "Dune", authorId: "3", priceCents: 1499, stock: 6 },
      { isbn: "9780441013593", title: "Dune Messiah", authorId: "3", priceCents: 1099, stock: 1 },
    ])}`;
  });
  console.log("seeded 3 authors, 6 books");
} finally {
  await db.close({ timeout: 5 });
}
