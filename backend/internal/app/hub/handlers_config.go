package hub

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/potibm/crewapparat/internal/app/config"
)

// EventConfigPublic is the public subset of the event configuration. It omits
// internal settings such as the timetable consumer details.
type EventConfigPublic struct {
	Shift          config.ShiftConfig `json:"shift"`
	TShirtDeadline string             `json:"tshirt_deadline"`
}

type AppConfigPublic struct {
	Version            string                         `json:"version"`
	Environment        string                         `json:"environment"`
	EnvironmentMessage string                         `json:"environment_message"`
	DateLocale         string                         `json:"date_locale"`
	DateOptions        config.DateFormatOptionsConfig `json:"date_options"`
	Sentry             config.SentryConfig            `json:"sentry"`
	Auth               *config.AuthConfig             `json:"auth,omitempty"`
	Form               config.FormConfig              `json:"form"`
	Event              EventConfigPublic              `json:"event"`
}

func (s *Server) handleGetPublicConfig(c *gin.Context) {
	pub := mapToPublicConfig(&s.cfg)

	c.JSON(http.StatusOK, pub)
}

func mapToPublicConfig(cfg *config.Config) AppConfigPublic {
	return AppConfigPublic{
		Version:            cfg.App.Version,
		Environment:        cfg.App.Environment,
		EnvironmentMessage: cfg.App.EnvironmentMessage,
		Sentry:             cfg.Sentry,
		DateLocale:         cfg.Format.Date.Locale,
		DateOptions:        cfg.Format.Date.Options,
		Auth:               cfg.Auth,
		Form:               cfg.Form,
		Event: EventConfigPublic{
			Shift:          cfg.Event.Shift,
			TShirtDeadline: cfg.Event.TShirtDeadline,
		},
	}
}
