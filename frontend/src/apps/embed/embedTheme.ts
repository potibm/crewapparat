export type EmbedTheme = "dark" | "light";

export const THEME_MESSAGE = "crewapparat:theme";
export const THEME_REQUEST_MESSAGE = "crewapparat:theme-request";

/** An explicit `?theme=dark|light` in the widget URL, if any. */
export const themeFromQuery = (search: string): EmbedTheme | null => {
  const theme = new URLSearchParams(search).get("theme");
  return theme === "dark" || theme === "light" ? theme : null;
};

/**
 * Reads a theme message from the embedding dashboard. Only the shape is
 * trusted: the message can do nothing but switch colours, and only pages
 * allowed by frame-ancestors can embed the widget in the first place.
 */
export const themeFromMessage = (data: unknown): EmbedTheme | null => {
  if (typeof data !== "object" || data === null) return null;
  const { type, theme } = data as { type?: unknown; theme?: unknown };
  if (type !== THEME_MESSAGE) return null;
  return theme === "dark" || theme === "light" ? theme : null;
};
