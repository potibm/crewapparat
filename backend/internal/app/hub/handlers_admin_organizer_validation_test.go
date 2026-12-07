package hub

import (
	"testing"

	"github.com/stretchr/testify/assert"

	"github.com/potibm/crewapparat/internal/app/domain"
)

func TestValidateOrganizerFields(t *testing.T) {
	valid := func() *domain.Organizer {
		return &domain.Organizer{Handle: "Ada", Email: "ada@example.com"}
	}

	withDiscord := valid()
	withDiscord.DiscordUserID = "80351110224678912"
	assert.NoError(t, validateOrganizerFields(withDiscord))

	badDiscord := valid()
	badDiscord.DiscordUserID = "12345"
	assert.Error(t, validateOrganizerFields(badDiscord))

	badSlack := valid()
	badSlack.SlackProfileURL = "https://example.com"
	assert.Error(t, validateOrganizerFields(badSlack))

	year := 1970
	badYear := valid()
	badYear.FirstYearAsOrganizer = &year
	assert.Error(t, validateOrganizerFields(badYear))

	assert.Error(t, validateOrganizerFields(&domain.Organizer{Email: "ada@example.com"}))
	assert.Error(t, validateOrganizerFields(&domain.Organizer{Handle: "Ada"}))
}
