import { useRef, useState } from "react";
import { Button as RaButton, useNotify, useRefresh } from "react-admin";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Link,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import {
  ORGANIZER_IMPORT_OPTIONAL_COLUMNS,
  ORGANIZER_IMPORT_REQUIRED_COLUMNS,
  buildOrganizerImportTemplate,
  uploadOrganizerImport,
  type OrganizerImportResult,
  type OrganizerImportRowStatus,
} from "./organizerImport";

const statusChip: Record<
  OrganizerImportRowStatus,
  { label: string; color: "success" | "default" | "error" | "info" }
> = {
  create: { label: "Will be created", color: "info" },
  created: { label: "Created", color: "success" },
  skipped: { label: "Already exists", color: "default" },
  failed: { label: "Failed", color: "error" },
};

const downloadTemplate = () => {
  const blob = new Blob([buildOrganizerImportTemplate()], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "organizers-template.csv";
  link.click();
  URL.revokeObjectURL(url);
};

const ImportResult = ({ result }: { result: OrganizerImportResult }) => {
  if (result.issues.length > 0) {
    return (
      <Box sx={{ mt: 2 }}>
        <Alert severity="error" sx={{ mb: 1 }}>
          The file has {result.issues.length} problem
          {result.issues.length === 1 ? "" : "s"}. Nothing was imported; please
          fix the file and check it again.
        </Alert>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Line</TableCell>
              <TableCell>Column</TableCell>
              <TableCell>Problem</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {result.issues.map((issue) => (
              <TableRow
                key={`${issue.line}-${issue.column ?? ""}-${issue.message}`}
              >
                <TableCell>{issue.line || "—"}</TableCell>
                <TableCell>{issue.column ?? "—"}</TableCell>
                <TableCell>{issue.message}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>
    );
  }

  const summary = result.dry_run
    ? `${result.rows.filter((r) => r.status === "create").length} will be created, ${result.skipped} already exist.`
    : `${result.created} created, ${result.skipped} skipped, ${result.failed} failed.`;

  return (
    <Box sx={{ mt: 2 }}>
      <Alert
        severity={result.failed > 0 ? "warning" : "success"}
        sx={{ mb: 1 }}
      >
        {summary}
      </Alert>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Line</TableCell>
            <TableCell>Handle</TableCell>
            <TableCell>Email</TableCell>
            <TableCell>Status</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {result.rows.map((row) => (
            <TableRow key={row.line}>
              <TableCell>{row.line}</TableCell>
              <TableCell>{row.handle}</TableCell>
              <TableCell>{row.email}</TableCell>
              <TableCell>
                <Chip
                  size="small"
                  label={statusChip[row.status].label}
                  color={statusChip[row.status].color}
                  title={row.message}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  );
};

/** Toolbar button that opens the CSV import dialog for organizers. */
export const ImportOrganizersButton = () => {
  const notify = useNotify();
  const refresh = useRefresh();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<OrganizerImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setFile(null);
    setResult(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const close = () => {
    setOpen(false);
    reset();
  };

  const run = async (dryRun: boolean) => {
    if (!file) return;

    setBusy(true);
    setError(null);

    try {
      const response = await uploadOrganizerImport(file, dryRun);
      setResult(response);

      if (!dryRun && response.issues.length === 0) {
        notify(`${response.created} organizer(s) imported`, {
          type: response.failed > 0 ? "warning" : "success",
        });
        refresh();
      }
    } catch (uploadError) {
      setError(
        uploadError instanceof Error ? uploadError.message : "Import failed",
      );
    } finally {
      setBusy(false);
    }
  };

  const canImport =
    file !== null &&
    result !== null &&
    result.dry_run &&
    result.issues.length === 0 &&
    result.rows.some((r) => r.status === "create");

  return (
    <>
      <RaButton label="Import" onClick={() => setOpen(true)}>
        <UploadFileIcon />
      </RaButton>
      <Dialog
        open={open}
        onClose={busy ? undefined : close}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>Import organizers from CSV</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 1 }}>
            The first line must contain the column names. Required:{" "}
            <code>{ORGANIZER_IMPORT_REQUIRED_COLUMNS.join(", ")}</code>.
            Optional:{" "}
            <code>{ORGANIZER_IMPORT_OPTIONAL_COLUMNS.join(", ")}</code>.
            Separate multiple languages with <code>|</code>. Comma and semicolon
            separated files both work. Organizers whose email already exists are
            skipped.
          </Typography>
          <Link component="button" variant="body2" onClick={downloadTemplate}>
            Download template
          </Link>

          <Box sx={{ mt: 2, display: "flex", alignItems: "center", gap: 2 }}>
            <Button variant="outlined" component="label" disabled={busy}>
              Choose file
              <input
                ref={fileInputRef}
                hidden
                type="file"
                accept=".csv,text/csv"
                onChange={(event) => {
                  setResult(null);
                  setError(null);
                  setFile(event.target.files?.[0] ?? null);
                }}
              />
            </Button>
            <Typography variant="body2" color="text.secondary">
              {file ? file.name : "No file selected"}
            </Typography>
          </Box>

          {error && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}

          {result && <ImportResult result={result} />}
        </DialogContent>
        <DialogActions>
          <Button onClick={close} disabled={busy}>
            {result && !result.dry_run ? "Close" : "Cancel"}
          </Button>
          <Button
            onClick={() => void run(true)}
            disabled={!file || busy || (result !== null && !result.dry_run)}
          >
            Check file
          </Button>
          <Button
            variant="contained"
            onClick={() => void run(false)}
            disabled={!canImport || busy}
          >
            Import
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};
