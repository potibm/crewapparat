package domain

import (
	"time"

	"github.com/google/uuid"
)

// CalendarToken is the secret behind an organizer's personal calendar feed.
// Only the SHA-256 hash of the token is stored; the plain token appears once,
// when it is created. Each organizer has at most one token: creating a new one
// replaces the old link.
type CalendarToken struct {
	OrganizerID uuid.UUID  `json:"organizer_id"`
	TokenHash   string     `json:"-"`
	CreatedAt   time.Time  `json:"created_at"`
	LastUsedAt  *time.Time `json:"last_used_at,omitempty"`
}
