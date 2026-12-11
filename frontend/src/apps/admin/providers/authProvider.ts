import { createLogger } from "@core/logger/logger";
import { UserManager } from "oidc-client-ts";
import { AuthProvider } from "react-admin";
import type { AuthRedirectResult } from "react-admin";
import { safeReturnTo } from "./returnTo";
import type { CodeOfConductRecord } from "../resources/code-of-conduct/code-of-conduct.types";

const log = createLogger("Auth");

let userManager: UserManager | null = null;
let activeCallbackPromise: Promise<AuthRedirectResult | void> | null = null;

export interface CanAccessParams {
  action: string;
  resource: string;
  record?: unknown;
}

export const configureOidc = (authority: string, clientId: string) => {
  userManager = new UserManager({
    authority,
    client_id: clientId,
    // No dedicated callback path: React Admin lives at the root and processes the
    // `?code=` parameter on the login page itself. A `/auth-callback` route
    // would lead nowhere, because no such route exists.
    redirect_uri: globalThis.location.origin + "/auth-callback",
    // Used by the embedded widgets (/embed/*): inside an iframe a full-page
    // redirect to the IdP is not possible, so they sign in via a popup.
    popup_redirect_uri: globalThis.location.origin + "/auth-popup-callback",
    post_logout_redirect_uri: `${globalThis.location.origin}/`,
    response_type: "code",
    scope: "openid profile email groups federated:id",
  });
};

/** The configured OIDC client, or null when OIDC is not active. */
export const getUserManager = (): UserManager | null => userManager;

interface MeData {
  id: string;
  handle: string;
  realname: string;
  email: string;
  pronouns?: string;
  avatar_url?: string;
  is_admin: boolean;
  code_of_conduct: CodeOfConductRecord | null;
  code_of_conduct_accepted_at: string | null;
}

let meCache: { data: MeData; expires: number } | null = null;
let mePromise: Promise<MeData | null> | null = null;
const ME_TTL_MS = 60_000;

/**
 * Why the logged-in user could not be resolved to an organizer record.
 * - not_found: no organizer carries the user's email address
 * - conflict: the organizer is linked to a different login
 * - email_missing: the IdP sent no email claim
 * - email_unverified: the IdP marked the email as unverified
 * - unknown: any other failure (server error, network, ...)
 */
export type MeProblemReason =
  "not_found" | "conflict" | "email_missing" | "email_unverified" | "unknown";

export interface MeProblem {
  reason: MeProblemReason;
  status?: number;
  detail?: string;
  email?: string;
}

let meProblem: MeProblem | null = null;

/** The reason of the last failed fetchMe(), or null. */
export const getMeProblem = (): MeProblem | null => meProblem;

const reasonForStatus = (status: number): MeProblemReason => {
  switch (status) {
    case 404:
      return "not_found";
    case 409:
      return "conflict";
    case 400:
      return "email_missing";
    case 403:
      return "email_unverified";
    default:
      return "unknown";
  }
};

const problemFromResponse = async (res: Response): Promise<MeProblem> => {
  let detail: string | undefined;
  try {
    const body = (await res.json()) as { detail?: unknown };
    if (typeof body.detail === "string") detail = body.detail;
  } catch {
    // Not a problem+json body; the status code is enough.
  }

  let email: string | undefined;
  try {
    const user = await userManager?.getUser();
    email = user?.profile.email;
  } catch {
    // Ignore: the email is only used to make the message more helpful.
  }

  return {
    reason: reasonForStatus(res.status),
    status: res.status,
    detail,
    email,
  };
};

/**
 * Links the logged-in user to the organizer with the same email address.
 * For admins without a record, the backend provisions one. Returns null on
 * success, otherwise the reason why linking failed.
 */
export const linkMe = async (): Promise<MeProblem | null> => {
  try {
    const token = await getAccessToken();
    const res = await fetch("/api/admin/me/link", {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    return res.ok ? null : await problemFromResponse(res);
  } catch (error) {
    log.warn("Failed to link /me", error);
    return { reason: "unknown" };
  }
};

export const fetchMe = async (): Promise<MeData | null> => {
  const now = Date.now();
  if (meCache && meCache.expires > now) return meCache.data;
  if (mePromise) return mePromise;

  mePromise = (async () => {
    try {
      const token = await getAccessToken();
      if (!token) {
        // Not logged in (or the session expired): there is no profile to load,
        // and that is not a problem to report. React Admin's checkAuth takes
        // the visitor to the login page instead.
        meProblem = null;
        return null;
      }

      const headers: HeadersInit = { Authorization: `Bearer ${token}` };
      let res = await fetch("/api/admin/me", { headers });

      // First-login linking per concept §4.1.5: try to link once, then retry.
      if (res.status === 404) {
        const linkProblem = await linkMe();
        if (linkProblem) {
          meProblem = linkProblem;
          return null;
        }
        res = await fetch("/api/admin/me", { headers });
      }

      if (res.status === 401) {
        // The backend no longer accepts the token: treat it like being logged
        // out rather than as a broken profile.
        meProblem = null;
        return null;
      }

      if (res.ok) {
        const data = (await res.json()) as MeData;
        meCache = { data, expires: Date.now() + ME_TTL_MS };
        meProblem = null;
        return data;
      }

      meProblem = await problemFromResponse(res);
      return null;
    } catch (error) {
      log.warn("Failed to fetch /me", error);
      meProblem = { reason: "unknown" };
      return null;
    } finally {
      mePromise = null;
    }
  })();

  return mePromise;
};

export const invalidateMe = (): void => {
  meCache = null;
  mePromise = null;
  meProblem = null;
};

export const authProvider: AuthProvider = {
  login: (params?: { returnTo?: unknown }) => {
    if (!userManager) throw new Error("OIDC not configured");
    // Carry the page the user wanted (including its query, e.g. a search
    // term) through the IdP round trip. oidc-client-ts keeps this state in
    // its own store, keyed by the OAuth `state`; it is validated again on the
    // way back.
    const returnTo = safeReturnTo(params?.returnTo);
    return userManager.signinRedirect(
      returnTo ? { state: { returnTo } } : undefined,
    );
  },

  handleCallback: async () => {
    if (!userManager) throw new Error("OIDC not configured");

    if (activeCallbackPromise) {
      return activeCallbackPromise;
    }

    activeCallbackPromise = userManager
      .signinRedirectCallback()
      .then((user): AuthRedirectResult | void => {
        const state = user.state as { returnTo?: unknown } | undefined;
        const returnTo = safeReturnTo(state?.returnTo);
        if (returnTo) return { redirectTo: returnTo };
      })
      .catch((error) => {
        log.error("Authentication error in callback:", error);
        throw error instanceof Error ? error : new Error(String(error));
      })
      .finally(() => {
        activeCallbackPromise = null;
      });

    return activeCallbackPromise;
  },

  checkAuth: async () => {
    if (!userManager) throw new Error("OIDC not configured");

    const user = await userManager.getUser();
    if (!user || user.expired) {
      throw new Error("User not authenticated or token expired");
    }
  },

  checkError: (error) => {
    if (error.status === 428) {
      // A new Code of Conduct version was published while the user is working:
      // reload so the acceptance gate kicks in again.
      globalThis.location.reload();

      return Promise.resolve();
    }

    if (error.status === 401 || error.status === 403) {
      return Promise.reject(new Error("Unauthorized API access"));
    }

    return Promise.resolve();
  },

  logout: async () => {
    invalidateMe();
    if (!userManager) return;

    try {
      const user = await userManager.getUser();
      if (user) {
        await userManager.signoutRedirect();
      } else {
        await userManager.removeUser();
      }
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes("No end session endpoint")
      ) {
        log.warn(
          "IdP does not support end session endpoint, clearing local data.",
        );
        await userManager.removeUser();
      } else {
        throw error instanceof Error ? error : new Error(String(error));
      }
    }
  },

  getIdentity: async () => {
    const data = await fetchMe();
    if (data) {
      return {
        id: data.id,
        fullName: data.realname || data.handle,
        avatar: data.avatar_url,
      };
    }

    if (!userManager) throw new Error("OIDC not configured");

    const user = await userManager.getUser();
    if (user?.profile) {
      return {
        id: user.profile.sub,
        fullName: user.profile.name || user.profile.preferred_username,
        avatar: user.profile.picture,
      };
    }
    throw new Error("No identity profile found");
  },

  getPermissions: async () => {
    const data = await fetchMe();
    if (data) return data.is_admin ? ["admin"] : [];

    if (!userManager) return [];

    const user = await userManager.getUser();
    return user ? user.profile.roles : [];
  },

  canAccess: async ({
    action,
    resource,
    record,
  }: CanAccessParams): Promise<boolean> => {
    // An unlinked (not provisioned) user must see nothing.
    const me = await fetchMe();
    if (!me) return false;

    const permissions = (await authProvider.getPermissions?.({})) ?? [];
    const isAdmin = Array.isArray(permissions) && permissions.includes("admin");

    if (isAdmin) return true;

    if (action === "list") {
      return true;
    }

    if (resource === "organizers" && action === "edit") {
      // useEditController calls canAccess without a record -> allow load,
      // OrganizerEdit enforces ownership afterwards.
      if (!record) return true;
      const permissions = (await authProvider.getPermissions?.({})) ?? [];
      const isAdmin =
        Array.isArray(permissions) && permissions.includes("admin");
      if (isAdmin) return true;
      const identity = await authProvider.getIdentity?.();
      const recordId = (record as { id?: string } | null | undefined)?.id;
      return recordId === identity?.id;
    }
    if (resource === "organizers" && (action === "show" || action === "view")) {
      return true;
    }

    if (
      resource === "invites" &&
      (action === "create" ||
        action === "edit" ||
        action === "show" ||
        action === "view")
    ) {
      return true;
    }

    if (
      resource === "code-of-conducts" &&
      (action === "show" || action === "view" || action === "list")
    ) {
      return true;
    }

    return false;
  },
};

export const getAccessToken = async (): Promise<string | null> => {
  if (!userManager) {
    log.warn("getAccessToken: userManager is null");
    return null;
  }
  const user = await userManager.getUser();
  if (!user) {
    log.warn("getAccessToken: no user found");
    return null;
  }
  if (user.expired) {
    log.warn("getAccessToken: user token expired");
    return null;
  }
  const token = user.access_token ?? user.id_token ?? null;
  if (!token) {
    log.warn("getAccessToken: no access_token or id_token found");
  }
  return token;
};
