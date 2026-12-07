package hub

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/potibm/crewapparat/internal/app/domain"
)

const (
	calendarTokenBytes  = 32
	calendarFeedPath    = "/api/calendar/"
	calendarFeedSuffix  = ".ics"
	calendarContentType = "text/calendar; charset=utf-8"
)

// myCalendarResponse describes the personal calendar feed. URL is only set
// right after a new link was created: the token itself is not stored.
type myCalendarResponse struct {
	Active     bool       `json:"active"`
	URL        string     `json:"url,omitempty"`
	CreatedAt  *time.Time `json:"created_at,omitempty"`
	LastUsedAt *time.Time `json:"last_used_at,omitempty"`
}

func hashCalendarToken(token string) string {
	sum := sha256.Sum256([]byte(token))

	return hex.EncodeToString(sum[:])
}

func newCalendarToken() (string, error) {
	buf := make([]byte, calendarTokenBytes)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}

	return base64.RawURLEncoding.EncodeToString(buf), nil
}

// GetMyCalendar tells whether the current organizer has a calendar link.
func (s *Server) GetMyCalendar(c *gin.Context) {
	organizer, ok := s.currentOrganizer(c)
	if !ok {
		return
	}

	token, err := s.calendarTokenRepo.GetByOrganizerID(c.Request.Context(), organizer.ID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusOK, myCalendarResponse{Active: false})

			return
		}

		respondWithInternalServerProblem(c, "Failed to get calendar link: "+err.Error())

		return
	}

	c.JSON(http.StatusOK, myCalendarResponse{
		Active:     true,
		CreatedAt:  &token.CreatedAt,
		LastUsedAt: token.LastUsedAt,
	})
}

// CreateMyCalendar creates a new secret calendar link. An existing link stops
// working at once.
func (s *Server) CreateMyCalendar(c *gin.Context) {
	organizer, ok := s.currentOrganizer(c)
	if !ok {
		return
	}

	plain, err := newCalendarToken()
	if err != nil {
		respondWithInternalServerProblem(c, "Failed to create calendar link")

		return
	}

	token := &domain.CalendarToken{
		OrganizerID: organizer.ID,
		TokenHash:   hashCalendarToken(plain),
	}

	if err := s.calendarTokenRepo.Replace(c.Request.Context(), token); err != nil {
		respondWithInternalServerProblem(c, "Failed to store calendar link: "+err.Error())

		return
	}

	slog.Info("Calendar link created", "organizer_id", organizer.ID)

	c.JSON(http.StatusCreated, myCalendarResponse{
		Active:    true,
		URL:       strings.TrimRight(s.cfg.App.FrontendURL, "/") + calendarFeedPath + plain + calendarFeedSuffix,
		CreatedAt: &token.CreatedAt,
	})
}

// DeleteMyCalendar revokes the calendar link.
func (s *Server) DeleteMyCalendar(c *gin.Context) {
	organizer, ok := s.currentOrganizer(c)
	if !ok {
		return
	}

	if err := s.calendarTokenRepo.Delete(c.Request.Context(), organizer.ID); err != nil {
		respondWithInternalServerProblem(c, "Failed to delete calendar link: "+err.Error())

		return
	}

	slog.Info("Calendar link revoked", "organizer_id", organizer.ID)

	c.Status(http.StatusNoContent)
}

// GetShiftCalendar serves the personal shift feed. It needs no login: the
// secret token in the URL is the credential, as calendar apps cannot log in.
func (s *Server) GetShiftCalendar(c *gin.Context) {
	plain, ok := strings.CutSuffix(c.Param("file"), calendarFeedSuffix)
	if !ok || plain == "" {
		respondWithNotFoundProblem(c, "Calendar not found")

		return
	}

	ctx := c.Request.Context()

	token, err := s.calendarTokenRepo.GetByHash(ctx, hashCalendarToken(plain))
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			respondWithNotFoundProblem(c, "Calendar not found")

			return
		}

		respondWithInternalServerProblem(c, "Failed to get calendar")

		return
	}

	now := time.Now()
	if err := s.calendarTokenRepo.TouchLastUsed(ctx, token.OrganizerID, now); err != nil {
		slog.Warn("Failed to record calendar usage", "error", err)
	}

	input, err := s.shiftCalendarInput(c, token.OrganizerID.String(), now)
	if err != nil {
		respondWithInternalServerProblem(c, "Failed to build calendar")

		return
	}

	c.Header("Cache-Control", "private, max-age=300")
	c.Data(http.StatusOK, calendarContentType, []byte(buildShiftCalendar(input)))
}

// shiftCalendarInput gathers the organizer's shifts from the latest published
// plan of the active year. Without an active year, a published plan or a
// configured shift start the feed is simply empty.
func (s *Server) shiftCalendarInput(c *gin.Context, organizerID string, now time.Time) (shiftCalendarInput, error) {
	ctx := c.Request.Context()

	input := shiftCalendarInput{
		Name: s.shiftCalendarName(""),
		Now:  now,
		Host: s.calendarHost(),
	}

	year, err := s.eventYearRepo.GetActive(ctx)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return input, nil
		}

		return input, err
	}

	input.EventYearID = year.Year
	input.Name = s.shiftCalendarName(year.Year)

	shiftStart, err := time.Parse(time.RFC3339, s.cfg.Event.Shift.Start)
	if err != nil {
		return input, nil //nolint:nilerr // no shift grid configured: empty feed
	}

	input.ShiftStart = shiftStart

	plan, err := s.shiftPlanRepo.GetLatestPublished(ctx, year.Year)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return input, nil
		}

		return input, err
	}

	input.Blocks = organizerShiftBlocks(plan, organizerID)

	return input, nil
}

func (s *Server) shiftCalendarName(year string) string {
	name := s.cfg.App.EventName
	if name == "" {
		name = "Crewapparat"
	}

	if year != "" {
		name += " " + year
	}

	return name + " shifts"
}

func (s *Server) calendarHost() string {
	if u, err := url.Parse(s.cfg.App.FrontendURL); err == nil && u.Hostname() != "" {
		return u.Hostname()
	}

	return "crewapparat"
}
