package hub

import (
	"context"
	"fmt"
	"io/fs"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	sentrygin "github.com/getsentry/sentry-go/gin"
	"github.com/gin-contrib/cors"
	"github.com/gin-contrib/static"
	"github.com/gin-gonic/gin"
	"github.com/potibm/crewapparat/internal/app/config"
	"github.com/potibm/crewapparat/internal/app/demozoo"
	"github.com/potibm/crewapparat/internal/app/mailer"
	"github.com/potibm/crewapparat/internal/app/middleware"
	"github.com/potibm/crewapparat/internal/app/repository"
	sloggin "github.com/samber/slog-gin"
	"go.opentelemetry.io/contrib/instrumentation/github.com/gin-gonic/gin/otelgin"
)

const (
	defaultShutdownTimeout   = 5 * time.Second
	defaultReadHeaderTimeout = 3 * time.Second
)

type Config struct {
	Port        int
	StaticFiles fs.FS
	Cfg         config.Config

	OrganizerRepo      repository.OrganizerRepository
	EventYearRepo      repository.EventYearRepository
	TeamRepo           repository.TeamRepository
	ParticipationRepo  repository.ParticipationRepository
	TimetableEventRepo repository.TimetableRepository
	InviteRepo         repository.InviteRepository
	InviteWorkflowRepo repository.InviteWorkflowRepository
	CodeOfConductRepo  repository.CodeOfConductRepository
	AcceptanceRepo     repository.CodeOfConductAcceptanceRepository
	ShiftPlanRepo      repository.ShiftPlanRepository
	CalendarTokenRepo  repository.CalendarTokenRepository

	DemozooSceners []demozoo.Scener

	Mailer          mailer.Mailer
	AdminRecipients []string

	// RegisterAdminRoutes attaches domain endpoints to the protected
	// /api/admin group. nil means: platform infrastructure only, no domain logic.
	RegisterAdminRoutes func(*gin.RouterGroup)
}

type Server struct {
	port        int
	staticFiles fs.FS
	cfg         config.Config
	logger      *slog.Logger

	organizerRepo      repository.OrganizerRepository
	eventYearRepo      repository.EventYearRepository
	teamRepo           repository.TeamRepository
	participationRepo  repository.ParticipationRepository
	timetableEventRepo repository.TimetableRepository
	inviteRepo         repository.InviteRepository
	inviteWorkflowRepo repository.InviteWorkflowRepository
	codeOfConductRepo  repository.CodeOfConductRepository
	acceptanceRepo     repository.CodeOfConductAcceptanceRepository
	shiftPlanRepo      repository.ShiftPlanRepository
	calendarTokenRepo  repository.CalendarTokenRepository

	demozooSceners []demozoo.Scener

	mailer          mailer.Mailer
	adminRecipients []string

	// RegisterAdminRoutes attaches domain endpoints to the protected
	// /api/admin group. nil means: platform infrastructure only, no domain logic.
	RegisterAdminRoutes func(*gin.RouterGroup)
}

func NewServer(cfg Config) (*Server, error) {
	logger := slog.Default()

	return &Server{
		port:                cfg.Port,
		staticFiles:         cfg.StaticFiles,
		cfg:                 cfg.Cfg,
		logger:              logger.With("component", "HubServer"),
		organizerRepo:       cfg.OrganizerRepo,
		eventYearRepo:       cfg.EventYearRepo,
		teamRepo:            cfg.TeamRepo,
		participationRepo:   cfg.ParticipationRepo,
		timetableEventRepo:  cfg.TimetableEventRepo,
		inviteRepo:          cfg.InviteRepo,
		inviteWorkflowRepo:  cfg.InviteWorkflowRepo,
		codeOfConductRepo:   cfg.CodeOfConductRepo,
		acceptanceRepo:      cfg.AcceptanceRepo,
		shiftPlanRepo:       cfg.ShiftPlanRepo,
		calendarTokenRepo:   cfg.CalendarTokenRepo,
		demozooSceners:      cfg.DemozooSceners,
		mailer:              cfg.Mailer,
		adminRecipients:     cfg.AdminRecipients,
		RegisterAdminRoutes: cfg.RegisterAdminRoutes,
	}, nil
}

// staticFileSystem adapts an http.FileSystem to the ServeFileSystem interface
// expected by gin-contrib/static. Embedding http.FileSystem (via http.FS) is
// important: http.FS accepts paths with a leading slash, whereas a raw fs.FS
// does not. static.Serve passes the full request path (e.g. /assets/app.js),
// so using the raw fs.FS here would make every static asset 404.
type staticFileSystem struct {
	http.FileSystem
}

func (s staticFileSystem) Exists(prefix, path string) bool {
	if len(prefix) > 1 && strings.HasPrefix(path, prefix) {
		path = strings.TrimPrefix(path, prefix)
	}

	_, err := s.Open(path)

	return err == nil
}

func (s *Server) Run(ctx context.Context) error {
	router, err := s.setupRouter()
	if err != nil {
		return fmt.Errorf("setup router: %w", err)
	}

	srv := &http.Server{
		Addr:              ":" + strconv.Itoa(s.port),
		ReadHeaderTimeout: defaultReadHeaderTimeout,
		Handler:           router,
	}

	serverErr := make(chan error, 1)

	// Start the server in a goroutine
	go func() {
		s.logger.Info("Starting server...", "port", s.port)

		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			serverErr <- err
		}
	}()

	select {
	case err := <-serverErr:
		return fmt.Errorf("http server failed to start: %w", err)

	case <-ctx.Done():
		s.logger.Info("Shutting down server gracefully...")

		// Derive from the parent context so trace/log values survive, but strip
		// its cancellation: the parent is already done when this branch runs.
		shutdownCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), defaultShutdownTimeout)
		defer cancel()

		if err := srv.Shutdown(shutdownCtx); err != nil {
			return fmt.Errorf("server shutdown failed: %w", err)
		}

		s.logger.Info("Server stopped cleanly")

		return nil
	}
}

func (s *Server) setupRouter() (*gin.Engine, error) {
	gin.SetMode(s.cfg.App.GinMode)

	r := gin.New()

	r.Use(
		// middleware.ErrorHandlingMiddleware(),
		gin.Recovery(),
		sentrygin.New(sentrygin.Options{Repanic: false}),
		sloggin.New(s.logger),
		otelgin.Middleware(config.OtelBackendServiceName),
	)
	s.registerCorsMiddleware(r)

	embedOrigins, err := parseEmbedOrigins(s.cfg.App.EmbedAllowedOrigins)
	if err != nil {
		return nil, fmt.Errorf("app.embed_allowed_origins: %w", err)
	}

	r.Use(framePolicyMiddleware(embedOrigins))

	r.Static("/media", "./data/media")
	r.Static("/style", "./data/style")

	folder, err := fs.Sub(s.staticFiles, "assets")
	if err != nil {
		return nil, fmt.Errorf("create embedded folder: %w", err)
	}

	r.Use(static.Serve("/", staticFileSystem{FileSystem: http.FS(folder)}))

	api := r.Group("/api")
	api.GET("/config", s.handleGetPublicConfig)

	s.registerPublicRoutes(api)

	// Admin group: protected by the auth middleware as soon as `auth.type: oidc`
	// is set. Domain routes hook in via RegisterAdminRoutes.
	admin := r.Group("/api/admin")

	if s.cfg.Auth != nil && s.cfg.Auth.HeaderUserSub != "" {
		admin.Use(middleware.HeaderMiddleware(*s.cfg.Auth))
	}

	if s.cfg.Auth != nil && s.cfg.Auth.Type == "oidc" {
		if s.cfg.Auth.SkipTLSVerify {
			if s.cfg.App.Environment == "production" {
				return nil, fmt.Errorf("auth.skip_tls_verify must be false in production")
			}

			s.logger.Warn("OIDC TLS verification is disabled. This should only be used in development environments.")
		}

		authMW, err := middleware.AuthMiddleware(
			context.Background(),
			s.cfg.Auth.AuthorityURL,
			s.cfg.Auth.ClientID,
			s.cfg.Auth.SkipTLSVerify,
		)
		if err != nil {
			return nil, fmt.Errorf("setting up auth middleware: %w", err)
		}

		admin.Use(authMW)
	}

	if s.RegisterAdminRoutes != nil {
		admin.Use(s.requireCodeOfConductAcceptance())
		s.RegisterAdminRoutes(admin)
	}

	r.NoRoute(func(c *gin.Context) {
		// Use the path only: RequestURI includes the query string, and OAuth
		// authorization codes may contain dots. Testing the raw URI would then
		// mistake the callback (e.g. /auth-callback?code=xVP...abc) for a static
		// asset and skip the SPA fallback, returning a bare 404.
		path := c.Request.URL.Path
		if !strings.HasPrefix(path, "/api") && !strings.Contains(path, ".") {
			file, err := fs.ReadFile(folder, "index.html")
			if err != nil {
				return
			}

			c.Data(
				http.StatusOK,
				"text/html; charset=utf-8",
				file,
			)
		}
	})

	return r, nil
}

// registerPublicRoutes attaches the endpoints that need no login.
func (s *Server) registerPublicRoutes(api *gin.RouterGroup) {
	// Public invite endpoints (magic link), no auth required.
	if s.inviteRepo != nil {
		api.GET("/invites/:token", s.GetPublicInvite)
		api.POST("/invites/:token/submit", s.SubmitPublicInvite)
	}

	// Personal shift calendar feed; the secret token in the URL is the
	// credential, since calendar apps cannot log in via OIDC.
	if s.calendarTokenRepo != nil && s.eventYearRepo != nil && s.shiftPlanRepo != nil {
		api.GET("/calendar/:file", s.GetShiftCalendar)
	}
}

func (s *Server) registerCorsMiddleware(r *gin.Engine) {
	if len(s.cfg.App.CorsAllowOrigins) > 0 {
		s.logger.Info("CORS middleware enabled", "origins", s.cfg.App.CorsAllowOrigins)
		r.Use(s.createCorsMiddleware())
	} else {
		s.logger.Info("CORS middleware disabled (no origins configured)")
	}
}

func (s *Server) createCorsMiddleware() gin.HandlerFunc {
	corsConfig := cors.DefaultConfig()
	corsConfig.AllowOrigins = s.cfg.App.CorsAllowOrigins
	corsConfig.AllowAllOrigins = false
	corsConfig.AllowCredentials = true
	corsConfig.AddAllowHeaders("Authorization", "Credentials", "Content-Type", "X-API-Key", "Accept")
	corsConfig.AddExposeHeaders("X-Total-Count", "Content-Disposition")

	return cors.New(corsConfig)
}
