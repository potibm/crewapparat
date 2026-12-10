import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { EmbedLayout } from "./EmbedLayout";

describe("EmbedLayout", () => {
  it("restores the page background and theme on unmount", () => {
    const root = document.documentElement;
    root.style.backgroundColor = "red";
    document.body.style.backgroundColor = "blue";
    root.classList.remove("dark");

    const { unmount } = render(<EmbedLayout>content</EmbedLayout>);
    expect(root.style.backgroundColor).toContain("transparent");
    expect(document.body.style.backgroundColor).toContain("transparent");

    unmount();
    expect(root.style.backgroundColor).toBe("red");
    expect(document.body.style.backgroundColor).toBe("blue");
    expect(root.classList.contains("dark")).toBe(false);
  });
});
