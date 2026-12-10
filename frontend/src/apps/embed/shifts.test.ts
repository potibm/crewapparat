import { describe, expect, it } from "vitest";
import { groupShiftsByDay, isRunning, type MyShift } from "./shifts";

const shift = (start: string, end: string): MyShift => ({
  role: "infodesk",
  title: "Infodesk shift",
  start,
  end,
});

describe("groupShiftsByDay", () => {
  it("groups consecutive shifts of the same local day", () => {
    const a = shift("2026-08-07T10:00:00", "2026-08-07T11:00:00");
    const b = shift("2026-08-07T14:00:00", "2026-08-07T15:00:00");
    const c = shift("2026-08-08T09:00:00", "2026-08-08T10:00:00");

    const days = groupShiftsByDay([a, b, c], "en-GB");

    expect(days).toHaveLength(2);
    expect(days[0].shifts).toEqual([a, b]);
    expect(days[1].shifts).toEqual([c]);
    expect(days[0].label).toContain("7");
  });

  it("returns no days without shifts", () => {
    expect(groupShiftsByDay([], "en-GB")).toEqual([]);
  });
});

describe("isRunning", () => {
  const s = shift("2026-08-07T10:00:00Z", "2026-08-07T11:00:00Z");

  it("is true between start and end", () => {
    expect(isRunning(s, new Date("2026-08-07T10:30:00Z"))).toBe(true);
  });

  it("is false at the end and before the start", () => {
    expect(isRunning(s, new Date("2026-08-07T11:00:00Z"))).toBe(false);
    expect(isRunning(s, new Date("2026-08-07T09:59:00Z"))).toBe(false);
  });
});
