import { IconButton, Link, Tooltip, Typography } from "@mui/material";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { DiscordIcon } from "./OrganizerIcons";
import { OrganizerRecord } from "./organizer.types";
import { discordProfileUrl } from "./organizerValidation";

type DiscordRecord = Pick<
  OrganizerRecord,
  "discord_handle" | "discord_user_id"
>;

/** Discord username, linked to the profile when the user ID is known. */
export const DiscordContact = ({ record }: { record: DiscordRecord }) => {
  if (!record.discord_handle && !record.discord_user_id) {
    return <Typography variant="body1">—</Typography>;
  }

  if (!record.discord_user_id) {
    return <Typography variant="body1">{record.discord_handle}</Typography>;
  }

  return (
    <Link
      href={discordProfileUrl(record.discord_user_id)}
      target="_blank"
      rel="noopener noreferrer"
      sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}
    >
      {record.discord_handle || "Discord profile"}
      <OpenInNewIcon fontSize="inherit" />
    </Link>
  );
};

/** Compact icon button for the organizer list. */
export const DiscordContactButton = ({ record }: { record: DiscordRecord }) => {
  const hasDiscord = !!(record.discord_handle || record.discord_user_id);

  return (
    <Tooltip title={record.discord_handle || "No Discord"} arrow>
      <span>
        <IconButton
          size="small"
          component="a"
          aria-label="Discord"
          href={
            record.discord_user_id
              ? discordProfileUrl(record.discord_user_id)
              : undefined
          }
          target="_blank"
          rel="noopener noreferrer"
          disabled={!hasDiscord}
          onClick={(event) => event.stopPropagation()}
          sx={{ color: hasDiscord ? "action" : "action.disabled" }}
        >
          <DiscordIcon fontSize="small" />
        </IconButton>
      </span>
    </Tooltip>
  );
};
