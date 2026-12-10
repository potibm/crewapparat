// Keeps the embedded Crewapparat widgets (iframes) in step with Homepage's
// light/dark toggle. Only the colour scheme is sent, and only to the
// Crewapparat origin. Change CREWAPPARAT_ORIGIN for other deployments.
(() => {
  const CREWAPPARAT_ORIGIN = "https://crewapparat.test";

  const currentTheme = () =>
    document.documentElement.classList.contains("dark") ? "dark" : "light";

  const sendTheme = (target) =>
    target?.postMessage(
      { type: "crewapparat:theme", theme: currentTheme() },
      CREWAPPARAT_ORIGIN,
    );

  const broadcast = () => {
    for (const frame of document.querySelectorAll("iframe")) {
      if (frame.src.startsWith(`${CREWAPPARAT_ORIGIN}/`)) {
        sendTheme(frame.contentWindow);
      }
    }
  };

  // Widgets ask for the theme once they have loaded.
  window.addEventListener("message", (event) => {
    if (
      event.origin === CREWAPPARAT_ORIGIN &&
      event.data?.type === "crewapparat:theme-request"
    ) {
      sendTheme(event.source);
    }
  });

  // Homepage switches themes by toggling the "dark" class on <html>.
  new MutationObserver(broadcast).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
})();
