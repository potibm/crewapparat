package organizerimport

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"strconv"

	"gorm.io/gorm"

	"github.com/potibm/crewapparat/internal/app/domain"
	"github.com/potibm/crewapparat/internal/app/repository"
)

// Status is the outcome of a single imported row.
type Status string

const (
	StatusCreate  Status = "create"  // dry run: would be created
	StatusCreated Status = "created" // created by this import
	StatusSkipped Status = "skipped" // an organizer with this email exists
	StatusFailed  Status = "failed"  // creating the record failed
)

// RowResult reports what happened to one data row.
type RowResult struct {
	Line    int    `json:"line"`
	Handle  string `json:"handle"`
	Email   string `json:"email"`
	Status  Status `json:"status"`
	Message string `json:"message,omitempty"`
}

// Result is the outcome of an import. When Issues is not empty, the file was
// rejected and nothing was written.
type Result struct {
	DryRun  bool        `json:"dry_run"`
	Total   int         `json:"total"`
	Created int         `json:"created"`
	Skipped int         `json:"skipped"`
	Failed  int         `json:"failed"`
	Rows    []RowResult `json:"rows"`
	Issues  []Issue     `json:"issues"`
}

// Rejected reports whether the file failed validation.
func (r *Result) Rejected() bool {
	return len(r.Issues) > 0
}

// ErrUnreadable wraps errors that prevent reading the file as CSV at all.
var ErrUnreadable = errors.New("could not read the CSV file")

// Import parses the CSV from r and creates the organizers it describes.
//
// Validation is all-or-nothing: if any row is invalid, nothing is written and
// the result lists every issue. Rows whose email already exists are skipped,
// so importing the same file twice is safe. With dryRun nothing is written.
func Import(ctx context.Context, organizers repository.OrganizerRepository, r io.Reader, dryRun bool) (*Result, error) {
	rows, issues, err := Parse(r)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", ErrUnreadable, err)
	}

	result := &Result{
		DryRun: dryRun,
		Total:  len(rows) + countIssueLines(issues),
		Rows:   []RowResult{},
		Issues: []Issue{},
	}

	if len(issues) > 0 {
		result.Issues = issues

		return result, nil
	}

	for i := range rows {
		rowResult := importRow(ctx, organizers, &rows[i], dryRun)

		switch rowResult.Status {
		case StatusCreated:
			result.Created++
		case StatusSkipped:
			result.Skipped++
		case StatusFailed:
			result.Failed++
		}

		result.Rows = append(result.Rows, rowResult)
	}

	return result, nil
}

// importRow creates (or, in a dry run, checks) a single validated row.
func importRow(
	ctx context.Context,
	organizers repository.OrganizerRepository,
	row *Row,
	dryRun bool,
) RowResult {
	organizer := &row.Organizer
	result := RowResult{Line: row.Line, Handle: organizer.Handle, Email: organizer.Email}

	_, deleted, err := organizers.GetByEmailIncludingDeleted(ctx, organizer.Email)

	switch {
	case err == nil && deleted:
		result.Status = StatusSkipped
		result.Message = "a deleted organizer with this email exists"

		return result
	case err == nil:
		result.Status = StatusSkipped
		result.Message = "an organizer with this email already exists"

		return result
	case !errors.Is(err, gorm.ErrRecordNotFound):
		slog.Error("Organizer import: lookup failed", "line", row.Line, "error", err)

		result.Status = StatusFailed
		result.Message = "lookup failed"

		return result
	}

	if dryRun {
		result.Status = StatusCreate

		return result
	}

	var slug string

	slug, err = uniqueSlug(ctx, organizers, organizer.Handle)
	if err == nil {
		organizer.Slug = slug
		err = organizers.Create(ctx, organizer)
	}

	if err != nil {
		slog.Error("Organizer import: create failed", "line", row.Line, "error", err)

		result.Status = StatusFailed
		result.Message = "could not be saved"

		return result
	}

	result.Status = StatusCreated

	return result
}

// uniqueSlug builds a unique slug from the handle by appending a counter when
// the base slug is already taken.
func uniqueSlug(ctx context.Context, organizers repository.OrganizerRepository, handle string) (string, error) {
	base := domain.Slugify(handle)
	slug := base

	for i := 2; ; i++ {
		// Soft-deleted organizers still hold their slug in the unique index.
		taken, err := organizers.IsSlugTaken(ctx, slug)
		if err != nil {
			return "", err
		}

		if !taken {
			return slug, nil
		}

		slug = base + "-" + strconv.Itoa(i)
	}
}

// countIssueLines counts the distinct data rows that have issues.
func countIssueLines(issues []Issue) int {
	lines := map[int]struct{}{}

	for _, issue := range issues {
		if issue.Line > 1 {
			lines[issue.Line] = struct{}{}
		}
	}

	return len(lines)
}
