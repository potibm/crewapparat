package hub

import (
	"encoding/json"
	"testing"

	"github.com/potibm/crewapparat/internal/app/config"
	"github.com/stretchr/testify/assert"
)

func TestMapToPublicConfig(t *testing.T) {
	internalCfg := &config.Config{
		App: config.AppConfig{
			Version:            "1.2.3",
			Environment:        "production",
			EnvironmentMessage: "Hello World",
			RedisURL:           "redis://:supersecret@localhost:6379/0",
		},
		Sentry: config.SentryConfig{
			DSN:         "https://secret@sentry.io/123",
			Environment: "prod",
			Version:     "v1",
		},
		Form: config.FormConfig{
			PronounOptions: []string{"she/her"},
		},
		Event: config.EventConfig{
			Shift:          config.ShiftConfig{Start: "2026-08-07T16:00:00+02:00", BlockCount: 42},
			TShirtDeadline: "2026-08-01T23:59:00+02:00",
			Timetable:      config.TimetableConfig{Enabled: true, StreamName: "secret-stream"},
		},
	}

	public := mapToPublicConfig(internalCfg)

	// Verification
	assert.Equal(t, "1.2.3", public.Version)
	assert.Equal(t, "production", public.Environment)
	assert.Equal(t, "Hello World", public.EnvironmentMessage)
	assert.Equal(t, "https://secret@sentry.io/123", public.Sentry.DSN)
	assert.Equal(t, []string{"she/her"}, public.Form.PronounOptions)
	assert.Equal(t, 42, public.Event.Shift.BlockCount)
	assert.Equal(t, "2026-08-01T23:59:00+02:00", public.Event.TShirtDeadline)

	// Secrets must never leave through the public config.
	payload, err := json.Marshal(public)
	assert.NoError(t, err)
	assert.NotContains(t, string(payload), "supersecret")
	assert.NotContains(t, string(payload), "redis_url")
	assert.NotContains(t, string(payload), "secret-stream")
}

func TestMapToPublicConfigEmbedOrigins(t *testing.T) {
	public := mapToPublicConfig(&config.Config{
		App: config.AppConfig{EmbedAllowedOrigins: []string{" https://homepage.example.org/ "}},
	})
	assert.Equal(t, []string{"https://homepage.example.org"}, public.EmbedAllowedOrigins)

	none := mapToPublicConfig(&config.Config{})
	assert.Equal(t, []string{}, none.EmbedAllowedOrigins, "serializes as [] rather than null")

	invalid := mapToPublicConfig(&config.Config{App: config.AppConfig{EmbedAllowedOrigins: []string{"*"}}})
	assert.Equal(t, []string{}, invalid.EmbedAllowedOrigins)
}
