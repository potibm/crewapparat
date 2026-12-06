import { describe, expect, it } from "vitest";
import {
  discordProfileUrl,
  validateDiscordUserId,
} from "./organizerValidation";

describe("validateDiscordUserId", () => {
  it.each(["", undefined, "80351110224678912", "18446744073709551615"])(
    "accepts %s",
    (value) => {
      expect(validateDiscordUserId(value)).toBeUndefined();
    },
  );

  it.each([
    "1234567890123456",
    "123456789012345678901",
    "18446744073709551616",
    "01234567890123456",
    "ada#1234",
    " 80351110224678912",
  ])("rejects %s", (value) => {
    expect(validateDiscordUserId(value)).toBeDefined();
  });
});

describe("discordProfileUrl", () => {
  it("links to the Discord user page", () => {
    expect(discordProfileUrl("80351110224678912")).toBe(
      "https://discord.com/users/80351110224678912",
    );
  });
});
