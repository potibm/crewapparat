import { describe, expect, it } from "vitest";
import {
  discordProfileUrl,
  validateDiscordUserId,
  validateEmail,
  validateHandle,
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

describe("identity validators", () => {
  const firstError = (
    validators: ((value: unknown, values: object) => unknown)[],
    value: unknown,
  ) => validators.map((v) => v(value, {})).find(Boolean);

  it("requires a handle", () => {
    expect(firstError(validateHandle, "")).toBeTruthy();
    expect(firstError(validateHandle, "Ada")).toBeFalsy();
  });

  it("requires a valid email", () => {
    expect(firstError(validateEmail, "")).toBeTruthy();
    expect(firstError(validateEmail, "not-an-email")).toBeTruthy();
    expect(firstError(validateEmail, "ada@example.com")).toBeFalsy();
  });
});
