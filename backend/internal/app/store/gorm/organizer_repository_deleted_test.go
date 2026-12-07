package gorm

import (
	"context"
	"errors"
	"testing"

	"github.com/stretchr/testify/require"
	"gorm.io/gorm"

	"github.com/potibm/crewapparat/internal/app/domain"
)

func TestOrganizerRepository_DeletedOrganizerFreesEmailAndOidcSub(t *testing.T) {
	store := newTestStore(t)
	repo := store.NewOrganizerRepository()
	ctx := context.Background()

	o := newOrganizerFixture(t, func(o *domain.Organizer) { o.OidcSub = ptrOf("sub-ada") })
	require.NoError(t, repo.Create(ctx, o))
	require.NoError(t, repo.Delete(ctx, o.ID))

	again := newOrganizerFixture(t, func(n *domain.Organizer) {
		n.Email = o.Email
		n.OidcSub = ptrOf("sub-ada")
	})
	require.NoError(t, repo.Create(ctx, again))

	found, err := repo.GetByEmail(ctx, o.Email)
	require.NoError(t, err)
	require.Equal(t, again.ID, found.ID)
}

func TestOrganizerRepository_IsSlugTakenIncludesDeleted(t *testing.T) {
	store := newTestStore(t)
	repo := store.NewOrganizerRepository()
	ctx := context.Background()

	o := newOrganizerFixture(t, func(o *domain.Organizer) { o.Slug = "taken-slug" })
	require.NoError(t, repo.Create(ctx, o))

	taken, err := repo.IsSlugTaken(ctx, "taken-slug")
	require.NoError(t, err)
	require.True(t, taken)

	require.NoError(t, repo.Delete(ctx, o.ID))

	taken, err = repo.IsSlugTaken(ctx, "taken-slug")
	require.NoError(t, err)
	require.True(t, taken, "a soft-deleted organizer still holds its slug")

	taken, err = repo.IsSlugTaken(ctx, "free-slug")
	require.NoError(t, err)
	require.False(t, taken)
}

func TestOrganizerRepository_CreateDuplicateEmailIsDuplicatedKey(t *testing.T) {
	store := newTestStore(t)
	repo := store.NewOrganizerRepository()
	ctx := context.Background()

	o := newOrganizerFixture(t, nil)
	require.NoError(t, repo.Create(ctx, o))

	again := newOrganizerFixture(t, func(n *domain.Organizer) { n.Email = o.Email })
	err := repo.Create(ctx, again)
	require.Error(t, err)
	require.True(t, errors.Is(err, gorm.ErrDuplicatedKey), "expected ErrDuplicatedKey, got %v", err)
}
