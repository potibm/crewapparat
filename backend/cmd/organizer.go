package cmd

import (
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"text/tabwriter"

	"github.com/spf13/cobra"

	"github.com/potibm/crewapparat/internal/app/organizerimport"
	store "github.com/potibm/crewapparat/internal/app/store/gorm"
)

// importTablePadding is the gap between the columns of the printed tables.
const importTablePadding = 2

// errImportRejected is returned when the CSV file failed validation.
var errImportRejected = errors.New("the CSV file has problems, nothing was imported")

func NewOrganizerCmd() *cobra.Command {
	cmd := &cobra.Command{
		Use:   "organizer",
		Short: "Organizer commands",
		Annotations: map[string]string{
			skipConfigValidationAnnotation: "true",
		},
	}

	cmd.AddCommand(NewOrganizerImportCmd())

	return cmd
}

func NewOrganizerImportCmd() *cobra.Command {
	var dryRun bool

	cmd := &cobra.Command{
		Use:   "import <file.csv>",
		Short: "Create organizers from a CSV file",
		Long: "Create organizers from a CSV file (use - to read from stdin).\n\n" +
			"Required columns: handle, email. Optional columns: realname, phone, slack_handle,\n" +
			"slack_profile_url, discord_handle, discord_user_id, mediawiki_profile_url, pronouns,\n" +
			"languages (de|en), demozoo_id, first_year_as_organizer.\n\n" +
			"If any row is invalid, nothing is imported. Rows whose email already exists are skipped,\n" +
			"so the same file can be imported again. See doc/organizer-import.md.",
		Args: cobra.ExactArgs(1),
		PreRunE: func(cmd *cobra.Command, args []string) error {
			return ensureAppInfrastructure()
		},
		RunE: func(cmd *cobra.Command, args []string) error {
			return runOrganizerImport(cmd, args[0], dryRun)
		},
	}

	cmd.Flags().BoolVar(&dryRun, "dry-run", false, "Validate the file and show what would happen without writing")

	return cmd
}

func runOrganizerImport(cmd *cobra.Command, path string, dryRun bool) error {
	input, closeInput, err := openImportInput(cmd, path)
	if err != nil {
		return err
	}
	defer closeInput()

	dbStore, err := store.NewSqliteStore(Cfg.App.DbFilename)
	if err != nil {
		return fmt.Errorf("failed to connect to database: %w", err)
	}

	defer func() {
		if closeErr := dbStore.Close(); closeErr != nil {
			slog.Error("failed to close database connection", "error", closeErr)
		}
	}()

	result, err := organizerimport.Import(cmd.Context(), dbStore.NewOrganizerRepository(), input, dryRun)
	if err != nil {
		return err
	}

	out := cmd.OutOrStdout()

	if result.Rejected() {
		printImportIssues(out, result.Issues)

		return errImportRejected
	}

	printImportRows(out, result)

	if result.Failed > 0 {
		return fmt.Errorf("%d organizer(s) could not be saved", result.Failed)
	}

	return nil
}

func openImportInput(cmd *cobra.Command, path string) (io.Reader, func(), error) {
	if path == "-" {
		return cmd.InOrStdin(), func() {}, nil
	}

	file, err := os.Open(path) // #nosec G304 -- path is given by the operator on the command line
	if err != nil {
		return nil, nil, fmt.Errorf("failed to open %s: %w", path, err)
	}

	return file, func() { _ = file.Close() }, nil
}

func printImportIssues(out io.Writer, issues []organizerimport.Issue) {
	tw := tabwriter.NewWriter(out, 0, 0, importTablePadding, ' ', 0)
	_, _ = fmt.Fprintln(tw, "LINE\tCOLUMN\tPROBLEM")

	for _, issue := range issues {
		column := issue.Column
		if column == "" {
			column = "-"
		}

		_, _ = fmt.Fprintf(tw, "%d\t%s\t%s\n", issue.Line, column, issue.Message)
	}

	_ = tw.Flush()
}

func printImportRows(out io.Writer, result *organizerimport.Result) {
	tw := tabwriter.NewWriter(out, 0, 0, importTablePadding, ' ', 0)
	_, _ = fmt.Fprintln(tw, "LINE\tHANDLE\tEMAIL\tSTATUS")

	wouldCreate := 0

	for _, row := range result.Rows {
		if row.Status == organizerimport.StatusCreate {
			wouldCreate++
		}

		_, _ = fmt.Fprintf(tw, "%d\t%s\t%s\t%s\n", row.Line, row.Handle, row.Email, row.Status)
	}

	_ = tw.Flush()

	if result.DryRun {
		_, _ = fmt.Fprintf(out, "\nDry run: %d would be created, %d already exist.\n", wouldCreate, result.Skipped)

		return
	}

	_, _ = fmt.Fprintf(out, "\n%d created, %d skipped, %d failed.\n", result.Created, result.Skipped, result.Failed)
}
