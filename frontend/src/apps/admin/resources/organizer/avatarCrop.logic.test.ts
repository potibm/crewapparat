import { describe, expect, it } from "vitest";
import { avatarOutputSize, croppedAvatarFileName } from "./avatarCrop.logic";

describe("avatarOutputSize", () => {
  it("keeps small crops at their own size", () => {
    expect(avatarOutputSize({ x: 0, y: 0, width: 400, height: 400 })).toBe(400);
  });

  it("caps large crops at the maximum", () => {
    expect(
      avatarOutputSize({ x: 10, y: 10, width: 3000, height: 3000 }, 1024),
    ).toBe(1024);
  });

  it("uses the shorter edge and rounds", () => {
    expect(avatarOutputSize({ x: 0, y: 0, width: 500.6, height: 499.4 })).toBe(
      499,
    );
  });

  it("never returns zero", () => {
    expect(avatarOutputSize({ x: 0, y: 0, width: 0, height: 0 })).toBe(1);
  });
});

describe("croppedAvatarFileName", () => {
  it("replaces the extension", () => {
    expect(croppedAvatarFileName("me.png")).toBe("me.jpg");
  });

  it("keeps dots in the base name", () => {
    expect(croppedAvatarFileName("my.photo.jpeg")).toBe("my.photo.jpg");
  });

  it("falls back to avatar", () => {
    expect(croppedAvatarFileName(".png")).toBe("avatar.jpg");
  });
});
