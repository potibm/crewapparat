package hub

import (
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/potibm/crewapparat/internal/app/domain"
)

const (
	shiftBlockDuration = 30 * time.Minute
	icsTimeFormat      = "20060102T150405Z"
	icsMaxLineOctets   = 75
)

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
	var b strings.Builder

	writeLine := func(line string) {
		b.WriteString(foldICSLine(line))
		b.WriteString("\r\n")
	}

	writeLine("BEGIN:VCALENDAR")
	writeLine("VERSION:2.0")
	writeLine("PRODID:-//crewapparat//shift calendar//EN")
	writeLine("CALSCALE:GREGORIAN")
	writeLine("METHOD:PUBLISH")
	writeLine("X-WR-CALNAME:" + escapeICSText(in.Name))
	writeLine("REFRESH-INTERVAL;VALUE=DURATION:PT1H")
	writeLine("X-PUBLISHED-TTL:PT1H")

	stamp := in.Now.UTC().Format(icsTimeFormat)

	for _, block := range in.Blocks {
		start := in.ShiftStart.Add(time.Duration(block.FirstSlot) * shiftBlockDuration)
		end := start.Add(time.Duration(block.SlotCount) * shiftBlockDuration)

		writeLine("BEGIN:VEVENT")
		writeLine(fmt.Sprintf("UID:shift-%s-%s-%d@%s", in.EventYearID, block.Role, block.FirstSlot, in.Host))
		writeLine("DTSTAMP:" + stamp)
		writeLine("DTSTART:" + start.UTC().Format(icsTimeFormat))
		writeLine("DTEND:" + end.UTC().Format(icsTimeFormat))
		writeLine("SUMMARY:" + escapeICSText(block.Role.summary()))
		writeLine("TRANSP:OPAQUE")
		writeLine("END:VEVENT")
	}

	writeLine("END:VCALENDAR")

	return b.String()
}

// escapeICSText escapes a TEXT value as required by RFC 5545 section 3.3.11.
func escapeICSText(s string) string {
	return strings.NewReplacer(
		`\`, `\\`,
		";", `\;`,
		",", `\,`,
		"\r\n", `\n`,
		"\n", `\n`,
	).Replace(s)
}

// foldICSLine folds a content line after 75 octets without splitting a UTF-8
// character (RFC 5545 section 3.1).
func foldICSLine(line string) string {
	if len(line) <= icsMaxLineOctets {
		return line
	}

	var b strings.Builder

	limit := icsMaxLineOctets
	count := 0

	for _, r := range line {
		size := len(string(r))
		if count+size > limit {
			b.WriteString("\r\n ")

			count = 1 // the leading space counts towards the next line
			limit = icsMaxLineOctets
		}

		b.WriteRune(r)

		count += size
	}

	return b.String()
}
