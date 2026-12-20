import { SQL } from "bun";

export class OutOfStockError extends Error {
  override name = "OutOfStockError";
  readonly bookId: string;

  constructor(bookId: string) {
    super(`book ${bookId} is out of stock or does not exist`);
    this.bookId = bookId;
  }
}

export type ApiErrorCode =
  "conflict" | "out_of_stock" | "invalid_input" | "db_unavailable" | "internal";

export interface ApiError {
  readonly status: 400 | 409 | 500 | 503;
  readonly body: { readonly error: ApiErrorCode; readonly message: string };
}

const CONFLICT: ApiError = {
  status: 409,
  body: { error: "conflict", message: "That value already exists" },
};
const LINKED: ApiError = {
  status: 409,
  body: { error: "conflict", message: "A linked row is missing or still in use" },
};
const INVALID: ApiError = {
  status: 400,
  body: { error: "invalid_input", message: "Invalid input value" },
};
const UNAVAILABLE: ApiError = {
  status: 503,
  body: { error: "db_unavailable", message: "The database is busy, try again" },
};
export const INTERNAL: ApiError = {
  status: 500,
  body: { error: "internal", message: "Something went wrong" },
};

const BY_SQLSTATE: Readonly<Record<string, ApiError>> = {
  "23505": CONFLICT,
  "23503": LINKED,
  "23502": INVALID,
  "23514": INVALID,
  "22P02": INVALID,
  "57014": UNAVAILABLE,
  "40001": UNAVAILABLE,
  "40P01": UNAVAILABLE,
  "53300": UNAVAILABLE,
};

const UNAVAILABLE_CODES: ReadonlySet<string> = new Set([
  "ERR_POSTGRES_CONNECTION_REFUSED",
  "ERR_POSTGRES_CONNECTION_TIMEOUT",
  "ERR_POSTGRES_CONNECTION_CLOSED",
]);

export function toApiError(error: unknown): ApiError | undefined {
  if (error instanceof OutOfStockError) {
    return { status: 409, body: { error: "out_of_stock", message: error.message } };
  }
  if (!(error instanceof SQL.PostgresError)) return undefined;
  if (error.errno !== undefined) return BY_SQLSTATE[error.errno] ?? INTERNAL;
  return UNAVAILABLE_CODES.has(error.code) ? UNAVAILABLE : INTERNAL;
}
