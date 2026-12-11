import type { OrganizerRecord } from "@admin/resources/organizer/organizer.types";
import { discordProfileUrl } from "@admin/resources/organizer/organizerValidation";

export interface ContactEntry {
  kind: "email" | "phone" | "slack" | "discord";
  label: string;
  value: string;
  /** Only set when the target is safe to open (see safeHttpUrl). */
  href?: string;
}

/**
 * Only http(s) links from stored profile data are rendered as links, so a
 * value such as `javascript:` can never become clickable in the widget.
 */
export const safeHttpUrl = (value?: string): string | undefined => {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.toString()
      : undefined;
  } catch {
    return undefined;
  }
};

const telHref = (phone: string): string | undefined => {
  const digits = phone.replace(/[^\d+]/g, "");
  return digits.length >= 3 ? `tel:${digits}` : undefined;
};

type ContactFields = Pick<
  OrganizerRecord,
  | "email"
  | "phone"
  | "slack_handle"
  | "slack_profile_url"
  | "discord_handle"
  | "discord_user_id"
>;

/** The contact options of an organizer, in display order, empty ones left out. */
export const organizerContacts = (o: ContactFields): ContactEntry[] => {
  const entries: ContactEntry[] = [];

  if (o.email) {
    entries.push({
      kind: "email",
      label: "Email",
      value: o.email,
      href: `mailto:${encodeURIComponent(o.email).replaceAll("%40", "@")}`,
    });
  }
  if (o.phone) {
    entries.push({
      kind: "phone",
      label: "Phone",
      value: o.phone,
      href: telHref(o.phone),
    });
  }
  if (o.slack_handle || o.slack_profile_url) {
    entries.push({
      kind: "slack",
      label: "Slack",
      value: o.slack_handle || "Slack profile",
      href: safeHttpUrl(o.slack_profile_url),
    });
  }
  if (o.discord_handle || o.discord_user_id) {
    entries.push({
      kind: "discord",
      label: "Discord",
      value: o.discord_handle || "Discord profile",
      href:
        o.discord_user_id && /^\d+$/.test(o.discord_user_id)
          ? discordProfileUrl(o.discord_user_id)
          : undefined,
    });
  }

  return entries;
};
