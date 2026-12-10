package hub

import (
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/potibm/crewapparat/internal/app/repository"
)

const (
	organizerSuggestMinQueryLength = 2
	organizerSuggestMaxQueryLength = 64
	organizerSuggestDefaultLimit   = 8
	organizerSuggestMaxLimit       = 10
)

// organizerSuggestion is the reduced organizer record used for autocomplete.
// It deliberately carries no contact data: suggestions are shown while typing
// in embedded widgets, so only what is needed to pick a person is returned.
type organizerSuggestion struct {
	ID        uuid.UUID `json:"id"`
	Handle    string    `json:"handle"`
	Realname  string    `json:"realname,omitempty"`
	Slug      string    `json:"slug"`
	AvatarURL string    `json:"avatar_url,omitempty"`
}

// SuggestOrganizers returns a short list of organizers matching `q`, for
// search-as-you-type. Queries shorter than two characters return an empty list
// so the endpoint cannot be used to page through the whole crew.
func (s *Server) SuggestOrganizers(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")

	query := strings.TrimSpace(c.Query("q"))
	if utf8.RuneCountInString(query) < organizerSuggestMinQueryLength {
		c.JSON(http.StatusOK, []organizerSuggestion{})

		return
	}

	if utf8.RuneCountInString(query) > organizerSuggestMaxQueryLength {
		respondWithBadRequestProblem(c, "Query is too long")

		return
	}

	limit := organizerSuggestDefaultLimit

	if raw := c.Query("limit"); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 1 {
			respondWithBadRequestProblem(c, "Invalid limit")

			return
		}

		limit = min(parsed, organizerSuggestMaxLimit)
	}

	items, _, err := s.organizerRepo.List(
		c.Request.Context(),
		repository.OrganizerListParams{Offset: 0, Limit: limit, Sort: "handle", Order: "ASC"},
		repository.OrganizerListFilters{NameQuery: &query},
	)
	if err != nil {
		respondWithInternalServerProblem(c, "Failed to suggest organizers: "+err.Error())

		return
	}

	suggestions := make([]organizerSuggestion, 0, len(items))
	for _, o := range items {
		suggestions = append(suggestions, organizerSuggestion{
			ID:        o.ID,
			Handle:    o.Handle,
			Realname:  o.Realname,
			Slug:      o.Slug,
			AvatarURL: o.AvatarURL,
		})
	}

	c.JSON(http.StatusOK, suggestions)
}
