import { describe, it, expect, vi, beforeEach } from "vitest";

const oidc = vi.hoisted(() => ({
  getUser: vi.fn(),
}));

vi.mock("oidc-client-ts", () => ({
  UserManager: vi.fn(function UserManager() {
    return { getUser: oidc.getUser };
  }),
}));

import {
  configureOidc,
  fetchMe,
  getMeProblem,
  invalidateMe,
} from "./authProvider";

const loggedInUser = {
  expired: false,
  access_token: "test-token",
  profile: { email: "ada@example.com" },
};

const me = {
  id: "organizer-1",
  handle: "ada",
  realname: "Ada Lovelace",
  email: "ada@example.com",
  is_admin: true,
  code_of_conduct: null,
  code_of_conduct_accepted_at: null,
};

const response = (status: number, body?: unknown) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => {
      if (body === undefined) throw new Error("no body");
      return body;
    },
  }) as Response;

const stubFetch = (...responses: Response[]) => {
  const fetchMock = vi.fn();
  for (const r of responses) fetchMock.mockResolvedValueOnce(r);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

describe("fetchMe", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    invalidateMe();
    configureOidc("https://idp.example.com", "crewapparat");
    oidc.getUser.mockResolvedValue(loggedInUser);
  });

  it("sends the access token", async () => {
    const fetchMock = stubFetch(response(200, me));

    await fetchMe();

    expect(fetchMock.mock.calls[0][1]).toEqual({
      headers: { Authorization: "Bearer test-token" },
    });
  });

  it.each([
    ["no user is logged in", null],
    ["the session expired", { ...loggedInUser, expired: true }],
  ])("reports no problem and fetches nothing when %s", async (_case, user) => {
    oidc.getUser.mockResolvedValue(user);
    const fetchMock = stubFetch();

    await expect(fetchMe()).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(getMeProblem()).toBeNull();
  });

  it("reports no problem when the backend rejects the token", async () => {
    stubFetch(response(401, { error: "Invalid or expired token" }));

    await expect(fetchMe()).resolves.toBeNull();
    expect(getMeProblem()).toBeNull();
  });

  it("returns the organizer and clears earlier problems", async () => {
    stubFetch(response(200, me));

    await expect(fetchMe()).resolves.toEqual(me);
    expect(getMeProblem()).toBeNull();
  });

  it("links on 404 and retries", async () => {
    const fetchMock = stubFetch(
      response(404, { detail: "Organizer not found" }),
      response(201, me),
      response(200, me),
    );

    await expect(fetchMe()).resolves.toEqual(me);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1][0]).toBe("/api/admin/me/link");
    expect(getMeProblem()).toBeNull();
  });

  it.each([
    [404, "not_found"],
    [409, "conflict"],
    [400, "email_missing"],
    [403, "email_unverified"],
    [500, "unknown"],
  ] as const)(
    "reports a failed link with status %i as %s",
    async (status, reason) => {
      stubFetch(
        response(404),
        response(status, { detail: "No organizer record exists" }),
      );

      await expect(fetchMe()).resolves.toBeNull();
      expect(getMeProblem()).toMatchObject({
        reason,
        status,
        detail: "No organizer record exists",
      });
    },
  );

  it("reports other /me failures as unknown", async () => {
    stubFetch(response(502));

    await expect(fetchMe()).resolves.toBeNull();
    expect(getMeProblem()).toMatchObject({ reason: "unknown", status: 502 });
    expect(getMeProblem()?.detail).toBeUndefined();
  });

  it("reports network errors as unknown", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );

    await expect(fetchMe()).resolves.toBeNull();
    expect(getMeProblem()).toEqual({ reason: "unknown" });
  });

  it("forgets the problem on invalidateMe", async () => {
    stubFetch(response(502));
    await fetchMe();

    invalidateMe();

    expect(getMeProblem()).toBeNull();
  });
});
