import type { ParticipationRecord } from "../../resources/participation/participation.types";

/**
 * An organizer still owes a reply for the active year when there is no
 * participation yet or it is still pending.
 */
export const needsParticipationReminder = (
  participation: Pick<ParticipationRecord, "status"> | undefined,
): boolean => !participation || participation.status === "pending";
