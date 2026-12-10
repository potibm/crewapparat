package hub

import (
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
)

const (
	myShiftsDefaultLimit = 10
	myShiftsMaxLimit     = 50
)

type myShift struct {
	Role  shiftRole `json:"role"`
	Title string    `json:"title"`
	Start time.Time `json:"start"`
	End   time.Time `json:"end"`
}

// myShiftsResponse lists the upcoming shifts of the logged-in organizer. An
// empty list with an empty event_year means there is no active year, no
// published plan or no configured shift grid.
type myShiftsResponse struct {
	EventYear string    `json:"event_year,omitempty"`
	Shifts    []myShift `json:"shifts"`
}

// GetMyShifts returns the shifts of the current organizer from the latest
// published plan that have not ended yet, earliest first. It uses the same
// source as the personal calendar feed, but behind the regular login.
func (s *Server) GetMyShifts(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")

	limit := myShiftsDefaultLimit

	if raw := c.Query("limit"); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 1 {
			respondWithBadRequestProblem(c, "Invalid limit")

			return
		}

		limit = min(parsed, myShiftsMaxLimit)
	}

	organizer, ok := s.currentOrganizer(c)
	if !ok {
		return
	}

	now := time.Now()

	input, err := s.shiftCalendarInput(c, organizer.ID.String(), now)
	if err != nil {
		respondWithInternalServerProblem(c, "Failed to load shifts: "+err.Error())

		return
	}

	c.JSON(http.StatusOK, myShiftsResponse{
		EventYear: input.EventYearID,
		Shifts:    upcomingShifts(input, now, limit),
	})
}

// upcomingShifts turns the shift blocks into absolute times and keeps those
// that end after now. Blocks are already sorted by their first slot.
func upcomingShifts(input shiftCalendarInput, now time.Time, limit int) []myShift {
	shifts := []myShift{}

	if input.ShiftStart.IsZero() {
		return shifts
	}

	for _, block := range input.Blocks {
		start := input.ShiftStart.Add(time.Duration(block.FirstSlot) * shiftBlockDuration)
		end := start.Add(time.Duration(block.SlotCount) * shiftBlockDuration)

		if !end.After(now) {
			continue
		}

		shifts = append(shifts, myShift{
			Role:  block.Role,
			Title: block.Role.summary(),
			Start: start.UTC(),
			End:   end.UTC(),
		})

		if len(shifts) >= limit {
			break
		}
	}

	return shifts
}
