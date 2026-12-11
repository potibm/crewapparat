import { Login, useLogin } from "react-admin";
import { useLocation } from "react-router";
import { Box, Button, Card, CardContent, Typography } from "@mui/material";
import Logo from "@core/logo/Logo";
import { useAppConfig } from "@core/config/useConfig";

export const OidcLogin = () => {
  const login = useLogin();
  const location = useLocation();
  // React Admin passes the page that required a login in the location state.
  const nextState = location.state as
    { nextPathname?: string; nextSearch?: string } | null | undefined;
  const returnTo = nextState?.nextPathname
    ? nextState.nextPathname + (nextState.nextSearch ?? "")
    : undefined;

  const { auth } = useAppConfig();

  const name = auth?.name || "IDP";

  return (
    <Login>
      <Card
        sx={{
          minWidth: 320,
          textAlign: "center",
          p: 3,
          backgroundColor: "background.paper",
          boxShadow: 4,
        }}
      >
        <CardContent>
          <Box sx={{ display: "flex", justifyContent: "center", mb: 2 }}>
            <Logo width={64} height={64} />
          </Box>

          <Typography variant="h5" component="h1" gutterBottom>
            Crewapparat
          </Typography>

          <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>
            Please login with your Identity Provider to access the admin panel.
          </Typography>

          <Button
            variant="contained"
            color="primary"
            fullWidth
            onClick={() => login({ returnTo })}
          >
            Login with {name}
          </Button>
        </CardContent>
      </Card>
    </Login>
  );
};
