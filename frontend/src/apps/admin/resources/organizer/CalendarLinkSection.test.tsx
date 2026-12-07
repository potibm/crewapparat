import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  notify: vi.fn(),
  fetchMyCalendar: vi.fn(),
  createMyCalendar: vi.fn(),
  deleteMyCalendar: vi.fn(),
}));

vi.mock("react-admin", () => ({
  useNotify: () => mocks.notify,
  Confirm: ({
    isOpen,
    title,
    onConfirm,
  }: {
    isOpen: boolean;
    title: string;
    onConfirm: () => void;
  }) =>
    isOpen ? (
      <button type="button" onClick={onConfirm}>
        Confirm: {title}
      </button>
    ) : null,
}));

vi.mock("./calendarLink.api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./calendarLink.api")>()),
  fetchMyCalendar: mocks.fetchMyCalendar,
  createMyCalendar: mocks.createMyCalendar,
  deleteMyCalendar: mocks.deleteMyCalendar,
}));

import { CalendarLinkSection } from "./CalendarLinkSection";

const URL_ = "https://crew.example.org/api/calendar/abc.ics";

describe("CalendarLinkSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a link and shows it once", async () => {
    mocks.fetchMyCalendar.mockResolvedValue({ active: false });
    mocks.createMyCalendar.mockResolvedValue({ active: true, url: URL_ });

    render(<CalendarLinkSection />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Create calendar link" }),
    );

    expect(await screen.findByDisplayValue(URL_)).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Open in calendar app" })
        .getAttribute("href"),
    ).toBe("webcal://crew.example.org/api/calendar/abc.ics");
  });

  it("copies the link", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    mocks.fetchMyCalendar.mockResolvedValue({ active: true, url: URL_ });

    render(<CalendarLinkSection />);

    fireEvent.click(await screen.findByRole("button", { name: "Copy link" }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(URL_));
    expect(mocks.notify).toHaveBeenCalledWith("Link copied", { type: "info" });
  });

  it("asks before replacing an active link", async () => {
    mocks.fetchMyCalendar.mockResolvedValue({
      active: true,
      created_at: "2026-08-01T10:00:00Z",
    });
    mocks.createMyCalendar.mockResolvedValue({ active: true, url: URL_ });

    render(<CalendarLinkSection />);

    expect(await screen.findByText(/not fetched yet/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Create new link" }));
    expect(mocks.createMyCalendar).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Confirm: Create a new calendar link?",
      }),
    );

    expect(await screen.findByDisplayValue(URL_)).toBeTruthy();
  });

  it("turns the link off", async () => {
    mocks.fetchMyCalendar.mockResolvedValue({
      active: true,
      created_at: "2026-08-01T10:00:00Z",
      last_used_at: "2026-08-02T10:00:00Z",
    });
    mocks.deleteMyCalendar.mockResolvedValue(undefined);

    render(<CalendarLinkSection />);

    expect(await screen.findByText(/last fetched/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Turn off" }));
    fireEvent.click(
      screen.getByRole("button", {
        name: "Confirm: Turn off the calendar link?",
      }),
    );

    expect(
      await screen.findByRole("button", { name: "Create calendar link" }),
    ).toBeTruthy();
    expect(mocks.notify).toHaveBeenCalledWith("Calendar link turned off", {
      type: "info",
    });
  });

  it("reports failures", async () => {
    mocks.fetchMyCalendar.mockRejectedValueOnce(new Error("x"));

    render(<CalendarLinkSection />);

    await waitFor(() =>
      expect(mocks.notify).toHaveBeenCalledWith(
        "Could not load your calendar link",
        { type: "error" },
      ),
    );
  });

  it("reports a failed creation", async () => {
    mocks.fetchMyCalendar.mockResolvedValue({ active: false });
    mocks.createMyCalendar.mockRejectedValue(new Error("x"));

    render(<CalendarLinkSection />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Create calendar link" }),
    );

    await waitFor(() =>
      expect(mocks.notify).toHaveBeenCalledWith(
        "Could not create a calendar link",
        { type: "error" },
      ),
    );
  });
});
