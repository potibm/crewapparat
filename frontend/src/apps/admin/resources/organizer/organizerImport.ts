import { getAccessToken } from "../../providers/authProvider";

export const ORGANIZER_IMPORT_REQUIRED_COLUMNS = ["handle", "email"] as const;

export const ORGANIZER_IMPORT_OPTIONAL_COLUMNS = [
  "realname",
  "phone",
  "slack_handle",
  "slack_profile_url",
  "discord_handle",
  "discord_user_id",
  "mediawiki_profile_url",
  "pronouns",
  "languages",
  "demozoo_id",
  "first_year_as_organizer",
] as const;

export type OrganizerImportRowStatus =
  "create" | "created" | "skipped" | "failed";

export interface OrganizerImportIssue {
  line: number;
  column?: string;
  message: string;
}

export interface OrganizerImportRow {
  line: number;
  handle: string;
  email: string;
  status: OrganizerImportRowStatus;
  message?: string;
}

export interface OrganizerImportResult {
  dry_run: boolean;
  total: number;
  created: number;
  skipped: number;
  failed: number;
  rows: OrganizerImportRow[];
  issues: OrganizerImportIssue[];
}

/** A CSV template with all supported columns and one example row. */
export const buildOrganizerImportTemplate = (): string => {
  const header = [
    ...ORGANIZER_IMPORT_REQUIRED_COLUMNS,
    ...ORGANIZER_IMPORT_OPTIONAL_COLUMNS,
  ];
  const example = [
    "Ada",
    "ada@example.com",
    "Ada Lovelace",
    "+49 170 0000000",
    "ada",
    "",
    "ada.lovelace",
    "",
    "",
    "she/her",
    "de|en",
    "",
    "2015",
  ];
  return `${header.join(",")}\n${example.join(",")}\n`;
};

/**
 * Uploads a CSV file to the import endpoint. Validation failures (422) are
 * returned as a regular result with issues; other failures throw.
 */
export const uploadOrganizerImport = async (
  file: File,
  dryRun: boolean,
): Promise<OrganizerImportResult> => {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("dry_run", String(dryRun));

  const token = await getAccessToken();
  const response = await fetch("/api/admin/organizers/import", {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });

  if (response.ok || response.status === 422) {
    return (await response.json()) as OrganizerImportResult;
  }

  let detail = `Import failed (${response.status})`;
  try {
    const problem = (await response.json()) as { detail?: string };
    if (problem.detail) detail = problem.detail;
  } catch {
    // Keep the generic message.
  }
  throw new Error(detail);
};
