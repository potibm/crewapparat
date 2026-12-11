import { useEffect, type ReactNode } from "react";
import type { EmbedProblem } from "./embedApi";
import { appUrl } from "./embedApi";
import { useAppConfig } from "@core/config/useConfig";
import {
  THEME_REQUEST_MESSAGE,
  isTrustedThemeMessage,
  themeFromMessage,
  themeFromQuery,
} from "./embedTheme";
import type { EmbedTheme } from "./embedTheme";

const applyTheme = (theme: EmbedTheme) => {
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.style.colorScheme = theme;
};

/**
 * Picks the colour scheme, in this order: `?theme=dark|light` in the widget
 * URL (fixed), a theme message from the dashboard (follows its light/dark
 * toggle, see infra/homepage/custom.js), else the system setting.
 */
const useEmbedTheme = (allowedOrigins: readonly string[]) => {
  useEffect(() => {
    // Let the dashboard's own background show through the iframe. The
    // previous inline values are restored on unmount.
    const root = document.documentElement;
    const previous = {
      rootBackground: root.style.backgroundColor,
      bodyBackground: document.body.style.backgroundColor,
      colorScheme: root.style.colorScheme,
      dark: root.classList.contains("dark"),
    };
    const restore = () => {
      root.style.backgroundColor = previous.rootBackground;
      document.body.style.backgroundColor = previous.bodyBackground;
      root.style.colorScheme = previous.colorScheme;
      root.classList.toggle("dark", previous.dark);
    };
    root.style.backgroundColor = "transparent";
    document.body.style.backgroundColor = "transparent";

    const fixed = themeFromQuery(globalThis.location.search);
    if (fixed) {
      applyTheme(fixed);
      return restore;
    }

    const media = globalThis.matchMedia?.("(prefers-color-scheme: dark)");
    let fromDashboard = false;
    applyTheme(media?.matches ? "dark" : "light");

    const onSystemChange = (e: MediaQueryListEvent) => {
      if (!fromDashboard) applyTheme(e.matches ? "dark" : "light");
    };
    const onMessage = (event: MessageEvent) => {
      // Only the embedding dashboard, and only from a configured origin.
      if (!allowedOrigins.includes(event.origin)) return;
      const parent = window.parent === window ? null : window.parent;
      if (!isTrustedThemeMessage(event, parent, allowedOrigins)) return;
      const theme = themeFromMessage(event.data);
      if (theme) {
        fromDashboard = true;
        applyTheme(theme);
      }
    };

    media?.addEventListener("change", onSystemChange);
    globalThis.addEventListener("message", onMessage);
    if (window.parent !== window) {
      // Ask the dashboard for its current theme. Each message names its
      // target origin, so it only reaches a configured dashboard.
      for (const origin of allowedOrigins) {
        window.parent.postMessage({ type: THEME_REQUEST_MESSAGE }, origin);
      }
    }

    return () => {
      media?.removeEventListener("change", onSystemChange);
      globalThis.removeEventListener("message", onMessage);
      restore();
    };
  }, [allowedOrigins]);
};

const NO_ORIGINS: readonly string[] = [];

export const EmbedLayout = ({ children }: { children: ReactNode }) => {
  const config = useAppConfig();
  useEmbedTheme(config.embed_allowed_origins ?? NO_ORIGINS);

  return (
    <div className="flex h-screen flex-col gap-2 overflow-hidden p-2 text-sm text-gray-800 dark:text-gray-100">
      {children}
    </div>
  );
};

export const SignInPanel = ({
  onSignIn,
  error,
}: {
  onSignIn: () => void;
  error: string | null;
}) => (
  <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
    <p>Sign in to Crewapparat to see this.</p>
    <button
      type="button"
      onClick={onSignIn}
      className="rounded bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
    >
      Sign in
    </button>
    {error && <p className="text-xs text-red-500">{error}</p>}
  </div>
);

const problemText: Record<Exclude<EmbedProblem, "signed_out">, string> = {
  not_linked:
    "Your login is not linked to an organizer yet. Open Crewapparat once to finish the setup.",
  code_of_conduct:
    "Please accept the current Code of Conduct in Crewapparat first.",
  error: "Could not load data. Please try again later.",
};

export const ProblemPanel = ({
  problem,
}: {
  problem: Exclude<EmbedProblem, "signed_out">;
}) => (
  <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
    <p>{problemText[problem]}</p>
    <a
      href={appUrl("/")}
      target="_blank"
      rel="noopener noreferrer"
      className="text-indigo-600 underline dark:text-indigo-300"
    >
      Open Crewapparat
    </a>
  </div>
);

export const Loading = () => (
  <div className="flex flex-1 items-center justify-center opacity-70">
    Loading…
  </div>
);
