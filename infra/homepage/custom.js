// Keeps the embedded Crewapparat widgets (iframes) in step with Homepage's
// light/dark theme. Works for any deployment without configuration: the
// widgets are found by their /embed/ path, and each message is addressed to
// the origin of that iframe's src only. Only the colour scheme is sent.
(() => {
  const EMBED_PATH = "/embed/";
  const THEME_MESSAGE = "crewapparat:theme";
  const THEME_REQUEST_MESSAGE = "crewapparat:theme-request";

  const currentTheme = () =>
    document.documentElement.classList.contains("dark") ? "dark" : "light";

  const widgetOrigin = (frame) => {
    try {
      const url = new URL(frame.src, document.baseURI);
      return url.pathname.startsWith(EMBED_PATH) ? url.origin : null;
    } catch {
      return null;
    }
  };

  const sendTheme = (frame) => {
    const origin = widgetOrigin(frame);
    if (origin) {
      frame.contentWindow?.postMessage(
        { type: THEME_MESSAGE, theme: currentTheme() },
        origin,
      );
    }
  };

  const broadcast = () => {
    for (const frame of document.querySelectorAll("iframe")) sendTheme(frame);
  };

  // Widgets ask for the theme once they have loaded. Answer only an iframe on
  // this page whose src origin matches the sender.
  window.addEventListener("message", (event) => {
    if (event.data?.type !== THEME_REQUEST_MESSAGE) return;
    for (const frame of document.querySelectorAll("iframe")) {
      if (
        frame.contentWindow === event.source &&
        widgetOrigin(frame) === event.origin
      ) {
        sendTheme(frame);
      }
    }
  });

  // Homepage switches themes by toggling the "dark" class on <html>.
  new MutationObserver(broadcast).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
})();
