package domain

import (
	"errors"
	"fmt"
	"net/mail"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var (
	slackProfileURLPattern = regexp.MustCompile(`^https://[a-zA-Z0-9-]+\.slack\.com/team/[A-Za-z0-9]+$`)
	// Discord user IDs are snowflakes: unsigned 64-bit integers, which in
	// practice are 17 to 20 decimal digits long.
	discordUserIDPattern = regexp.MustCompile(`^[1-9]\d{16,19}$`)
)

// ValidateOrganizerIdentity checks the required fields of an organizer: the
// handle and a valid, bare email address.
func ValidateOrganizerIdentity(handle, email string) error {
	if strings.TrimSpace(handle) == "" {
		return errors.New("handle is required")
	}

	if strings.TrimSpace(email) == "" {
		return errors.New("email is required")
	}

	if addr, err := mail.ParseAddress(email); err != nil || addr.Address != email {
		return errors.New("invalid email: expected an address like name@example.com")
	}

	return nil
}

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

// ValidateDiscordUserID checks the optional Discord user ID of an organizer.
// Empty values are valid.
func ValidateDiscordUserID(id string) error {
	if id == "" {
		return nil
	}

	if !discordUserIDPattern.MatchString(id) {
		return errors.New("invalid discord_user_id: expected a numeric ID with 17 to 20 digits")
	}

	if _, err := strconv.ParseUint(id, 10, 64); err != nil {
		return errors.New("invalid discord_user_id: out of range")
	}

	return nil
}
