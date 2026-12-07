import { describe, expect, it } from "vitest";
import { toWebcalUrl } from "./calendarLink.api";

describe("toWebcalUrl", () => {
  it("replaces https with webcal", () => {
    expect(toWebcalUrl("https://crew.example.org/api/calendar/abc.ics")).toBe(
      "webcal://crew.example.org/api/calendar/abc.ics",
    );
  });

  it("replaces http with webcal", () => {
    expect(toWebcalUrl("http://localhost/api/calendar/abc.ics")).toBe(
      "webcal://localhost/api/calendar/abc.ics",
    );
  });
});
