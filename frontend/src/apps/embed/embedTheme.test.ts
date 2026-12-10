import { describe, expect, it } from "vitest";
import { themeFromMessage, themeFromQuery } from "./embedTheme";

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
