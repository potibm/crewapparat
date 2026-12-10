import * as Sentry from "@sentry/react";
import { AdminApp } from "@admin/Admin";
import InvitePage from "@public/InvitePage";
import {
  EMBED_PREFIX,
  EmbedApp,
  POPUP_CALLBACK_PATH,
  PopupCallback,
} from "./apps/embed/EmbedApp";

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
          <InvitePage />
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
        <AdminApp />
      </Sentry.ErrorBoundary>
    </div>
  );
}

export default App;
