import { useState } from "react";
import { useLogout } from "react-admin";
import { Alert, Box, Button, Paper, Stack, Typography } from "@mui/material";
import { Logo } from "@core/logo/Logo";
import type { MeProblem } from "../../providers/authProvider";

export interface MissingOrganizerProps {
  problem: MeProblem;
  onRetry: () => void;
}

interface ProblemText {
  title: string;
  body: string;
}

const describeProblem = (problem: MeProblem): ProblemText => {
  const who = problem.email ? ` (${problem.email})` : "";

  switch (problem.reason) {
    case "not_found":
      return {
        title: "No crew record found",
        body:
          `You are signed in${who}, but Crewapparat has no organizer record with this email address. ` +
          "Please ask a crew admin to add you, or to correct the email address stored for you, and try again.",
      };
    case "conflict":
      return {
        title: "Record linked to another account",
        body:
          `The organizer record for your email address${who} is already linked to a different login. ` +
          "Please ask a crew admin to sort this out.",
      };
    case "email_missing":
      return {
        title: "No email address received",
        body:
          "Your identity provider did not send an email address, so your login cannot be matched to an " +
          "organizer record. Please contact a crew admin.",
      };
    case "email_unverified":
      return {
        title: "Email address not verified",
        body: `Please verify your email address${who} with your identity provider and try again.`,
      };
    default:
      return {
        title: "Your profile could not be loaded",
        body:
          "Something went wrong while loading your organizer record. Please try again in a moment; " +
          "if the problem persists, contact a crew admin.",
      };
  }
};

/**
 * Shown instead of the admin layout when the logged-in user has no organizer
 * record, so they get an explanation rather than an empty page.
 */
export const MissingOrganizer = ({
  problem,
  onRetry,
}: MissingOrganizerProps) => {
  const logout = useLogout();
  const [loggingOut, setLoggingOut] = useState(false);
  const { title, body } = describeProblem(problem);

  const handleLogout = () => {
    setLoggingOut(true);
    void logout();
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        bgcolor: "background.default",
        display: "flex",
        justifyContent: "center",
        alignItems: "flex-start",
        py: { xs: 2, md: 8 },
        px: 2,
      }}
    >
      <Paper sx={{ width: "100%", maxWidth: 600, p: { xs: 2, md: 4 } }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 3 }}>
          <Logo style={{ height: "40px", width: "40px" }} />
          <Typography variant="h5">{title}</Typography>
        </Box>

        <Typography variant="body1" sx={{ mb: 2 }}>
          {body}
        </Typography>

        {problem.reason === "unknown" && problem.status && (
          <Alert severity="error" sx={{ mb: 2 }}>
            The server answered with status {problem.status}
            {problem.detail ? `: ${problem.detail}` : "."}
          </Alert>
        )}

        <Stack direction="row" spacing={2} sx={{ mt: 3 }}>
          <Button variant="contained" onClick={onRetry} disabled={loggingOut}>
            Try again
          </Button>
          <Button
            variant="outlined"
            onClick={handleLogout}
            disabled={loggingOut}
          >
            Log out
          </Button>
        </Stack>
      </Paper>
    </Box>
  );
};
