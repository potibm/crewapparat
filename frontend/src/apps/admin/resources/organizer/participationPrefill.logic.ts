import type { ParticipationRecord } from "../participation/participation.types";

export interface ParticipationPrefill {
  fromYear: string;
  tShirtSize: string;
  teamIds: string[];
}

/**
 * Picks the most recent participation before the given event year. Event year
 * ids are plain years ("2025"), so a numeric comparison orders them.
 */
export const findPreviousParticipation = (
  participations: ParticipationRecord[],
  activeYear: string,
): ParticipationRecord | undefined => {
  const active = Number(activeYear);

  return participations
    .filter((p) => Number(p.event_year_id) < active)
    .sort((a, b) => Number(b.event_year_id) - Number(a.event_year_id))[0];
};

/**
 * Builds the values a new participation is prefilled with: the T-shirt size
 * and the teams of the previous year, limited to teams that are still active.
 */
export const buildParticipationPrefill = (
  previous: ParticipationRecord | undefined,
  activeTeamIds: ReadonlySet<string>,
): ParticipationPrefill | undefined => {
  if (!previous) return undefined;

  return {
    fromYear: previous.event_year_id,
    tShirtSize: previous.t_shirt_size ?? "",
    teamIds: (previous.teams ?? [])
      .map((t) => t.id)
      .filter((id) => activeTeamIds.has(id)),
  };
};
