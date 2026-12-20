import { SQL } from "bun";
import { Elysia } from "elysia";
import { INTERNAL, toApiError } from "../errors.ts";
import type { Log } from "../log.ts";

function describe(error: unknown): Record<string, unknown> {
  if (error instanceof SQL.PostgresError) {
    return {
      name: error.name,
      code: error.code,
      errno: error.errno,
      constraint: error.constraint,
      message: error.message,
    };
  }
  if (error instanceof Error) return { name: error.name, message: error.message };
  return { value: String(error) };
}

const ELYSIA_CODES: ReadonlySet<string> = new Set([
  "NOT_FOUND",
  "PARSE",
  "INTERNAL_SERVER_ERROR",
  "INVALID_COOKIE_SIGNATURE",
  "INVALID_FILE_TYPE",
]);

export const errorPlugin = (log: Log) =>
  new Elysia({ name: "errors" }).onError({ as: "global" }, ({ code, error, status, request }) => {
    if (typeof code === "number" || ELYSIA_CODES.has(code)) return;
    if (code === "VALIDATION" && error.type !== "response") {
      const where = `${error.type}${error.valueError?.path ?? ""}`;
      return status(422, {
        error: "invalid_input",
        message: `${where}: ${error.valueError?.message ?? "is invalid"}`,
      });
    }
    const mapped = toApiError(error) ?? INTERNAL;
    if (mapped.status >= 500)
      log("error", "request failed", { path: new URL(request.url).pathname, err: describe(error) });
    return status(mapped.status, mapped.body);
  });
