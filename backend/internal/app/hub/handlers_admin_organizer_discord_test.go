package hub

import (
	"bytes"
	"context"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/potibm/crewapparat/internal/app/config"
	"github.com/potibm/crewapparat/internal/app/domain"
	store "github.com/potibm/crewapparat/internal/app/store/gorm"
)

func newOrganizerTestRouter(t *testing.T) (*gin.Engine, *store.Store) {
	t.Helper()

	gin.SetMode(gin.TestMode)

	st, err := store.NewSqliteInMemoryStore()
	require.NoError(t, err)
	require.NoError(t, st.PurgeAll())

	t.Cleanup(func() { _ = st.Close() })

	server, err := NewServer(Config{
		Cfg:           config.Config{Auth: &config.AuthConfig{OidcAdminGroup: testAdminGroup}},
		OrganizerRepo: st.NewOrganizerRepository(),
	})
	require.NoError(t, err)

	r := gin.New()
	admin := r.Group("/api/admin")
	admin.Use(func(c *gin.Context) {
		c.Set("userID", "admin-sub")
		c.Set("userGroups", []string{testAdminGroup})
		c.Next()
	})
	admin.POST("/organizers", server.CreateOrganizer)
	admin.PUT("/organizers/:id", server.UpdateOrganizer)

	return r, st
}

func organizerMultipart(t *testing.T, fields map[string]string) (body *bytes.Buffer, contentType string) {
	t.Helper()

	body = &bytes.Buffer{}
	writer := multipart.NewWriter(body)

	for key, value := range fields {
		require.NoError(t, writer.WriteField(key, value))
	}

	require.NoError(t, writer.Close())

	return body, writer.FormDataContentType()
}

func sendOrganizerForm(
	t *testing.T,
	r *gin.Engine,
	method, path string,
	fields map[string]string,
) *httptest.ResponseRecorder {
	t.Helper()

	body, contentType := organizerMultipart(t, fields)
	req := httptest.NewRequest(method, path, body)
	req.Header.Set("Content-Type", contentType)

	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)

	return rec
}

func TestCreateOrganizer_StoresDiscordContact(t *testing.T) {
	r, st := newOrganizerTestRouter(t)

	rec := sendOrganizerForm(t, r, http.MethodPost, "/api/admin/organizers", map[string]string{
		"handle":          "Ada",
		"email":           "ada@example.com",
		"discord_handle":  " ada.lovelace ",
		"discord_user_id": "80351110224678912",
	})
	require.Equal(t, http.StatusCreated, rec.Code, rec.Body.String())

	stored, err := st.NewOrganizerRepository().GetByEmail(context.Background(), "ada@example.com")
	require.NoError(t, err)
	assert.Equal(t, "ada.lovelace", stored.DiscordHandle)
	assert.Equal(t, "80351110224678912", stored.DiscordUserID)
}

func TestCreateOrganizer_RejectsInvalidDiscordUserID(t *testing.T) {
	r, _ := newOrganizerTestRouter(t)

	rec := sendOrganizerForm(t, r, http.MethodPost, "/api/admin/organizers", map[string]string{
		"handle":          "Ada",
		"email":           "ada@example.com",
		"discord_user_id": "ada#1234",
	})
	assert.Equal(t, http.StatusBadRequest, rec.Code)
}

func TestUpdateOrganizer_DiscordContact(t *testing.T) {
	r, st := newOrganizerTestRouter(t)

	org := &domain.Organizer{Handle: "Ada", Email: "ada@example.com"}
	require.NoError(t, st.NewOrganizerRepository().Create(context.Background(), org))

	path := "/api/admin/organizers/" + org.ID.String()

	rec := sendOrganizerForm(t, r, http.MethodPut, path, map[string]string{
		"handle":          "Ada",
		"email":           "ada@example.com",
		"discord_user_id": "123",
	})
	assert.Equal(t, http.StatusBadRequest, rec.Code)

	rec = sendOrganizerForm(t, r, http.MethodPut, path, map[string]string{
		"handle":          "Ada",
		"email":           "ada@example.com",
		"discord_handle":  "ada.lovelace",
		"discord_user_id": "80351110224678912",
	})
	require.Equal(t, http.StatusOK, rec.Code, rec.Body.String())

	stored, err := st.NewOrganizerRepository().GetByID(context.Background(), org.ID)
	require.NoError(t, err)
	assert.Equal(t, "ada.lovelace", stored.DiscordHandle)
	assert.Equal(t, "80351110224678912", stored.DiscordUserID)
}
