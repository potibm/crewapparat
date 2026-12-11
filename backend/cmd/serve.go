package cmd

import (
	"embed"
	"fmt"
	"log/slog"
	"path/filepath"

	"github.com/gin-gonic/gin"
	"github.com/spf13/cobra"
	"github.com/spf13/viper"

	"github.com/potibm/crewapparat/internal/app/config"
	"github.com/potibm/crewapparat/internal/app/demozoo"
	"github.com/potibm/crewapparat/internal/app/hub"
	"github.com/potibm/crewapparat/internal/app/initializer"
	store "github.com/potibm/crewapparat/internal/app/store/gorm"
	"github.com/potibm/crewapparat/internal/app/timetableconsumer"
)

//go:embed assets
var staticFiles embed.FS

const (
	otelEndpointFlagName = "otel-endpoint"
	portFlagName         = "port"
)

var (
	port         int
	otelEndpoint string
)

func NewServeCmd() *cobra.Command {
	cmd := &cobra.Command{
		Use:   "serve",
		Short: "Runs the HTTP server for the Crewapparat application",
		PreRunE: func(cmd *cobra.Command, args []string) error {
			return ensureAppInfrastructure()
		},
		RunE: func(cmd *cobra.Command, args []string) error {
			ctx := cmd.Context()
			logger := slog.Default()

			// =========================================================================
			// PHASE 1: Observability & Telemetry
			// =========================================================================
			shutdownFn, err := initializer.InitTelemetry(ctx, Cfg.App.OtelEndpoint, Cfg.App.Version)
			if err != nil {
				return fmt.Errorf("failed to initialize telemetry: %w", err)
			}

			if shutdownFn != nil {
				defer shutdownFn()
			}

			initializer.InitializeSentry(Cfg.Sentry)

			// =========================================================================
			// PHASE 2: Core Infrastructure (DB & Redis)
			// =========================================================================
			dbStore, err := store.NewSqliteStore(Cfg.App.DbFilename)
			if err != nil {
				return fmt.Errorf("database error: %w", err)
			}

			defer func() {
				if err := dbStore.Close(); err != nil {
					logger.Error("failed to close database", "error", err)
				}
			}()

			initializer.InitializeRedis(Cfg.App.RedisURL)

			// Load the Demozoo scener list (optional, used for autocomplete).
			demozooSceners := []demozoo.Scener{}

			csvPath := filepath.Join(config.DataDirname, "import", "demozoo-sceners.csv")
			if sceners, err := demozoo.ReadCSV(csvPath); err != nil {
				logger.Warn("could not load demozoo sceners CSV", "error", err)
			} else {
				demozooSceners = sceners
				logger.Info("loaded demozoo sceners", "count", len(sceners))
			}

			// =========================================================================
			// PHASE 3: API Server
			// =========================================================================

			server, err := hub.NewServer(hub.Config{
				Port:               Cfg.App.Port,
				StaticFiles:        staticFiles,
				Cfg:                Cfg,
				OrganizerRepo:      dbStore.NewOrganizerRepository(),
				EventYearRepo:      dbStore.NewEventYearRepository(),
				TeamRepo:           dbStore.NewTeamRepository(),
				ParticipationRepo:  dbStore.NewParticipationRepository(),
				TimetableEventRepo: dbStore.NewTimetableRepository(),
				InviteRepo:         dbStore.NewInviteRepository(),
				InviteWorkflowRepo: dbStore.NewInviteWorkflowRepository(),
				CodeOfConductRepo:  dbStore.NewCodeOfConductRepository(),
				AcceptanceRepo:     dbStore.NewCodeOfConductAcceptanceRepository(),
				ShiftPlanRepo:      dbStore.NewShiftPlanRepository(),
				CalendarTokenRepo:  dbStore.NewCalendarTokenRepository(),
				DemozooSceners:     demozooSceners,
				Mailer:             initializer.InitializeMailer(mailerConfigValue(Cfg.Mailer)),
				AdminRecipients:    Cfg.Mailer.AdminRecipients,
			})
			if err != nil {
				return fmt.Errorf("failed to initialize server: %w", err)
			}

			server.RegisterAdminRoutes = func(admin *gin.RouterGroup) {
				// Me
				admin.GET("/me", server.GetMe)
				admin.POST("/me/link", server.LinkMe)
				admin.POST("/me/code-of-conduct/accept", server.AcceptCodeOfConduct)
				admin.GET("/me/calendar", server.GetMyCalendar)
				admin.POST("/me/calendar", server.CreateMyCalendar)
				admin.DELETE("/me/calendar", server.DeleteMyCalendar)
				admin.GET("/me/shifts", server.GetMyShifts)

				// Organizers
				admin.GET("/organizers", server.ListOrganizers)
				admin.POST("/organizers", server.CreateOrganizer)
				admin.POST("/organizers/import", server.ImportOrganizers)
				admin.GET("/organizers/suggest", server.SuggestOrganizers)
				admin.GET("/organizers/by-slug/:slug", server.GetOrganizerBySlug)
				admin.GET("/organizers/:id", server.GetOrganizer)
				admin.PUT("/organizers/:id", server.UpdateOrganizer)
				admin.DELETE("/organizers/:id", server.DeleteOrganizer)

				// Event Years
				admin.GET("/event-years", server.ListEventYears)
				admin.POST("/event-years", server.CreateEventYear)
				admin.GET("/event-years/:year", server.GetEventYear)
				admin.PUT("/event-years/:year", server.UpdateEventYear)
				admin.DELETE("/event-years/:year", server.DeleteEventYear)

				// Teams
				admin.GET("/teams", server.ListTeams)
				admin.POST("/teams", server.CreateTeam)
				admin.GET("/teams/:id", server.GetTeam)
				admin.PUT("/teams/:id", server.UpdateTeam)
				admin.DELETE("/teams/:id", server.DeleteTeam)

				// Participations
				admin.GET("/participations", server.ListParticipations)
				admin.POST("/participations", server.CreateParticipation)
				admin.GET("/participations/:id", server.GetParticipation)
				admin.PUT("/participations/:id", server.UpdateParticipation)
				admin.DELETE("/participations/:id", server.DeleteParticipation)

				// Invites
				admin.GET("/invites", server.ListInvites)
				admin.POST("/invites", server.CreateInvite)
				admin.GET("/invites/:id", server.GetInvite)
				admin.PUT("/invites/:id", server.UpdateInvite)
				admin.DELETE("/invites/:id", server.DeleteInvite)

				// Timetable events (synchronized from tidsapparat)
				admin.GET("/timetable-events", server.ListTimetableEvents)

				// Code of Conduct
				admin.GET("/code-of-conducts", server.ListCodeOfConducts)
				admin.POST("/code-of-conducts", server.CreateCodeOfConduct)
				admin.GET("/code-of-conducts/:id", server.GetCodeOfConduct)
				admin.PUT("/code-of-conducts/:id", server.UpdateCodeOfConduct)
				admin.DELETE("/code-of-conducts/:id", server.DeleteCodeOfConduct)
				admin.GET("/code-of-conduct-acceptances", server.ListCodeOfConductAcceptances)

				// Shift plans (read-only)
				admin.GET("/shift-plans", server.ListShiftPlans)
				admin.GET("/shift-plans/:id", server.GetShiftPlan)

				// Demozoo sceners (autocomplete source)
				admin.GET("/demozoo-sceners", server.ListDemozooSceners)
				admin.GET("/demozoo-sceners/:id", server.GetDemozooScener)
			}

			if Cfg.Event.Timetable.Enabled && Cfg.App.RedisURL != "" {
				go func() {
					if err := timetableconsumer.Run(
						ctx,
						Cfg.Event.Timetable,
						string(Cfg.App.RedisURL),
						dbStore.NewTimetableRepository(),
						logger,
					); err != nil {
						logger.Error("timetable sync failed", "error", err)
					}
				}()
			}

			return server.Run(ctx)
		},
	}

	cmd.Flags().IntVarP(&port, portFlagName, "p", config.DefaultPort, "Set the port number for the server to listen on")
	_ = viper.BindPFlag("app.port", cmd.Flags().Lookup(portFlagName))

	cmd.Flags().
		StringVar(&otelEndpoint, otelEndpointFlagName, "", "Set the OpenTelemetry endpoint (e.g., localhost:4317)")
	_ = viper.BindPFlag("app.otel_endpoint", cmd.Flags().Lookup(otelEndpointFlagName))

	return cmd
}

func mailerConfigValue(cfg *config.MailerConfig) config.MailerConfig {
	if cfg == nil {
		return config.MailerConfig{}
	}

	return *cfg
}
