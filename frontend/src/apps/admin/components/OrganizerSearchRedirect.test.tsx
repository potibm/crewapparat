import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { OrganizerSearchRedirect } from "./OrganizerSearchRedirect";

const Target = () => {
  const location = useLocation();
  return <div data-testid="target">{location.pathname + location.search}</div>;
};

describe("OrganizerSearchRedirect", () => {
  it("redirects to the organizer list with the search filter", () => {
    render(
      <MemoryRouter initialEntries={["/organizer-search?q=ada"]}>
        <Routes>
          <Route
            path="/organizer-search"
            element={<OrganizerSearchRedirect />}
          />
          <Route path="/organizers" element={<Target />} />
        </Routes>
      </MemoryRouter>,
    );

    const target = screen.getByTestId("target").textContent ?? "";
    const params = new URLSearchParams(target.split("?")[1]);
    expect(target.startsWith("/organizers?")).toBe(true);
    expect(JSON.parse(params.get("filter") ?? "")).toEqual({ q: "ada" });
  });
});
