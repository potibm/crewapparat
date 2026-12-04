package hub

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/potibm/crewapparat/internal/app/config"
	"github.com/potibm/crewapparat/internal/app/domain"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const testAdminGroup = "crewapparat-admins"

type linkIdentity struct {
	userID            string
	email             string
	groups            []string
	name              string
	preferredUsername string
}

func setupProvisionRouter(t *testing.T, identity linkIdentity) (*gin.Engine, *testEnv) {
	t.Helper()

	env := newTestEnv(t)
	env.server.cfg = config.Config{Auth: &config.AuthConfig{OidcAdminGroup: testAdminGroup}}

	gin.SetMode(gin.TestMode)

	r := gin.New()
	admin := r.Group("/api/admin")
	admin.Use(func(c *gin.Context) {
		c.Set("userID", identity.userID)
		c.Set("userEmail", identity.email)
		c.Set("userGroups", identity.groups)
		c.Set("userName", identity.name)
		c.Set("userPreferredUsername", identity.preferredUsername)
		ctx := context.WithValue(c.Request.Context(), domain.UserIDKey, identity.userID)
		c.Request = c.Request.WithContext(ctx)
		c.Next()
	})
	admin.GET("/me", env.server.GetMe)
	admin.POST("/me/link", env.server.LinkMe)

	return r, env
}

func postLink(r *gin.Engine) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	req, _ := http.NewRequest(http.MethodPost, "/api/admin/me/link", http.NoBody)
	r.ServeHTTP(w, req)

	return w
}

func TestLinkMe_ProvisionsUnknownAdmin(t *testing.T) {
	r, env := setupProvisionRouter(t, linkIdentity{
		userID:            "admin-sub",
		email:             "admin@example.com",
		groups:            []string{testAdminGroup},
		name:              "Ada Admin",
		preferredUsername: "ada",
	})

	w := postLink(r)
	require.Equal(t, http.StatusCreated, w.Code)

	var body map[string]any
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &body))
	assert.Equal(t, "ada", body["handle"])
	assert.Equal(t, "Ada Admin", body["realname"])
	assert.Equal(t, true, body["is_admin"])

	organizer, err := env.store.NewOrganizerRepository().GetByOidcSub(context.Background(), "admin-sub")
	require.NoError(t, err)
	assert.Equal(t, "admin@example.com", organizer.Email)
	assert.Equal(t, "ada", organizer.Slug)

	// The follow-up GET /me now resolves the provisioned organizer.
	w = httptest.NewRecorder()
	req, _ := http.NewRequest(http.MethodGet, "/api/admin/me", http.NoBody)
	r.ServeHTTP(w, req)
	assert.Equal(t, http.StatusOK, w.Code)
}

func TestLinkMe_ProvisionFallsBackToEmailLocalPart(t *testing.T) {
	r, env := setupProvisionRouter(t, linkIdentity{
		userID: "admin-sub",
		email:  "root@example.com",
		groups: []string{testAdminGroup},
	})

	w := postLink(r)
	require.Equal(t, http.StatusCreated, w.Code)

	organizer, err := env.store.NewOrganizerRepository().GetByOidcSub(context.Background(), "admin-sub")
	require.NoError(t, err)
	assert.Equal(t, "root", organizer.Handle)
	assert.Empty(t, organizer.Realname)
}

func TestLinkMe_ProvisionUsesUniqueSlug(t *testing.T) {
	r, env := setupProvisionRouter(t, linkIdentity{
		userID:            "admin-sub",
		email:             "admin@example.com",
		groups:            []string{testAdminGroup},
		preferredUsername: "h",
	})

	require.NoError(t, env.store.NewOrganizerRepository().Create(context.Background(), &domain.Organizer{
		Email: "other@example.com", Handle: "h", Slug: "h",
	}))

	w := postLink(r)
	require.Equal(t, http.StatusCreated, w.Code)

	organizer, err := env.store.NewOrganizerRepository().GetByOidcSub(context.Background(), "admin-sub")
	require.NoError(t, err)
	assert.Equal(t, "h-2", organizer.Slug)
}

func TestLinkMe_DoesNotProvisionNonAdmin(t *testing.T) {
	r, env := setupProvisionRouter(t, linkIdentity{
		userID: "user-sub",
		email:  "user@example.com",
		groups: []string{"crew"},
	})

	w := postLink(r)
	assert.Equal(t, http.StatusNotFound, w.Code)

	var problem ProblemDetails
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &problem))
	assert.Contains(t, problem.Detail, "user@example.com")

	_, err := env.store.NewOrganizerRepository().GetByEmail(context.Background(), "user@example.com")
	assert.Error(t, err)
}
