import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { MeProblem } from "../../providers/authProvider";

const mocks = vi.hoisted(() => ({ logout: vi.fn() }));

vi.mock("react-admin", () => ({
  useLogout: () => mocks.logout,
}));

import { MissingOrganizer } from "./MissingOrganizer";

const renderWith = (problem: MeProblem, onRetry = vi.fn()) => {
  render(<MissingOrganizer problem={problem} onRetry={onRetry} />);
  return onRetry;
};

describe("MissingOrganizer", () => {
  it.each([
    ["not_found", "No crew record found"],
    ["conflict", "Record linked to another account"],
    ["email_missing", "No email address received"],
    ["email_unverified", "Email address not verified"],
    ["unknown", "Your profile could not be loaded"],
  ] as const)("explains the %s case", (reason, title) => {
    renderWith({ reason, email: "nobody@example.com" });

    expect(screen.getByText(title)).toBeInTheDocument();
  });

  it("names the email address the user is logged in with", () => {
    renderWith({ reason: "not_found", email: "nobody@example.com" });

    expect(screen.getByText(/nobody@example\.com/)).toBeInTheDocument();
  });

  it("shows the server status for unexpected errors", () => {
    renderWith({ reason: "unknown", status: 500, detail: "boom" });

    expect(
      screen.getByText("The server answered with status 500: boom"),
    ).toBeInTheDocument();
  });

  it("retries and logs out", () => {
    const onRetry = renderWith({ reason: "not_found" });

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Log out" }));
    expect(mocks.logout).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Try again" })).toBeDisabled();
  });
});
