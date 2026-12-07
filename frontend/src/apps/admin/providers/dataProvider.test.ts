import { HttpError } from "react-admin";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./authProvider", () => ({
  getAccessToken: vi.fn(async () => "test-token"),
}));

import {
  dataProvider,
  problemMessage,
  withProblemDetail,
} from "./dataProvider";

const problem = {
  type: "about:blank",
  title: "Conflict",
  status: 409,
  detail: "An organizer with the email address ada@example.com already exists",
};

const problemResponse = () =>
  new Response(JSON.stringify(problem), {
    status: 409,
    statusText: "",
    headers: { "Content-Type": "application/problem+json" },
  });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("problemMessage", () => {
  it("prefers the detail of a problem body", () => {
    expect(
      problemMessage({ title: "Conflict", detail: "Email already exists" }),
    ).toBe("Email already exists");
  });

  it("falls back to the title", () => {
    expect(problemMessage({ title: "Conflict" })).toBe("Conflict");
  });

  it("ignores bodies without problem fields", () => {
    expect(problemMessage(undefined)).toBeUndefined();
    expect(problemMessage("plain")).toBeUndefined();
    expect(problemMessage({ foo: "bar" })).toBeUndefined();
  });
});

describe("withProblemDetail", () => {
  it("replaces an empty HttpError message with the problem detail", () => {
    const result = withProblemDetail(new HttpError("", 409, problem));

    expect(result).toBeInstanceOf(HttpError);
    expect((result as HttpError).message).toBe(problem.detail);
    expect((result as HttpError).status).toBe(409);
    expect((result as HttpError).body).toEqual(problem);
  });

  it("keeps an HttpError without a problem body", () => {
    const error = new HttpError("Bad Gateway", 502, "<html>");
    expect(withProblemDetail(error)).toBe(error);
  });

  it("passes other errors through", () => {
    const error = new Error("boom");
    expect(withProblemDetail(error)).toBe(error);
  });
});

describe("dataProvider errors", () => {
  it("surfaces the problem detail of a JSON request", async () => {
    const fetchMock = vi.fn(async () => problemResponse());
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      dataProvider.create("organizers", {
        data: { handle: "Ada", email: "ada@example.com" },
      }),
    ).rejects.toMatchObject({ message: problem.detail, status: 409 });

    const request = fetchMock.mock.calls[0] as unknown as [
      string,
      { headers: Headers },
    ];
    expect(request[1].headers.get("Authorization")).toBe("Bearer test-token");
  });

  it("surfaces the problem detail of an avatar upload", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => problemResponse()),
    );

    await expect(
      dataProvider.create("organizers", {
        data: {
          handle: "Ada",
          email: "ada@example.com",
          media_upload: { rawFile: new File(["x"], "a.png") },
        },
      }),
    ).rejects.toMatchObject({ message: problem.detail, status: 409 });
  });

  it("falls back to the raw body when an upload error is not JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response("proxy error", { status: 502, statusText: "" }),
      ),
    );

    await expect(
      dataProvider.update("organizers", {
        id: "1",
        data: { media_upload: { rawFile: new File(["x"], "a.png") } },
        previousData: { id: "1" },
      }),
    ).rejects.toMatchObject({ message: "proxy error", status: 502 });
  });
});
