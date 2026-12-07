import { describe, expect, it } from "vitest";
import type { ParticipationRecord } from "../participation/participation.types";
import {
  buildParticipationPrefill,
  findPreviousParticipation,
} from "./participationPrefill.logic";

const participation = (
  year: string,
  overrides: Partial<ParticipationRecord> = {},
): ParticipationRecord => ({
  id: `p-${year}`,
  organizer_id: "o-1",
  event_year_id: year,
  status: "confirmed",
  additional_paid_shirt: false,
  public_website_consent: false,
  ...overrides,
});

describe("findPreviousParticipation", () => {
  it("returns the latest participation before the active year", () => {
    const result = findPreviousParticipation(
      [participation("2023"), participation("2025"), participation("2024")],
      "2026",
    );

    expect(result?.event_year_id).toBe("2025");
  });

  it("ignores the active year and later years", () => {
    const result = findPreviousParticipation(
      [participation("2026"), participation("2027")],
      "2026",
    );

    expect(result).toBeUndefined();
  });
});

describe("buildParticipationPrefill", () => {
  it("returns undefined without a previous participation", () => {
    expect(buildParticipationPrefill(undefined, new Set())).toBeUndefined();
  });

  it("takes over the T-shirt size and only active teams", () => {
    const prefill = buildParticipationPrefill(
      participation("2025", {
        t_shirt_size: "L",
        teams: [
          { id: "t-active", name: "Infodesk" },
          { id: "t-gone", name: "Old team" },
        ],
      }),
      new Set(["t-active"]),
    );

    expect(prefill).toEqual({
      fromYear: "2025",
      tShirtSize: "L",
      teamIds: ["t-active"],
    });
  });

  it("falls back to an empty T-shirt size", () => {
    const prefill = buildParticipationPrefill(participation("2025"), new Set());

    expect(prefill?.tShirtSize).toBe("");
    expect(prefill?.teamIds).toEqual([]);
  });
});
