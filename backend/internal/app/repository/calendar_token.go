package repository

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/potibm/crewapparat/internal/app/domain"
)

type CalendarTokenRepository interface {
	// Replace stores the token for its organizer, replacing an existing one.
	Replace(ctx context.Context, token *domain.CalendarToken) error
	// GetByOrganizerID returns gorm.ErrRecordNotFound when there is no token.
	GetByOrganizerID(ctx context.Context, organizerID uuid.UUID) (*domain.CalendarToken, error)
	// GetByHash returns gorm.ErrRecordNotFound for an unknown hash.
	GetByHash(ctx context.Context, tokenHash string) (*domain.CalendarToken, error)
	// Delete removes the organizer's token; deleting a missing token is no error.
	Delete(ctx context.Context, organizerID uuid.UUID) error
	// TouchLastUsed records when the feed was last fetched.
	TouchLastUsed(ctx context.Context, organizerID uuid.UUID, at time.Time) error
}
