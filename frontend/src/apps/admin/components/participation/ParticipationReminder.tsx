import { useEffect, useState } from "react";
import { useGetList, useCreatePath } from "react-admin";
import { Link, useLocation } from "react-router";
import { Alert, Button } from "@mui/material";
import { fetchMe } from "../../providers/authProvider";
import type { ParticipationRecord } from "../../resources/participation/participation.types";
import {
  needsParticipationReminder,
  PARTICIPATION_TAB_PATH,
} from "./participationReminder.logic";

/**
 * Banner shown on every page while the logged-in organizer has not replied
 * whether they join the active event year.
 */
export const ParticipationReminder = () => {
  const [organizerId, setOrganizerId] = useState<string | null>(null);
  const location = useLocation();
  const createPath = useCreatePath();

  useEffect(() => {
    let cancelled = false;

    void fetchMe().then((me) => {
      if (!cancelled) setOrganizerId(me?.id ?? null);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const { data: eventYears } = useGetList(
    "event-years",
    { pagination: { page: 1, perPage: 100 } },
    { enabled: !!organizerId },
  );
  const activeYear = (
    eventYears as { is_active?: boolean; year: string }[] | undefined
  )?.find((y) => y.is_active)?.year;

  // Same query as the participation form, so saving there refreshes this.
  const { data: participations, isPending } = useGetList(
    "participations",
    {
      pagination: { page: 1, perPage: 100 },
      filter: { organizer_id: organizerId, event_year_id: activeYear },
    },
    { enabled: !!organizerId && !!activeYear },
  );

  if (!organizerId || !activeYear || isPending) return null;

  const participation = participations?.[0] as ParticipationRecord | undefined;

  if (!needsParticipationReminder(participation)) return null;

  const editPath = createPath({
    resource: "organizers",
    type: "edit",
    id: organizerId,
  });
  // The participation form lives in its own tab of the profile.
  const participationPath = `${editPath}/${PARTICIPATION_TAB_PATH}`;
  const onParticipationTab = location.pathname === participationPath;

  return (
    <Alert
      severity="warning"
      sx={{ mb: 2 }}
      action={
        onParticipationTab ? undefined : (
          <Button
            component={Link}
            to={participationPath}
            color="inherit"
            size="small"
          >
            Reply now
          </Button>
        )
      }
    >
      {onParticipationTab
        ? `Please let us know below whether you join ${activeYear}.`
        : `You have not told us yet whether you join ${activeYear}.`}
    </Alert>
  );
};
