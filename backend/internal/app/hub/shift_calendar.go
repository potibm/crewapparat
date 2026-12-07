package hub

import (
	"fmt"
	"sort"
	"time"

	ics "github.com/arran4/golang-ical"

	"github.com/potibm/crewapparat/internal/app/domain"
)

const shiftBlockDuration = 30 * time.Minute

type shiftRole string

const (
	shiftRoleInfodesk      shiftRole = "infodesk"
	shiftRoleMainOrganizer shiftRole = "main-organizer"
)

// shiftBlock is a run of consecutive half-hour slots the organizer is on duty
// in the same role.
type shiftBlock struct {
	Role      shiftRole
	FirstSlot int
	SlotCount int
}

// organizerShiftBlocks collects the slots of the plan the organizer is
// assigned to and merges consecutive slots of the same role into blocks.
func organizerShiftBlocks(plan *domain.ShiftPlan, organizerID string) []shiftBlock {
	slotsByRole := map[shiftRole][]int{}

	for _, slot := range plan.Slots {
		if slot.MainOrganizerID == organizerID {
			slotsByRole[shiftRoleMainOrganizer] = append(slotsByRole[shiftRoleMainOrganizer], slot.Slot)
		}

		for _, id := range slot.Organizers {
			if id == organizerID {
				slotsByRole[shiftRoleInfodesk] = append(slotsByRole[shiftRoleInfodesk], slot.Slot)

				break
			}
		}
	}

	var blocks []shiftBlock

	for _, role := range []shiftRole{shiftRoleInfodesk, shiftRoleMainOrganizer} {
		slots := slotsByRole[role]
		sort.Ints(slots)

		for _, slot := range slots {
			last := len(blocks) - 1
			if last >= 0 && blocks[last].Role == role &&
				blocks[last].FirstSlot+blocks[last].SlotCount == slot {
				blocks[last].SlotCount++

				continue
			}

			if last >= 0 && blocks[last].Role == role &&
				slot < blocks[last].FirstSlot+blocks[last].SlotCount {
				continue // duplicate slot
			}

			blocks = append(blocks, shiftBlock{Role: role, FirstSlot: slot, SlotCount: 1})
		}
	}

	sort.SliceStable(blocks, func(i, j int) bool { return blocks[i].FirstSlot < blocks[j].FirstSlot })

	return blocks
}

func (r shiftRole) summary() string {
	if r == shiftRoleMainOrganizer {
		return "Main organizer duty"
	}

	return "Infodesk shift"
}

// shiftCalendarInput is everything buildShiftCalendar needs to render a feed.
type shiftCalendarInput struct {
	Name        string
	EventYearID string
	ShiftStart  time.Time
	Blocks      []shiftBlock
	Now         time.Time
	Host        string
}

// buildShiftCalendar renders the shift blocks as an iCalendar (RFC 5545) feed.
// Times are written in UTC so no VTIMEZONE block is needed.
func buildShiftCalendar(in shiftCalendarInput) string {
	cal := ics.NewCalendar()
	cal.SetProductId("-//crewapparat//shift calendar//EN")
	cal.SetCalscale("GREGORIAN")
	cal.SetMethod(ics.MethodPublish)
	cal.SetXWRCalName(in.Name)
	cal.SetRefreshInterval("PT1H")
	cal.SetXPublishedTTL("PT1H")

	for _, block := range in.Blocks {
		start := in.ShiftStart.Add(time.Duration(block.FirstSlot) * shiftBlockDuration)
		end := start.Add(time.Duration(block.SlotCount) * shiftBlockDuration)

		event := cal.AddEvent(fmt.Sprintf("shift-%s-%s-%d@%s", in.EventYearID, block.Role, block.FirstSlot, in.Host))
		event.SetDtStampTime(in.Now)
		event.SetStartAt(start)
		event.SetEndAt(end)
		event.SetSummary(block.Role.summary())
		event.SetTimeTransparency(ics.TransparencyOpaque)
	}

	return cal.Serialize(ics.WithNewLineWindows)
}
