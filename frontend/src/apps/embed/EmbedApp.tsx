import { useEffect, useState } from "react";
import { getUserManager } from "@admin/providers/authProvider";
import { OrganizerSearchWidget } from "./OrganizerSearchWidget";
import { MyShiftsWidget } from "./MyShiftsWidget";
import { EmbedLayout } from "./EmbedLayout";

export const EMBED_PREFIX = "/embed/";
export const POPUP_CALLBACK_PATH = "/auth-popup-callback";

/**
 * Small widgets meant to be shown in an iframe on a dashboard such as
 * gethomepage. They do not load React Admin and talk to the API with their
 * own login, so the dashboard never handles tokens or crew data.
 */
/** Removes trailing slashes without a backtracking regex. */
const trimTrailingSlashes = (path: string) => {
  let end = path.length;
  while (end > 0 && path[end - 1] === "/") end--;
  return path.slice(0, end);
};

export const EmbedApp = ({ path }: { path: string }) => {
  switch (trimTrailingSlashes(path)) {
    case "/embed/organizer-search":
      return <OrganizerSearchWidget />;
    case "/embed/my-shifts":
      return <MyShiftsWidget />;
    default:
      return (
        <EmbedLayout>
          <p>Unknown widget.</p>
        </EmbedLayout>
      );
  }
};

/**
 * Landing page of the login popup opened by a widget: hands the result back
 * to the widget (window.opener) and closes itself.
 */
export const PopupCallback = () => {
  const [failed, setFailed] = useState(() => getUserManager() === null);

  useEffect(() => {
    getUserManager()
      ?.signinPopupCallback()
      .catch(() => setFailed(true));
  }, []);

  return (
    <p style={{ padding: 16, fontFamily: "sans-serif" }}>
      {failed ? "Login failed. You can close this window." : "Signing in…"}
    </p>
  );
};
