import { Elysia } from "elysia";
import { loadConfig } from "../src/config.ts";
import { createDb } from "../src/db.ts";

const config = loadConfig(process.env);
const db = createDb(config.db);

const app = new Elysia()
  .onStop(async () => {
    await db.close({ timeout: 5 });
    console.log("onStop: pool closed");
  })
  .get("/report", async () => {
    await db`SELECT pg_sleep(1)`;
    return "report done";
  })
  .listen({ hostname: config.hostname, port: config.port });

process.once("SIGTERM", () => {
  void app.stop().then(() => {
    console.log("app.stop() resolved, exiting");
    process.exit(0);
  });
});
