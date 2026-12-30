import {
  AppBar,
  AppBarProps,
  TitlePortal,
  Layout,
  LayoutProps,
  MenuProps,
  Menu,
  UserMenu,
  Logout,
} from "react-admin";
import { Typography, Box, CircularProgress } from "@mui/material";
import { Logo } from "@core/logo/Logo";
import { useAppConfig } from "@core/config/useConfig";
import { useMyCodeOfConduct } from "../components/code-of-conduct/useMyCodeOfConduct";
import { CodeOfConductAcceptance } from "../components/code-of-conduct/CodeOfConductAcceptance";
import { MissingOrganizer } from "../components/auth/MissingOrganizer";
import { ParticipationReminder } from "../components/participation/ParticipationReminder";

const MyUserMenu = () => (
  <UserMenu>
    <Logout />
  </UserMenu>
);

export const MyAppBar = (props: AppBarProps) => (
  <AppBar {...props} userMenu={<MyUserMenu />} color="secondary">
    {/* minWidth 0 lets the texts give way, so the buttons on the right stay on a phone. */}
    <Box sx={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center" }}>
      <Logo
        style={{
          height: "32px",
          width: "32px",
          marginRight: "12px",
        }}
      />

      <Typography
        variant="h6"
        color="inherit"
        noWrap
        sx={{
          minWidth: 0,
          fontWeight: 100,
          letterSpacing: ".1rem",
          textTransform: "uppercase",
          marginRight: { sm: 1, md: "10em" },
          // No room for it on a phone.
          display: { xs: "none", sm: "block" },
        }}
      >
        Crewapparat
      </Typography>
      {/* Inline, so that a long title ends in an ellipsis. */}
      <TitlePortal
        sx={{
          minWidth: 0,
          "& .RaConfigurable-root": { display: "inline" },
        }}
      />
    </Box>
  </AppBar>
);

export const MyMenu = (props: MenuProps) => {
  const { version } = useAppConfig();

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <Box sx={{ flex: 1 }}>
        <Menu {...props} />
      </Box>

      <Box sx={{ p: 2, textAlign: "center" }}>
        <Typography variant="caption" color="text.secondary">
          Version: {version}
        </Typography>
      </Box>
    </Box>
  );
};

export const MyLayout = (props: LayoutProps) => {
  const { state, codeOfConduct, problem, accept } = useMyCodeOfConduct();

  if (state === "checking") {
    return (
      <Box
        sx={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <CircularProgress />
      </Box>
    );
  }

  if (state === "unavailable" && problem) {
    return (
      <MissingOrganizer
        problem={problem}
        // A full reload also resets React Admin's cached permissions.
        onRetry={() => globalThis.location.reload()}
      />
    );
  }

  if (state === "required" && codeOfConduct) {
    return (
      <CodeOfConductAcceptance
        key={codeOfConduct.id}
        codeOfConduct={codeOfConduct}
        onAccept={accept}
      />
    );
  }

  return (
    <Layout {...props} appBar={MyAppBar} menu={MyMenu}>
      <ParticipationReminder />
      {props.children}
    </Layout>
  );
};
