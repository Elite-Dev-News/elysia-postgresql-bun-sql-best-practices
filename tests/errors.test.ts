import { SQL } from "bun";
import { describe, expect, it } from "bun:test";
import { type ApiError, type ApiErrorCode, OutOfStockError, toApiError } from "../src/errors.ts";

const serverError = (errno: string) =>
  new SQL.PostgresError("raw server message", {
    code: "ERR_POSTGRES_SERVER_ERROR",
    errno,
    constraint: "books_isbn_key",
  });

type Case = readonly [
  scenario: string,
  error: Error,
  status: ApiError["status"],
  code: ApiErrorCode,
  message: string,
];

describe("toApiError", () => {
  const cases: readonly Case[] = [
    [
      "unique violation is a 409 conflict",
      serverError("23505"),
      409,
      "conflict",
      "That value already exists",
    ],
    [
      "foreign key violation is a 409",
      serverError("23503"),
      409,
      "conflict",
      "A linked row is missing or still in use",
    ],
    [
      "bad input syntax is a 400",
      serverError("22P02"),
      400,
      "invalid_input",
      "Invalid input value",
    ],
    [
      "statement timeout is a 503",
      serverError("57014"),
      503,
      "db_unavailable",
      "The database is busy, try again",
    ],
    [
      "an unmapped SQLSTATE is a generic 500",
      serverError("42601"),
      500,
      "internal",
      "Something went wrong",
    ],
    [
      "a refused connection is a 503",
      new SQL.PostgresError("Failed to connect", { code: "ERR_POSTGRES_CONNECTION_REFUSED" }),
      503,
      "db_unavailable",
      "The database is busy, try again",
    ],
    [
      "out of stock is a 409",
      new OutOfStockError("7"),
      409,
      "out_of_stock",
      "book 7 is out of stock or does not exist",
    ],
  ];

  it.each(cases)("%s", (_scenario, error, status, code, message) => {
    expect(toApiError(error)).toEqual({ status, body: { error: code, message } });
  });

  it("never puts the constraint name or server message in the body", () => {
    expect(JSON.stringify(toApiError(serverError("23505")))).not.toMatch(
      /books_isbn_key|raw server message/,
    );
  });

  it("leaves errors that are not database errors to the caller", () => {
    expect(toApiError(new Error("boom"))).toBeUndefined();
  });
});
