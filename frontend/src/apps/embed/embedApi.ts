import { getUserManager } from "@admin/providers/authProvider";

/**
 * Why an embedded widget cannot show its data.
 * - signed_out: no valid session in this browser tab (or it expired)
 * - not_linked: the login is not linked to an organizer yet
 * - code_of_conduct: the current Code of Conduct has not been accepted
 * - error: anything else
 */
export type EmbedProblem =
  "signed_out" | "not_linked" | "code_of_conduct" | "error";

export class EmbedApiError extends Error {
  constructor(public readonly problem: EmbedProblem) {
    super(problem);
    this.name = "EmbedApiError";
  }
}

const problemForStatus = (status: number): EmbedProblem => {
  switch (status) {
    case 401:
      return "signed_out";
    case 404:
      return "not_linked";
    case 428:
      return "code_of_conduct";
    default:
      return "error";
  }
};

/** Returns the access token of a valid session, or null. */
export const getValidAccessToken = async (): Promise<string | null> => {
  const user = await getUserManager()?.getUser();
  if (!user || user.expired) return null;
  return user.access_token || user.id_token || null;
};

/**
 * GETs a JSON resource from the admin API with the widget's own session.
 * The token never leaves this origin: the embedding page (e.g. gethomepage)
 * neither sees it nor any of the returned data.
 */
export const embedGet = async <T>(
  path: string,
  signal?: AbortSignal,
): Promise<T> => {
  const token = await getValidAccessToken();
  if (!token) throw new EmbedApiError("signed_out");

  const res = await fetch(path, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    credentials: "omit",
    signal,
  });

  if (!res.ok) {
    if (res.status === 401) {
      // The backend no longer accepts the token: drop it so the widget asks
      // for a fresh login instead of retrying with a dead token.
      await getUserManager()?.removeUser();
    }
    throw new EmbedApiError(problemForStatus(res.status));
  }

  return (await res.json()) as T;
};

/** Absolute URL of a page in the main app, to open in a new tab. */
export const appUrl = (path: string): string =>
  new URL(path, globalThis.location.origin).toString();

export const openInApp = (path: string): void => {
  globalThis.open(appUrl(path), "_blank", "noopener,noreferrer");
};
