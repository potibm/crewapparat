package hub

import (
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func (e *calendarTestEnv) myShifts(t *testing.T, query string) myShiftsResponse {
	t.Helper()

	w := e.do(t, http.MethodGet, "/api/admin/me/shifts"+query)
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	assert.Equal(t, "private, no-store", w.Header().Get("Cache-Control"))

	var resp myShiftsResponse
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &resp))

	return resp
}

func TestMyShiftsListsUpcomingShifts(t *testing.T) {
	start := time.Now().Add(2 * time.Hour).UTC().Truncate(time.Second)
	env := newCalendarTestEnv(t, start.Format(time.RFC3339))

	resp := env.myShifts(t, "")
	assert.Equal(t, "2026", resp.EventYear)
	require.Len(t, resp.Shifts, 1)
	assert.Equal(t, shiftRoleInfodesk, resp.Shifts[0].Role)
	assert.Equal(t, "Infodesk shift", resp.Shifts[0].Title)
	assert.True(t, resp.Shifts[0].Start.Equal(start))
	assert.True(t, resp.Shifts[0].End.Equal(start.Add(time.Hour)))
}

func TestMyShiftsHidesPastShifts(t *testing.T) {
	env := newCalendarTestEnv(t, "2020-08-07T16:00:00+02:00")

	resp := env.myShifts(t, "")
	assert.Empty(t, resp.Shifts)
	assert.NotNil(t, resp.Shifts, "shifts must serialize as [] rather than null")
}

func TestMyShiftsWithoutShiftGrid(t *testing.T) {
	env := newCalendarTestEnv(t, "")

	resp := env.myShifts(t, "")
	assert.Empty(t, resp.Shifts)
}

func TestMyShiftsRejectsInvalidLimit(t *testing.T) {
	env := newCalendarTestEnv(t, "2026-08-07T16:00:00+02:00")

	w := env.do(t, http.MethodGet, "/api/admin/me/shifts?limit=abc")
	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestUpcomingShiftsRespectsLimit(t *testing.T) {
	now := time.Date(2026, 8, 7, 12, 0, 0, 0, time.UTC)
	input := shiftCalendarInput{
		ShiftStart: now,
		Blocks: []shiftBlock{
			{Role: shiftRoleInfodesk, FirstSlot: 0, SlotCount: 1},
			{Role: shiftRoleMainOrganizer, FirstSlot: 4, SlotCount: 2},
			{Role: shiftRoleInfodesk, FirstSlot: 10, SlotCount: 1},
		},
	}

	shifts := upcomingShifts(input, now.Add(15*time.Minute), 2)
	require.Len(t, shifts, 2)
	assert.Equal(t, shiftRoleInfodesk, shifts[0].Role, "a running shift is still upcoming")
	assert.Equal(t, shiftRoleMainOrganizer, shifts[1].Role)
	assert.Equal(t, now.Add(3*time.Hour), shifts[1].End)
}

func TestMyShiftsCapsLimit(t *testing.T) {
	start := time.Now().Add(time.Hour).UTC().Truncate(time.Second)
	env := newCalendarTestEnv(t, start.Format(time.RFC3339))

	resp := env.myShifts(t, "?limit=1000")
	assert.Len(t, resp.Shifts, 1)
}
