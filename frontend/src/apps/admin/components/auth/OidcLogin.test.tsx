import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";

const login = vi.hoisted(() => vi.fn());

vi.mock("react-admin", () => ({
  Login: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  useLogin: () => login,
}));

vi.mock("@core/config/useConfig", () => ({
  useAppConfig: () => ({ auth: { name: "Dex" } }),
}));

vi.mock("@core/logo/Logo", () => ({ default: () => null }));

import { OidcLogin } from "./OidcLogin";

const renderAt = (state?: unknown) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: "/login", state }]}>
      <OidcLogin />
    </MemoryRouter>,
  );

describe("OidcLogin", () => {
  it("passes the page that required the login on", () => {
    renderAt({ nextPathname: "/organizer-search", nextSearch: "?q=ada" });
    fireEvent.click(screen.getByRole("button", { name: "Login with Dex" }));
    expect(login).toHaveBeenCalledWith({
      returnTo: "/organizer-search?q=ada",
    });
  });

  it("logs in without a return path otherwise", () => {
    login.mockClear();
    renderAt();
    fireEvent.click(screen.getByRole("button", { name: "Login with Dex" }));
    expect(login).toHaveBeenCalledWith({ returnTo: undefined });
  });
});
