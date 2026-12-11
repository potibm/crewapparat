package hub

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"testing/fstest"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/potibm/crewapparat/internal/app/config"
)

func TestParseEmbedOrigins(t *testing.T) {
	origins, err := parseEmbedOrigins([]string{" https://homepage.example.org ", "http://localhost:3000/", ""})
	require.NoError(t, err)
	assert.Equal(t, []string{"https://homepage.example.org", "http://localhost:3000"}, origins)

	origins, err = parseEmbedOrigins([]string{
		"HTTPS://Homepage.Example.org:443",
		"http://LOCALHOST:80",
		"https://homepage.example.org:8443",
		"https://[::1]:443",
	})
	require.NoError(t, err)
	assert.Equal(t, []string{
		"https://homepage.example.org",
		"http://localhost",
		"https://homepage.example.org:8443",
		"https://[::1]",
	}, origins)

	for _, bad := range []string{
		"*",
		"https://*.example.org",
		"homepage.example.org",
		"ftp://example.org",
		"https://example.org/path",
		"https://example.org?x=1",
		"https://user@example.org",
		"https://a.example.org 'unsafe-inline'",
	} {
		_, err := parseEmbedOrigins([]string{bad})
		assert.Error(t, err, bad)
	}
}

func newFramePolicyRouter(t *testing.T, origins []string) http.Handler {
	t.Helper()

	srv, err := NewServer(Config{
		StaticFiles: fstest.MapFS{"assets/index.html": &fstest.MapFile{Data: []byte("<html>INDEX</html>")}},
		Cfg: config.Config{
			App: config.AppConfig{GinMode: "test", Environment: "test", EmbedAllowedOrigins: origins},
		},
	})
	require.NoError(t, err)

	router, err := srv.setupRouter()
	require.NoError(t, err)

	return router
}

func TestFramePolicyHeaders(t *testing.T) {
	router := newFramePolicyRouter(t, []string{"https://homepage.example.org"})

	get := func(path string) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, path, http.NoBody)
		router.ServeHTTP(w, req)

		return w
	}

	app := get("/organizers")
	assert.Equal(t, "frame-ancestors 'self'", app.Header().Get("Content-Security-Policy"))
	assert.Equal(t, "SAMEORIGIN", app.Header().Get("X-Frame-Options"))

	embed := get("/embed/my-shifts")
	assert.Equal(t, http.StatusOK, embed.Code)
	assert.Contains(t, embed.Body.String(), "INDEX")
	assert.Equal(
		t,
		"frame-ancestors 'self' https://homepage.example.org",
		embed.Header().Get("Content-Security-Policy"),
	)
	assert.Empty(t, embed.Header().Get("X-Frame-Options"))

	api := get("/api/config")
	assert.Empty(t, api.Header().Get("X-Frame-Options"))
}

func TestFramePolicyWithoutEmbedOrigins(t *testing.T) {
	router := newFramePolicyRouter(t, nil)

	w := httptest.NewRecorder()
	router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/embed/my-shifts", http.NoBody))
	assert.Equal(t, "frame-ancestors 'self'", w.Header().Get("Content-Security-Policy"))
}

func TestInvalidEmbedOriginStopsStartup(t *testing.T) {
	srv, err := NewServer(Config{
		StaticFiles: fstest.MapFS{"assets/index.html": &fstest.MapFile{Data: []byte("x")}},
		Cfg: config.Config{
			App: config.AppConfig{GinMode: "test", Environment: "test", EmbedAllowedOrigins: []string{"*"}},
		},
	})
	require.NoError(t, err)

	_, err = srv.setupRouter()
	assert.Error(t, err)
}
