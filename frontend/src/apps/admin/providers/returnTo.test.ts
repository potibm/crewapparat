import { describe, expect, it } from "vitest";
import { safeReturnTo } from "./returnTo";

describe("safeReturnTo", () => {
  it("keeps same-origin paths with query and hash", () => {
    expect(safeReturnTo("/organizer-search?q=a%26b")).toBe(
      "/organizer-search?q=a%26b",
    );
    expect(safeReturnTo("/organizers/1/show#x")).toBe("/organizers/1/show#x");
  });

  it("does not mistake similar paths for blocked ones", () => {
    expect(safeReturnTo("/login-help")).toBe("/login-help");
  });

  it.each([
    undefined,
    null,
    42,
    "",
    "organizers",
    "https://evil.example",
    "//evil.example/x",
    "/\\evil.example",
    "/\t/evil.example",
    "/%0a/x\n",
    "javascript:alert(1)",
    "/login",
    "/auth-callback?code=x",
    "/auth-popup-callback",
    "/login/callback",
    "/" + "a".repeat(3000),
  ])("rejects %s", (value) => {
    expect(safeReturnTo(value)).toBeNull();
  });
});
