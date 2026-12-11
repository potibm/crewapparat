import { describe, expect, it } from "vitest";
import {
  isTrustedThemeMessage,
  themeFromMessage,
  themeFromQuery,
} from "./embedTheme";

describe("themeFromQuery", () => {
  it("reads an explicit theme", () => {
    expect(themeFromQuery("?theme=light")).toBe("light");
    expect(themeFromQuery("?theme=dark")).toBe("dark");
  });

  it("ignores anything else", () => {
    expect(themeFromQuery("")).toBeNull();
    expect(themeFromQuery("?theme=auto")).toBeNull();
  });
});

describe("themeFromMessage", () => {
  it("accepts the dashboard's theme message", () => {
    expect(
      themeFromMessage({ type: "crewapparat:theme", theme: "light" }),
    ).toBe("light");
  });

  it.each([
    null,
    "dark",
    { type: "other", theme: "dark" },
    { type: "crewapparat:theme", theme: "blue" },
  ])("rejects %o", (data) => {
    expect(themeFromMessage(data)).toBeNull();
  });
});

describe("isTrustedThemeMessage", () => {
  const parent = {} as MessageEventSource;
  const allowed = ["https://homepage.example.org"];

  it("accepts the parent window from an allowed origin", () => {
    expect(
      isTrustedThemeMessage(
        { origin: "https://homepage.example.org", source: parent },
        parent,
        allowed,
      ),
    ).toBe(true);
  });

  it("rejects other origins, other windows and top-level pages", () => {
    expect(
      isTrustedThemeMessage(
        { origin: "https://evil.example", source: parent },
        parent,
        allowed,
      ),
    ).toBe(false);
    expect(
      isTrustedThemeMessage(
        { origin: "https://homepage.example.org", source: {} as Window },
        parent,
        allowed,
      ),
    ).toBe(false);
    expect(
      isTrustedThemeMessage(
        { origin: "https://homepage.example.org", source: null },
        null,
        allowed,
      ),
    ).toBe(false);
  });
});
