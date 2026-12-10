import { describe, expect, it } from "vitest";
import { organizerSearchPath, organizerShowPath } from "./organizerSearch";
import { organizerListSearchUrl } from "@admin/components/organizerSearchUrl";

describe("organizer search URLs", () => {
  it("encodes the search term", () => {
    expect(organizerSearchPath(" a&b ")).toBe("/organizer-search?q=a%26b");
  });

  it("links to the organizer show page", () => {
    expect(organizerShowPath({ id: "abc", handle: "x", slug: "x" })).toBe(
      "/organizers/abc/show",
    );
  });

  it("builds the React Admin list filter", () => {
    const url = organizerListSearchUrl(' quote" ');
    const params = new URLSearchParams(url.split("?")[1]);
    expect(url.startsWith("/organizers?")).toBe(true);
    expect(JSON.parse(params.get("filter") ?? "")).toEqual({ q: 'quote"' });
  });

  it("falls back to the plain list without a term", () => {
    expect(organizerListSearchUrl("  ")).toBe("/organizers");
  });
});
