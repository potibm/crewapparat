package hub

import (
	"bytes"
	"context"
	"encoding/json"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/potibm/crewapparat/internal/app/config"
	"github.com/potibm/crewapparat/internal/app/domain"
	"github.com/potibm/crewapparat/internal/app/organizerimport"
	"github.com/potibm/crewapparat/internal/app/repository"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const importTestAdminGroup = "crewapparat-admins"

func setupImportRouter(t *testing.T, groups []string) (*gin.Engine, *testEnv) {
	t.Helper()

	env := newTestEnv(t)
	env.server.cfg = config.Config{Auth: &config.AuthConfig{OidcAdminGroup: importTestAdminGroup}}

	gin.SetMode(gin.TestMode)

	r := gin.New()
	admin := r.Group("/api/admin")
	admin.Use(func(c *gin.Context) {
		c.Set("userID", "admin-sub")
		c.Set("userGroups", groups)
		c.Next()
	})
	admin.POST("/organizers/import", env.server.ImportOrganizers)

	return r, env
}

func postImport(t *testing.T, r *gin.Engine, csvData string, dryRun bool) *httptest.ResponseRecorder {
	t.Helper()

	var body bytes.Buffer

	writer := multipart.NewWriter(&body)
	part, err := writer.CreateFormFile("file", "crew.csv")
	require.NoError(t, err)
	_, err = part.Write([]byte(csvData))
	require.NoError(t, err)

	if dryRun {
		require.NoError(t, writer.WriteField("dry_run", "true"))
	}

	require.NoError(t, writer.Close())

	req, _ := http.NewRequest(http.MethodPost, "/api/admin/organizers/import", &body)
	req.Header.Set("Content-Type", writer.FormDataContentType())

	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	return w
}

func decodeImportResult(t *testing.T, w *httptest.ResponseRecorder) organizerimport.Result {
	t.Helper()

	var result organizerimport.Result
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &result))

	return result
}

func countOrganizers(t *testing.T, env *testEnv) int {
	t.Helper()

	_, total, err := env.store.NewOrganizerRepository().
		List(context.Background(), repository.OrganizerListParams{}, repository.OrganizerListFilters{})
	require.NoError(t, err)

	return int(total)
}

const importCSV = "handle,email,realname\nAda,ada@example.com,Ada Lovelace\nAda,ada2@example.com,\n"

func TestImportOrganizers_CreatesAndSkipsExisting(t *testing.T) {
	r, env := setupImportRouter(t, []string{importTestAdminGroup})

	w := postImport(t, r, importCSV, false)
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())

	result := decodeImportResult(t, w)
	assert.Equal(t, 2, result.Created)
	assert.Equal(t, 0, result.Skipped)
	assert.Equal(t, 2, countOrganizers(t, env))

	second, err := env.store.NewOrganizerRepository().GetByEmail(context.Background(), "ada2@example.com")
	require.NoError(t, err)
	assert.Equal(t, "ada-2", second.Slug)
	assert.Nil(t, second.OidcSub)

	// Uploading the same file again changes nothing.
	w = postImport(t, r, importCSV, false)
	require.Equal(t, http.StatusOK, w.Code)

	result = decodeImportResult(t, w)
	assert.Equal(t, 0, result.Created)
	assert.Equal(t, 2, result.Skipped)
	assert.Equal(t, 2, countOrganizers(t, env))
}

func TestImportOrganizers_DryRunWritesNothing(t *testing.T) {
	r, env := setupImportRouter(t, []string{importTestAdminGroup})

	require.NoError(t, env.store.NewOrganizerRepository().Create(context.Background(), &domain.Organizer{
		Handle: "Ada", Slug: "ada", Email: "ada@example.com",
	}))

	w := postImport(t, r, importCSV, true)
	require.Equal(t, http.StatusOK, w.Code)

	result := decodeImportResult(t, w)
	assert.True(t, result.DryRun)
	require.Len(t, result.Rows, 2)
	assert.Equal(t, organizerimport.StatusSkipped, result.Rows[0].Status)
	assert.Equal(t, organizerimport.StatusCreate, result.Rows[1].Status)
	assert.Equal(t, 1, countOrganizers(t, env))
}

func TestImportOrganizers_InvalidRowsCreateNothing(t *testing.T) {
	r, env := setupImportRouter(t, []string{importTestAdminGroup})

	w := postImport(t, r, "handle,email\nAda,ada@example.com\n,missing-handle@example.com\n", false)
	require.Equal(t, http.StatusUnprocessableEntity, w.Code)

	result := decodeImportResult(t, w)
	require.Len(t, result.Issues, 1)
	assert.Equal(t, 3, result.Issues[0].Line)
	assert.Equal(t, "handle", result.Issues[0].Column)
	assert.Equal(t, 0, countOrganizers(t, env))
}

func TestImportOrganizers_RequiresAdmin(t *testing.T) {
	r, _ := setupImportRouter(t, []string{"crew"})

	w := postImport(t, r, importCSV, false)
	assert.Equal(t, http.StatusForbidden, w.Code)
}

func TestImportOrganizers_MissingFile(t *testing.T) {
	r, _ := setupImportRouter(t, []string{importTestAdminGroup})

	req, _ := http.NewRequest(http.MethodPost, "/api/admin/organizers/import", http.NoBody)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestImportOrganizers_EmptyFile(t *testing.T) {
	r, _ := setupImportRouter(t, []string{importTestAdminGroup})

	w := postImport(t, r, "", false)
	assert.Equal(t, http.StatusBadRequest, w.Code)
}
