import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { DiscordContact, DiscordContactButton } from "./DiscordContact";

const ID = "80351110224678912";
const URL = `https://discord.com/users/${ID}`;

describe("DiscordContact", () => {
  it("shows a dash without Discord data", () => {
    render(<DiscordContact record={{}} />);
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("shows the plain username without a user ID", () => {
    render(<DiscordContact record={{ discord_handle: "ada.lovelace" }} />);
    expect(screen.getByText("ada.lovelace")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("links the username to the profile", () => {
    render(
      <DiscordContact
        record={{ discord_handle: "ada.lovelace", discord_user_id: ID }}
      />,
    );
    expect(screen.getByRole("link")).toHaveAttribute("href", URL);
    expect(screen.getByText("ada.lovelace")).toBeInTheDocument();
  });

  it("falls back to a generic label with only the user ID", () => {
    render(<DiscordContact record={{ discord_user_id: ID }} />);
    expect(screen.getByRole("link")).toHaveTextContent("Discord profile");
  });
});

describe("DiscordContactButton", () => {
  it("links to the profile when the user ID is known", () => {
    render(<DiscordContactButton record={{ discord_user_id: ID }} />);
    expect(screen.getByRole("link", { name: "Discord" })).toHaveAttribute(
      "href",
      URL,
    );
  });

  it("is disabled without Discord data", () => {
    render(<DiscordContactButton record={{}} />);
    expect(screen.getByRole("button", { name: "Discord" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });
});
