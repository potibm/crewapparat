package hub

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/potibm/crewapparat/internal/app/config"
	"github.com/potibm/crewapparat/internal/app/domain"
	store "github.com/potibm/crewapparat/internal/app/store/gorm"
)

type calendarTestEnv struct {
	router    *gin.Engine
	organizer *domain.Organizer
	store     *store.Store
}

func newCalendarTestEnv(t *testing.T, shiftStart string) *calendarTestEnv {
	t.Helper()
	gin.SetMode(gin.TestMode)

	st, err := store.NewSqliteInMemoryStore()
	require.NoError(t, err)
	t.Cleanup(func() { _ = st.Close() })
	require.NoError(t, st.PurgeAll())

	ctx := context.Background()

	sub := "calendar-sub"
	organizer := &domain.Organizer{Handle: "shifty", Email: "shifty@example.com", OidcSub: &sub}
	require.NoError(t, st.NewOrganizerRepository().Create(ctx, organizer))

	years := st.NewEventYearRepository()
	require.NoError(t, years.Create(ctx, &domain.EventYear{Year: "2026"}))
	require.NoError(t, years.ActivateYear(ctx, "2026"))

	plans := st.NewShiftPlanRepository()
	require.NoError(t, plans.Create(ctx, &domain.ShiftPlan{
		EventYearID: "2026",
		Version:     "1.0.0",
		Status:      domain.ShiftPlanStatusPublished,
		Slots: []domain.ShiftPlanSlot{
			{Slot: 0, Organizers: []string{organizer.ID.String()}},
			{Slot: 1, Organizers: []string{organizer.ID.String()}},
			{Slot: 2, Organizers: []string{"someone-else"}},
		},
	}))

	server, err := NewServer(Config{
		Cfg: config.Config{
			App:   config.AppConfig{FrontendURL: "https://crew.example.org/"},
			Event: config.EventConfig{Shift: config.ShiftConfig{Start: shiftStart, BlockCount: 10}},
		},
		OrganizerRepo:     st.NewOrganizerRepository(),
		EventYearRepo:     years,
		ShiftPlanRepo:     plans,
		CalendarTokenRepo: st.NewCalendarTokenRepository(),
	})
	require.NoError(t, err)

	r := gin.New()
	r.GET("/api/calendar/:file", server.GetShiftCalendar)

	admin := r.Group("/api/admin")
	admin.Use(func(c *gin.Context) {
		c.Set("userID", sub)
		c.Next()
	})
	admin.GET("/me/calendar", server.GetMyCalendar)
	admin.POST("/me/calendar", server.CreateMyCalendar)
	admin.DELETE("/me/calendar", server.DeleteMyCalendar)
	admin.GET("/me/shifts", server.GetMyShifts)

	return &calendarTestEnv{router: r, organizer: organizer, store: st}
}

func (e *calendarTestEnv) do(t *testing.T, method, path string) *httptest.ResponseRecorder {
	t.Helper()

	w := httptest.NewRecorder()
	req, err := http.NewRequest(method, path, http.NoBody)
	require.NoError(t, err)
	e.router.ServeHTTP(w, req)

	return w
}

func (e *calendarTestEnv) createLink(t *testing.T) string {
	t.Helper()

	w := e.do(t, http.MethodPost, "/api/admin/me/calendar")
	require.Equal(t, http.StatusCreated, w.Code)

	var resp myCalendarResponse
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))
	require.True(t, resp.Active)
	require.True(t, strings.HasPrefix(resp.URL, "https://crew.example.org/api/calendar/"), resp.URL)
	require.True(t, strings.HasSuffix(resp.URL, ".ics"), resp.URL)

	return strings.TrimPrefix(resp.URL, "https://crew.example.org")
}

func TestShiftCalendarFeed(t *testing.T) {
	env := newCalendarTestEnv(t, "2026-08-07T16:00:00+02:00")

	w := env.do(t, http.MethodGet, "/api/admin/me/calendar")
	require.Equal(t, http.StatusOK, w.Code)
	assert.JSONEq(t, `{"active":false}`, w.Body.String())

	path := env.createLink(t)

	feed := env.do(t, http.MethodGet, path)
	require.Equal(t, http.StatusOK, feed.Code)
	assert.Equal(t, "text/calendar; charset=utf-8", feed.Header().Get("Content-Type"))
	assert.Contains(t, feed.Body.String(), "X-WR-CALNAME:Crewapparat 2026 shifts\r\n")
	assert.Equal(t, 1, strings.Count(feed.Body.String(), "BEGIN:VEVENT"))
	assert.Contains(t, feed.Body.String(), "DTSTART:20260807T140000Z\r\n")
	assert.Contains(t, feed.Body.String(), "DTEND:20260807T150000Z\r\n")
	assert.Contains(t, feed.Body.String(), "UID:shift-2026-infodesk-0@crew.example.org\r\n")

	status := env.do(t, http.MethodGet, "/api/admin/me/calendar")

	var resp myCalendarResponse
	require.NoError(t, json.Unmarshal(status.Body.Bytes(), &resp))
	assert.True(t, resp.Active)
	assert.Empty(t, resp.URL, "the link is only shown once")
	assert.NotNil(t, resp.LastUsedAt)
}

func TestShiftCalendarResetInvalidatesOldLink(t *testing.T) {
	env := newCalendarTestEnv(t, "2026-08-07T16:00:00+02:00")

	oldPath := env.createLink(t)
	newPath := env.createLink(t)

	assert.NotEqual(t, oldPath, newPath)
	assert.Equal(t, http.StatusNotFound, env.do(t, http.MethodGet, oldPath).Code)
	assert.Equal(t, http.StatusOK, env.do(t, http.MethodGet, newPath).Code)
}

func TestShiftCalendarRevoke(t *testing.T) {
	env := newCalendarTestEnv(t, "2026-08-07T16:00:00+02:00")

	path := env.createLink(t)

	require.Equal(t, http.StatusNoContent, env.do(t, http.MethodDelete, "/api/admin/me/calendar").Code)
	assert.Equal(t, http.StatusNotFound, env.do(t, http.MethodGet, path).Code)
}

func TestShiftCalendarUnknownToken(t *testing.T) {
	env := newCalendarTestEnv(t, "2026-08-07T16:00:00+02:00")

	assert.Equal(t, http.StatusNotFound, env.do(t, http.MethodGet, "/api/calendar/nope.ics").Code)
	assert.Equal(t, http.StatusNotFound, env.do(t, http.MethodGet, "/api/calendar/nope").Code)
}

func TestShiftCalendarWithoutShiftStartIsEmpty(t *testing.T) {
	env := newCalendarTestEnv(t, "")

	feed := env.do(t, http.MethodGet, env.createLink(t))
	require.Equal(t, http.StatusOK, feed.Code)
	assert.NotContains(t, feed.Body.String(), "BEGIN:VEVENT")
}

func TestMyCalendarWithoutOrganizer(t *testing.T) {
	gin.SetMode(gin.TestMode)

	st, err := store.NewSqliteInMemoryStore()
	require.NoError(t, err)
	t.Cleanup(func() { _ = st.Close() })
	require.NoError(t, st.PurgeAll())

	server, err := NewServer(Config{
		OrganizerRepo:     st.NewOrganizerRepository(),
		CalendarTokenRepo: st.NewCalendarTokenRepository(),
	})
	require.NoError(t, err)

	anonymous := gin.New()
	anonymous.GET("/me/calendar", server.GetMyCalendar)
	anonymous.POST("/me/calendar", server.CreateMyCalendar)
	anonymous.DELETE("/me/calendar", server.DeleteMyCalendar)

	unknown := gin.New()
	unknown.Use(func(c *gin.Context) {
		c.Set("userID", "unknown-sub")
		c.Next()
	})
	unknown.GET("/me/calendar", server.GetMyCalendar)
	unknown.POST("/me/calendar", server.CreateMyCalendar)
	unknown.DELETE("/me/calendar", server.DeleteMyCalendar)

	for _, method := range []string{http.MethodGet, http.MethodPost, http.MethodDelete} {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest(method, "/me/calendar", http.NoBody)
		anonymous.ServeHTTP(w, req)
		assert.Equal(t, http.StatusUnauthorized, w.Code, method)

		w = httptest.NewRecorder()
		req, _ = http.NewRequest(method, "/me/calendar", http.NoBody)
		unknown.ServeHTTP(w, req)
		assert.Equal(t, http.StatusNotFound, w.Code, method)
	}
}

func TestShiftCalendarDatabaseErrors(t *testing.T) {
	env := newCalendarTestEnv(t, "2026-08-07T16:00:00+02:00")
	path := env.createLink(t)

	require.NoError(t, env.store.Close())

	assert.Equal(t, http.StatusInternalServerError, env.do(t, http.MethodGet, path).Code)
	assert.Equal(t, http.StatusInternalServerError, env.do(t, http.MethodGet, "/api/admin/me/calendar").Code)
	assert.Equal(t, http.StatusInternalServerError, env.do(t, http.MethodPost, "/api/admin/me/calendar").Code)
	assert.Equal(t, http.StatusInternalServerError, env.do(t, http.MethodDelete, "/api/admin/me/calendar").Code)
}

func TestShiftCalendarMainOrganizerDuty(t *testing.T) {
	assert.Equal(t, "Main organizer duty", shiftRoleMainOrganizer.summary())
	assert.Equal(t, "Infodesk shift", shiftRoleInfodesk.summary())
}

func TestCalendarHostFallback(t *testing.T) {
	server, err := NewServer(Config{})
	require.NoError(t, err)

	assert.Equal(t, "crewapparat", server.calendarHost())
	assert.Equal(t, "Crewapparat shifts", server.shiftCalendarName(""))
}
