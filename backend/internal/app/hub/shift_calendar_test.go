package hub

import (
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"

	"github.com/potibm/crewapparat/internal/app/domain"
)

func TestOrganizerShiftBlocks(t *testing.T) {
	plan := &domain.ShiftPlan{Slots: []domain.ShiftPlanSlot{
		{Slot: 0, Organizers: []string{"me", "other"}},
		{Slot: 1, Organizers: []string{"me"}},
		{Slot: 2, Organizers: []string{"other"}},
		{Slot: 3, Organizers: []string{"me"}, MainOrganizerID: "me"},
		{Slot: 4, MainOrganizerID: "me"},
		{Slot: 5, Organizers: []string{"other"}, MainOrganizerID: "other"},
	}}

	blocks := organizerShiftBlocks(plan, "me")

	assert.Equal(t, []shiftBlock{
		{Role: shiftRoleInfodesk, FirstSlot: 0, SlotCount: 2},
		{Role: shiftRoleInfodesk, FirstSlot: 3, SlotCount: 1},
		{Role: shiftRoleMainOrganizer, FirstSlot: 3, SlotCount: 2},
	}, blocks)
}

func TestOrganizerShiftBlocksUnsortedAndDuplicateSlots(t *testing.T) {
	plan := &domain.ShiftPlan{Slots: []domain.ShiftPlanSlot{
		{Slot: 8, Organizers: []string{"me"}},
		{Slot: 7, Organizers: []string{"me"}},
		{Slot: 7, Organizers: []string{"me"}},
	}}

	assert.Equal(t, []shiftBlock{
		{Role: shiftRoleInfodesk, FirstSlot: 7, SlotCount: 2},
	}, organizerShiftBlocks(plan, "me"))
}

func TestOrganizerShiftBlocksWithoutAssignments(t *testing.T) {
	plan := &domain.ShiftPlan{Slots: []domain.ShiftPlanSlot{{Slot: 0, Organizers: []string{"other"}}}}

	assert.Empty(t, organizerShiftBlocks(plan, "me"))
}

func TestBuildShiftCalendar(t *testing.T) {
	start := time.Date(2026, 8, 7, 16, 0, 0, 0, time.FixedZone("CEST", 2*60*60))

	ics := buildShiftCalendar(shiftCalendarInput{
		Name:        "Evoke 2026, shifts",
		EventYearID: "2026",
		ShiftStart:  start,
		Blocks:      []shiftBlock{{Role: shiftRoleInfodesk, FirstSlot: 2, SlotCount: 3}},
		Now:         time.Date(2026, 8, 1, 10, 0, 0, 0, time.UTC),
		Host:        "crew.example.org",
	})

	assert.True(t, strings.HasPrefix(ics, "BEGIN:VCALENDAR\r\n"))
	assert.True(t, strings.HasSuffix(ics, "END:VCALENDAR\r\n"))
	assert.Contains(t, ics, "X-WR-CALNAME:Evoke 2026\\, shifts\r\n")
	assert.Contains(t, ics, "UID:shift-2026-infodesk-2@crew.example.org\r\n")
	// Slot 2 starts one hour after 16:00 CEST, i.e. 15:00 UTC; three slots last 90 minutes.
	assert.Contains(t, ics, "DTSTART:20260807T150000Z\r\n")
	assert.Contains(t, ics, "DTEND:20260807T163000Z\r\n")
	assert.Contains(t, ics, "DTSTAMP:20260801T100000Z\r\n")
	assert.Contains(t, ics, "SUMMARY:Infodesk shift\r\n")
}

func TestBuildShiftCalendarWithoutBlocks(t *testing.T) {
	ics := buildShiftCalendar(shiftCalendarInput{Name: "x", Now: time.Now()})

	assert.NotContains(t, ics, "BEGIN:VEVENT")
	assert.Contains(t, ics, "END:VCALENDAR")
}

func TestEscapeICSText(t *testing.T) {
	assert.Equal(t, `a\\b\;c\,d\ne`, escapeICSText("a\\b;c,d\ne"))
}

func TestFoldICSLine(t *testing.T) {
	short := strings.Repeat("a", 75)
	assert.Equal(t, short, foldICSLine(short))

	long := "X:" + strings.Repeat("ä", 60)
	folded := foldICSLine(long)

	for _, part := range strings.Split(folded, "\r\n") {
		assert.LessOrEqual(t, len(part), 75)
	}

	assert.Equal(t, long, strings.ReplaceAll(folded, "\r\n ", ""))
}
