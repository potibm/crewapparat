import { useCallback, useEffect, useState } from "react";
import { Confirm, useNotify } from "react-admin";
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import EventIcon from "@mui/icons-material/Event";
import {
  createMyCalendar,
  deleteMyCalendar,
  fetchMyCalendar,
  toWebcalUrl,
  type MyCalendar,
} from "./calendarLink.api";

const formatDate = (value?: string) =>
  value ? new Date(value).toLocaleString() : undefined;

/**
 * Lets the logged-in organizer subscribe to their own shifts. The link is
 * secret and shown only once; creating a new one disables the old one.
 */
export const CalendarLinkSection = () => {
  const notify = useNotify();
  const [calendar, setCalendar] = useState<MyCalendar | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<"reset" | "delete" | null>(null);

  const load = useCallback(async () => {
    try {
      setCalendar(await fetchMyCalendar());
    } catch {
      notify("Could not load your calendar link", { type: "error" });
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    setConfirm(null);
    setBusy(true);
    try {
      setCalendar(await createMyCalendar());
    } catch {
      notify("Could not create a calendar link", { type: "error" });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setConfirm(null);
    setBusy(true);
    try {
      await deleteMyCalendar();
      setCalendar({ active: false });
      notify("Calendar link turned off", { type: "info" });
    } catch {
      notify("Could not turn off the calendar link", { type: "error" });
    } finally {
      setBusy(false);
    }
  };

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      notify("Link copied", { type: "info" });
    } catch {
      notify("Could not copy the link", { type: "warning" });
    }
  };

  if (!calendar) return null;

  return (
    <Card sx={{ width: "100%", mb: 2 }}>
      <CardHeader title="Shift calendar" />
      <CardContent>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            Subscribe to your own shifts in your calendar app. Anyone who has
            the link can see your shifts, so keep it to yourself.
          </Typography>

          {calendar.url && (
            <>
              <Alert severity="success">
                Copy the link now: it is only shown once. If you lose it, create
                a new one.
              </Alert>
              <TextField
                value={calendar.url}
                size="small"
                fullWidth
                label="Calendar link"
                slotProps={{
                  input: {
                    readOnly: true,
                    endAdornment: (
                      <InputAdornment position="end">
                        <Tooltip title="Copy link">
                          <IconButton
                            onClick={() => void copy(calendar.url ?? "")}
                            edge="end"
                            aria-label="Copy link"
                          >
                            <ContentCopyIcon />
                          </IconButton>
                        </Tooltip>
                      </InputAdornment>
                    ),
                  },
                }}
              />
              <Button
                href={toWebcalUrl(calendar.url)}
                startIcon={<EventIcon />}
                variant="outlined"
                sx={{ alignSelf: "flex-start" }}
              >
                Open in calendar app
              </Button>
            </>
          )}

          {calendar.active && !calendar.url && (
            <Typography variant="body2">
              Your calendar link is active since{" "}
              {formatDate(calendar.created_at)}
              {calendar.last_used_at
                ? `, last fetched ${formatDate(calendar.last_used_at)}.`
                : ", not fetched yet."}
            </Typography>
          )}

          <Stack direction="row" spacing={1}>
            <Button
              variant="contained"
              disabled={busy}
              onClick={() =>
                calendar.active ? setConfirm("reset") : void create()
              }
            >
              {calendar.active ? "Create new link" : "Create calendar link"}
            </Button>
            {calendar.active && (
              <Button
                color="error"
                disabled={busy}
                onClick={() => setConfirm("delete")}
              >
                Turn off
              </Button>
            )}
          </Stack>
        </Stack>
      </CardContent>

      <Confirm
        isOpen={confirm === "reset"}
        title="Create a new calendar link?"
        content="Your current link stops working right away. You will have to subscribe again with the new link."
        onConfirm={() => void create()}
        onClose={() => setConfirm(null)}
      />
      <Confirm
        isOpen={confirm === "delete"}
        title="Turn off the calendar link?"
        content="Your current link stops working right away."
        onConfirm={() => void remove()}
        onClose={() => setConfirm(null)}
      />
    </Card>
  );
};
