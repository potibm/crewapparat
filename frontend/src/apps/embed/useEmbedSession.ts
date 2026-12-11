import { useCallback, useEffect, useState } from "react";
import { getUserManager } from "@admin/providers/authProvider";
import { getValidAccessToken } from "./embedApi";

export type SessionState = "loading" | "signed_in" | "signed_out";

/**
 * Tracks whether this widget has a valid session. Sessions live in the tab's
 * sessionStorage of this origin, so all widgets on one dashboard tab share a
 * single login; a login in one widget wakes up the others via the storage
 * event.
 */
export const useEmbedSession = () => {
  const [state, setState] = useState<SessionState>("loading");
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const token = await getValidAccessToken();
    setState(token ? "signed_in" : "signed_out");
  }, []);

  useEffect(() => {
    void refresh();

    const manager = getUserManager();
    const onChange = () => void refresh();
    manager?.events.addUserLoaded(onChange);
    manager?.events.addUserUnloaded(onChange);
    manager?.events.addAccessTokenExpired(onChange);
    globalThis.addEventListener("storage", onChange);

    return () => {
      manager?.events.removeUserLoaded(onChange);
      manager?.events.removeUserUnloaded(onChange);
      manager?.events.removeAccessTokenExpired(onChange);
      globalThis.removeEventListener("storage", onChange);
    };
  }, [refresh]);

  const signIn = useCallback(async () => {
    const manager = getUserManager();
    if (!manager) {
      setError("Login is not configured.");
      return;
    }
    setError(null);
    try {
      await manager.signinPopup();
      await refresh();
    } catch {
      setError("Login was cancelled or blocked by the browser.");
    }
  }, [refresh]);

  const markSignedOut = useCallback(() => setState("signed_out"), []);

  return { state, error, signIn, markSignedOut };
};
