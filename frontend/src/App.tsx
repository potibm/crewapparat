import { lazy, Suspense } from "react";
import * as Sentry from "@sentry/react";
import {
  EMBED_PREFIX,
  EmbedApp,
  POPUP_CALLBACK_PATH,
  PopupCallback,
} from "./apps/embed/EmbedApp";

// The admin and invite apps are loaded on demand, so the embedded widgets
// (/embed/*) do not download React Admin and all resource modules.
const AdminApp = lazy(() =>
  import("@admin/Admin").then((m) => ({ default: m.AdminApp })),
);
const InvitePage = lazy(() => import("@public/InvitePage"));

function App() {
  const { pathname } = window.location;

  if (pathname === POPUP_CALLBACK_PATH) {
    return <PopupCallback />;
  }

  if (pathname.startsWith(EMBED_PREFIX)) {
    return (
      <Sentry.ErrorBoundary fallback={<p>Widget failed to load.</p>}>
        <EmbedApp path={pathname} />
      </Sentry.ErrorBoundary>
    );
  }

  if (pathname.startsWith("/invite/")) {
    return (
      <div className="App">
        <Sentry.ErrorBoundary
          fallback={
            <p>A serious error has occurred. Please reload the application.</p>
          }
        >
          <Suspense fallback={null}>
            <InvitePage />
          </Suspense>
        </Sentry.ErrorBoundary>
      </div>
    );
  }

  return (
    <div className="App">
      <Sentry.ErrorBoundary
        fallback={
          <p>A serious error has occurred. Please reload the application.</p>
        }
      >
        <Suspense fallback={null}>
          <AdminApp />
        </Suspense>
      </Sentry.ErrorBoundary>
    </div>
  );
}

export default App;
