package hub

import (
	"bufio"
	"bytes"
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"net/mail"
	"slices"
	"strconv"
	"strings"

	"github.com/potibm/crewapparat/internal/app/domain"
)

// Columns accepted by the organizer CSV import. The header row is matched
// case-insensitively; column order does not matter.
const (
	importColHandle               = "handle"
	importColEmail                = "email"
	importColRealname             = "realname"
	importColPhone                = "phone"
	importColSlackHandle          = "slack_handle"
	importColSlackProfileURL      = "slack_profile_url"
	importColMediaWikiProfileURL  = "mediawiki_profile_url"
	importColPronouns             = "pronouns"
	importColLanguages            = "languages"
	importColDemozooID            = "demozoo_id"
	importColFirstYearAsOrganizer = "first_year_as_organizer"
)

// organizerImportRequiredColumns must be present in the header and filled in
// every row.
var organizerImportRequiredColumns = []string{importColHandle, importColEmail}

// organizerImportOptionalColumns may be present; empty cells are fine.
var organizerImportOptionalColumns = []string{
	importColRealname,
	importColPhone,
	importColSlackHandle,
	importColSlackProfileURL,
	importColMediaWikiProfileURL,
	importColPronouns,
	importColLanguages,
	importColDemozooID,
	importColFirstYearAsOrganizer,
}

// errEmptyImportFile is returned when the upload contains no header row.
var errEmptyImportFile = errors.New("the file is empty")

// organizerImportIssue describes a problem with one cell, one row or the
// whole file (Line 0).
type organizerImportIssue struct {
	Line    int    `json:"line"`
	Column  string `json:"column,omitempty"`
	Message string `json:"message"`
}

// organizerImportRow is a parsed and validated data row.
type organizerImportRow struct {
	Line      int
	Organizer domain.Organizer
}

// parseOrganizerCSV reads and validates an organizer CSV. It returns every
// valid row together with all issues found, so the caller can report the
// complete list in one go. A non-nil error means the file could not be read
// as CSV at all.
func parseOrganizerCSV(r io.Reader) ([]organizerImportRow, []organizerImportIssue, error) {
	data, err := io.ReadAll(r)
	if err != nil {
		return nil, nil, fmt.Errorf("read file: %w", err)
	}

	// Excel prepends a UTF-8 byte order mark that would end up in the first
	// column name.
	data = bytes.TrimPrefix(data, []byte("\xef\xbb\xbf"))

	if len(bytes.TrimSpace(data)) == 0 {
		return nil, nil, errEmptyImportFile
	}

	reader := csv.NewReader(bytes.NewReader(data))
	reader.Comma = detectCSVDelimiter(data)
	reader.FieldsPerRecord = -1
	reader.TrimLeadingSpace = true

	header, err := reader.Read()
	if err != nil {
		return nil, nil, fmt.Errorf("read header: %w", err)
	}

	columns, issues := mapOrganizerImportHeader(header)
	if len(issues) > 0 {
		return nil, issues, nil
	}

	var rows []organizerImportRow

	seenEmails := map[string]int{}

	for {
		record, err := reader.Read()
		if errors.Is(err, io.EOF) {
			break
		}

		if err != nil {
			return nil, nil, fmt.Errorf("parse CSV: %w", err)
		}

		line, _ := reader.FieldPos(0)

		if isBlankRecord(record) {
			continue
		}

		organizer, rowIssues := organizerFromImportRecord(record, columns, line)
		rowIssues = append(rowIssues, checkDuplicateImportEmail(seenEmails, organizer.Email, line)...)

		if len(rowIssues) > 0 {
			issues = append(issues, rowIssues...)

			continue
		}

		rows = append(rows, organizerImportRow{Line: line, Organizer: organizer})
	}

	if len(rows) == 0 && len(issues) == 0 {
		issues = append(issues, organizerImportIssue{Message: "the file contains no data rows"})
	}

	return rows, issues, nil
}

// checkDuplicateImportEmail remembers the email of a row and reports it when
// an earlier row of the same file already used it.
func checkDuplicateImportEmail(seen map[string]int, email string, line int) []organizerImportIssue {
	if email == "" {
		return nil
	}

	key := strings.ToLower(email)

	if first, dup := seen[key]; dup {
		return []organizerImportIssue{{
			Line:    line,
			Column:  importColEmail,
			Message: fmt.Sprintf("duplicate email, already used in line %d", first),
		}}
	}

	seen[key] = line

	return nil
}

// detectCSVDelimiter picks the separator from the header line: German Excel
// exports use semicolons, most other tools commas.
func detectCSVDelimiter(data []byte) rune {
	firstLine, _, _ := bufio.NewReader(bytes.NewReader(data)).ReadLine()

	best := ','
	bestCount := bytes.Count(firstLine, []byte{','})

	for _, candidate := range []rune{';', '\t'} {
		if n := bytes.Count(firstLine, []byte(string(candidate))); n > bestCount {
			best = candidate
			bestCount = n
		}
	}

	return best
}

// mapOrganizerImportHeader maps column names to their index and reports
// unknown, duplicate and missing required columns.
func mapOrganizerImportHeader(header []string) (map[string]int, []organizerImportIssue) {
	columns := map[string]int{}

	var issues []organizerImportIssue

	for i, raw := range header {
		name := strings.ToLower(strings.TrimSpace(raw))
		if name == "" {
			continue
		}

		if !slices.Contains(organizerImportRequiredColumns, name) &&
			!slices.Contains(organizerImportOptionalColumns, name) {
			issues = append(issues, organizerImportIssue{
				Line:    1,
				Column:  name,
				Message: "unknown column",
			})

			continue
		}

		if _, dup := columns[name]; dup {
			issues = append(issues, organizerImportIssue{Line: 1, Column: name, Message: "duplicate column"})

			continue
		}

		columns[name] = i
	}

	for _, required := range organizerImportRequiredColumns {
		if _, ok := columns[required]; !ok {
			issues = append(issues, organizerImportIssue{
				Line:    1,
				Column:  required,
				Message: "required column is missing",
			})
		}
	}

	return columns, issues
}

func isBlankRecord(record []string) bool {
	for _, field := range record {
		if strings.TrimSpace(field) != "" {
			return false
		}
	}

	return true
}

// organizerFromImportRecord builds an organizer from one CSV record and
// validates it with the same rules as the create endpoint.
func organizerFromImportRecord(
	record []string,
	columns map[string]int,
	line int,
) (domain.Organizer, []organizerImportIssue) {
	get := func(column string) string {
		idx, ok := columns[column]
		if !ok || idx >= len(record) {
			return ""
		}

		return strings.TrimSpace(record[idx])
	}

	var issues []organizerImportIssue

	addIssue := func(column, message string) {
		issues = append(issues, organizerImportIssue{Line: line, Column: column, Message: message})
	}

	organizer := domain.Organizer{
		Handle:              get(importColHandle),
		Email:               get(importColEmail),
		Realname:            get(importColRealname),
		Phone:               get(importColPhone),
		SlackHandle:         get(importColSlackHandle),
		SlackProfileURL:     get(importColSlackProfileURL),
		MediaWikiProfileURL: get(importColMediaWikiProfileURL),
		Pronouns:            get(importColPronouns),
		Languages:           parseImportLanguages(get(importColLanguages)),
	}

	if organizer.Handle == "" {
		addIssue(importColHandle, "is required")
	}

	switch {
	case organizer.Email == "":
		addIssue(importColEmail, "is required")
	case !isPlainEmailAddress(organizer.Email):
		addIssue(importColEmail, "is not a valid email address")
	}

	if err := validateOrganizerProfileURLs(organizer.SlackProfileURL, ""); err != nil {
		addIssue(importColSlackProfileURL, err.Error())
	}

	if err := validateOrganizerProfileURLs("", organizer.MediaWikiProfileURL); err != nil {
		addIssue(importColMediaWikiProfileURL, err.Error())
	}

	issues = append(issues, applyImportNumbers(
		&organizer,
		get(importColDemozooID),
		get(importColFirstYearAsOrganizer),
		line,
	)...)

	return organizer, issues
}

// applyImportNumbers parses the numeric optional columns into the organizer.
func applyImportNumbers(organizer *domain.Organizer, demozooID, firstYear string, line int) []organizerImportIssue {
	var issues []organizerImportIssue

	if demozooID != "" {
		n, err := strconv.ParseUint(demozooID, 10, 64)
		if err != nil || n == 0 {
			issues = append(issues, organizerImportIssue{
				Line: line, Column: importColDemozooID, Message: "must be a positive number",
			})
		} else {
			id := uint(n)
			organizer.DemozooID = &id
		}
	}

	if firstYear == "" {
		return issues
	}

	year, err := strconv.Atoi(firstYear)
	if err != nil {
		return append(issues, organizerImportIssue{
			Line: line, Column: importColFirstYearAsOrganizer, Message: "must be a year",
		})
	}

	if err := validateFirstYearAsOrganizer(&year); err != nil {
		return append(issues, organizerImportIssue{
			Line: line, Column: importColFirstYearAsOrganizer, Message: err.Error(),
		})
	}

	organizer.FirstYearAsOrganizer = &year

	return issues
}

// isPlainEmailAddress accepts "user@example.com" but rejects display-name
// forms such as "User <user@example.com>": the address is matched verbatim
// against the IdP's email claim on first login.
func isPlainEmailAddress(s string) bool {
	addr, err := mail.ParseAddress(s)

	return err == nil && addr.Address == s && addr.Name == ""
}

// parseImportLanguages splits "de|en", "de, en" or "de en" into lowercase
// language codes.
func parseImportLanguages(raw string) []string {
	languages := []string{}

	for _, part := range strings.FieldsFunc(raw, func(r rune) bool {
		return r == '|' || r == ',' || r == ';' || r == ' '
	}) {
		code := strings.ToLower(strings.TrimSpace(part))
		if code != "" && !slices.Contains(languages, code) {
			languages = append(languages, code)
		}
	}

	return languages
}
