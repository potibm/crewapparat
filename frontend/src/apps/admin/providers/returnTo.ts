/**
 * Paths that must never be the target after login, because returning there
 * would start the login again (a loop). This list is not the open-redirect
 * protection: that is the same-origin check below. Sub-paths of these routes
 * are blocked too, should any be added later.
 */
const BLOCKED_PATHS = ["/login", "/auth-callback", "/auth-popup-callback"];

/**
 * Returns a same-origin path (path + query + hash) that is safe to navigate
 * to after login, or null. Anything that could leave the app is rejected, so
 * the value can be round-tripped through the IdP without becoming an open
 * redirect: absolute URLs, protocol-relative (`//host`) and backslash tricks.
 */
export const safeReturnTo = (value: unknown): string | null => {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) {
    return null;
  }
  if (
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
    return null;
  }
  // Control characters (tabs, newlines) are stripped by URL parsers and can
  // turn a harmless-looking path into `//host`.
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0;
    if (code < 0x20 || code === 0x7f) return null;
  }

  const origin = globalThis.location.origin;
  let url: URL;
  try {
    url = new URL(value, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  if (
    BLOCKED_PATHS.some(
      (p) => url.pathname === p || url.pathname.startsWith(`${p}/`),
    )
  ) {
    return null;
  }

  return url.pathname + url.search + url.hash;
};
