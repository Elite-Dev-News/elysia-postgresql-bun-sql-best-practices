import type { SQL } from "bun";
import { Elysia } from "elysia";

export const dbPlugin = (db: SQL) => new Elysia({ name: "db" }).decorate("db", db);

export type DbPlugin = ReturnType<typeof dbPlugin>;
