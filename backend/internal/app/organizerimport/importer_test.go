package organizerimport

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/potibm/crewapparat/internal/app/domain"
	"github.com/potibm/crewapparat/internal/app/repository"
	store "github.com/potibm/crewapparat/internal/app/store/gorm"
)

func newOrganizerRepo(t *testing.T) repository.OrganizerRepository {
	t.Helper()

	st, err := store.NewSqliteInMemoryStore()
	require.NoError(t, err)
	require.NoError(t, st.PurgeAll())

	t.Cleanup(func() { _ = st.Close() })

	return st.NewOrganizerRepository()
}

func countOrganizers(t *testing.T, repo repository.OrganizerRepository) int {
	t.Helper()

	_, total, err := repo.List(
		context.Background(),
		repository.OrganizerListParams{},
		repository.OrganizerListFilters{},
	)
	require.NoError(t, err)

	return int(total)
}

const twoAdas = "handle,email,realname\nAda,ada@example.com,Ada Lovelace\nAda,ada2@example.com,\n"

func TestImport_CreatesWithUniqueSlugsAndSkipsOnSecondRun(t *testing.T) {
	ctx := context.Background()
	repo := newOrganizerRepo(t)

	result, err := Import(ctx, repo, strings.NewReader(twoAdas), false)
	require.NoError(t, err)
	assert.False(t, result.Rejected())
	assert.Equal(t, 2, result.Total)
	assert.Equal(t, 2, result.Created)

	second, err := repo.GetByEmail(ctx, "ada2@example.com")
	require.NoError(t, err)
	assert.Equal(t, "ada-2", second.Slug)
	assert.Nil(t, second.OidcSub)

	result, err = Import(ctx, repo, strings.NewReader(twoAdas), false)
	require.NoError(t, err)
	assert.Equal(t, 0, result.Created)
	assert.Equal(t, 2, result.Skipped)
	assert.Equal(t, 2, countOrganizers(t, repo))
}

func TestImport_DryRunWritesNothing(t *testing.T) {
	ctx := context.Background()
	repo := newOrganizerRepo(t)

	require.NoError(t, repo.Create(ctx, &domain.Organizer{Handle: "Ada", Slug: "ada", Email: "ada@example.com"}))

	result, err := Import(ctx, repo, strings.NewReader(twoAdas), true)
	require.NoError(t, err)
	assert.True(t, result.DryRun)
	require.Len(t, result.Rows, 2)
	assert.Equal(t, StatusSkipped, result.Rows[0].Status)
	assert.Equal(t, StatusCreate, result.Rows[1].Status)
	assert.Equal(t, 1, countOrganizers(t, repo))
}

func TestImport_RejectsInvalidFileWithoutWriting(t *testing.T) {
	repo := newOrganizerRepo(t)

	result, err := Import(
		context.Background(),
		repo,
		strings.NewReader("handle,email\nAda,ada@example.com\n,missing-handle@example.com\n"),
		false,
	)
	require.NoError(t, err)
	assert.True(t, result.Rejected())
	assert.Equal(t, 2, result.Total)
	require.Len(t, result.Issues, 1)
	assert.Equal(t, 3, result.Issues[0].Line)
	assert.Equal(t, 0, countOrganizers(t, repo))
}

func TestImport_UnreadableFile(t *testing.T) {
	_, err := Import(context.Background(), newOrganizerRepo(t), strings.NewReader(""), false)
	assert.True(t, errors.Is(err, ErrUnreadable))
	assert.True(t, errors.Is(err, ErrEmptyFile))
}

func TestImport_SkipsDeletedOrganizerAndAvoidsItsSlug(t *testing.T) {
	ctx := context.Background()
	repo := newOrganizerRepo(t)

	deleted := &domain.Organizer{Handle: "Ada", Email: "ada@example.com", Slug: "ada"}
	require.NoError(t, repo.Create(ctx, deleted))
	require.NoError(t, repo.Delete(ctx, deleted.ID))

	result, err := Import(ctx, repo, strings.NewReader(twoAdas), false)
	require.NoError(t, err)
	assert.Equal(t, 1, result.Skipped)
	assert.Equal(t, 1, result.Created)
	assert.Equal(t, "a deleted organizer with this email exists", result.Rows[0].Message)

	created, err := repo.GetByEmail(ctx, "ada2@example.com")
	require.NoError(t, err)
	assert.Equal(t, "ada-2", created.Slug, "the deleted organizer still holds slug ada")
}
