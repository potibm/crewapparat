package gorm

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"

	"github.com/potibm/crewapparat/internal/app/domain"
)

func TestCalendarTokenRepository(t *testing.T) {
	ctx := context.Background()

	t.Run("replace stores one token per organizer", func(t *testing.T) {
		repo := newTestStore(t).NewCalendarTokenRepository()
		organizerID := uuid.New()

		require.NoError(t, repo.Replace(ctx, &domain.CalendarToken{OrganizerID: organizerID, TokenHash: "first"}))
		require.NoError(t, repo.Replace(ctx, &domain.CalendarToken{OrganizerID: organizerID, TokenHash: "second"}))

		_, err := repo.GetByHash(ctx, "first")
		assert.True(t, errors.Is(err, gorm.ErrRecordNotFound), "the old token must stop working")

		token, err := repo.GetByHash(ctx, "second")
		require.NoError(t, err)
		assert.Equal(t, organizerID, token.OrganizerID)
		assert.False(t, token.CreatedAt.IsZero())

		byOrganizer, err := repo.GetByOrganizerID(ctx, organizerID)
		require.NoError(t, err)
		assert.Equal(t, "second", byOrganizer.TokenHash)
	})

	t.Run("delete revokes the token", func(t *testing.T) {
		repo := newTestStore(t).NewCalendarTokenRepository()
		organizerID := uuid.New()

		require.NoError(t, repo.Replace(ctx, &domain.CalendarToken{OrganizerID: organizerID, TokenHash: "h"}))
		require.NoError(t, repo.Delete(ctx, organizerID))
		require.NoError(t, repo.Delete(ctx, organizerID), "deleting twice is fine")

		_, err := repo.GetByOrganizerID(ctx, organizerID)
		assert.True(t, errors.Is(err, gorm.ErrRecordNotFound))
	})

	t.Run("touch records the last use", func(t *testing.T) {
		repo := newTestStore(t).NewCalendarTokenRepository()
		organizerID := uuid.New()
		at := time.Date(2026, 8, 8, 12, 0, 0, 0, time.UTC)

		require.NoError(t, repo.Replace(ctx, &domain.CalendarToken{OrganizerID: organizerID, TokenHash: "h"}))
		require.NoError(t, repo.TouchLastUsed(ctx, organizerID, at))

		token, err := repo.GetByOrganizerID(ctx, organizerID)
		require.NoError(t, err)
		require.NotNil(t, token.LastUsedAt)
		assert.True(t, at.Equal(*token.LastUsedAt))
	})
}
