package hub

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"

	"github.com/potibm/crewapparat/internal/app/domain"
)

func decodeProblem(t *testing.T, body []byte) ProblemDetails {
	t.Helper()

	var problem ProblemDetails
	require.NoError(t, json.Unmarshal(body, &problem))

	return problem
}

func TestCreateOrganizer_DuplicateEmailIsConflict(t *testing.T) {
	r, st := newOrganizerTestRouter(t)

	existing := &domain.Organizer{Handle: "Ada", Email: "ada@example.com", Slug: "ada"}
	require.NoError(t, st.NewOrganizerRepository().Create(context.Background(), existing))

	rec := sendOrganizerForm(t, r, http.MethodPost, "/api/admin/organizers", map[string]string{
		"handle": "Ada Again",
		"email":  "ada@example.com",
	})
	require.Equal(t, http.StatusConflict, rec.Code, rec.Body.String())

	problem := decodeProblem(t, rec.Body.Bytes())
	assert.Contains(t, problem.Detail, "already exists")
	assert.Contains(t, problem.Detail, "Ada")
}

func TestCreateOrganizer_ReusesEmailOfDeletedOrganizer(t *testing.T) {
	r, st := newOrganizerTestRouter(t)
	repo := st.NewOrganizerRepository()

	existing := &domain.Organizer{Handle: "Ada", Email: "ada@example.com", Slug: "ada"}
	require.NoError(t, repo.Create(context.Background(), existing))
	require.NoError(t, repo.Delete(context.Background(), existing.ID))

	rec := sendOrganizerForm(t, r, http.MethodPost, "/api/admin/organizers", map[string]string{
		"handle": "Ada",
		"email":  "ada@example.com",
	})
	require.Equal(t, http.StatusCreated, rec.Code, rec.Body.String())

	var created domain.Organizer
	require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &created))
	assert.NotEqual(t, existing.ID, created.ID)
	assert.Equal(t, "ada-2", created.Slug)
}

func TestCreateOrganizer_SkipsSlugOfDeletedOrganizer(t *testing.T) {
	r, st := newOrganizerTestRouter(t)
	repo := st.NewOrganizerRepository()

	existing := &domain.Organizer{Handle: "Ada", Email: "old@example.com", Slug: "ada"}
	require.NoError(t, repo.Create(context.Background(), existing))
	require.NoError(t, repo.Delete(context.Background(), existing.ID))

	rec := sendOrganizerForm(t, r, http.MethodPost, "/api/admin/organizers", map[string]string{
		"handle": "Ada",
		"email":  "new@example.com",
	})
	require.Equal(t, http.StatusCreated, rec.Code, rec.Body.String())

	var created domain.Organizer
	require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &created))
	assert.Equal(t, "ada-2", created.Slug)
}

func TestUpdateOrganizer_EmailOfOtherOrganizerIsConflict(t *testing.T) {
	r, st := newOrganizerTestRouter(t)
	repo := st.NewOrganizerRepository()

	ada := &domain.Organizer{Handle: "Ada", Email: "ada@example.com", Slug: "ada"}
	require.NoError(t, repo.Create(context.Background(), ada))

	grace := &domain.Organizer{Handle: "Grace", Email: "grace@example.com", Slug: "grace"}
	require.NoError(t, repo.Create(context.Background(), grace))

	rec := sendOrganizerForm(t, r, http.MethodPut, "/api/admin/organizers/"+grace.ID.String(), map[string]string{
		"handle": "Grace",
		"email":  "ada@example.com",
	})
	require.Equal(t, http.StatusConflict, rec.Code, rec.Body.String())

	// Keeping the own email address is not a conflict.
	rec = sendOrganizerForm(t, r, http.MethodPut, "/api/admin/organizers/"+grace.ID.String(), map[string]string{
		"handle": "Grace",
		"email":  "grace@example.com",
	})
	require.Equal(t, http.StatusOK, rec.Code, rec.Body.String())
}

func TestRespondWithOrganizerSaveProblem(t *testing.T) {
	gin.SetMode(gin.TestMode)

	tests := []struct {
		name   string
		err    error
		status int
	}{
		{"duplicate key is conflict", fmt.Errorf("create: %w", gorm.ErrDuplicatedKey), http.StatusConflict},
		{"other error is internal", errors.New("disk full"), http.StatusInternalServerError},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			c, _ := gin.CreateTestContext(rec)
			c.Request = httptest.NewRequest(http.MethodPost, "/api/admin/organizers", http.NoBody)

			respondWithOrganizerSaveProblem(c, "create", tt.err)

			assert.Equal(t, tt.status, rec.Code)
		})
	}
}
