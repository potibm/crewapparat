package hub

import (
	"testing"

	"github.com/stretchr/testify/assert"

	"github.com/potibm/crewapparat/internal/app/domain"
)

func TestValidateOrganizerFields(t *testing.T) {
	assert.NoError(t, validateOrganizerFields(&domain.Organizer{DiscordUserID: "80351110224678912"}))
	assert.Error(t, validateOrganizerFields(&domain.Organizer{DiscordUserID: "12345"}))
	assert.Error(t, validateOrganizerFields(&domain.Organizer{SlackProfileURL: "https://example.com"}))

	year := 1970

	assert.Error(t, validateOrganizerFields(&domain.Organizer{FirstYearAsOrganizer: &year}))
}
