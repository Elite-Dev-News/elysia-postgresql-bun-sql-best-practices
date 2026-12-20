import { SQL } from "bun";

const db = new SQL({ max: 2, connectionTimeout: 2 });
const kept: SQL[] = [];

async function leak(keep: boolean): Promise<void> {
  const conn = await db.reserve();
  if (keep) kept.push(conn);
  await conn`SELECT 1`;
}

await leak(false);
await leak(false);
Bun.gc(true);
let started = performance.now();
await db`SELECT 1`;
console.log(
  `2 leaked, unreferenced, after Bun.gc(): next query in ${Math.round(performance.now() - started)} ms`,
);

await leak(true);
await leak(true);
Bun.gc(true);
started = performance.now();
const next = db`SELECT 1`.then(() => "done");
const result = await Promise.race([next, Bun.sleep(5000).then(() => "still waiting")]);
console.log(
  `2 leaked, still referenced, after Bun.gc(): ${result} at ${Math.round(performance.now() - started)} ms`,
);
process.exit(0);
