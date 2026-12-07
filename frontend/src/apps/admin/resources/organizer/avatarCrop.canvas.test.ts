import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cropAvatar } from "./avatarCrop.logic";

class FakeImage {
  private listeners: Record<string, () => void> = {};

  addEventListener(event: string, cb: () => void) {
    this.listeners[event] = cb;
  }

  set src(value: string) {
    queueMicrotask(() =>
      this.listeners[value === "bad" ? "error" : "load"]?.(),
    );
  }
}

describe("cropAvatar", () => {
  const drawImage = vi.fn();
  const fillRect = vi.fn();
  let blob: Blob | null;

  beforeEach(() => {
    blob = new Blob(["jpeg"], { type: "image/jpeg" });
    vi.stubGlobal("Image", FakeImage);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage,
      fillRect,
      fillStyle: "",
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(
      (cb: BlobCallback) => cb(blob),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("draws the chosen area into a square JPEG", async () => {
    const file = await cropAvatar(
      "blob:x",
      { x: 10, y: 20, width: 2000, height: 2000 },
      "me.png",
    );

    expect(file.name).toBe("me.jpg");
    expect(file.type).toBe("image/jpeg");
    expect(drawImage).toHaveBeenCalledWith(
      expect.any(FakeImage),
      10,
      20,
      2000,
      2000,
      0,
      0,
      1024,
      1024,
    );
  });

  it("fails when the image cannot be loaded", async () => {
    await expect(
      cropAvatar("bad", { x: 0, y: 0, width: 1, height: 1 }, "a.png"),
    ).rejects.toThrow("Failed to load image");
  });

  it("fails when the canvas cannot encode", async () => {
    blob = null;

    await expect(
      cropAvatar("ok", { x: 0, y: 0, width: 1, height: 1 }, "a.png"),
    ).rejects.toThrow("Failed to encode image");
  });
});
