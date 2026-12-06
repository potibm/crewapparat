# Organizer CSV import

Admins can bulk-create organizers from a CSV file via **Organizers → Import** in the admin panel
(`POST /api/admin/organizers/import`, multipart field `file`) or on the command line:

```bash
crewapparat organizer import crew.csv --dry-run   # validate and show what would happen
crewapparat organizer import crew.csv             # import
crewapparat organizer import - < crew.csv         # read from stdin
```

The command prints one line per row (or the list of problems) and exits non-zero if the file was
rejected or a row could not be saved. Both ways share the same code (`internal/app/organizerimport`).

## Columns

The first line must contain the column names. Names are matched case-insensitively, the order does
not matter, and unknown columns are reported as errors so typos do not go unnoticed.

| Column                    | Required | Notes                                                     |
| ------------------------- | -------- | --------------------------------------------------------- |
| `handle`                  | yes      | Slug is derived from it and made unique automatically     |
| `email`                   | yes      | Plain address; used to match the organizer on first login |
| `realname`                | no       |                                                           |
| `phone`                   | no       |                                                           |
| `slack_handle`            | no       |                                                           |
| `slack_profile_url`       | no       | `https://<workspace>.slack.com/team/<id>`                 |
| `discord_handle`          | no       | Discord username                                          |
| `discord_user_id`         | no       | Numeric Discord user ID, 17 to 20 digits                  |
| `mediawiki_profile_url`   | no       | http(s) URL                                               |
| `pronouns`                | no       |                                                           |
| `languages`               | no       | Two-letter codes, separated by `\|`, e.g. `de\|en`        |
| `demozoo_id`              | no       | Positive number                                           |
| `first_year_as_organizer` | no       | Between 1980 and next year                                |

Comma-, semicolon- (German Excel) and tab-separated files are detected automatically; a UTF-8 BOM is
ignored. The dialog offers a template with all columns.

## Behaviour

- **All or nothing on validation**: if any row is invalid, nothing is imported and every problem is
  reported with line and column (HTTP 422).
- **Idempotent**: rows whose email already exists are skipped, so the same file can be uploaded again.
- **Dry run**: `dry_run=true` (the dialog's _Check file_, the CLI's `--dry-run`) reports what would
  happen without writing.
- Imported organizers have no `oidc_sub` yet; it is linked on their first login by email address.
