package domain

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

func TestValidateOrganizerProfileURLs(t *testing.T) {
	tests := []struct {
		name    string
		slack   string
		wiki    string
		wantErr bool
	}{
		{name: "both empty", wantErr: false},
		{name: "valid slack", slack: "https://evoke.slack.com/team/U12345", wantErr: false},
		{name: "invalid slack", slack: "https://example.com/team/U12345", wantErr: true},
		{name: "valid wiki", wiki: "https://wiki.example.com/User:Ada", wantErr: false},
		{name: "wiki without host", wiki: "not a url", wantErr: true},
		{name: "wiki with other scheme", wiki: "ftp://wiki.example.com/User:Ada", wantErr: true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := ValidateOrganizerProfileURLs(tt.slack, tt.wiki)
			if tt.wantErr {
				assert.Error(t, err)
			} else {
				assert.NoError(t, err)
			}
		})
	}
}

func TestValidateFirstYearAsOrganizer(t *testing.T) {
	year := func(y int) *int { return &y }
	nextYear := time.Now().Year() + 1

	assert.NoError(t, ValidateFirstYearAsOrganizer(nil))
	assert.NoError(t, ValidateFirstYearAsOrganizer(year(1980)))
	assert.NoError(t, ValidateFirstYearAsOrganizer(year(nextYear)))
	assert.Error(t, ValidateFirstYearAsOrganizer(year(1979)))
	assert.Error(t, ValidateFirstYearAsOrganizer(year(nextYear+1)))
}

func TestValidateDiscordUserID(t *testing.T) {
	tests := []struct {
		name    string
		id      string
		wantErr bool
	}{
		{name: "empty", id: "", wantErr: false},
		{name: "17 digits", id: "80351110224678912", wantErr: false},
		{name: "19 digits", id: "1234567890123456789", wantErr: false},
		{name: "max uint64", id: "18446744073709551615", wantErr: false},
		{name: "too short", id: "1234567890123456", wantErr: true},
		{name: "too long", id: "123456789012345678901", wantErr: true},
		{name: "exceeds uint64", id: "18446744073709551616", wantErr: true},
		{name: "leading zero", id: "01234567890123456", wantErr: true},
		{name: "not numeric", id: "ada#1234", wantErr: true},
		{name: "whitespace", id: " 80351110224678912", wantErr: true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := ValidateDiscordUserID(tt.id)
			if tt.wantErr {
				assert.Error(t, err)
			} else {
				assert.NoError(t, err)
			}
		})
	}
}

func TestValidateOrganizerIdentity(t *testing.T) {
	assert.NoError(t, ValidateOrganizerIdentity("Ada", "ada@example.com"))
	assert.EqualError(t, ValidateOrganizerIdentity(" ", "ada@example.com"), "handle is required")
	assert.EqualError(t, ValidateOrganizerIdentity("Ada", ""), "email is required")
	assert.Error(t, ValidateOrganizerIdentity("Ada", "not-an-email"))
	assert.Error(t, ValidateOrganizerIdentity("Ada", "Ada <ada@example.com>"))
}
