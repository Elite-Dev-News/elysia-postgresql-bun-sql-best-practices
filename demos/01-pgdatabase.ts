import { SQL } from "bun";
import { loadConfig } from "../src/config.ts";
import { createDb } from "../src/db.ts";

const url = process.env.DATABASE_URL ?? "";
const first = (values: unknown[][]) => values[0]?.[0];
const plain = new SQL(url);
const fixed = createDb(loadConfig(process.env).db);

console.log("PGDATABASE                  =", process.env.PGDATABASE ?? "(not set)");
console.log("DATABASE_URL database       =", new URL(url).pathname.slice(1));
console.log(
  "new SQL(DATABASE_URL)       ->",
  first(await plain`SELECT current_database()`.values()),
);
console.log(
  "createDb (database option)  ->",
  first(await fixed`SELECT current_database()`.values()),
);
await Promise.all([plain.close(), fixed.close()]);
