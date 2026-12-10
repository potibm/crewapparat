import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import { ConfigContext } from "@core/config/ConfigContext";
import type { AppConfig } from "@core/config/config.schemas";
import { EmbedLayout } from "./EmbedLayout";

const DASHBOARD = "https://homepage.example.org";
const config = {
  date_locale: "en-GB",
  embed_allowed_origins: [DASHBOARD],
} as unknown as AppConfig;

const renderLayout = () =>
  render(
    <ConfigContext value={config}>
      <EmbedLayout>content</EmbedLayout>
    </ConfigContext>,
  );

/** Pretends the widget runs inside an iframe whose parent is `parent`. */
const withParent = () => {
  const frame = document.createElement("iframe");
  document.body.appendChild(frame);
  const parent = frame.contentWindow as Window;
  const postMessage = vi.spyOn(parent, "postMessage");
  vi.spyOn(window, "parent", "get").mockReturnValue(parent);
  return { parent, postMessage };
};

const sendMessage = (origin: string, source: Window, data: unknown) =>
  act(() => {
    window.dispatchEvent(new MessageEvent("message", { origin, source, data }));
  });

const isDark = () => document.documentElement.classList.contains("dark");

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("EmbedLayout", () => {
  it("restores the page background and theme on unmount", () => {
    const root = document.documentElement;
    root.style.backgroundColor = "red";
    document.body.style.backgroundColor = "blue";
    root.classList.remove("dark");

    const { unmount } = renderLayout();
    expect(root.style.backgroundColor).toContain("transparent");
    expect(document.body.style.backgroundColor).toContain("transparent");

    unmount();
    expect(root.style.backgroundColor).toBe("red");
    expect(document.body.style.backgroundColor).toBe("blue");
    expect(isDark()).toBe(false);
  });

  it("uses a fixed theme from the URL", () => {
    window.history.replaceState(null, "", "/embed/my-shifts?theme=dark");
    const { unmount } = renderLayout();
    expect(isDark()).toBe(true);
    unmount();
  });

  it("asks only the configured dashboard origin for the theme", () => {
    const { postMessage } = withParent();
    const { unmount } = renderLayout();

    expect(postMessage).toHaveBeenCalledWith(
      { type: "crewapparat:theme-request" },
      DASHBOARD,
    );
    expect(postMessage).not.toHaveBeenCalledWith(expect.anything(), "*");
    unmount();
  });

  it("follows theme messages from the trusted dashboard", () => {
    const { parent } = withParent();
    const { unmount } = renderLayout();

    sendMessage(DASHBOARD, parent, {
      type: "crewapparat:theme",
      theme: "dark",
    });
    expect(isDark()).toBe(true);

    sendMessage(DASHBOARD, parent, {
      type: "crewapparat:theme",
      theme: "light",
    });
    expect(isDark()).toBe(false);
    unmount();
  });

  it("ignores theme messages from other origins or windows", () => {
    const { parent } = withParent();
    const { unmount } = renderLayout();
    const before = isDark();

    sendMessage("https://evil.example", parent, {
      type: "crewapparat:theme",
      theme: before ? "light" : "dark",
    });
    expect(isDark()).toBe(before);

    sendMessage(DASHBOARD, window, {
      type: "crewapparat:theme",
      theme: before ? "light" : "dark",
    });
    expect(isDark()).toBe(before);
    unmount();
  });
});
