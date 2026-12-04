package hub

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// maxOrganizerImportSize caps the uploaded CSV; a crew list is a few KB.
const maxOrganizerImportSize = 2 << 20

// Row states reported by the organizer import.
const (
	importStatusCreate  = "create"  // dry run: would be created
	importStatusCreated = "created" // created in this request
	importStatusSkipped = "skipped" // an organizer with this email exists
	importStatusFailed  = "failed"  // creating the record failed
)

type organizerImportRowResult struct {
	Line    int    `json:"line"`
	Handle  string `json:"handle"`
	Email   string `json:"email"`
	Status  string `json:"status"`
	Message string `json:"message,omitempty"`
}

type organizerImportResult struct {
	DryRun  bool                       `json:"dry_run"`
	Total   int                        `json:"total"`
	Created int                        `json:"created"`
	Skipped int                        `json:"skipped"`
	Failed  int                        `json:"failed"`
	Rows    []organizerImportRowResult `json:"rows"`
	Issues  []organizerImportIssue     `json:"issues"`
}

// ImportOrganizers creates organizers from an uploaded CSV file (multipart
// field "file"). The import is all-or-nothing with respect to validation: if
// any row is invalid, nothing is created and every issue is reported with
// status 422. Rows whose email already exists are skipped, so the same file
// can be uploaded again safely. With dry_run=true the result is computed
// without writing anything.
func (s *Server) ImportOrganizers(c *gin.Context) {
	userID, _ := c.Get("userID")

	uid, _ := userID.(string)
	if !s.isAdmin(c, uid) {
		respondWithForbiddenProblem(c, "Only admins can import organizers")

		return
	}

	fileHeader, err := c.FormFile("file")
	if err != nil {
		respondWithBadRequestProblem(c, "Missing CSV file in form field \"file\"")

		return
	}

	if fileHeader.Size > maxOrganizerImportSize {
		respondWithProblem(
			c,
			http.StatusRequestEntityTooLarge,
			"Payload Too Large",
			"The CSV file must not exceed 2 MB",
		)

		return
	}

	file, err := fileHeader.Open()
	if err != nil {
		respondWithInternalServerProblem(c, "Failed to open uploaded file: "+err.Error())

		return
	}
	defer file.Close()

	rows, issues, err := parseOrganizerCSV(file)
	if err != nil {
		respondWithBadRequestProblem(c, "Could not read the CSV file: "+err.Error())

		return
	}

	dryRun, _ := strconv.ParseBool(c.DefaultPostForm("dry_run", c.Query("dry_run")))

	result := organizerImportResult{
		DryRun: dryRun,
		Total:  len(rows) + countIssueLines(issues),
		Rows:   []organizerImportRowResult{},
		Issues: issues,
	}

	if len(issues) > 0 {
		c.JSON(http.StatusUnprocessableEntity, result)

		return
	}

	result.Issues = []organizerImportIssue{}

	for i := range rows {
		rowResult := s.importOrganizerRow(c.Request.Context(), &rows[i], dryRun)

		switch rowResult.Status {
		case importStatusCreated:
			result.Created++
		case importStatusSkipped:
			result.Skipped++
		case importStatusFailed:
			result.Failed++
		}

		result.Rows = append(result.Rows, rowResult)
	}

	if !dryRun {
		slog.Info("Import Organizers: finished",
			"created", result.Created,
			"skipped", result.Skipped,
			"failed", result.Failed,
		)
	}

	c.JSON(http.StatusOK, result)
}

// importOrganizerRow creates (or, in a dry run, checks) a single validated row.
func (s *Server) importOrganizerRow(
	ctx context.Context,
	row *organizerImportRow,
	dryRun bool,
) organizerImportRowResult {
	organizer := &row.Organizer
	result := organizerImportRowResult{Line: row.Line, Handle: organizer.Handle, Email: organizer.Email}

	_, err := s.organizerRepo.GetByEmail(ctx, organizer.Email)

	switch {
	case err == nil:
		result.Status = importStatusSkipped
		result.Message = "an organizer with this email already exists"

		return result
	case !errors.Is(err, gorm.ErrRecordNotFound):
		slog.Error("Import Organizers: lookup failed", "line", row.Line, "error", err)

		result.Status = importStatusFailed
		result.Message = "lookup failed"

		return result
	}

	if dryRun {
		result.Status = importStatusCreate

		return result
	}

	var slug string

	slug, err = s.uniqueOrganizerSlug(ctx, organizer.Handle)
	if err == nil {
		organizer.Slug = slug
		err = s.organizerRepo.Create(ctx, organizer)
	}

	if err != nil {
		slog.Error("Import Organizers: create failed", "line", row.Line, "error", err)

		result.Status = importStatusFailed
		result.Message = "could not be saved"

		return result
	}

	result.Status = importStatusCreated

	return result
}

// countIssueLines counts the distinct data rows that have issues.
func countIssueLines(issues []organizerImportIssue) int {
	lines := map[int]struct{}{}

	for _, issue := range issues {
		if issue.Line > 1 {
			lines[issue.Line] = struct{}{}
		}
	}

	return len(lines)
}
