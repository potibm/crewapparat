import { email, required } from "react-admin";
const DISCORD_USER_ID_PATTERN = /^[1-9]\d{16,19}$/;
const UINT64_MAX = 18446744073709551615n;

/**
 * Discord user IDs are snowflakes: unsigned 64-bit integers, in practice 17 to
 * 20 digits long. Mirrors domain.ValidateDiscordUserID in the backend.
 */
export const validateDiscordUserId = (value?: string) => {
  if (!value) return undefined;
  if (!DISCORD_USER_ID_PATTERN.test(value) || BigInt(value) > UINT64_MAX) {
    return "Must be a numeric Discord user ID with 17 to 20 digits";
  }
  return undefined;
};

/** Profile link that opens the user in the Discord app or web client. */
export const discordProfileUrl = (userId: string) =>
  `https://discord.com/users/${userId}`;

// Handle and email identify an organizer and are required by the backend's
// unique checks; React Admin marks inputs with required() with an asterisk.
export const validateHandle = [required()];
export const validateEmail = [required(), email()];
