package domain

import (
	"errors"
	"fmt"
	"net/url"
	"regexp"
	"time"
)

var slackProfileURLPattern = regexp.MustCompile(`^https://[a-zA-Z0-9-]+\.slack\.com/team/[A-Za-z0-9]+$`)

// ValidateOrganizerProfileURLs checks the optional Slack and MediaWiki profile
// URLs of an organizer. Empty values are valid.
func ValidateOrganizerProfileURLs(slackURL, wikiURL string) error {
	if slackURL != "" {
		if !slackProfileURLPattern.MatchString(slackURL) {
			return errors.New("invalid slack_profile_url: expected https://<workspace>.slack.com/team/<id>")
		}
	}

	if wikiURL != "" {
		parsed, err := url.Parse(wikiURL)
		if err != nil || parsed.Scheme == "" || parsed.Host == "" {
			return errors.New("invalid mediawiki_profile_url: must be a valid http(s) URL")
		}

		if parsed.Scheme != "http" && parsed.Scheme != "https" {
			return errors.New("invalid mediawiki_profile_url: scheme must be http or https")
		}
	}

	return nil
}

// ValidateFirstYearAsOrganizer checks that the optional first year lies
// between 1980 and next year.
func ValidateFirstYearAsOrganizer(year *int) error {
	if year == nil {
		return nil
	}

	currentYear := time.Now().Year()
	if *year < 1980 || *year > currentYear+1 {
		return fmt.Errorf("first_year_as_organizer must be between 1980 and %d", currentYear+1)
	}

	return nil
}
