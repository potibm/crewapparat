import { describe, expect, it } from "vitest";
import { needsParticipationReminder } from "./participationReminder.logic";

describe("needsParticipationReminder", () => {
  it("reminds when there is no participation", () => {
    expect(needsParticipationReminder(undefined)).toBe(true);
  });

  it("reminds while the participation is pending", () => {
    expect(needsParticipationReminder({ status: "pending" })).toBe(true);
  });

  it.each(["confirmed", "declined"] as const)(
    "does not remind once the status is %s",
    (status) => {
      expect(needsParticipationReminder({ status })).toBe(false);
    },
  );
});
