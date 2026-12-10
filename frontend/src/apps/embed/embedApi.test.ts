import { beforeEach, describe, expect, it, vi } from "vitest";

const manager = vi.hoisted(() => ({
  getUser: vi.fn(),
  removeUser: vi.fn(),
}));

vi.mock("@admin/providers/authProvider", () => ({
  getUserManager: () => manager,
}));

import {
  EmbedApiError,
  appUrl,
  embedGet,
  getValidAccessToken,
  openInApp,
} from "./embedApi";

const response = (status: number, body: unknown = {}) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as Response;

beforeEach(() => {
  vi.restoreAllMocks();
  manager.getUser.mockReset();
  manager.removeUser.mockReset();
});

describe("getValidAccessToken", () => {
  it("returns the access token of a valid session", async () => {
    manager.getUser.mockResolvedValue({ expired: false, access_token: "t" });
    await expect(getValidAccessToken()).resolves.toBe("t");
  });

  it("returns null without a session or when it expired", async () => {
    manager.getUser.mockResolvedValue(null);
    await expect(getValidAccessToken()).resolves.toBeNull();
    manager.getUser.mockResolvedValue({ expired: true, access_token: "t" });
    await expect(getValidAccessToken()).resolves.toBeNull();
  });
});

describe("embedGet", () => {
  it("sends the bearer token and never cookies", async () => {
    manager.getUser.mockResolvedValue({ expired: false, access_token: "t" });
    const fetchMock = vi.fn().mockResolvedValue(response(200, { ok: 1 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(embedGet("/api/x")).resolves.toEqual({ ok: 1 });
    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers.Authorization).toBe("Bearer t");
    expect(init.credentials).toBe("omit");
  });

  it("fails as signed out without a token", async () => {
    manager.getUser.mockResolvedValue(null);
    await expect(embedGet("/api/x")).rejects.toEqual(
      new EmbedApiError("signed_out"),
    );
  });

  it.each([
    [401, "signed_out"],
    [404, "not_linked"],
    [428, "code_of_conduct"],
    [500, "error"],
  ])("maps status %i to %s", async (status, problem) => {
    manager.getUser.mockResolvedValue({ expired: false, access_token: "t" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(status)));

    await expect(embedGet("/api/x")).rejects.toMatchObject({ problem });
    expect(manager.removeUser).toHaveBeenCalledTimes(status === 401 ? 1 : 0);
  });
});

describe("app links", () => {
  it("builds absolute same-origin URLs", () => {
    expect(appUrl("/organizers")).toBe(`${window.location.origin}/organizers`);
  });

  it("opens app pages in a new tab without opener", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    openInApp("/organizers");
    expect(open).toHaveBeenCalledWith(
      `${window.location.origin}/organizers`,
      "_blank",
      "noopener,noreferrer",
    );
  });
});
