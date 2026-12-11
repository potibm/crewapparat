package hub

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/potibm/crewapparat/internal/app/domain"
	store "github.com/potibm/crewapparat/internal/app/store/gorm"
)

func newSuggestRouter(t *testing.T) *gin.Engine {
	t.Helper()
	gin.SetMode(gin.TestMode)

	st, err := store.NewSqliteInMemoryStore()
	require.NoError(t, err)
	t.Cleanup(func() { _ = st.Close() })
	require.NoError(t, st.PurgeAll())

	repo := st.NewOrganizerRepository()
	for _, o := range []domain.Organizer{
		{Handle: "Zebra", Realname: "Zoe Example", Email: "zoe@example.com", Phone: "+49 123"},
		{Handle: "Alpha", Realname: "Anna Example", Email: "anna@example.com"},
		{Handle: "Beta", Realname: "Bob Other", Email: "bob@example.com"},
	} {
		require.NoError(t, repo.Create(context.Background(), &o))
	}

	server, err := NewServer(Config{OrganizerRepo: repo})
	require.NoError(t, err)

	r := gin.New()
	r.GET("/api/admin/organizers/suggest", server.SuggestOrganizers)

	return r
}

func suggest(
	t *testing.T,
	r *gin.Engine,
	query string,
) (w *httptest.ResponseRecorder, items []map[string]any) {
	t.Helper()

	w = httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/admin/organizers/suggest"+query, http.NoBody))

	if w.Code == http.StatusOK {
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &items))
	}

	return w, items
}

func TestSuggestOrganizersReturnsReducedRecords(t *testing.T) {
	r := newSuggestRouter(t)

	w, items := suggest(t, r, "?q=example")
	require.Equal(t, http.StatusOK, w.Code)
	assert.Equal(t, "private, no-store", w.Header().Get("Cache-Control"))
	require.Len(t, items, 2)
	assert.Equal(t, "Alpha", items[0]["handle"], "sorted by handle")
	assert.Equal(t, "Zebra", items[1]["handle"])

	for _, item := range items {
		assert.NotContains(t, item, "email")
		assert.NotContains(t, item, "phone")
		assert.NotContains(t, item, "oidc_sub")
		assert.Contains(t, item, "slug")
	}
}

func TestSuggestOrganizersNeedsTwoCharacters(t *testing.T) {
	r := newSuggestRouter(t)

	for _, q := range []string{"", "?q=a", "?q=%20a%20"} {
		w, items := suggest(t, r, q)
		require.Equal(t, http.StatusOK, w.Code)
		assert.Empty(t, items, q)
	}
}

func TestSuggestOrganizersLimit(t *testing.T) {
	r := newSuggestRouter(t)

	_, items := suggest(t, r, "?q=e&limit=1")
	assert.Empty(t, items, "single character")

	_, items = suggest(t, r, "?q=ex&limit=1")
	assert.Len(t, items, 1)

	w, _ := suggest(t, r, "?q=ex&limit=0")
	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestSuggestOrganizersRejectsLongQuery(t *testing.T) {
	r := newSuggestRouter(t)

	w, _ := suggest(t, r, "?q="+strings.Repeat("a", organizerSuggestMaxQueryLength+1))
	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestSuggestOrganizersCapsLimit(t *testing.T) {
	r := newSuggestRouter(t)

	w, items := suggest(t, r, "?q=e&limit=1000")
	require.Equal(t, http.StatusOK, w.Code)
	assert.Empty(t, items, "single character")

	w, items = suggest(t, r, "?q=ex&limit=1000")
	require.Equal(t, http.StatusOK, w.Code)
	assert.Len(t, items, 2)
}
