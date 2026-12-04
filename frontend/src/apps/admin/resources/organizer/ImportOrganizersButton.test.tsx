import { describe, it, expect, vi } from "vitest";
import type { ReactNode } from "react";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { OrganizerImportResult } from "./organizerImport";

const mocks = vi.hoisted(() => ({
  notify: vi.fn(),
  refresh: vi.fn(),
  upload: vi.fn(),
}));

vi.mock("react-admin", () => ({
  Button: ({
    label,
    onClick,
    children,
  }: {
    label: string;
    onClick: () => void;
    children?: ReactNode;
  }) => (
    <button type="button" onClick={onClick}>
      {children}
      {label}
    </button>
  ),
  useNotify: () => mocks.notify,
  useRefresh: () => mocks.refresh,
}));

vi.mock("./organizerImport", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./organizerImport")>()),
  uploadOrganizerImport: mocks.upload,
}));

import { ImportOrganizersButton } from "./ImportOrganizersButton";

const baseResult: OrganizerImportResult = {
  dry_run: true,
  total: 2,
  created: 0,
  skipped: 1,
  failed: 0,
  rows: [
    { line: 2, handle: "Ada", email: "ada@example.com", status: "create" },
    {
      line: 3,
      handle: "Bob",
      email: "bob@example.com",
      status: "skipped",
      message: "an organizer with this email already exists",
    },
  ],
  issues: [],
};

const csv = new File(["handle,email\n"], "crew.csv", { type: "text/csv" });

const openDialogWithFile = () => {
  render(<ImportOrganizersButton />);
  fireEvent.click(screen.getByRole("button", { name: "Import" }));

  const dialog = screen.getByRole("dialog");
  const input = dialog.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("file input not found");
  fireEvent.change(input, { target: { files: [csv] } });

  return dialog;
};

describe("ImportOrganizersButton", () => {
  it("checks the file first and imports afterwards", async () => {
    mocks.upload.mockResolvedValueOnce(baseResult).mockResolvedValueOnce({
      ...baseResult,
      dry_run: false,
      created: 1,
      rows: [{ ...baseResult.rows[0], status: "created" }, baseResult.rows[1]],
    });

    const dialog = openDialogWithFile();
    expect(within(dialog).getByText("crew.csv")).toBeInTheDocument();

    const importButton = within(dialog).getByRole("button", {
      name: "Import",
    });
    expect(importButton).toBeDisabled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Check file" }));

    expect(
      await within(dialog).findByText("1 will be created, 1 already exist."),
    ).toBeInTheDocument();
    expect(mocks.upload).toHaveBeenLastCalledWith(csv, true);
    expect(within(dialog).getByText("Will be created")).toBeInTheDocument();
    expect(within(dialog).getByText("Already exists")).toBeInTheDocument();

    await waitFor(() => expect(importButton).toBeEnabled());
    fireEvent.click(importButton);

    expect(
      await within(dialog).findByText("1 created, 1 skipped, 0 failed."),
    ).toBeInTheDocument();
    expect(mocks.upload).toHaveBeenLastCalledWith(csv, false);
    expect(mocks.notify).toHaveBeenCalledWith("1 organizer(s) imported", {
      type: "success",
    });
    expect(mocks.refresh).toHaveBeenCalled();
    expect(
      within(dialog).getByRole("button", { name: "Close" }),
    ).toBeInTheDocument();
  });

  it("lists the problems of a rejected file and keeps import disabled", async () => {
    mocks.upload.mockResolvedValueOnce({
      ...baseResult,
      rows: [],
      issues: [{ line: 3, column: "handle", message: "is required" }],
    });

    const dialog = openDialogWithFile();
    fireEvent.click(within(dialog).getByRole("button", { name: "Check file" }));

    expect(await within(dialog).findByText("is required")).toBeInTheDocument();
    expect(
      within(dialog).getByText(/The file has 1 problem/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Import" }),
    ).toBeDisabled();
  });

  it("shows upload errors", async () => {
    mocks.upload.mockRejectedValueOnce(new Error("Missing CSV file"));

    const dialog = openDialogWithFile();
    fireEvent.click(within(dialog).getByRole("button", { name: "Check file" }));

    expect(
      await within(dialog).findByText("Missing CSV file"),
    ).toBeInTheDocument();
  });

  it("offers a CSV template download", () => {
    const createObjectURL = vi.fn(() => "blob:template");
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    render(<ImportOrganizersButton />);
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    fireEvent.click(screen.getByRole("button", { name: "Download template" }));

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:template");
  });
});
