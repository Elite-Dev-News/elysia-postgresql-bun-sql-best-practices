import type { Static, TSchema } from "@sinclair/typebox";
import { TypeCompiler } from "@sinclair/typebox/compiler";

export class RowShapeError extends Error {
  override name = "RowShapeError";
}

export function rowsOf<T extends TSchema>(schema: T): (result: unknown) => Static<T>[] {
  const check = TypeCompiler.Compile(schema);
  return (result) => {
    if (!Array.isArray(result)) throw new RowShapeError("query result is not an array");
    const rows: Static<T>[] = [];
    for (const row of result) {
      if (!check.Check(row)) {
        const first = check.Errors(row).First();
        throw new RowShapeError(
          `unexpected row shape at ${first?.path ?? "/"}: ${first?.message ?? "invalid"}`,
        );
      }
      rows.push(row);
    }
    return rows;
  };
}
