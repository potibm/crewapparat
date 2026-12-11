import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import App from "./App";

vi.mock("@admin/Admin", () => ({
  AdminApp: () => <div data-testid="admin-app">AdminApp</div>,
}));

vi.mock("@public/InvitePage", () => ({
  default: () => <div data-testid="invite-page" />,
}));

vi.mock("./apps/embed/EmbedApp", () => ({
  EMBED_PREFIX: "/embed/",
  POPUP_CALLBACK_PATH: "/auth-popup-callback",
  EmbedApp: ({ path }: { path: string }) => (
    <div data-testid="embed-app">{path}</div>
  ),
  PopupCallback: () => <div data-testid="popup-callback" />,
}));

describe("App", () => {
  it("renders the AdminApp inside a Sentry ErrorBoundary", async () => {
    render(<App />);

    expect(await screen.findByTestId("admin-app")).toBeInTheDocument();
  });

  it("renders the embedded widgets without the admin app", () => {
    window.history.replaceState(null, "", "/embed/my-shifts");
    render(<App />);

    expect(screen.getByTestId("embed-app")).toHaveTextContent(
      "/embed/my-shifts",
    );
    expect(screen.queryByTestId("admin-app")).not.toBeInTheDocument();
    window.history.replaceState(null, "", "/");
  });

  it("loads the invite page on demand", async () => {
    window.history.replaceState(null, "", "/invite/abc");
    render(<App />);

    expect(await screen.findByTestId("invite-page")).toBeInTheDocument();
    window.history.replaceState(null, "", "/");
  });

  it("renders the login popup callback", () => {
    window.history.replaceState(null, "", "/auth-popup-callback");
    render(<App />);

    expect(screen.getByTestId("popup-callback")).toBeInTheDocument();
    window.history.replaceState(null, "", "/");
  });
});
