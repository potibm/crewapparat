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
