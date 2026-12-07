package gorm

import (
	"time"

	"github.com/google/uuid"

	"github.com/potibm/crewapparat/internal/app/domain"
)

// dbCalendarToken holds one calendar feed secret per organizer. There is no
// soft delete: a reset or revoked token has to stop working immediately.
type dbCalendarToken struct {
	OrganizerID uuid.UUID  `gorm:"primaryKey;type:text;column:organizer_id"`
	TokenHash   string     `gorm:"column:token_hash;uniqueIndex;not null"`
	CreatedAt   time.Time  `gorm:"column:created_at"`
	LastUsedAt  *time.Time `gorm:"column:last_used_at"`
}

func (dbCalendarToken) TableName() string { return "calendar_tokens" }

func fromDomainCalendarToken(t *domain.CalendarToken) *dbCalendarToken {
	return &dbCalendarToken{
		OrganizerID: t.OrganizerID,
		TokenHash:   t.TokenHash,
		CreatedAt:   t.CreatedAt,
		LastUsedAt:  t.LastUsedAt,
	}
}

func toDomainCalendarToken(t *dbCalendarToken) *domain.CalendarToken {
	return &domain.CalendarToken{
		OrganizerID: t.OrganizerID,
		TokenHash:   t.TokenHash,
		CreatedAt:   t.CreatedAt,
		LastUsedAt:  t.LastUsedAt,
	}
}
