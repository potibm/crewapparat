import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../providers/authProvider", () => ({
  getAccessToken: vi.fn(async () => "tok"),
}));

import {
  createMyCalendar,
  deleteMyCalendar,
  fetchMyCalendar,
} from "./calendarLink.api";

const fetchMock = vi.fn();

describe("calendar link api", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads the status with the access token", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ active: false }), { status: 200 }),
    );

    await expect(fetchMyCalendar()).resolves.toEqual({ active: false });
    expect(fetchMock).toHaveBeenCalledWith("/api/admin/me/calendar", {
      method: "GET",
      headers: { Authorization: "Bearer tok" },
    });
  });

  it("creates a link", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ active: true, url: "https://x/a.ics" }), {
        status: 201,
      }),
    );

    await expect(createMyCalendar()).resolves.toEqual({
      active: true,
      url: "https://x/a.ics",
    });
    expect(fetchMock.mock.calls[0][1].method).toBe("POST");
  });

  it("deletes the link", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await expect(deleteMyCalendar()).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0][1].method).toBe("DELETE");
  });

  it("throws on errors", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 500 }));

    await expect(fetchMyCalendar()).rejects.toThrow("500");
  });
});
