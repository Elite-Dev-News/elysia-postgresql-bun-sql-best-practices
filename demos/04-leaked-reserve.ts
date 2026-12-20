import type { ReservedSQL } from "bun";
import { createApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import { createDb } from "../src/db.ts";

type Mode = "leak" | "leak-kept" | "fixed";
const mode: Mode =
  process.argv[2] === "fixed" ? "fixed" : process.argv[2] === "leak-kept" ? "leak-kept" : "leak";
const config = loadConfig(process.env);
const db = createDb(config.db);
const auditTrail: ReservedSQL[] = [];

async function restock(): Promise<void> {
  const conn = await db.reserve();
  if (mode === "leak-kept") auditTrail.push(conn);
  if (mode !== "fixed") {
    await conn`UPDATE books SET stock = stock + 1 WHERE id = 1`;
    return;
  }
  try {
    await conn`UPDATE books SET stock = stock + 1 WHERE id = 1`;
  } finally {
    await conn.release();
  }
}

const app = createApp(db)
  .post("/demo/restock", async () => {
    await restock();
    return { ok: true };
  })
  .listen({ hostname: config.hostname, port: config.port });

console.log(
  `mode ${mode}: pool max ${config.db.max}, connectionTimeout ${config.db.connectionTimeoutS}s`,
);
process.once("SIGTERM", () => {
  void app.stop(true).finally(() => process.exit(0));
});
