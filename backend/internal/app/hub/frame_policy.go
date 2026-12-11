package hub

import (
	"fmt"
	"net/url"
	"strings"

	"github.com/gin-gonic/gin"
)

// embedPathPrefix is the only part of the SPA that may be shown inside an
// iframe on another origin (e.g. widgets on a gethomepage dashboard).
const embedPathPrefix = "/embed/"

// parseEmbedOrigins validates the configured embed origins. Each entry must be
// a bare origin: http(s) scheme, a host, an optional port and nothing else.
// Wildcards are rejected, since they would allow any site to frame the
// logged-in widgets (clickjacking).
func parseEmbedOrigins(raw []string) ([]string, error) {
	origins := make([]string, 0, len(raw))

	for _, entry := range raw {
		entry = strings.TrimSpace(entry)
		if entry == "" {
			continue
		}

		if strings.ContainsAny(entry, "*; '\"") {
			return nil, fmt.Errorf("embed origin %q must be a plain origin without wildcards", entry)
		}

		u, err := url.Parse(entry)
		if err != nil {
			return nil, fmt.Errorf("embed origin %q: %w", entry, err)
		}

		if (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" || u.User != nil ||
			(u.Path != "" && u.Path != "/") || u.RawQuery != "" || u.Fragment != "" {
			return nil, fmt.Errorf("embed origin %q must look like https://host[:port]", entry)
		}

		origins = append(origins, canonicalOrigin(u.Scheme, u.Host))
	}

	return origins, nil
}

// framePolicyMiddleware sets anti-clickjacking headers on everything that is
// not an API response: pages may only be framed by the app itself, except the
// /embed/* pages, which the configured origins may frame as well.
func framePolicyMiddleware(embedOrigins []string) gin.HandlerFunc {
	embedPolicy := "frame-ancestors 'self'"
	if len(embedOrigins) > 0 {
		embedPolicy += " " + strings.Join(embedOrigins, " ")
	}

	return func(c *gin.Context) {
		path := c.Request.URL.Path

		if strings.HasPrefix(path, "/api/") {
			c.Next()

			return
		}

		if strings.HasPrefix(path, embedPathPrefix) {
			c.Header("Content-Security-Policy", embedPolicy)
		} else {
			c.Header("Content-Security-Policy", "frame-ancestors 'self'")
			c.Header("X-Frame-Options", "SAMEORIGIN")
		}

		c.Next()
	}
}

// canonicalOrigin returns the origin in the form browsers report it in
// event.origin and match frame-ancestors against: lower-case host and no
// default port. Without this, a valid entry such as
// https://Homepage.example.org:443 would be framed but its theme messages
// silently ignored.
func canonicalOrigin(scheme, host string) string {
	host = strings.TrimSuffix(strings.ToLower(host), ":")

	switch {
	case scheme == "https" && strings.HasSuffix(host, ":443"):
		host = strings.TrimSuffix(host, ":443")
	case scheme == "http" && strings.HasSuffix(host, ":80"):
		host = strings.TrimSuffix(host, ":80")
	}

	return scheme + "://" + host
}
