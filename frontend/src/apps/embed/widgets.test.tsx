import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ConfigContext } from "@core/config/ConfigContext";
import type { AppConfig } from "@core/config/config.schemas";

const manager = vi.hoisted(() => ({
  getUser: vi.fn(),
  removeUser: vi.fn(),
  signinPopup: vi.fn(),
  signinPopupCallback: vi.fn(),
  events: {
    addUserLoaded: vi.fn(),
    removeUserLoaded: vi.fn(),
    addUserUnloaded: vi.fn(),
    removeUserUnloaded: vi.fn(),
    addAccessTokenExpired: vi.fn(),
    removeAccessTokenExpired: vi.fn(),
  },
}));

vi.mock("@admin/providers/authProvider", () => ({
  getUserManager: () => manager,
}));

import { EmbedApp, PopupCallback } from "./EmbedApp";

const config = {
  date_locale: "en-GB",
  embed_allowed_origins: [],
} as unknown as AppConfig;

const renderWidget = (path: string) =>
  render(
    <ConfigContext value={config}>
      <EmbedApp path={path} />
    </ConfigContext>,
  );

const json = (status: number, body: unknown = {}) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as Response;

/** Routes fetch calls by URL prefix. */
const stubApi = (routes: Record<string, Response>) => {
  const fetchMock = vi.fn(async (url: string) => {
    const key = Object.keys(routes).find((k) => url.startsWith(k));
    return key ? routes[key] : json(404);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

const signedIn = () =>
  manager.getUser.mockResolvedValue({ expired: false, access_token: "t" });

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("EmbedApp", () => {
  it("shows a hint for unknown widgets", () => {
    renderWidget("/embed/nope");
    expect(screen.getByText("Unknown widget.")).toBeInTheDocument();
  });

  it("asks to sign in and opens the login popup", async () => {
    manager.getUser.mockResolvedValue(null);
    renderWidget("/embed/my-shifts");

    fireEvent.click(await screen.findByRole("button", { name: "Sign in" }));
    expect(manager.signinPopup).toHaveBeenCalled();
  });

  it("reports a cancelled login", async () => {
    manager.getUser.mockResolvedValue(null);
    manager.signinPopup.mockRejectedValue(new Error("closed"));
    renderWidget("/embed/organizer-search/");

    fireEvent.click(await screen.findByRole("button", { name: "Sign in" }));
    expect(await screen.findByText(/cancelled or blocked/)).toBeInTheDocument();
  });
});

describe("MyShiftsWidget", () => {
  it("lists upcoming shifts grouped by day", async () => {
    signedIn();
    const start = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const end = new Date(Date.now() + 50 * 60 * 1000).toISOString();
    stubApi({
      "/api/admin/me/shifts": json(200, {
        event_year: "2026",
        shifts: [{ role: "infodesk", title: "Infodesk shift", start, end }],
      }),
    });

    renderWidget("/embed/my-shifts");
    expect(await screen.findByText("Infodesk shift")).toBeInTheDocument();
    expect(screen.getByText("now")).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    signedIn();
    stubApi({ "/api/admin/me/shifts": json(200, { shifts: [] }) });

    renderWidget("/embed/my-shifts");
    expect(await screen.findByText("No upcoming shifts.")).toBeInTheDocument();
  });

  it("explains a missing organizer link", async () => {
    signedIn();
    stubApi({ "/api/admin/me/shifts": json(404) });

    renderWidget("/embed/my-shifts");
    expect(await screen.findByText(/not linked/)).toBeInTheDocument();
  });

  it("asks to sign in again when the token is rejected", async () => {
    signedIn();
    stubApi({ "/api/admin/me/shifts": json(401) });

    renderWidget("/embed/my-shifts");
    expect(
      await screen.findByRole("button", { name: "Sign in" }),
    ).toBeInTheDocument();
    expect(manager.removeUser).toHaveBeenCalled();
  });
  it("never shows the previous user's shifts after a new sign-in", async () => {
    signedIn();
    const start = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const end = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    stubApi({
      "/api/admin/me/shifts": json(200, {
        shifts: [{ role: "bar", title: "Shift of user A", start, end }],
      }),
    });

    renderWidget("/embed/my-shifts");
    expect(await screen.findByText("Shift of user A")).toBeInTheDocument();

    // Session ends, e.g. the token expired.
    manager.getUser.mockResolvedValue(null);
    const onUserChange = manager.events.addUserUnloaded.mock
      .calls[0][0] as () => void;
    onUserChange();
    expect(
      await screen.findByRole("button", { name: "Sign in" }),
    ).toBeInTheDocument();

    // User B signs in; their request is still pending.
    signedIn();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    );
    onUserChange();
    expect(await screen.findByText("Loading…")).toBeInTheDocument();
    expect(screen.queryByText("Shift of user A")).not.toBeInTheDocument();
  });
});

describe("OrganizerSearchWidget", () => {
  const ada = {
    id: "o-1",
    handle: "ada",
    realname: "Ada Lovelace",
    slug: "ada",
  };

  const typeQuery = async (value: string) => {
    const input = await screen.findByRole("combobox");
    fireEvent.change(input, { target: { value } });
    return input;
  };

  it("suggests organizers and shows their contact card", async () => {
    signedIn();
    const fetchMock = stubApi({
      "/api/admin/organizers/suggest": json(200, [ada]),
      "/api/admin/organizers/o-1": json(200, {
        ...ada,
        pronouns: "she/her",
        email: "ada@example.com",
        phone: "",
        discord_handle: "ada",
        discord_user_id: "42",
      }),
    });

    renderWidget("/embed/organizer-search");
    const input = await typeQuery("ad");

    expect(await screen.findByText("Ada Lovelace")).toBeInTheDocument();
    expect(fetchMock.mock.calls[0][0]).toBe(
      "/api/admin/organizers/suggest?q=ad",
    );

    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowUp" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });

    const email = await screen.findByRole("link", { name: "ada@example.com" });
    expect(email).toHaveAttribute("href", "mailto:ada@example.com");
    expect(screen.getByText("(she/her)")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "ada" }).getAttribute("href")).toBe(
      "https://discord.com/users/42",
    );

    const open = vi.spyOn(window, "open").mockReturnValue(null);
    fireEvent.click(screen.getByRole("button", { name: "Open full profile" }));
    expect(open.mock.calls[0][0]).toContain("/organizers/o-1/show");

    fireEvent.click(screen.getByRole("button", { name: "← Back to search" }));
    expect(await screen.findByRole("combobox")).toHaveValue("ad");
  });

  it("opens the contact card on click", async () => {
    signedIn();
    stubApi({
      "/api/admin/organizers/suggest": json(200, [ada]),
      "/api/admin/organizers/o-1": json(200, { ...ada, email: "", phone: "" }),
    });

    renderWidget("/embed/organizer-search");
    await typeQuery("ad");
    const option = await screen.findByRole("option");
    fireEvent.mouseEnter(option);
    fireEvent.mouseDown(option);

    expect(await screen.findByText("No contact details.")).toBeInTheDocument();
  });

  it("opens the full search on Enter without a selection", async () => {
    signedIn();
    stubApi({ "/api/admin/organizers/suggest": json(200, []) });
    const open = vi.spyOn(window, "open").mockReturnValue(null);

    renderWidget("/embed/organizer-search");
    const input = await typeQuery("zz");
    expect(await screen.findByText("No matches")).toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Enter" });
    expect(open.mock.calls[0][0]).toContain("/organizer-search?q=zz");

    fireEvent.keyDown(input, { key: "Escape" });
    expect(input).toHaveValue("");
  });

  it("does not query for a single character", async () => {
    signedIn();
    const fetchMock = stubApi({});

    renderWidget("/embed/organizer-search");
    await typeQuery("a");
    await new Promise((r) => setTimeout(r, 300));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("explains a missing Code of Conduct acceptance", async () => {
    signedIn();
    stubApi({ "/api/admin/organizers/suggest": json(428) });

    renderWidget("/embed/organizer-search");
    await typeQuery("ad");
    expect(await screen.findByText(/Code of Conduct/)).toBeInTheDocument();
  });

  it("keeps the search usable after an API error and retries", async () => {
    signedIn();
    const fetchMock = stubApi({ "/api/admin/organizers/suggest": json(500) });

    renderWidget("/embed/organizer-search");
    const input = await typeQuery("ad");
    expect(await screen.findByText(/Could not load data/)).toBeInTheDocument();
    expect(input).toBeInTheDocument();

    fetchMock.mockImplementation(async () => json(200, [ada]));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Ada Lovelace")).toBeInTheDocument();
    expect(screen.queryByText(/Could not load data/)).not.toBeInTheDocument();
  });

  it("hides suggestions of an older query while the new one loads", async () => {
    signedIn();
    const fetchMock = stubApi({
      "/api/admin/organizers/suggest": json(200, [ada]),
    });

    renderWidget("/embed/organizer-search");
    const input = await typeQuery("ad");
    expect(await screen.findByText("Ada Lovelace")).toBeInTheDocument();

    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));
    fireEvent.change(input, { target: { value: "bo" } });
    expect(screen.queryByText("Ada Lovelace")).not.toBeInTheDocument();
    expect(screen.queryByText("No matches")).not.toBeInTheDocument();

    const open = vi.spyOn(window, "open").mockReturnValue(null);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(open.mock.calls[0][0]).toContain("/organizer-search?q=bo");
  });

  it("shows a problem when the contact card cannot load", async () => {
    signedIn();
    stubApi({
      "/api/admin/organizers/suggest": json(200, [ada]),
      "/api/admin/organizers/o-1": json(500),
    });

    renderWidget("/embed/organizer-search");
    await typeQuery("ad");
    fireEvent.mouseDown(await screen.findByRole("option"));
    expect(await screen.findByText(/Could not load data/)).toBeInTheDocument();
  });
});

describe("PopupCallback", () => {
  it("hands the login result back to the widget", async () => {
    manager.signinPopupCallback.mockResolvedValue(undefined);
    render(<PopupCallback />);
    expect(screen.getByText("Signing in…")).toBeInTheDocument();
    await waitFor(() => expect(manager.signinPopupCallback).toHaveBeenCalled());
  });

  it("reports a failed login", async () => {
    manager.signinPopupCallback.mockRejectedValue(new Error("bad state"));
    render(<PopupCallback />);
    expect(await screen.findByText(/Login failed/)).toBeInTheDocument();
  });
});
