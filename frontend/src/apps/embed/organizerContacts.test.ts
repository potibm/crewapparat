import { describe, expect, it } from "vitest";
import { organizerContacts, safeHttpUrl } from "./organizerContacts";

const base = { email: "", phone: "" };

describe("organizerContacts", () => {
  it("lists all available contact options in order", () => {
    const entries = organizerContacts({
      email: "ada@example.com",
      phone: "+49 (171) 123-456",
      slack_handle: "ada",
      slack_profile_url: "https://example.slack.com/team/U1",
      discord_handle: "ada#1",
      discord_user_id: "123456789",
    });

    expect(entries.map((e) => e.kind)).toEqual([
      "email",
      "phone",
      "slack",
      "discord",
    ]);
    expect(entries[0].href).toBe("mailto:ada@example.com");
    expect(entries[1].href).toBe("tel:+49171123456");
    expect(entries[2].href).toBe("https://example.slack.com/team/U1");
    expect(entries[3].href).toBe("https://discord.com/users/123456789");
  });

  it("leaves out empty options", () => {
    expect(organizerContacts(base)).toEqual([]);
  });

  it("never links unsafe stored URLs", () => {
    const [slack] = organizerContacts({
      ...base,
      slack_handle: "ada",
      slack_profile_url: "javascript:alert(1)",
    });
    expect(slack.href).toBeUndefined();
    expect(slack.value).toBe("ada");

    const [discord] = organizerContacts({
      ...base,
      discord_handle: "ada",
      discord_user_id: "../../evil",
    });
    expect(discord.href).toBeUndefined();
  });

  it("encodes the email address in the mailto link", () => {
    const [email] = organizerContacts({ ...base, email: "a?cc=x@example.com" });
    expect(email.href).toBe("mailto:a%3Fcc%3Dx@example.com");
  });
});

describe("safeHttpUrl", () => {
  it.each(["javascript:alert(1)", "data:text/html,x", "not a url", ""])(
    "rejects %s",
    (v) => expect(safeHttpUrl(v)).toBeUndefined(),
  );
});
