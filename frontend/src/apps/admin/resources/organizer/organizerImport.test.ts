import { describe, it, expect, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getAccessToken: vi.fn() }));

vi.mock("../../providers/authProvider", () => mocks);

import {
  ORGANIZER_IMPORT_OPTIONAL_COLUMNS,
  ORGANIZER_IMPORT_REQUIRED_COLUMNS,
  buildOrganizerImportTemplate,
  uploadOrganizerImport,
} from "./organizerImport";

const result = {
  dry_run: true,
  total: 1,
  created: 0,
  skipped: 0,
  failed: 0,
  rows: [],
  issues: [],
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

describe("buildOrganizerImportTemplate", () => {
  it("lists every column and an example row of the same width", () => {
    const [header, example] = buildOrganizerImportTemplate().trim().split("\n");

    expect(header.split(",")).toEqual([
      ...ORGANIZER_IMPORT_REQUIRED_COLUMNS,
      ...ORGANIZER_IMPORT_OPTIONAL_COLUMNS,
    ]);
    expect(example.split(",")).toHaveLength(header.split(",").length);
  });
});

describe("uploadOrganizerImport", () => {
  const file = new File(["handle,email\n"], "crew.csv", { type: "text/csv" });

  it("posts the file with token and dry-run flag", async () => {
    mocks.getAccessToken.mockResolvedValue("token-1");
    const fetchMock = vi.fn(async () => response(200, result));
    vi.stubGlobal("fetch", fetchMock);

    await expect(uploadOrganizerImport(file, true)).resolves.toEqual(result);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("/api/admin/organizers/import");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ Authorization: "Bearer token-1" });

    const body = init.body as FormData;
    expect(body.get("dry_run")).toBe("true");
    expect((body.get("file") as File).name).toBe("crew.csv");
  });

  it("returns validation results of a rejected file", async () => {
    const rejected = { ...result, issues: [{ line: 2, message: "boom" }] };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response(422, rejected)),
    );

    await expect(uploadOrganizerImport(file, false)).resolves.toEqual(rejected);
  });

  it("throws the problem detail of other failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response(400, { detail: "Missing CSV file" })),
    );

    await expect(uploadOrganizerImport(file, false)).rejects.toThrow(
      "Missing CSV file",
    );
  });

  it("falls back to the status code without a problem body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response(500)),
    );

    await expect(uploadOrganizerImport(file, false)).rejects.toThrow(
      "Import failed (500)",
    );
  });
});
