import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => ({
  fetchMe: vi.fn(),
  pathname: "/organizers",
  participations: [] as { status: string }[],
}));

vi.mock("../../providers/authProvider", () => ({ fetchMe: mocks.fetchMe }));

vi.mock("react-router", () => ({
  useLocation: () => ({ pathname: mocks.pathname }),
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));

vi.mock("react-admin", () => ({
  useCreatePath:
    () =>
    ({ resource, id }: { resource: string; id: string }) =>
      `/${resource}/${id}`,
  useGetList: (
    resource: string,
    _params: unknown,
    opts: { enabled: boolean },
  ) => {
    if (!opts.enabled) return { data: undefined, isPending: true };
    if (resource === "event-years") {
      return {
        data: [
          { year: "2025", is_active: false },
          { year: "2026", is_active: true },
        ],
        isPending: false,
      };
    }

    return { data: mocks.participations, isPending: false };
  },
}));

import { ParticipationReminder } from "./ParticipationReminder";

describe("ParticipationReminder", () => {
  beforeEach(() => {
    mocks.fetchMe.mockResolvedValue({ id: "o-1" });
    mocks.pathname = "/organizers";
    mocks.participations = [];
  });

  it("links to the profile when there is no reply", async () => {
    render(<ParticipationReminder />);

    expect(
      await screen.findByText(
        "Do you join 2026? Please set your participation status to Confirmed or Declined.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Reply now" }).getAttribute("href"),
    ).toBe("/organizers/o-1/participation");
  });

  it("still links from another tab of the profile", async () => {
    mocks.pathname = "/organizers/o-1";

    render(<ParticipationReminder />);

    expect(
      (await screen.findByRole("link", { name: "Reply now" })).getAttribute(
        "href",
      ),
    ).toBe("/organizers/o-1/participation");
  });

  it("points below on the participation tab itself", async () => {
    mocks.pathname = "/organizers/o-1/participation";

    render(<ParticipationReminder />);

    expect(
      await screen.findByText(
        "Do you join 2026? Please set your participation status to Confirmed or Declined.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("stays hidden once the organizer replied", async () => {
    mocks.participations = [{ status: "confirmed" }];

    const { container } = render(<ParticipationReminder />);

    await vi.waitFor(() => expect(mocks.fetchMe).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });

  it("stays hidden without an organizer", async () => {
    mocks.fetchMe.mockResolvedValue(null);

    const { container } = render(<ParticipationReminder />);

    await vi.waitFor(() => expect(mocks.fetchMe).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });
});
