import { HttpError } from "react-admin";
import { describe, expect, it } from "vitest";
import { problemMessage, withProblemDetail } from "./dataProvider";

describe("problemMessage", () => {
  it("prefers the detail of a problem body", () => {
    expect(
      problemMessage({ title: "Conflict", detail: "Email already exists" }),
    ).toBe("Email already exists");
  });

  it("falls back to the title", () => {
    expect(problemMessage({ title: "Conflict" })).toBe("Conflict");
  });

  it("ignores bodies without problem fields", () => {
    expect(problemMessage(undefined)).toBeUndefined();
    expect(problemMessage("plain")).toBeUndefined();
    expect(problemMessage({ foo: "bar" })).toBeUndefined();
  });
});

describe("withProblemDetail", () => {
  it("replaces an empty HttpError message with the problem detail", () => {
    const body = { title: "Conflict", status: 409, detail: "Already exists" };
    const result = withProblemDetail(new HttpError("", 409, body));

    expect(result).toBeInstanceOf(HttpError);
    expect((result as HttpError).message).toBe("Already exists");
    expect((result as HttpError).status).toBe(409);
    expect((result as HttpError).body).toEqual(body);
  });

  it("passes other errors through", () => {
    const error = new Error("boom");
    expect(withProblemDetail(error)).toBe(error);
  });
});
