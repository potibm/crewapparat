import { describe, expect, it, vi, beforeEach } from "vitest";

const oidc = vi.hoisted(() => ({
  signinRedirect: vi.fn(),
  signinRedirectCallback: vi.fn(),
}));

vi.mock("oidc-client-ts", () => ({
  UserManager: vi.fn(function UserManager() {
    return oidc;
  }),
}));

import { authProvider, configureOidc } from "./authProvider";

describe("login return path", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    configureOidc("https://idp.example.com", "crewapparat");
  });

  it("passes a safe return path through the OIDC state", async () => {
    await authProvider.login({ returnTo: "/organizer-search?q=ada" });
    expect(oidc.signinRedirect).toHaveBeenCalledWith({
      state: { returnTo: "/organizer-search?q=ada" },
    });
  });

  it("drops unsafe return paths", async () => {
    await authProvider.login({ returnTo: "//evil.example" });
    expect(oidc.signinRedirect).toHaveBeenCalledWith(undefined);
  });

  it("redirects to the stored path after the callback", async () => {
    oidc.signinRedirectCallback.mockResolvedValue({
      state: { returnTo: "/organizer-search?q=ada" },
    });
    await expect(authProvider.handleCallback?.()).resolves.toEqual({
      redirectTo: "/organizer-search?q=ada",
    });
  });

  it("ignores a tampered state on the way back", async () => {
    oidc.signinRedirectCallback.mockResolvedValue({
      state: { returnTo: "https://evil.example" },
    });
    await expect(authProvider.handleCallback?.()).resolves.toBeUndefined();
  });
});
