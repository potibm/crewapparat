import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

// @uiw/react-markdown-preview imports a .css file internally, which Vitest
// cannot load in the jsdom environment. Mocking the package root prevents
// loading its entry (and thus the CSS import) in tests.
vi.mock("@uiw/react-markdown-preview", () => ({
  default: () => null,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.resetAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();

  vi.useRealTimers();
});
