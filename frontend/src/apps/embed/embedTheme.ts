export type EmbedTheme = "dark" | "light";

export const THEME_MESSAGE = "crewapparat:theme";
export const THEME_REQUEST_MESSAGE = "crewapparat:theme-request";

/** An explicit `?theme=dark|light` in the widget URL, if any. */
export const themeFromQuery = (search: string): EmbedTheme | null => {
  const theme = new URLSearchParams(search).get("theme");
  return theme === "dark" || theme === "light" ? theme : null;
};

/**
 * Reads a theme message from the embedding dashboard. The caller must have
 * checked the sender (see isTrustedThemeMessage); this only checks the shape.
 */
export const themeFromMessage = (data: unknown): EmbedTheme | null => {
  if (typeof data !== "object" || data === null) return null;
  const { type, theme } = data as { type?: unknown; theme?: unknown };
  if (type !== THEME_MESSAGE) return null;
  return theme === "dark" || theme === "light" ? theme : null;
};

/**
 * A theme message is accepted only from the window that embeds the widget,
 * and only when that window's origin is one of the configured dashboards
 * (app.embed_allowed_origins).
 */
export const isTrustedThemeMessage = (
  event: Pick<MessageEvent, "origin" | "source">,
  parent: MessageEventSource | null,
  allowedOrigins: readonly string[],
): boolean =>
  parent !== null &&
  event.source === parent &&
  allowedOrigins.includes(event.origin);
